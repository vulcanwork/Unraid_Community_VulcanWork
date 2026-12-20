// The week-by-week light plan behind the Grow schedule page. Ported from the
// "Garage Tent Grow Schedule" spreadsheet, which has 9 weeks before the flip;
// other lengths are resampled from those 9 weeks.

export const DEFAULT_VEG_WEEKS = 9;
export const MIN_VEG_WEEKS = 3;
export const MAX_VEG_WEEKS = 16;
export const VEG_LIGHT_HOURS = 18;
export const FLOWER_LIGHT_HOURS = 12;

const SEEDLING_WEEKS = [
  { phase: 'Seedling', dimmer: 25, ppfd: 200, height: 24, notes: 'Keep humidity 65–70%; water lightly around the stem' },
  { phase: 'Seedling', dimmer: 30, ppfd: 250, height: 24, notes: 'First true leaves; start light feeding if soil is spent' },
];

const VEG_RAMP = [
  { phase: 'Early veg', dimmer: 40, ppfd: 350, height: 20, notes: '' },
  { phase: 'Early veg', dimmer: 45, ppfd: 400, height: 20, notes: 'Top or start LST at 5–6 nodes' },
  { phase: 'Early veg', dimmer: 50, ppfd: 450, height: 18, notes: '' },
  { phase: 'Late veg', dimmer: 55, ppfd: 500, height: 18, notes: 'Up-pot to final containers if not already' },
  { phase: 'Late veg', dimmer: 60, ppfd: 550, height: 16, notes: 'Spread canopy evenly (scrog/LST)' },
  { phase: 'Late veg', dimmer: 65, ppfd: 600, height: 16, notes: 'Flip now instead if plants are already 24"+ tall' },
  { phase: 'Late veg', dimmer: 70, ppfd: 600, height: 14, notes: 'Lollipop lower third; flip at end of week. Target 20–28" tall' },
];

const FLOWER_WEEKS = [
  { phase: 'Flower (stretch)', dimmer: 75, ppfd: 650, height: 14, notes: '12/12 starts. Expect 1.5–2x stretch; supercrop tall tops' },
  { phase: 'Flower (stretch)', dimmer: 80, ppfd: 700, height: 14, notes: '' },
  { phase: 'Flower', dimmer: 90, ppfd: 800, height: 12, notes: 'Day 21 defoliation' },
  { phase: 'Flower', dimmer: 100, ppfd: 850, height: 12, notes: '' },
  { phase: 'Flower', dimmer: 100, ppfd: 850, height: 12, notes: 'Keep RH around 45–50%' },
  { phase: 'Flower', dimmer: 100, ppfd: 850, height: 12, notes: '' },
  { phase: 'Flower', dimmer: 100, ppfd: 850, height: 12, notes: 'Bleaching or foxtailing at the tops: drop 10% or raise' },
  { phase: 'Flower', dimmer: 100, ppfd: 850, height: 12, notes: 'Start checking trichomes around day 50' },
  { phase: 'Harvest window', dimmer: 100, ppfd: 850, height: 12, notes: 'Day 55+: harvest when mostly cloudy with some amber' },
  { phase: 'Harvest window', dimmer: 100, ppfd: 850, height: 12, notes: 'Harvest by day 65' },
];

// Spread the ramp over `count` weeks, always ending on the pre-flip week. Each
// note appears once: on the first week using its row, or on the nearest week
// if its row was skipped. The pre-flip note always sits on the final week.
function resampleRamp(count) {
  const lastRow = VEG_RAMP.length - 1;
  const lastWeek = count - 1;
  const picks = Array.from({ length: count }, (_, j) =>
    j === lastWeek ? lastRow : Math.round((j * lastRow) / lastWeek));

  const notes = picks.map(() => []);
  VEG_RAMP.forEach((row, i) => {
    if (!row.notes) return;
    const used = picks.indexOf(i);
    let week = used === -1 ? Math.round((i * lastWeek) / lastRow) : used;
    if (i === lastRow) week = lastWeek;
    notes[week].push(row.notes);
  });

  return picks.map((row, j) => ({ ...VEG_RAMP[row], notes: notes[j].join('. ') }));
}

export function isVegWeeks(n) {
  return Number.isInteger(n) && n >= MIN_VEG_WEEKS && n <= MAX_VEG_WEEKS;
}

export function buildWeeks(vegWeeks) {
  return [
    ...[...SEEDLING_WEEKS, ...resampleRamp(vegWeeks - SEEDLING_WEEKS.length)]
      .map((w) => ({ ...w, hrs: VEG_LIGHT_HOURS })),
    ...FLOWER_WEEKS.map((w) => ({ ...w, hrs: FLOWER_LIGHT_HOURS })),
  ];
}

// --- clock times, as minutes after midnight ----------------------------------

export function parseTime(s) {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(s || '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

export function lightsOnAt(off, hours) {
  return (off - hours * 60 + 1440) % 1440;
}

export function fmtTime(minutes) {
  const h = Math.floor(minutes / 60);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(minutes % 60).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}
