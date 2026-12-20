import { useMemo, useState } from 'react';
import {
  DEFAULT_VEG_WEEKS, FLOWER_LIGHT_HOURS, MAX_VEG_WEEKS, MIN_VEG_WEEKS, VEG_LIGHT_HOURS,
  buildWeeks, fmtTime, isVegWeeks, lightsOnAt, parseTime,
} from '../growPlan';

// Every date hangs off the day the seeds popped and the number of weeks before
// the flip; lights-on times are worked back from the lights-off times.

const STORAGE_KEY = 'seedbreed.growSchedule.seedPopped';
const VEG_WEEKS_KEY = 'seedbreed.growSchedule.vegWeeks';
const VEG_OFF_KEY = 'seedbreed.growSchedule.vegLightsOff';
const FLOWER_OFF_KEY = 'seedbreed.growSchedule.flowerLightsOff';
const DEFAULT_VEG_OFF = '12:00';
const DEFAULT_FLOWER_OFF = '07:00';
const HARVEST_OPENS_DAY = 55;
const HARVEST_CLOSES_DAY = 65;
const VEG_WEEK_OPTIONS = Array.from(
  { length: MAX_VEG_WEEKS - MIN_VEG_WEEKS + 1 }, (_, i) => MIN_VEG_WEEKS + i);

const PHASE_CLASS = {
  Seedling: 'seedling',
  'Early veg': 'early-veg',
  'Late veg': 'late-veg',
  'Flower (stretch)': 'stretch',
  Flower: 'flower',
  'Harvest window': 'harvest',
};

// --- dates -----------------------------------------------------------------
// Work in local calendar days only; "YYYY-MM-DD" fed to new Date() is read as
// UTC and can land on the previous day west of Greenwich.

const pad = (n) => String(n).padStart(2, '0');

