// ==============================================================================
// Phase 5: Timezone-Safe Date-Only Utilities (YYYY-MM-DD)
// File: frontend/src/utils/dateUtils.js
// ==============================================================================

export function toLocalDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayKey() {
  return toLocalDateKey(new Date());
}

export function parseLocalDateKey(dateKey) {
  if (!dateKey || typeof dateKey !== 'string') return null;
  const match = dateKey.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  return new Date(year, month, day);
}

export function formatDisplayDate(dateKey, options = { year: 'numeric', month: 'short', day: 'numeric' }) {
  const localDate = parseLocalDateKey(dateKey);
  if (!localDate) return 'No due date';
  return localDate.toLocaleDateString('en-US', options);
}

export function isOverdueDate(dateKey, completed) {
  if (completed || !dateKey) return false;
  return dateKey < getTodayKey();
}

export function getMonthGridDays(year, monthIndex) {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const startDayOfWeek = firstOfMonth.getDay(); // 0 = Sun
  const gridStart = new Date(year, monthIndex, 1 - startDayOfWeek);

  const days = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
    days.push({
      date: d,
      key: toLocalDateKey(d),
      inCurrentMonth: d.getMonth() === monthIndex
    });
  }
  return days;
}

export function getWeekDays(anchorDate) {
  const start = new Date(
    anchorDate.getFullYear(),
    anchorDate.getMonth(),
    anchorDate.getDate() - anchorDate.getDay()
  );
  const days = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    days.push({
      date: d,
      key: toLocalDateKey(d),
      inCurrentMonth: true
    });
  }
  return days;
}
