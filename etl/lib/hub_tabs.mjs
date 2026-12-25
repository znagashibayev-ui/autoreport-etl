// Вкладки Hub (Registry, Mapping, Overrides) из D1 — то, что правят на сайте. Старую таблицу Hub не читаем.
import { loadHubSheets } from '../hub_run.mjs';
import { d1Query } from './cloudflare.mjs';
import { formatDate } from './gas.mjs';

/** Значения вкладки в том же виде, что readSheet: даты — текстом ГГГГ-ММ-ДД. Нет вкладки — ошибка. */
export function readHubTab(name, query = d1Query) {
  const grid = loadHubSheets(query, name).get(name);
  if (!grid) throw new Error('В D1 (hub_sheets) нет вкладки ' + name);
  return grid.map((r) => r.map((v) => (v instanceof Date ? formatDate(v, 'Asia/Almaty', 'yyyy-MM-dd') : v)));
}
