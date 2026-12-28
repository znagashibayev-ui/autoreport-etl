// Автоматический курс месяца: официальный курс Нацбанка РК на 1-е число, один на весь месяц.
// Пишется строкой «вся сеть» (fx_rates, Platform = '' и Dealer_ID = ''): курс, заданный на сайте вручную для площадки
// или аккаунта, точнее и всегда главнее (lib/fx.mjs). Уже заданные курсы и прошлые месяцы не меняются.

export const NBK_URL = 'https://nationalbank.kz/rss/get_rates.cfm?fdate=';

/** Ответ Нацбанка (XML) → {usd, eur}; нет валюты или не число — null. */
export function parseNbk(xml) {
  const out = { usd: null, eur: null };
  for (const item of String(xml || '').split(/<item>/i).slice(1)) {
    const pick = (tag) => ((item.match(new RegExp(`<${tag}>\\s*([^<]*?)\\s*</${tag}>`, 'i')) || [])[1] || '');
    const code = pick('title').toUpperCase();
    const value = Number(pick('description')) / (Number(pick('quant')) || 1);
    if (code === 'USD' && value > 0) out.usd = value;
    if (code === 'EUR' && value > 0) out.eur = value;
  }
  return out;
}

/** Курс похож на правду: отличается от прошлого не больше чем на 20 %. */
export function plausible(value, last) {
  return Number.isFinite(value) && value > 0 && (!last || Math.abs(value / last - 1) <= 0.2);
}

/** Последние известные курсы до месяца — запасной вариант, если Нацбанк не ответил. */
export function lastRates(rows, month) {
  const best = (field) => {
    const r = rows.filter((x) => x.month < month && !x.Dealer_ID && Number(x[field]) > 0)
      // самый свежий месяц; внутри месяца курс площадки точнее курса сети
      .sort((a, b) => b.month.localeCompare(a.month) || Number(Boolean(b.Platform)) - Number(Boolean(a.Platform)) || String(a.Platform).localeCompare(String(b.Platform)))[0];
    return r ? Number(r[field]) : null;
  };
  return { usd: best('usd'), eur: best('eur') };
}

/**
 * Что записать за месяц. null — ничего: курс сети уже есть (и это не запасной вариант, который пора заменить).
 * @param {{usd: number|null, eur: number|null}|null} nbk
 */
export function decide({ month, rows, nbk, wasFallback }) {
  const own = rows.find((r) => r.month === month && !r.Platform && !r.Dealer_ID);
  if (own && !wasFallback) return null;
  if (!own && new Set(rows.filter((r) => r.month === month && r.Platform && !r.Dealer_ID && Number(r.usd) > 0).map((r) => r.Platform)).size >= 4) return null; // все площадки заданы вручную
  const last = lastRates(rows, month);
  const good = nbk && plausible(nbk.usd, last.usd) && plausible(nbk.eur, last.eur);
  if (good) return { usd: nbk.usd, eur: nbk.eur, source: 'nbk' };
  if (own || !last.usd) return null;
  return { usd: last.usd, eur: last.eur, source: 'fallback' };
}
