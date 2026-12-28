// Автоперезагрузка прошлого месяца: раз в неделю (ночь на понедельник по времени отчётов) прошлый месяц целиком перечитывается
// из кабинетов — поздние правки площадок попадают в отчёт сами. Модуль общий для ночной выгрузки и региональных кабинетов.

const SCRIPT_TZ = 'Asia/Qyzylorda';

/** Сегодня в часовом поясе отчётов, YYYY-MM-DD. */
export function today(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: SCRIPT_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/**
 * Прошлый месяц относительно месяца «вчера» (его грузит сама ночная выгрузка).
 * 1-го числа обычная выгрузка ещё читает закончившийся месяц — прошлым считается тот, что перед ним.
 */
export function prevMonth(now = new Date()) {
  const y = today(new Date(now.getTime() - 86400000));
  const [year, month] = y.split('-').map(Number);
  return {
    from: new Date(Date.UTC(year, month - 2, 1)).toISOString().slice(0, 10),
    to: new Date(Date.UTC(year, month - 1, 0)).toISOString().slice(0, 10)
  };
}

/** Понедельник по времени отчётов. */
export function isWeeklyDay(now = new Date()) {
  return new Date(today(now) + 'T00:00:00Z').getUTCDay() === 1;
}

/**
 * Защита от потери данных: у каких дилеров кабинеты отдали заметно меньше расхода, чем уже есть в базе
 * (отозван доступ, кабинет удалён, ответ пустой). Порог — больше 5 % и больше minDrop в валюте кабинета.
 * @param {{Dealer_ID: string, spend: number}[]} before
 * @param {Map<string, number>} after
 */
export function shrunk(before, after, minDrop) {
  return before
    .map((b) => ({ dealer: b.Dealer_ID, was: Number(b.spend) || 0, now: after.get(b.Dealer_ID) || 0 }))
    .filter((x) => x.was - x.now > Math.max(x.was * 0.05, minDrop));
}
