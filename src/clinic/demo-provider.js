// All options are illustrative. This provider never looks up or reserves a slot.
const visitTypes = [
  { id: 'uvodna', label: 'Úvodná návšteva' },
  { id: 'nasledna', label: 'Následná návšteva' },
];

const days = [
  { weekday: 1, times: ['09:00', '11:30'] },
  { weekday: 3, times: ['10:00', '14:00'] },
  { weekday: 5, times: ['08:30', '12:00'] },
];

const weekdayIds = ['pondelok', 'utorok', 'streda', 'stvrtok', 'piatok', 'sobota', 'nedela'];
const localDay = new Intl.DateTimeFormat('sk-SK', {
  timeZone: 'Europe/Bratislava', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function todayInBratislava(now = new Date()) {
  const parts = Object.fromEntries(localDay.formatToParts(now).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

// Calendar keys represent civil dates. UTC noon lets us do day/month arithmetic
// without relying on the browser's time zone or the length of a local DST day.
export function calendarDay(key) {
  return new Date(`${key}T12:00:00Z`);
}

export function getDemoOptions(config) {
  if (config?.mode !== 'demo' || config.provider) return null;
  const timesByWeekday = new Map((config.days ?? days).map(day => [
    day.weekday ?? (weekdayIds.indexOf(day.id) + 1), day.times,
  ]));
  return {
    visitTypes: config.visitTypes ?? visitTypes,
    timesForDate(key, today = todayInBratislava()) {
      if (!key || key < today) return [];
      const weekday = calendarDay(key).getUTCDay() || 7;
      return timesByWeekday.get(weekday) ?? [];
    },
  };
}
