'use strict';
// Hand-derived checks that complement model-tests.cjs and analysis-tests.cjs.
// Expected values come from SPECIFICATION.md's formulas worked by hand, not from the code.
const M = require('../js/model.js');
const A = require('../js/analysis.js');
let checks = 0;
function ok(value, message) { checks++; if (!value) throw new Error(message); }
function close(a, b, message) { ok(Math.abs(a - b) <= 1e-8 * Math.max(1, Math.abs(b)), message + ': ' + a + ' vs ' + b); }
function run(p, years = p.years) { let state = M.start(p); for (let i = 0; i < years; i++) state = M.advance(state); return state; }
function changed(values) { return Object.assign(M.initial(), values); }
function throwsRange(fn) { try { fn(); } catch (e) { return e instanceof RangeError; } return false; }

// Stability classification shown on screen: deviations multiply by -D/B.
// Converge D/B = 1.5/2, repeat 2/2, diverge 3/2; P* = (A - C)/(B + D), Q* = C + D P*.
const classes = [['converge', 0.75, 'Converging', 50, 100], ['repeat', 1, 'Repeating', 50, 100], ['diverge', 1.5, 'Diverging', 40, 120]];
for (const [id, ratio, behavior, price, quantity] of classes) {
  const eq = M.equilibrium(M.preset(id));
  close(eq.ratio, ratio, 'D/B for ' + id); ok(eq.behavior === behavior, id + ' is ' + behavior + ', got ' + eq.behavior);
  close(eq.price, price, 'P* for ' + id); close(eq.quantity, quantity, 'Q* for ' + id);
}
ok(M.equilibrium(changed({ B: 2, D: 1.9 })).behavior === 'Converging', 'D/B just below 1 converges');
ok(M.equilibrium(changed({ B: 2, D: 2.1 })).behavior === 'Diverging', 'D/B just above 1 diverges');
ok(M.equilibrium(changed({ B: 0.5, D: 0.5 })).behavior === 'Repeating', 'Equal minimum slopes repeat');
ok(M.equilibrium(changed({ B: 0.7, D: 0.7 })).behavior === 'Repeating', 'Equal slopes of 0.7 repeat');

// Repeating preset with the default $2,000 policy (prompt 2 says speculation narrows the cycle to $40-$60).
// Year 1: Q = 2*70 = 140, p0 = (200-140)/2 = 30 < 40, buy 2*(40-30) = 20 at $40, cash 2000-800 = 1200.
// Year 2: Q = 80, p0 = 60 = sell threshold, so hold. Year 3: Q = 120, p0 = 40 = buy threshold, hold. Repeats.
const repeat = run(M.preset('repeat'), 8);
close(repeat.speculation.history[1].trade, 20, 'Repeating first purchase');
close(repeat.speculation.history[1].cash, 1200, 'Repeating cash after purchase');
for (const row of repeat.speculation.history.slice(1)) {
  const high = row.year % 2 === 0;
  close(row.price, high ? 60 : 40, 'Speculative cycle narrowed to $40-$60, year ' + row.year);
  close(row.production, high ? 80 : (row.year === 1 ? 140 : 120), 'Speculative production, year ' + row.year);
  close(row.inventory, 20, 'Inventory held, year ' + row.year);
  close(row.cash, 1200, 'Cash held, year ' + row.year);
  close(row.wealth, high ? 2400 : 2000, 'Marked-to-market wealth, year ' + row.year);
  if (row.year > 1) close(row.trade, 0, 'No trade at exact thresholds, year ' + row.year);
}

// Diverging $2,000 example: buy 30 at $40, then Q = 3*40 = 120 and p0 = 40 every year.
// Wealth stays at 800 + 30*40 = 2000: a flat price, not a realized profit.
const diverge = run(M.preset('diverge'));
for (const row of diverge.speculation.history.slice(1)) {
  close(row.production, row.year === 1 ? 150 : 120, 'Stabilized production, year ' + row.year);
  close(row.inventory, 30, 'Stabilized inventory, year ' + row.year);
  close(row.wealth, 2000, 'Stabilized wealth, year ' + row.year);
}

// Matched-year comparison on the repeating preset through year 4:
// baseline 30,70,30,70 gives RMS 20; speculation 40,60,40,60 gives RMS 10; reduction 50%.
const cmp = A.compare(run(M.preset('repeat'), 4));
ok(cmp.years === 4, 'Four matched production years');
close(cmp.baselineRms, 20, 'Baseline RMS distance from P*');
close(cmp.speculationRms, 10, 'Speculative RMS distance from P*');
close(cmp.reduction, 50, 'Percentage reduction');

// Unknown identifiers are refused rather than silently loading defaults.
ok(throwsRange(() => M.preset('unknown')), 'Unknown preset rejected');
ok(throwsRange(() => M.scenario('unknown')), 'Unknown scenario rejected');
const unknown = M.checkPrompt('unknown', repeat, 'repeats');
ok(unknown.done === false && /Choose an experiment/.test(unknown.message), 'Unknown prompt asks for an experiment');

// Prompt messages: too few years, then the correct answer reveals the explanation.
const early = M.checkPrompt('repeat', run(M.scenario('repeat'), 3), 'repeats');
ok(!early.done && /year 4/.test(early.message), 'Prompt names the required year');
const done = M.checkPrompt('repeat', run(M.scenario('repeat'), 4), 'repeats');
ok(done.done && done.message.includes(M.PROMPTS.repeat.explanation), 'Correct prompt shows its explanation');

console.log(checks + ' behavior checks, 0 failures');
