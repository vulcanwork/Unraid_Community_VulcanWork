# Grow schedule settings: veg weeks and lights-off times

**Intent:** the grow schedule fixes 9 weeks before flower and fixed light
times. Let the grower choose both, and have the rest of the schedule follow.

## Design

- **Veg weeks**, 3–16, default 9. Counts every week before flower, including
  the 2 seedling weeks. Flip, harvest dates, flower days and week numbers follow.
- **Ramp:** the 2 seedling weeks and the final pre-flip week always stay. The
  weeks between are resampled evenly from the original 9-week plan. A note shows
  once; notes from skipped weeks move to the nearest remaining week.
- **Veg lights off** (default 12:00 PM) and **flower lights off** (default
  7:00 AM). Lights on = off minus 18 h before flower, minus 12 h in flower.
- Defaults reproduce the previous schedule exactly.
- Settings are saved in localStorage, per browser, like the date. "Today"
  resets only the date.

## Approaches

- **Resample the 9-week plan (chosen):** keeps a smooth light ramp at any length.
- Cut or repeat weeks at the end: simpler, but the light jumps at flip.
- A separate plan per length: most control, a lot to maintain.
- One lights-off time for both stages: rejected by John in favour of separate times.

## Non-goals

Backend storage, per-grow schedules, changing the 18 h / 12 h light hours or the
length of flower.
