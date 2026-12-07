import { useEffect, useMemo, useState } from 'react';
import { Sun } from 'lucide-react';
import './live-day-clock.css';

const TIME_ZONE = 'Africa/Lagos';

function dateParts(now: Date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE, year: 'numeric', month: 'numeric', day: 'numeric'
  }).formatToParts(now);
  return Object.fromEntries(parts.map(part => [part.type, part.value]));
}

export function LiveDayClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(interval);
  }, []);

  const { clock, date, dayNumber, dayProgress } = useMemo(() => {
    const parts = dateParts(now);
    const year = Number(parts.year);
    const month = Number(parts.month);
    const day = Number(parts.day);
    const todayUtc = Date.UTC(year, month - 1, day);
    const yearStartUtc = Date.UTC(year, 0, 1);
    const dayNumber = Math.floor((todayUtc - yearStartUtc) / 86_400_000) + 1;
    const yearLength = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 366 : 365;
    const timeParts = new Intl.DateTimeFormat('en-GB', {
      timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    }).formatToParts(now);
    const hour = Number(timeParts.find(part => part.type === 'hour')?.value || 0);
    const minute = Number(timeParts.find(part => part.type === 'minute')?.value || 0);
    return {
      clock: new Intl.DateTimeFormat('en-NG', {
        timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit', hour12: true
      }).format(now),
      date: new Intl.DateTimeFormat('en-NG', {
        timeZone: TIME_ZONE, weekday: 'long', month: 'long', day: 'numeric'
      }).format(now),
      dayNumber: String(dayNumber).padStart(3, '0') + ' / ' + yearLength,
      dayProgress: (hour * 60 + minute) / 1440
    };
  }, [now]);

  const circumference = 2 * Math.PI * 31;
  return (
    <section className="a-live-day-clock" aria-label="Local time and day progress">
      <div className="a-live-day-clock__copy">
        <span className="a-live-day-clock__eyebrow">LOCAL TIME <i /> DAY {dayNumber}</span>
        <strong>{clock}</strong>
        <small>{date}</small>
        <span className="a-live-day-clock__progress-label">{Math.round(dayProgress * 100)}% of the day elapsed</span>
      </div>
      <div className="a-live-day-clock__dial" aria-hidden="true">
        <svg viewBox="0 0 76 76">
          <circle cx="38" cy="38" r="31" />
          <circle className="a-live-day-clock__arc" cx="38" cy="38" r="31"
            strokeDasharray={circumference} strokeDashoffset={circumference * (1 - dayProgress)} />
        </svg>
        <Sun size={21} strokeWidth={1.5} />
      </div>
    </section>
  );
}
