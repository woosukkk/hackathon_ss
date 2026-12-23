import { TASKS, createPlan, recommendMethods, won } from './planner.js';

const $ = (selector) => document.querySelector(selector);
const escapeHTML = (value) => String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
const icon = (name, extra = '') => `<svg class="icon ${extra}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const STORAGE_KEY = 'momi.demo.v1';
let toastTimer;
let previewPlan;
let planAfterAddress = false;
let storageWorks = true;

function freshState() {
  return { address: '', transport: 'walk', selected: ['laundry', 'shopping'], methods: { laundry: 'self', shopping: 'self', waste: 'self' }, priority: 'time', budget: 20000, minutes: 90, shoppingMinutes: 30, canLeave: true, activePlan: null, history: [] };
}

function validSavedPlan(plan) {
  return plan && typeof plan.id === 'string' && Array.isArray(plan.tasks) && plan.tasks.every((task) => TASKS.some((item) => item.id === task.id))
    && Array.isArray(plan.steps) && plan.steps.length > 0 && plan.steps.every((step) => typeof step.id === 'string' && typeof step.title === 'string' && typeof step.done === 'boolean')
    && Number.isFinite(plan.totalTime) && Number.isFinite(plan.totalCost) && Number.isFinite(plan.baselineTime) && Array.isArray(plan.baselineSteps) && typeof plan.createdAt === 'string' && Number.isFinite(Date.parse(plan.createdAt));
}

function loadState() {
  const defaults = freshState();
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!stored || typeof stored !== 'object') return defaults;
    return {
      ...defaults,
      address: typeof stored.address === 'string' ? stored.address.slice(0, 100) : '',
      transport: ['walk', 'bike', 'transit'].includes(stored.transport) ? stored.transport : 'walk',
      selected: Array.isArray(stored.selected) ? [...new Set(stored.selected.filter((id) => TASKS.some((task) => task.id === id)))] : defaults.selected,
      methods: Object.fromEntries(TASKS.map((task) => [task.id, stored.methods?.[task.id] === 'service' ? 'service' : 'self'])),
      priority: stored.priority === 'cost' ? 'cost' : 'time',
      budget: Number.isFinite(stored.budget) && stored.budget >= 0 && stored.budget <= 500000 ? stored.budget : 20000,
      minutes: Number.isFinite(stored.minutes) && stored.minutes >= 30 && stored.minutes <= 180 ? stored.minutes : 90,
      shoppingMinutes: Number.isFinite(stored.shoppingMinutes) && stored.shoppingMinutes >= 10 && stored.shoppingMinutes <= 120 ? stored.shoppingMinutes : 30,
      canLeave: stored.canLeave !== false,
      activePlan: validSavedPlan(stored.activePlan) ? stored.activePlan : null,
      history: Array.isArray(stored.history) ? stored.history.filter(validSavedPlan).slice(0, 20) : [],
    };
  } catch { storageWorks = false; return defaults; }
}

const state = loadState();

function toast(message) {
  clearTimeout(toastTimer);
  $('#toast').textContent = message;
  $('#toast').classList.add('visible');
  toastTimer = setTimeout(() => $('#toast').classList.remove('visible'), 3500);
}

function persist() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); return true; }
  catch {
    if (storageWorks) toast('브라우저 저장 공간을 사용할 수 없어 이번 화면에서만 유지돼요.');
    storageWorks = false;
    return false;
  }
}

function renderHome() {
  $('#chore-stack').innerHTML = TASKS.map((task, index) => {
    const selected = state.selected.includes(task.id);
    const method = state.methods[task.id];
    const estimate = task.id === 'shopping' && method === 'self' ? { ...task.self, time: state.shoppingMinutes } : task[method];
    return `<article class="chore-card ${task.color} ${selected ? 'is-selected' : ''}">
      <div class="chore-top"><button class="chore-toggle" data-toggle="${task.id}" aria-pressed="${selected}" aria-label="${task.name} ${selected ? '선택 해제' : '선택'}">
        <span class="chore-icon-row"><span class="chore-icon-wrap">${icon(task.icon)}</span><span class="chore-index">0${index + 1} / ${task.english}</span></span>
        <span class="chore-title-row"><h3>${task.name}</h3><span class="task-time">${method === 'service' ? '신청 준비' : '예상'}<strong>${estimate.time}</strong><span>분</span></span></span>
        <span class="chore-subtitle">${task.subtitle}</span>
      </button><button class="check-circle" data-toggle="${task.id}" aria-pressed="${selected}" aria-label="${task.name} ${selected ? '선택 해제' : '선택'}">${icon('check')}</button></div>
      <div class="method-row"><div class="method-options" role="group" aria-label="${task.name} 처리 방법"><button class="method-button ${method === 'self' ? 'selected' : ''}" data-method="self" data-task="${task.id}" aria-pressed="${method === 'self'}">${task.selfLabel}</button><button class="method-button ${method === 'service' ? 'selected' : ''}" data-method="service" data-task="${task.id}" aria-pressed="${method === 'service'}">${task.serviceLabel}</button></div><span class="chore-hint">${method === 'service' ? '일정 확인이 필요해요' : '내 페이스대로, 가볍게'}</span></div>
    </article>`;
  }).join('');
  $('#selection-count').textContent = `${String(state.selected.length).padStart(2, '0')} / 03`;
  $('#cta-count').textContent = `할 일 ${state.selected.length}개`;
  $('#plan-button').disabled = !state.selected.length;
  for (const button of document.querySelectorAll('[data-priority]')) {
    const active = button.dataset.priority === state.priority;
    button.classList.toggle('selected', active);
    button.setAttribute('aria-pressed', String(active));
  }
  $('#time-range').value = state.minutes;
  $('#time-range').style.setProperty('--range-fill', `${(state.minutes - 30) / 150 * 100}%`);
  $('#time-output').innerHTML = `${state.minutes}<span>분</span>`;
  $('#budget').value = state.budget;
  $('#address-label').textContent = state.address || '우리 집 설정하기';
}

function planInput() {
  return { selected: state.selected, methods: state.methods, priority: state.priority, budget: state.budget, minutes: state.minutes, shoppingMinutes: state.shoppingMinutes, canLeave: state.canLeave };
}

function openSettings() {
  $('#home-address').value = state.address;
  document.querySelector(`input[name="transport"][value="${state.transport}"]`).checked = true;
  $('#settings-dialog').showModal();
}

function planStats(plan) {
  return `<div class="preview-stats"><div class="stat-box"><span>${plan.tasks.some((task) => task.method === 'service') ? '직접 처리·신청 준비까지' : '예상 완료까지'}</span><strong>${plan.totalTime}<small>분</small></strong></div><div class="stat-box"><span>예시 비용 · 실요금과 다를 수 있어요</span><strong>${won(plan.totalCost)}<small>원</small></strong></div></div>`;
}

function comparison(plan) {
  const makeTrack = (steps) => `<div class="schedule-track">${steps.map((step) => `<span class="schedule-segment ${step.waiting ? 'is-waiting' : ''} ${step.icon === 'bag' ? 'is-shopping' : step.icon === 'recycle' ? 'is-waste' : ''} ${step.parallel ? 'is-parallel' : ''}" style="left:${step.start / plan.baselineTime * 100}%;width:${step.duration / plan.baselineTime * 100}%" title="${escapeHTML(step.title)} · ${step.start}–${step.end}분"><span>${step.parallel ? '장보기' : step.waiting ? '대기' : step.icon === 'bag' ? '장보기' : step.icon === 'recycle' ? '배출' : '준비'}</span></span>`).join('')}</div>`;
  return `<section class="comparison-card" aria-label="순차 처리와 대기 시간 활용 일정 비교"><div class="comparison-heading"><span>${icon('spark', 'small')} 기다리는 시간을 내 시간으로</span><strong>${plan.savedTime ? `${plan.savedTime}분의 여유를 찾았어요.` : '회수 시각에 맞춰 차근차근.'}</strong></div><div class="comparison-row"><span>따로 하면</span><strong>${plan.baselineTime}분</strong></div>${makeTrack(plan.baselineSteps)}<div class="comparison-row"><span>모아서 하면</span><strong>${plan.totalTime}분 ${plan.savedTime ? `<small>−${plan.savedPercent.toFixed(1)}%</small>` : ''}</strong></div>${makeTrack(plan.steps)}<p>${escapeHTML(plan.overlapReason || '현재 선택한 작업은 겹치지 않게 순서대로 배치했어요.')}<br>같은 작업·비용을 기준으로 비교한 예시예요.</p></section>`;
}

function warnings(plan) {
  const messages = [];
  if (!plan.fitsBudget) messages.push(`예산보다 ${won(plan.totalCost - plan.budget)}원 높아요.`);
  if (!plan.fitsTime) messages.push(`사용할 시간보다 ${plan.totalTime - plan.minutes}분 더 필요해요.`);
  if (messages.length) return `<p class="plan-warning">${messages.join(' ')}<br>처리 방법을 바꾸거나 예산·시간을 조절해보세요.</p>`;
  return `<p class="plan-good">${icon('check', 'small')} 예시 계산에서 설정한 시간과 예산 안에 들어와요.</p>`;
}

function stepLinks(step, address) {
  if (step.service) {
    if (step.id === 'waste') return `<a class="service-link" href="https://www.covering.app/" target="_blank" rel="noopener noreferrer">커버링 확인 ${icon('up-right')}</a> <a class="service-link" href="https://www.sugeo.onl/" target="_blank" rel="noopener noreferrer">오늘수거 확인 ${icon('up-right')}</a>`;
    if (step.id === 'laundry') return `<a class="service-link" href="https://search.naver.com/search.naver?query=${encodeURIComponent(`${address} 수거 세탁`)}" target="_blank" rel="noopener noreferrer">수거 세탁 찾아보기 ${icon('up-right')}</a>`;
    return `<a class="service-link" href="https://search.naver.com/search.naver?query=${encodeURIComponent(`${address} 장보기 배송`)}" target="_blank" rel="noopener noreferrer">배송 서비스 찾아보기 ${icon('up-right')}</a>`;
  }
  if (step.id === 'waste') return '';
  const query = step.id === 'shopping' ? `${address} 마트` : step.id === 'laundry-end' ? address : `${address} 코인빨래방`;
  return `<a class="service-link" href="https://map.naver.com/p/search/${encodeURIComponent(query)}" target="_blank" rel="noopener noreferrer">${step.id === 'laundry-end' ? '집 위치 확인' : '주변 장소 찾기'} ${icon('up-right')}</a>`;
}

function timeline(plan, interactive = false) {
  return `<ol class="timeline">${plan.steps.map((step) => `<li class="${step.done ? 'done' : ''} ${step.parallel ? 'parallel-step' : ''}"><span class="step-icon">${icon(step.icon)}</span><div class="step-copy"><h3>${escapeHTML(step.title)}${step.parallel ? '<span class="parallel-badge">대기 중 함께</span>' : ''}</h3><p>${escapeHTML(step.description)}</p><span class="step-time">시작 후 ${step.start}–${step.end}분 · ${step.duration}분</span>${interactive ? stepLinks(step, plan.address) : ''}</div>${interactive ? `<button class="step-complete" data-step="${escapeHTML(step.id)}" aria-pressed="${step.done}" aria-label="${escapeHTML(step.title)} ${step.done ? '완료 취소' : '완료로 표시'}">${icon('check')}</button>` : ''}</li>`).join('')}</ol>`;
}

function showPreview() {
  if (!state.selected.length) return toast('할 일을 한 개 이상 골라주세요.');
  if (!state.address) { planAfterAddress = true; openSettings(); return; }
  if (!$('#budget').checkValidity()) { $('#budget').reportValidity(); return; }
  state.budget = Number($('#budget').value);
  try { previewPlan = { ...createPlan(planInput()), address: state.address, transport: state.transport }; }
  catch (error) { toast(error.message); return; }
  persist();
  const allServices = previewPlan.tasks.every((task) => task.method === 'service');
  $('#preview-content').innerHTML = `<div class="dialog-heading"><span class="eyebrow">YOUR LITTLE PLAN</span><button type="button" class="icon-button" data-close="preview-dialog" aria-label="닫기">${icon('close')}</button></div>
    <h2 id="preview-title">${allServices ? '맡길 일부터, 가볍게.' : '오늘의 동선, 준비됐어요.'}</h2>
    <p class="dialog-description">${escapeHTML(state.address)}에서 시작하는 ${state.priority === 'time' ? '시간' : '비용'} 우선 계획이에요.</p>
    <span class="demo-label">${icon('spark', 'small')} 미리보기 · 예시 장소·시간·비용</span>
    ${comparison(previewPlan)}${planStats(previewPlan)}${warnings(previewPlan)}
    ${timeline(previewPlan)}
    ${previewPlan.tasks.some((task) => task.id === 'shopping' && task.method === 'self') ? `<details class="timing-details"><summary>장보기가 더 오래 걸린다면?</summary><label for="shopping-duration">장보기 왕복·구매 시간 <span><input id="shopping-duration" type="number" min="10" max="120" step="5" value="${state.shoppingMinutes}"> 분</span></label><label class="leave-label"><input id="can-leave" type="checkbox" ${state.canLeave ? 'checked' : ''}> 세탁 대기 중 외출 가능한 시설이에요</label><button class="secondary-button" data-action="recalculate">조건 바꾸고 다시 계산하기</button><p>세탁물 회수 시각을 넘기면 장보기를 따로 배치해요.</p></details>` : ''}
    <p class="preview-caption">실제 지도·요금·예약 정보는 아직 연결되지 않았어요. 이동수단별 시간 차이는 반영되지 않아요.${previewPlan.tasks.some((task) => task.method === 'service') ? ' 서비스 항목은 신청 준비 시간이며, 실제 수거·배송 완료까지의 시간은 별도예요.' : ''}</p>
    ${state.activePlan ? '<p class="preview-caption">저장하면 현재 진행 중인 계획을 새 계획으로 바꿔요.</p>' : ''}
    <div class="preview-buttons"><button class="secondary-button" data-close="preview-dialog">다시 고르기</button><button class="primary-button" data-action="save-plan"><span>${previewPlan.fitsBudget && previewPlan.fitsTime ? '이 계획으로 시작하기' : '조건을 확인하고 저장하기'}</span>${icon('arrow')}</button></div>`;
  $('#preview-dialog').showModal();
}

function renderPlan() {
  const plan = state.activePlan;
  if (!plan) {
    $('#plan-view').innerHTML = `<div class="page-heading"><div><p class="eyebrow">MY LITTLE PLAN</p><h1 id="plan-title">나의 오늘 계획.</h1></div></div><div class="empty-state">${icon('route')}<h2>가볍게, 하나부터 시작해요.</h2><p>오늘 할 일을 고르면<br>나에게 맞는 계획을 만들어둘게요.</p><button class="primary-button" data-nav="home"><span>오늘 할 일 고르기</span>${icon('arrow')}</button></div>`;
    return;
  }
  const done = plan.steps.filter((step) => step.done).length;
  $('#plan-view').innerHTML = `<div class="page-heading"><div><p class="eyebrow">MY LITTLE PLAN</p><h1 id="plan-title">하나씩, 가볍게.</h1><p>${escapeHTML(plan.address)}에서 시작하는 오늘의 체크리스트</p></div><button class="secondary-button" data-nav="home">새 계획 만들기</button></div>
    <div class="saved-plan-layout"><div class="plan-sheet"><div class="plan-meta"><strong>${plan.tasks.map((task) => escapeHTML(task.name)).join(' · ')}</strong><span class="demo-label">계획 미리보기</span></div>${timeline(plan, true)}</div>
    <aside class="plan-side-summary"><p class="eyebrow">A LIGHTER DAY</p><h2>할 일은 하나씩,<br>여유는 조금씩.</h2>${comparison(plan)}${planStats(plan)}<div class="progress-label"><span>오늘의 진행 상황</span><span>${done} / ${plan.steps.length}</span></div><div class="progress-bar"><span style="width:${done / plan.steps.length * 100}%"></span></div><p class="preview-caption">서비스 링크를 열면 해당 사이트에서 이용 조건을 확인해 주세요. 예약·주문은 자동으로 진행되지 않아요.</p><p class="preview-caption">시간·비용은 예시이며, 이동수단과 실제 장소에 따라 달라요. 서비스 선택 시 수거·배송 완료 시간은 별도예요.</p><button class="primary-button" data-action="finish-plan" ${done !== plan.steps.length ? 'disabled' : ''}><span>오늘의 계획 마치기</span>${icon('check')}</button></aside></div>`;
}

function renderHistory() {
  $('#history-view').innerHTML = `<div class="page-heading"><div><p class="eyebrow">LITTLE THINGS, WELL DONE</p><h1 id="history-title">차곡차곡, 나의 기록.</h1><p>작은 집안일을 끝낸 날들을 모았어요.</p></div></div>${state.history.length ? `<div class="history-list">${state.history.map((plan) => `<article class="history-card"><div><h2>${plan.tasks.map((task) => escapeHTML(task.name)).join(' · ')}</h2><p>${new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric' }).format(new Date(plan.createdAt))} · ${escapeHTML(plan.address)}</p><p>예시 계획 ${plan.totalTime}분 · ${won(plan.totalCost)}원</p></div><span class="history-badge">${icon('check', 'small')} 모두 완료</span></article>`).join('')}</div>` : `<div class="empty-state">${icon('calendar')}<h2>나의 여유가 쌓일 곳.</h2><p>계획을 마치면 이곳에 기록돼요.<br>오늘의 작은 일부터 시작해볼까요?</p><button class="primary-button" data-nav="home"><span>오늘 할 일 고르기</span>${icon('arrow')}</button></div>`}`;
}

function renderRoute() {
  const current = ['plan', 'history'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'home';
  if (current === 'plan') renderPlan();
  if (current === 'history') renderHistory();
  for (const name of ['home', 'plan', 'history']) $(`#${name}-view`).hidden = name !== current;
  for (const button of document.querySelectorAll('.rail [data-nav]')) {
    button.classList.toggle('active', button.dataset.nav === current);
    if (button.dataset.nav === current) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  document.title = `${current === 'home' ? '내 하루를 가볍게' : current === 'plan' ? '나의 오늘 계획' : '차곡차곡, 나의 기록'} — momi`;
}

function navigate(view) {
  location.hash = view;
  renderRoute();
  window.scrollTo({ top: 0, behavior: 'instant' });
  $('#main').focus({ preventScroll: true });
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button || button.disabled) return;
  if (button.dataset.nav) return navigate(button.dataset.nav);
  if (button.dataset.close) return $(`#${button.dataset.close}`).close();
  if (button.dataset.toggle) {
    const id = button.dataset.toggle;
    state.selected = state.selected.includes(id) ? state.selected.filter((value) => value !== id) : [...state.selected, id];
    persist(); renderHome();
    document.querySelector(`[data-toggle="${id}"]`)?.focus({ preventScroll: true });
    return;
  }
  if (button.dataset.method) {
    const id = button.dataset.task;
    state.methods[id] = button.dataset.method;
    if (!state.selected.includes(id)) state.selected.push(id);
    persist(); renderHome();
    document.querySelector(`[data-task="${id}"][data-method="${state.methods[id]}"]`)?.focus({ preventScroll: true });
    return;
  }
  if (button.dataset.priority) {
    state.priority = button.dataset.priority;
    try {
      if (state.selected.length) {
        const recommended = recommendMethods(planInput());
        if (recommended) {
          Object.assign(state.methods, recommended);
          toast(`${state.priority === 'time' ? '시간' : '비용'}을 아끼는 처리 방법을 골랐어요. 카드에서 바꿀 수도 있어요.`);
        } else toast('현재 조건에 맞는 조합이 없어요. 시간이나 예산을 늘려보세요.');
      }
    } catch (error) { toast(error.message); }
    persist(); renderHome(); return;
  }
  if (button.dataset.step && state.activePlan) {
    const step = state.activePlan.steps.find((item) => item.id === button.dataset.step);
    if (!step) return;
    step.done = !step.done;
    persist(); renderPlan();
    document.querySelector(`[data-step="${step.id}"]`)?.focus({ preventScroll: true });
    return;
  }
  switch (button.dataset.action) {
    case 'recalculate': {
      const input = $('#shopping-duration');
      if (!input || !input.checkValidity()) { input?.reportValidity(); return; }
      state.shoppingMinutes = Number(input.value);
      state.canLeave = $('#can-leave').checked;
      persist(); renderHome(); showPreview();
      $('#preview-dialog').scrollTop = 0;
      break;
    }
    case 'address': case 'settings': planAfterAddress = false; openSettings(); break;
    case 'save-plan':
      if (!previewPlan) return;
      state.activePlan = { ...previewPlan, id: crypto.randomUUID() };
      persist(); $('#preview-dialog').close(); navigate('plan'); toast('오늘의 계획을 저장했어요. 완료한 일은 체크해 주세요.'); break;
    case 'finish-plan':
      if (!state.activePlan || !state.activePlan.steps.every((step) => step.done)) return;
      state.history.unshift({ ...state.activePlan, finishedAt: new Date().toISOString() });
      state.history = state.history.slice(0, 20);
      state.activePlan = null;
      persist(); navigate('history'); toast('오늘도 수고했어요. 이제 나를 위한 시간을 보내요.'); break;
  }
});

$('#settings-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const address = $('#home-address').value.trim();
  if (!address) { $('#home-address').setCustomValidity('동네 이름이나 주소를 입력해 주세요.'); $('#home-address').reportValidity(); return; }
  $('#home-address').setCustomValidity('');
  state.address = address;
  state.transport = new FormData(event.currentTarget).get('transport');
  persist(); renderHome(); $('#settings-dialog').close();
  if (planAfterAddress) { planAfterAddress = false; showPreview(); }
  else toast('우리 집 설정을 기억해둘게요.');
});
$('#home-address').addEventListener('input', () => $('#home-address').setCustomValidity(''));
$('#plan-button').addEventListener('click', showPreview);
$('#time-range').addEventListener('input', (event) => {
  state.minutes = Number(event.target.value);
  $('#time-output').innerHTML = `${state.minutes}<span>분</span>`;
  event.target.style.setProperty('--range-fill', `${(state.minutes - 30) / 150 * 100}%`);
  persist();
});
$('#budget').addEventListener('input', (event) => {
  if (event.target.value !== '' && event.target.checkValidity()) { state.budget = Number(event.target.value); persist(); }
});
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
}
window.addEventListener('hashchange', () => { renderRoute(); window.scrollTo({ top: 0, behavior: 'instant' }); });
$('#today-label').textContent = `${new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' }).format(new Date())}의 살림`;
renderHome(); renderRoute();
if (!storageWorks) toast('저장된 설정을 읽지 못했어요. 이번 화면에서 새로 시작할게요.');
