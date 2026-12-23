// Design-demo estimates only. No live map, service price, or booking data.
export const TASKS = [
  { id: 'laundry', name: '밀린 빨래', english: 'LAUNDRY', icon: 'wash', color: 'mint', subtitle: '뽀송한 옷으로 시작하는 하루', self: { time: 70, cost: 6000 }, service: { time: 5, cost: 12000 }, selfLabel: '빨래방 가기', serviceLabel: '수거 맡기기' },
  { id: 'shopping', name: '장보기', english: 'GROCERIES', icon: 'bag', color: 'sand', subtitle: '냉장고도, 생필품도 든든하게', self: { time: 30, cost: 10000 }, service: { time: 5, cost: 14000 }, selfLabel: '직접 사오기', serviceLabel: '배송 알아보기' },
  { id: 'waste', name: '쓰레기 비우기', english: 'A FRESH SPACE', icon: 'recycle', color: 'yellow', subtitle: '비워내면 마음까지 산뜻해져요', self: { time: 10, cost: 1000 }, service: { time: 5, cost: 5000 }, selfLabel: '직접 버리기', serviceLabel: '수거 맡기기' },
];

export const won = (amount) => new Intl.NumberFormat('ko-KR').format(amount);

export function createPlan({ selected, methods = {}, priority, budget, minutes, shoppingMinutes = 30, canLeave = true }) {
  if (!Array.isArray(selected) || !selected.length) throw new Error('할 일을 한 개 이상 골라주세요.');
  if (selected.some((id) => !TASKS.some((task) => task.id === id))) throw new Error('선택한 할 일을 다시 확인해 주세요.');
  if (!Number.isFinite(budget) || budget < 0 || budget > 500000) throw new Error('예산은 0원부터 500,000원까지 입력할 수 있어요.');
  if (!Number.isFinite(minutes) || minutes < 30 || minutes > 180) throw new Error('사용할 시간을 다시 선택해 주세요.');
  if (!Number.isFinite(shoppingMinutes) || shoppingMinutes < 10 || shoppingMinutes > 120) throw new Error('장보기 왕복 시간은 10분부터 120분까지 입력해 주세요.');
  const tasks = TASKS.filter((task) => selected.includes(task.id)).map((task) => {
    const method = methods[task.id] === 'service' ? 'service' : 'self';
    return { ...task, method, ...task[method], ...(task.id === 'shopping' && method === 'self' ? { time: shoppingMinutes } : {}) };
  });
  const localLaundry = tasks.some((task) => task.id === 'laundry' && task.method === 'self');
  const localShopping = tasks.some((task) => task.id === 'shopping' && task.method === 'self');
  const totalCost = tasks.reduce((sum, task) => sum + task.cost, 0);
  const steps = [];
  const baselineSteps = [];
  let cursor = 0;
  const makeStep = (id, title, description, duration, start, icon, extra = {}) => ({ id, title, description, duration, start, end: start + duration, icon, service: false, done: false, ...extra });
  const add = (id, title, description, duration, icon, extra = {}) => {
    const step = makeStep(id, title, description, duration, cursor, icon, extra);
    steps.push(step);
    cursor = step.end;
    return step;
  };
  for (const task of tasks.filter((task) => task.method === 'service')) {
    const labels = {
      laundry: ['세탁 수거 서비스 확인', '수거 가능 지역과 반환 일정을 확인해요. 옷이 준비되는 시간은 별도예요.'],
      shopping: ['장보기 배송 확인', '장바구니와 배송 가능 시간을 확인해요. 배송 완료 시간은 별도예요.'],
      waste: ['쓰레기 수거 서비스 확인', '수거 가능한 품목과 신청 일정을 확인해요. 수거 완료 시간은 별도예요.'],
    };
    const step = add(task.id, ...labels[task.id], task.time, task.icon, { service: true });
    baselineSteps.push({ ...step });
  }
  let overlap = 0;
  let overlapReason = '';
  if (localLaundry) {
    const start = cursor;
    const phases = [
      ['laundry-start', '빨래방에서 세탁 준비', '이동·세탁 준비를 포함한 예시 시간이에요.', 10, 'wash', {}],
      ['laundry-wait', '세탁기가 돌아가는 시간', '40분 뒤 세탁물을 회수하고 건조를 시작해요.', 40, 'clock', { waiting: true }],
      ['laundry-end', '건조하고 빨래 찾기', '건조가 끝나면 세탁물을 챙겨요.', 20, 'wash', { waiting: true }],
    ];
    for (const phase of phases) {
      const step = add(...phase);
      baselineSteps.push({ ...step });
    }
    // Shopping includes its complete round trip. It must fit inside one
    // unattended phase; the wash-to-dry handoff at minute 50 stays fixed.
    const availableWindows = canLeave ? [{ start: start + 10, length: 40 }, { start: start + 50, length: 20 }] : [];
    const window = localShopping && availableWindows.find((candidate) => shoppingMinutes <= candidate.length);
    if (window) {
      overlap = shoppingMinutes;
      steps.push(makeStep('shopping', '세탁 대기 중 장보기', '빨래방을 출발해 장을 보고 회수 시각 전에 돌아와요.', shoppingMinutes, window.start, 'bag', { parallel: true }));
      overlapReason = `세탁 대기 ${window.length}분 안에 장보기 왕복 ${shoppingMinutes}분을 넣었어요.`;
    } else if (localShopping) {
      overlapReason = canLeave ? `장보기 왕복 ${shoppingMinutes}분이 대기 구간보다 길어, 회수 시각을 지키도록 따로 배치했어요.` : '대기 중 자리를 비울 수 없어, 장보기를 세탁 이후로 배치했어요.';
    }
  }
  if (localShopping) {
    baselineSteps.push(makeStep('shopping', '장보기', '이동·구매·빨래방까지 돌아오는 시간을 포함해요.', shoppingMinutes, baselineSteps.at(-1)?.end || 0, 'bag'));
    if (!overlap) add('shopping', '마트에서 장보기', '이동과 구매를 마친 뒤 돌아와요.', shoppingMinutes, 'bag');
  }
  if (tasks.some((task) => task.id === 'waste' && task.method === 'self')) {
    add('waste', '집에 돌아와 쓰레기 비우기', '귀가 후 정리·배출해요. 거주지 배출 기준을 확인해 주세요.', 10, 'recycle');
    baselineSteps.push(makeStep('waste', '쓰레기 비우기', '귀가 후 정리·배출해요.', 10, baselineSteps.at(-1)?.end || 0, 'recycle'));
  }
  const totalTime = cursor;
  const baselineTime = baselineSteps.at(-1)?.end || 0;
  const activeTime = tasks.reduce((sum, task) => sum + (task.id === 'laundry' && task.method === 'self' ? 10 : task.time), 0);
  const waitingTime = localLaundry ? 60 - overlap : 0;
  const savedTime = baselineTime - totalTime;
  const savedPercent = baselineTime ? savedTime / baselineTime * 100 : 0;
  steps.sort((a, b) => a.start - b.start || Number(a.parallel || false) - Number(b.parallel || false));
  return { tasks, priority, budget, minutes, shoppingMinutes, canLeave, totalTime, baselineTime, totalCost, activeTime, waitingTime, savedTime, savedPercent, fitsBudget: totalCost <= budget, fitsTime: totalTime <= minutes, overlap, overlapReason, steps, baselineSteps, createdAt: new Date().toISOString() };
}

export function recommendMethods(options) {
  const candidates = [];
  for (let mask = 0; mask < 2 ** options.selected.length; mask++) {
    const methods = Object.fromEntries(options.selected.map((id, index) => [id, (mask & (1 << index)) ? 'service' : 'self']));
    const plan = createPlan({ ...options, methods });
    candidates.push({ methods, plan });
  }
  const feasible = candidates.filter(({ plan }) => plan.fitsBudget && plan.fitsTime);
  if (!feasible.length) return null;
  feasible.sort((a, b) => options.priority === 'cost'
    ? a.plan.totalCost - b.plan.totalCost || a.plan.totalTime - b.plan.totalTime
    : a.plan.totalTime - b.plan.totalTime || a.plan.totalCost - b.plan.totalCost);
  return feasible[0].methods;
}
