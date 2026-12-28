#!/usr/bin/env node
// Курс месяца сам: перед ночной выгрузкой проверяет, есть ли курс на текущий месяц, и если нет — ставит курс Нацбанка на 1-е число.
// Нацбанк не ответил — временно берётся последний известный курс, следующей ночью попытка повторяется.
// Проверка без записи: NO_WRITE=1.

import fs from 'node:fs';
import { d1ExecFile, d1Query } from './lib/cloudflare.mjs';
import { sqlLiteral } from './lib/sql.mjs';
import { today } from './lib/prev_month.mjs';
import { NBK_URL, decide, parseNbk } from './lib/auto_rate.mjs';

const say = (s) => { console.log(s); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, s + '\n'); };

async function fetchNbk(month) {
  const [y, m] = month.split('-');
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(`${NBK_URL}01.${m}.${y}`, { signal: AbortSignal.timeout(30000) });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const r = parseNbk(await res.text());
      if (!r.usd || !r.eur) throw new Error('в ответе нет USD или EUR');
      return r;
    } catch (e) {
      say(`⚠️ Нацбанк, попытка ${i + 1}: ${e.message}`);
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
  return null;
}

const month = today().slice(0, 7);
const rows = d1Query('SELECT month, Platform, Dealer_ID, usd, eur FROM fx_rates');
const log = d1Query(`SELECT detail FROM fx_log WHERE action = 'rate' AND month = ${sqlLiteral(month)} AND detail LIKE '%"auto":%' ORDER BY at DESC LIMIT 1`);
const wasFallback = log.length > 0 && JSON.parse(log[0].detail).auto === 'fallback';
const has = rows.some((r) => r.month === month && !r.Platform && !r.Dealer_ID);
if (has && !wasFallback) {
  say(`Курс на ${month} уже есть.`);
} else {
  const nbk = await fetchNbk(month);
  const d = decide({ month, rows, nbk, wasFallback });
  if (!d) say(`Курс на ${month} не изменён.`);
  else {
    say(`Курс на ${month}: USD ${d.usd}, EUR ${d.eur} (${d.source === 'nbk' ? 'Нацбанк на 1-е число' : 'временно последний известный'}).`);
    if (process.env.NO_WRITE === '1') say('Без записи.');
    else {
      const at = new Date().toISOString();
      const num = (v) => (v === null ? 'NULL' : String(Number(v)));
      const guard = wasFallback ? 'DO UPDATE SET usd = excluded.usd, eur = excluded.eur, updated = excluded.updated' : 'DO NOTHING';
      d1ExecFile([
        `INSERT INTO fx_rates (month, Platform, Dealer_ID, usd, eur, updated) VALUES (${sqlLiteral(month)}, '', '', ${num(d.usd)}, ${num(d.eur)}, ${sqlLiteral(at)}) ON CONFLICT (month, Platform, Dealer_ID) ${guard};`,
        `INSERT INTO fx_log (at, action, month, detail) VALUES (${sqlLiteral(at)}, 'rate', ${sqlLiteral(month)}, ${sqlLiteral(JSON.stringify({ platform: '', dealer: '', usd: d.usd, eur: d.eur, auto: d.source }))});`
      ].join('\n') + '\n', 'auto-rate');
    }
  }
}
