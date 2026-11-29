/* 자동차 속도계 — by 이성현
 * 순수 JS · 외부 라이브러리 없음 · 오프라인 동작
 */
(() => {
  'use strict';

  const $ = (s) => document.querySelector(s);
  const app = $('#app');

  /* ---------- 7세그먼트 기하 ---------- */
  const W = 62, H = 112, T = 14, GAP = 12;
  const SKEW = Math.tan(8 * Math.PI / 180);   // 기울임(이탤릭) — SVG 안에서 계산해 잘림 없음

  function hexH(x, y, w, t) {
    const h = t / 2;
    return [[x + h, y], [x + w - h, y], [x + w, y + h], [x + w - h, y + t], [x + h, y + t], [x, y + h]];
  }
  function hexV(x, y, t, len) {
    const m = t / 2;
    return [[x + m, y], [x + t, y + m], [x + t, y + len - m], [x + m, y + len], [x, y + len - m], [x, y + m]];
  }

  const SEG = {
    a: hexH(0, 0, W, T),
    b: hexV(W - T, T / 2, T, H / 2 - T / 2),
    c: hexV(W - T, H / 2, T, H / 2 - T / 2),
    d: hexH(0, H - T, W, T),
    e: hexV(0, H / 2, T, H / 2 - T / 2),
    f: hexV(0, T / 2, T, H / 2 - T / 2),
    g: hexH(0, (H - T) / 2, W, T)
  };
  const SEG_PTS = {};
  for (const k in SEG) SEG_PTS[k] = SEG[k].map((p) => p[0] + ',' + p[1]).join(' ');
  const DIGIT_SEGS = {
    '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc',
    '5': 'afgcd', '6': 'afgecd', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg',
    '-': 'g'
  };

  const svg = $('#speedSvg');
  let lastDigitStr = null;

  function buildDigits(str) {
    if (str === lastDigitStr) return;
    lastDigitStr = str;
    const chars = str.split('');
    // 한 자리 숫자도 두 칸 폭에 가운데 놓아, 9→10 에서 크기가 튀지 않게
    const cells = Math.max(2, chars.length);
    const totalW = cells * W + (cells - 1) * GAP + H * SKEW;
    const startX = (cells - chars.length) * (W + GAP) / 2;
    svg.setAttribute('viewBox', `0 0 ${totalW} ${H}`);
    const glow = [], crisp = [];
    chars.forEach((ch, i) => {
      const on = DIGIT_SEGS[ch] || '';
      const x = startX + i * (W + GAP);
      const tf = `matrix(1 0 ${-SKEW.toFixed(4)} 1 ${(H * SKEW).toFixed(2)} 0) translate(${x},0)`;
      let offP = '', onP = '';
      for (const k of 'abcdefg') {
        if (on.indexOf(k) >= 0) onP += `<polygon points="${SEG_PTS[k]}" class="on"/>`;
        else offP += `<polygon points="${SEG_PTS[k]}" class="off"/>`;
      }
      glow.push(`<g transform="${tf}">${onP}</g>`);
      crisp.push(`<g transform="${tf}">${offP}${onP}</g>`);
    });
    svg.innerHTML =
      `<defs>` +
      `<filter id="ledGlow" x="-35%" y="-35%" width="170%" height="170%"><feGaussianBlur stdDeviation="2.1"/></filter>` +
      `<filter id="ledGlowFar" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="5.5"/></filter>` +
      `</defs>` +
      `<g class="glow-far" filter="url(#ledGlowFar)">${glow.join('')}</g>` +
      `<g class="glow-near" filter="url(#ledGlow)">${glow.join('')}</g>` +
      `<g class="crisp">${crisp.join('')}</g>`;
  }

  /* ---------- 상태 ---------- */
  const LIMITS = [80, 100, 110, 120, null];
  const THEMES = ['red', 'mint', 'amber', 'white'];
  const THEME_NAMES = { red: '빨강', mint: '민트', amber: '앰버', white: '화이트' };
  const PREF_KEY = 'speedo.prefs.v1';

  const state = {
    speed: 0,
    dist: 0,          // m
    timeMs: 0,
    max: 0,
    started: false,
    paused: false,
    sim: false,
    simTarget: 75,
    simT: 0,
    limit: 120,
    theme: 'red',
    mirror: false,
    sound: true,
    accuracy: null,
    hasFix: false,
    gpsErr: null,
    over: false,
    speedAt: 0          // 마지막으로 유효한 속도를 받은 시각
  };

  function loadPrefs() {
    try {
      const p = JSON.parse(localStorage.getItem(PREF_KEY) || '{}');
      if (THEMES.indexOf(p.theme) >= 0) state.theme = p.theme;
      if (LIMITS.indexOf(p.limit) >= 0) state.limit = p.limit;
      if (typeof p.sound === 'boolean') state.sound = p.sound;
      if (typeof p.mirror === 'boolean') state.mirror = p.mirror;
    } catch (e) { /* 저장값이 없거나 깨졌으면 기본값 */ }
  }
  function savePrefs() {
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify({
        theme: state.theme, limit: state.limit, sound: state.sound, mirror: state.mirror
      }));
    } catch (e) { /* 저장 불가(사생활 모드 등)해도 동작에는 지장 없음 */ }
  }

  /* ---------- 화면 갱신 ---------- */
  const elDistTop = $('#distTop'), elStDist = $('#stDist'), elStTime = $('#stTime'),
        elStAvg = $('#stAvg'), elStMax = $('#stMax'), elLimit = $('#limitNum'),
        limitBtn = $('#limitBtn');

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function fmtTime(ms) {
    const t = Math.floor(ms / 1000);
    const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
    return h > 0 ? `${h}:${pad2(m)}:${pad2(s)}` : `${m}:${pad2(s)}`;
  }
  const km = (m) => (m / 1000).toFixed(1);

  let uiT = 0;
  function updateUI(dt) {
    const shown = Math.max(0, Math.min(999, Math.round(state.speed)));
    buildDigits(String(shown));

    uiT += dt;
    if (uiT < 0.1) return;         // 글자 갱신은 초당 10회면 충분
    uiT = 0;

    elDistTop.textContent = km(state.dist);
    elStDist.textContent = km(state.dist);
    elStTime.textContent = fmtTime(state.timeMs);
    const avg = state.timeMs > 3000 ? Math.round(state.dist * 3600 / state.timeMs) : 0;
    elStAvg.textContent = Math.min(999, avg);
    elStMax.textContent = Math.round(state.max);
  }

  function renderLimit() {
    if (state.limit == null) {
      elLimit.textContent = 'OFF';
      limitBtn.classList.add('off');
      limitBtn.setAttribute('aria-label', '제한속도 꺼짐');
    } else {
      elLimit.textContent = state.limit;
      limitBtn.classList.remove('off');
      limitBtn.setAttribute('aria-label', `제한속도 ${state.limit}, 눌러서 변경`);
    }
  }

  function renderTheme() {
    app.className = app.className.replace(/theme-\w+/, 'theme-' + state.theme);
    $('#themeBtn').title = '색상 테마: ' + THEME_NAMES[state.theme];
  }
  function renderMirror() { app.classList.toggle('mirror', state.mirror); }
  function renderSound() {
    const b = $('#soundBtn');
    b.classList.toggle('muted', !state.sound);
    b.setAttribute('aria-pressed', String(state.sound));
    b.setAttribute('aria-label', state.sound ? '경고음 끄기' : '경고음 켜기');
  }
  function renderPause() {
    app.classList.toggle('paused', state.paused);
    const b = $('#pauseBtn');
    b.setAttribute('aria-label', state.paused ? '계속' : '일시정지');
  }
  function renderSim() {
    $('#simBtn').setAttribute('aria-pressed', String(state.sim));
  }

  /* ---------- 경고음 ---------- */
  let audioCtx = null, lastBeep = 0;
  function beep() {
    if (!state.sound) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audioCtx = audioCtx || new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const t0 = audioCtx.currentTime;
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(1180, t0);
      o.frequency.setValueAtTime(920, t0 + 0.09);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.08, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.19);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(t0); o.stop(t0 + 0.2);
    } catch (e) { /* 소리 실패는 무시 */ }
  }

  /* ---------- GPS ---------- */
  function haversine(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const toRad = (d) => d * Math.PI / 180;
    const dLat = toRad(lat2 - lat1), dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  }

  const gpsEl = $('#gpsBars');
  const gpsBars = Array.from(gpsEl.children);
  function renderGps() {
    let level = 0;
    if (state.gpsErr) level = 0;
    else if (!state.hasFix) level = 1;
    else {
      const a = state.accuracy;
      level = a <= 8 ? 5 : a <= 15 ? 4 : a <= 30 ? 3 : a <= 50 ? 2 : 1;
    }
    gpsBars.forEach((b, i) => b.classList.toggle('on', i < level));
    gpsEl.classList.toggle('nofix', level === 0);
    gpsEl.title = state.gpsErr ? 'GPS 사용할 수 없음'
      : !state.hasFix ? 'GPS 신호 찾는 중'
      : `GPS 정확도 ±${Math.round(state.accuracy)}m`;
  }

  let lastFix = null;
  let gpsOkAt = 0;

  function showGpsHint(on) {
    const el = document.getElementById('gpsHint');
    if (el) el.hidden = !on;
  }

  function onPos(pos) {
    const c = pos.coords;
    state.accuracy = c.accuracy;
    state.hasFix = true;
    state.gpsErr = null;
    gpsOkAt = performance.now();
    showGpsHint(false);
    renderGps();

    if (state.paused || state.sim) {
      lastFix = { lat: c.latitude, lon: c.longitude, t: pos.timestamp / 1000 };
      return;
    }

    const t = pos.timestamp / 1000;
    let kmh = null;

    if (typeof c.speed === 'number' && c.speed >= 0 && c.accuracy <= 60) {
      kmh = c.speed * 3.6;
    }
    if ((kmh === null || kmh < 1) && lastFix) {
      const dt = t - lastFix.t;
      const d = haversine(lastFix.lat, lastFix.lon, c.latitude, c.longitude);
      if (dt > 0.2 && d > 1.2) {
        const calc = (d / dt) * 3.6;
        if (kmh === null) kmh = calc;
      }
    }
    lastFix = { lat: c.latitude, lon: c.longitude, t };

    if (kmh !== null) {
      if (kmh < 2 || c.accuracy > 50) kmh = 0;      // 정지 노이즈 제거
      if (kmh > 260) return;                         // 순간 튐 무시
      state.speed = kmh;
      state.speedAt = performance.now();
    }
  }

  function onPosErr(err) {
    state.gpsErr = err && err.code;
    state.hasFix = false;
    renderGps();
    setTimeout(() => {
      if (!state.hasFix && state.gpsErr) showGpsHint(true);
    }, 8000);
  }

  function startGps() {
    if (!('geolocation' in navigator)) { state.gpsErr = -1; renderGps(); return; }
    try {
      navigator.geolocation.watchPosition(onPos, onPosErr, {
        enableHighAccuracy: true,
        maximumAge: 500,
        timeout: 10000
      });
    } catch (e) { state.gpsErr = -2; renderGps(); }
  }

  /* ---------- 시뮬레이션 ---------- */
  function simulate(dt) {
    state.simT += dt;
    if (state.simT > 5.5) {
      state.simT = 0;
      const r = Math.random();
      if (r < 0.14) state.simTarget = 0;                    // 잠깐 정차
      else if (r < 0.34) state.simTarget = 40 + Math.random() * 80;  // 제한속도 아래
      else state.simTarget = 60 + Math.random() * 95;        // 가끔 초과
    }
    const k = Math.min(1, dt * 0.62);
    state.speed += (state.simTarget - state.speed) * k + (Math.random() - 0.5) * 1.1;
    if (state.speed < 0) state.speed = 0;
    if (state.speed > 220) state.speed = 220;
  }

  /* ---------- 메인 루프 ---------- */
  let prev = performance.now();
  function frame(now) {
    let dt = (now - prev) / 1000;
    prev = now;
    if (dt < 0 || dt > 0.5) dt = 0.02;
    if (dt > 0.05) dt = 0.05;

    if (!state.paused) {
      if (state.sim) simulate(dt);
      // GPS 가 속도를 더 안 주면(정지·신호 끊김) 서서히 0 으로
      else if (state.speed > 0 && state.speedAt && now - state.speedAt > 2500) {
        state.speed = Math.max(0, state.speed - 45 * dt);
      }
      if (state.speed > 1) state.started = true;
      if (state.started) state.timeMs += dt * 1000;
      state.dist += (state.speed / 3.6) * dt;
      if (state.speed > state.max) state.max = state.speed;
    }

    // 제한속도 초과
    const over = state.limit != null && state.speed > state.limit + 0.5;
    if (over !== state.over) {
      state.over = over;
      app.classList.toggle('over', over);
      if (over) lastBeep = 0;
    }
    if (over && !state.paused) {
      if (now - lastBeep > 1100) { lastBeep = now; beep(); }
    }

    updateUI(dt);
    requestAnimationFrame(frame);
  }

  /* ---------- 버튼 ---------- */
  function cycleTheme() {
    const i = THEMES.indexOf(state.theme);
    state.theme = THEMES[(i + 1) % THEMES.length];
    renderTheme(); savePrefs();
  }
  function cycleLimit() {
    const i = LIMITS.indexOf(state.limit);
    state.limit = LIMITS[(i + 1) % LIMITS.length];
    renderLimit(); savePrefs();
    if (state.limit == null || state.speed <= state.limit) {
      state.over = false;
      app.classList.remove('over');
    }
  }
  function toggleMirror() {
    state.mirror = !state.mirror;
    renderMirror(); savePrefs();
    $('#mirrorBtn').classList.toggle('active', state.mirror);
  }
  function toggleSound() {
    state.sound = !state.sound;
    renderSound(); savePrefs();
    if (state.sound) { beep(); }
  }
  function togglePause() {
    state.paused = !state.paused;
    renderPause();
  }
  function resetTrip() {
    state.dist = 0;
    state.timeMs = 0;
    state.max = state.speed;
    state.started = false;
    if (state.speed > 0.5) { state.started = true; state.max = state.speed; }
    updateUI(0.2);
  }
  function toggleSim() {
    state.sim = !state.sim;
    if (state.sim) {
      state.simT = 0;
      state.simTarget = 75;
      lastFix = null;
    } else if (!state.hasFix) {
      state.speed = 0;
    }
    renderSim();
  }
  function toggleFull() {
    const d = document.documentElement;
    if (!document.fullscreenElement) {
      if (d.requestFullscreen) d.requestFullscreen().catch(() => {});
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  }

  $('#themeBtn').addEventListener('click', cycleTheme);
  limitBtn.addEventListener('click', cycleLimit);
  $('#mirrorBtn').addEventListener('click', toggleMirror);
  $('#soundBtn').addEventListener('click', toggleSound);
  $('#pauseBtn').addEventListener('click', togglePause);
  $('#resetBtn').addEventListener('click', resetTrip);
  $('#simBtn').addEventListener('click', toggleSim);
  $('#fsBtn').addEventListener('click', toggleFull);

  // 키보드 (PC·태블릿 테스트용)
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k === ' ') { e.preventDefault(); togglePause(); }
    else if (k === 'r') resetTrip();
    else if (k === 's') toggleSim();
    else if (k === 'c') cycleLimit();
    else if (k === 't') cycleTheme();
    else if (k === 'm') toggleMirror();
  });

  /* ---------- 화면 꺼짐 방지 ---------- */
  let wakeLock = null;
  async function requestWake() {
    try {
      if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
      if (wakeLock && !wakeLock.released) return;
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } catch (e) { /* 미지원·거부 시 무시 */ }
  }
  window.addEventListener('pointerdown', requestWake);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { requestWake(); prev = performance.now(); }
  });

  /* ---------- 시작 ---------- */
  loadPrefs();
  renderTheme();
  renderMirror();
  renderSound();
  renderPause();
  renderSim();
  renderLimit();
  renderGps();
  buildDigits('0');
  startGps();
  requestWake();
  requestAnimationFrame((t) => { prev = t; frame(t); });

  // 테스트용 훅 (화면에는 영향 없음)
  window.__speedo = {
    state,
    setSpeed(v) { state.speed = v; state.simTarget = v; },
    snapshot() {
      return {
        speed: Math.round(state.speed), dist: km(state.dist), time: fmtTime(state.timeMs),
        avg: elStAvg.textContent, max: elStMax.textContent, limit: state.limit,
        theme: state.theme, sim: state.sim, paused: state.paused, over: state.over
      };
    }
  };

  // 서비스 워커
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    });
  }
})();
