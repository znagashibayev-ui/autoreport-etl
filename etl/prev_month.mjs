#!/usr/bin/env node
// Нужно ли сегодня перечитать прошлый месяц: пишет PREV_START / PREV_END в окружение GitHub Actions.
// PREV_MONTH: auto — по понедельникам; only — сейчас и только прошлый месяц; off — не перечитывать.

import fs from 'node:fs';
import { isWeeklyDay, prevMonth } from './lib/prev_month.mjs';

const mode = process.env.PREV_MONTH || 'auto';
const custom = process.env.START || process.env.END || process.env.DEALERS;
const due = mode === 'only' || (mode === 'auto' && !custom && process.env.NO_WRITE !== '1' && isWeeklyDay());
if (due) {
  const p = prevMonth();
  console.log(`▶ Прошлый месяц будет перечитан: ${p.from} — ${p.to}`);
  if (process.env.GITHUB_ENV) fs.appendFileSync(process.env.GITHUB_ENV, `PREV_START=${p.from}\nPREV_END=${p.to}\n`);
} else {
  console.log('Прошлый месяц сегодня не перечитывается (раз в неделю, в ночь на понедельник).');
}