function toIso(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parseIso(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

function addDays(d, n) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

function daysBetween(a, b) {
  return Math.round((b - a) / 86400000);
}

const fmtDate = (d) =>
  d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
    .replace(/^(\w+),/, '$1');

// --- persistence -----------------------------------------------------------
// Same approach as the infusion calculator: localStorage, per browser.

function readSaved(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore quota / private-mode errors */
  }
}

function initialDate() {
  const saved = readSaved(STORAGE_KEY);
  return parseIso(saved) ? saved : toIso(new Date());
}

function initialVegWeeks() {
  const saved = Number(readSaved(VEG_WEEKS_KEY));
  return isVegWeeks(saved) ? saved : DEFAULT_VEG_WEEKS;
}

function initialTime(key, fallback) {
  const saved = readSaved(key);
  return parseTime(saved) === null ? fallback : saved;
}

// ---------------------------------------------------------------------------

export default function GrowSchedule() {
  const [popped, setPopped] = useState(initialDate);
  const [vegWeeks, setVegWeeks] = useState(initialVegWeeks);
  const [vegOff, setVegOff] = useState(() => initialTime(VEG_OFF_KEY, DEFAULT_VEG_OFF));
  const [flowerOff, setFlowerOff] = useState(() => initialTime(FLOWER_OFF_KEY, DEFAULT_FLOWER_OFF));

  const onDateChange = (e) => {
    const v = e.target.value;
    setPopped(v);
    // Only remember a complete, real date; a half-typed one stays on screen.
    if (parseIso(v)) save(STORAGE_KEY, v);
  };

  const resetToToday = () => {
    const today = toIso(new Date());
    setPopped(today);
    save(STORAGE_KEY, today);
  };

  const onVegWeeksChange = (e) => {
    const n = Number(e.target.value);
    setVegWeeks(n);
    save(VEG_WEEKS_KEY, String(n));
  };

  const onTimeChange = (key, setTime) => (e) => {
    const v = e.target.value;
    setTime(v);
    if (parseTime(v) !== null) save(key, v);
  };

  const plan = useMemo(() => {
    const start = parseIso(popped);
    if (!start) return null;
    const flip = addDays(start, vegWeeks * 7);
    const today = new Date();
    const todayMid = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const elapsed = daysBetween(start, todayMid);
    const currentWeek = elapsed >= 0 ? Math.floor(elapsed / 7) + 1 : null;

    const offVeg = parseTime(vegOff);
    const offFlower = parseTime(flowerOff);

    const rows = buildWeeks(vegWeeks).map((w, i) => {
      const week = i + 1;
      let flowerDays = '';
      const flowering = week > vegWeeks;
      const off = flowering ? offFlower : offVeg;
      if (flowering) {
        const first = (week - vegWeeks - 1) * 7 + 1;
        const last = Math.min(first + 6, HARVEST_CLOSES_DAY);
        flowerDays = `${first}–${last}`;
      }
      return {
        ...w,
        week,
        weekOf: addDays(start, 7 * i),
        dli: Math.round(w.ppfd * w.hrs * 0.0036 * 10) / 10,
        flowerDays,
        on: off === null ? '—' : fmtTime(lightsOnAt(off, w.hrs)),
        off: off === null ? '—' : fmtTime(off),
      };
    });

    return {
      flip,
      opens: addDays(flip, HARVEST_OPENS_DAY - 1),
      closes: addDays(flip, HARVEST_CLOSES_DAY - 1),
      rows,
      currentWeek: currentWeek && currentWeek <= rows.length ? currentWeek : null,
    };
  }, [popped, vegWeeks, vegOff, flowerOff]);

  return (
    <>
      <div className="page-header flex-between">
        <div>
          <div className="eyebrow">Utilities</div>
          <h1>Grow schedule</h1>
        </div>
        <button className="small-btn" onClick={resetToToday}>Today</button>
      </div>

      <p className="muted" style={{ maxWidth: 680 }}>
        A week-by-week light plan for a photoperiod grow: {vegWeeks} weeks before the flip,
        seedling weeks included, then 12/12 with a harvest window between flower day{' '}
        {HARVEST_OPENS_DAY} and {HARVEST_CLOSES_DAY}. Set when the lights go off and the lights-on
        time is worked out for {VEG_LIGHT_HOURS} hours of light in veg and {FLOWER_LIGHT_HOURS} in
        flower. Your settings are remembered in this browser.
      </p>

      <div className="grid grid-4 mt-6">
        <div className="stat">
          <div className="stat-label">Seeds popped</div>
          <input
            type="date"
            className="schedule-date-input"
            value={popped}
            onChange={onDateChange}
            aria-label="Seeds popped"
          />
        </div>
        <div className="stat">
          <div className="stat-label">Veg weeks</div>
          <select
            className="schedule-date-input"
            value={vegWeeks}
            onChange={onVegWeeksChange}
            aria-label="Veg weeks"
          >
            {VEG_WEEK_OPTIONS.map((n) => <option key={n} value={n}>{n} weeks</option>)}
          </select>
        </div>
        <div className="stat">
          <div className="stat-label">Veg lights off</div>
          <input
            type="time"
            className="schedule-date-input"
            value={vegOff}
            onChange={onTimeChange(VEG_OFF_KEY, setVegOff)}
            aria-label="Veg lights off"
          />
        </div>
        <div className="stat">
          <div className="stat-label">Flower lights off</div>
          <input
            type="time"
            className="schedule-date-input"
            value={flowerOff}
            onChange={onTimeChange(FLOWER_OFF_KEY, setFlowerOff)}
            aria-label="Flower lights off"
          />
        </div>
      </div>

      <div className="grid grid-3 mt-6">
        <Milestone label={`Flip to 12/12 (after ${vegWeeks}-wk veg)`} date={plan?.flip} />
        <Milestone label={`Harvest opens (flower day ${HARVEST_OPENS_DAY})`} date={plan?.opens} />
        <Milestone label={`Harvest closes (flower day ${HARVEST_CLOSES_DAY})`} date={plan?.closes} />
      </div>

      {!plan ? (
        <div className="empty">
          <div className="empty-title">Pick a date</div>
          Enter the day your seeds popped to build the schedule.
        </div>
      ) : (
        <div className="schedule-wrap mt-6">
          <table className="schedule-table">
            <thead>
              <tr>
                <th className="num">Week</th>
                <th>Week of</th>
                <th>Phase</th>
                <th className="num">Dimmer %</th>
                <th className="num">Target PPFD</th>
                <th className="num">Lights on</th>
                <th className="num">Lights off</th>
                <th className="num">Light hrs</th>
                <th className="num">Height above<br />canopy (in)</th>
                <th className="num">DLI<br />(mol/m²/day)</th>
                <th className="num">Flower day</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {plan.rows.map((r) => (
                <tr key={r.week} className={r.week === plan.currentWeek ? 'current' : undefined}>
                  <td className="num nowrap">
                    {r.week}
                    {r.week === plan.currentWeek && <span className="schedule-now">now</span>}
                  </td>
                  <td className="nowrap">{fmtDate(r.weekOf)}</td>
                  <td>
                    <span className={`phase-pill ${PHASE_CLASS[r.phase]}`}>{r.phase}</span>
                  </td>
                  <td className="num">{r.dimmer}%</td>
                  <td className="num">{r.ppfd}</td>
                  <td className="num nowrap">{r.on}</td>
                  <td className="num nowrap">{r.off}</td>
                  <td className="num">{r.hrs}</td>
                  <td className="num">{r.height}</td>
                  <td className="num">{r.dli}</td>
                  <td className="num nowrap">{r.flowerDays}</td>
                  <td className="schedule-notes">{r.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function Milestone({ label, date }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value schedule-milestone">{date ? fmtDate(date) : '—'}</div>
    </div>
  );
}
