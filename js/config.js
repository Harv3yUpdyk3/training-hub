// Where each of the hub's numbers comes from.
// "query" asks Strava live from the phone; "file" reads a JSON file in this repo
// that Claude keeps up to date (the weekly plan, zones, Local Legends, best efforts).
// The hub follows the calendar: "this year" is the phone's current year, and last year comes along
// for comparisons and for the rolling cards (week, 4 and 16 weeks, fitness) that reach back past Jan 1.
const HUB_YEAR = new Date().getFullYear();
window.HUB_CONFIG = {
  year: HUB_YEAR,
  // Home, for the forecast (Atlanta). sw.js keeps its own copy: the background worker can't read this file.
  home: { lat: 33.75, lng: -84.39 },
  params: { units: 'metric', ride: null, recap_ride: null },
  colors: ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)', 'var(--series-5)', 'var(--series-6)', 'var(--series-7)', 'var(--series-8)'],
  datasets: {
    // This year's rides: the season totals and the goal.
    rides: { kind: 'query', tool: 'list_activities', args: { range_start: HUB_YEAR + '-01-01T00:00:00', range_end: HUB_YEAR + '-12-31T23:59:59', use_preferred_units: true } },
    // Last year's rides: the same-date comparison.
    rides_prev: { kind: 'query', tool: 'list_activities', args: { range_start: (HUB_YEAR - 1) + '-01-01T00:00:00', range_end: (HUB_YEAR - 1) + '-12-31T23:59:59', use_preferred_units: true } },
    // Last year and this one together, for anything that counts back from today (weeks, fitness, the ride log).
    rides_recent: { kind: 'query', tool: 'list_activities', args: { range_start: (HUB_YEAR - 1) + '-01-01T00:00:00', range_end: HUB_YEAR + '-12-31T23:59:59', use_preferred_units: true } },
    rides_all: { kind: 'query', tool: 'list_activities', args: { range_start: '2000-01-01T00:00:00', range_end: '2099-12-31T23:59:59', use_preferred_units: true } },
    efforts: { kind: 'query', tool: 'list_activities', args: { first: 10 } },
    efforts30: { kind: 'query', tool: 'list_activities', args: { first: 30 } },
    hr_samples: { kind: 'query', tool: 'list_activities', args: { first: 12 } },
    ride_detail: { kind: 'query', tool: 'get_activity_performance', args: { activity_id: '{{ride}}' } },
    recap_detail: { kind: 'query', tool: 'get_activity_performance', args: { activity_id: '{{recap_ride}}' } },
    gear: { kind: 'query', tool: 'get_gear', args: { gear_types: ['Bike'] } },
    streak: { kind: 'query', tool: 'get_active_streak', args: {} },
    weather: { kind: 'weather' },
    hourly: { kind: 'hourly' },
    bests: { kind: 'file', url: 'data/bests.json' },
    bests_yoy: { kind: 'file', url: 'data/bests_yoy.json' },
    plan_next: { kind: 'week', offset: 7 },
    plan_prev: { kind: 'week', offset: -7 },
    tours: { kind: 'file', url: 'data/tours.json' },
    plan: { kind: 'week' },
    roadmap: { kind: 'file', url: 'data/roadmap.json' },
    todo: { kind: 'file', url: 'data/todo.json' },
    zones: { kind: 'file', url: 'data/zones.json' },
    legends: { kind: 'file', url: 'data/legends.json' },
  },
};
