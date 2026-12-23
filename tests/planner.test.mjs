import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TASKS, createPlan, recommendMethods } from '../planner.js';

const base = { selected: ['laundry', 'shopping'], methods: { laundry: 'self', shopping: 'self' }, priority: 'time', budget: 20000, minutes: 90 };

test('laundry and shopping share waiting time without overlapping the user’s tasks', () => {
  const plan = createPlan(base);
  assert.equal(plan.totalTime, 70);
  assert.equal(plan.totalCost, 16000);
  assert.equal(plan.overlap, 30);
  assert.equal(plan.baselineTime, 100);
  assert.equal(plan.savedTime, 30);
  assert.equal(plan.steps[0].start, 0);
  const shopping = plan.steps.find((step) => step.id === 'shopping');
  const wash = plan.steps.find((step) => step.id === 'laundry-wait');
  assert.ok(shopping.start >= wash.start && shopping.end <= wash.end);
  assert.equal(Math.max(...plan.steps.map((step) => step.end)), plan.totalTime);
});

test('all task/method combinations account for every step and flag budget/time overruns', () => {
  for (let taskMask = 1; taskMask < 8; taskMask++) {
    const selected = TASKS.filter((_, i) => taskMask & (1 << i)).map((task) => task.id);
    for (let methodMask = 0; methodMask < 2 ** selected.length; methodMask++) {
      const methods = Object.fromEntries(selected.map((id, i) => [id, methodMask & (1 << i) ? 'service' : 'self']));
      const plan = createPlan({ ...base, selected, methods, budget: 5000, minutes: 30 });
      assert.equal(Math.max(...plan.steps.map((step) => step.end)), plan.totalTime);
      assert.equal(plan.activeTime + plan.waitingTime, plan.totalTime);
      assert.equal(plan.baselineTime - plan.totalTime, plan.savedTime);
      assert.equal(plan.fitsBudget, plan.totalCost <= 5000);
      assert.equal(plan.fitsTime, plan.totalTime <= 30);
      assert.equal(plan.tasks.length, selected.length);
    }
  }
});

test('the demo uses the same tasks for 110-minute sequential and 80-minute parallel plans', () => {
  const plan = createPlan({ ...base, selected: ['laundry', 'shopping', 'waste'], methods: { laundry: 'self', shopping: 'self', waste: 'self' } });
  assert.equal(plan.baselineTime, 110);
  assert.equal(plan.totalTime, 80);
  assert.equal(plan.savedTime, 30);
  assert.equal(plan.savedPercent.toFixed(1), '27.3');
  assert.equal(plan.steps.find((step) => step.id === 'waste').start, 70);
});

test('a 15-minute shopping delay or a facility restriction prevents an impossible overlap', () => {
  const delayed = createPlan({ ...base, shoppingMinutes: 45 });
  assert.equal(delayed.overlap, 0);
  assert.equal(delayed.totalTime, 115);
  assert.equal(delayed.steps.find((step) => step.id === 'shopping').start, 70);
  const restricted = createPlan({ ...base, canLeave: false });
  assert.equal(restricted.overlap, 0);
  assert.equal(restricted.totalTime, 100);
});

test('recommendations honor constraints and prefer time or cost when both are feasible', () => {
  const options = { ...base, budget: 30000 };
  const fast = recommendMethods(options);
  const cheap = recommendMethods({ ...options, priority: 'cost' });
  assert.deepEqual(fast, { laundry: 'service', shopping: 'service' });
  assert.deepEqual(cheap, { laundry: 'self', shopping: 'self' });
  assert.equal(recommendMethods({ ...options, budget: 0 }), null);
  assert.deepEqual(recommendMethods({ ...options, budget: 16000 }), { laundry: 'self', shopping: 'self' });
});

test('invalid input does not produce a misleading plan', () => {
  assert.throws(() => createPlan({ ...base, selected: [] }), /한 개 이상/);
  assert.throws(() => createPlan({ ...base, selected: ['unknown'] }), /다시 확인/);
  assert.throws(() => createPlan({ ...base, budget: Number.NaN }), /예산/);
  assert.throws(() => createPlan({ ...base, minutes: 0 }), /시간/);
});
