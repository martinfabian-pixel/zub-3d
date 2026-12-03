import { calendarDay, todayInBratislava } from './demo-provider.js';

const monthFormat = new Intl.DateTimeFormat('sk-SK', {
  month: 'long', year: 'numeric', timeZone: 'Europe/Bratislava',
});
const dateFormat = new Intl.DateTimeFormat('sk-SK', {
  weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Bratislava',
});
const weekdays = ['pondelok', 'utorok', 'streda', 'štvrtok', 'piatok', 'sobota', 'nedeľa'];
const keyOf = date => date.toISOString().slice(0, 10);
const firstOfMonth = key => `${key.slice(0, 7)}-01`;
const mondayIndex = date => (date.getUTCDay() + 6) % 7;

export const formatVisitDate = key => dateFormat.format(calendarDay(key));

function moveDays(key, count) {
  const date = calendarDay(key);
  date.setUTCDate(date.getUTCDate() + count);
  return keyOf(date);
}

function moveMonths(key, count) {
  const date = calendarDay(key);
  const desiredDay = date.getUTCDate();
  date.setUTCMonth(date.getUTCMonth() + count + 1, 0);
  date.setUTCDate(Math.min(desiredDay, date.getUTCDate()));
  return keyOf(date);
}

export function createBookingCalendar(root, { timesForDate, onSelect }) {
  let today = todayInBratislava();
  let month = firstOfMonth(today);
  let selected = '';
  let cursor = initialCursor(month);

  function initialCursor(target) {
    if (selected && firstOfMonth(selected) === target) return selected;
    const first = target < today ? today : target;
    for (let key = first; firstOfMonth(key) === target; key = moveDays(key, 1)) {
      if (timesForDate(key, today).length) return key;
    }
    return first;
  }

  root.innerHTML = `
    <div class="booking-month">
      <button type="button" data-month-step="-1" aria-label="Predchádzajúci mesiac">‹</button>
      <strong data-month-heading aria-live="polite" aria-atomic="true"></strong>
      <button type="button" data-month-step="1" aria-label="Nasledujúci mesiac">›</button>
    </div>
    <table role="grid" aria-label="Dátum ukážkovej návštevy">
      <thead><tr>${weekdays.map(name =>
        `<th scope="col" aria-label="${name}">${name.slice(0, 2)}</th>`).join('')}</tr></thead>
      <tbody></tbody>
    </table>`;
  const heading = root.querySelector('[data-month-heading]');
  const previous = root.querySelector('[data-month-step="-1"]');
  const body = root.querySelector('tbody');
  const focusTarget = () => body.querySelector('[tabindex="0"]');

  function draw() {
    const title = monthFormat.format(calendarDay(month));
    if (heading.textContent !== title) heading.textContent = title;
    previous.disabled = month <= firstOfMonth(today);
    const first = calendarDay(month);
    const offset = mondayIndex(first);
    const after = moveMonths(month, 1);
    const count = calendarDay(moveDays(after, -1)).getUTCDate();
    const weeks = Math.ceil((offset + count) / 7);
    body.replaceChildren();
    for (let week = 0; week < weeks; week++) {
      const row = body.insertRow();
      for (let col = 0; col < 7; col++) {
        const cell = row.insertCell();
        const day = week * 7 + col - offset + 1;
        if (day < 1 || day > count) continue;
        const key = month.slice(0, 8) + String(day).padStart(2, '0');
        const available = timesForDate(key, today).length > 0;
        if (available) cell.setAttribute('aria-selected', String(key === selected));
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.date = key;
        button.tabIndex = key === cursor ? 0 : -1;
        button.textContent = day;
        const status = available ? 'ukážkové časy' : key < today ? 'minulý deň' : 'bez ukážkových časov';
        button.setAttribute('aria-label', `${formatVisitDate(key)}, ${status}`);
        button.setAttribute('aria-pressed', String(key === selected));
        if (!available) button.setAttribute('aria-disabled', 'true');
        if (key === today) {
          button.setAttribute('aria-current', 'date');
          const label = document.createElement('small');
          label.className = 'booking-today';
          label.textContent = 'Dnes';
          label.setAttribute('aria-hidden', 'true');
          button.append(label);
        }
        cell.append(button);
      }
    }
  }

  function refresh() {
    const currentDay = todayInBratislava();
    if (currentDay === today) return;
    today = currentDay;
    if (month < firstOfMonth(today)) {
      month = firstOfMonth(today);
      cursor = initialCursor(month);
    }
    if (selected && !timesForDate(selected, today).length) {
      selected = '';
      onSelect('', []);
    }
    draw();
  }

  function move(key, focus) {
    const earliest = firstOfMonth(today);
    cursor = key < earliest ? earliest : key;
    month = firstOfMonth(cursor);
    draw();
    if (focus) focusTarget().focus();
  }

  root.addEventListener('keydown', event => {
    const key = event.target.dataset.date;
    if (!key || event.altKey || event.ctrlKey || event.metaKey) return;
    const days = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7 };
    let destination;
    if (Object.hasOwn(days, event.key)) destination = moveDays(key, days[event.key]);
    else if (event.key === 'Home') destination = moveDays(key, -mondayIndex(calendarDay(key)));
    else if (event.key === 'End') destination = moveDays(key, 6 - mondayIndex(calendarDay(key)));
    else if (event.key === 'PageDown') destination = moveMonths(key, 1);
    else if (event.key === 'PageUp') destination = moveMonths(key, -1);
    else return;
    event.preventDefault();
    refresh();
    move(destination, true);
  });
  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    refresh();
    if (button.dataset.monthStep) {
      const delta = Number(button.dataset.monthStep);
      const target = moveMonths(month, delta);
      if (target < firstOfMonth(today)) return;
      move(initialCursor(target), false);
      if (button.disabled) focusTarget().focus();
      return;
    }
    const key = button.dataset.date;
    const slots = timesForDate(key, today);
    if (!slots.length) return;
    if (selected !== key) {
      selected = key;
      onSelect(key, slots);
    }
    move(key, true);
  });
  draw();
  return { get value() { return selected; }, focusTarget, refresh };
}
