/* 자동차 속도계 — 레드 LED 계기판 · by 이성현
 * 순수 JS · 외부 라이브러리 없음 · 오프라인 동작
 */
(() => {
  'use strict';

  const $ = (s) => document.querySelector(s);
  const NS = 'http://www.w3.org/2000/svg';
  const app = $('#app');

  /* 실행 중 오류 수집(진단용 — 화면에는 영향 없음) */
  const errs = [];
  window.addEventListener('error', (e) => { errs.push(String((e && e.message) || e)); });
  window.addEventListener('unhandledrejection', (e) => { errs.push('promise: ' + String(e && e.reason)); });

  /* =====================================================
     게이지 기하 (SVG 좌표계 700 × 540)
     ===================================================== */
  const GX = 350, GY = 250, GR = 192;   // 원 중심·반지름
  const A0 = 138, ASW = 264;            // 시작각·스윕(도) — 아래가 비어 있는 270° 계기
  const RF = 238, FAN = 62;             // 좌우 팬 게이지 반지름·벌어진 각
  const VMAX = 220;                     // 게이지 최대 속도

  const polar = (a, r) => {
    const t = a * Math.PI / 180;
    return [GX + r * Math.cos(t), GY + r * Math.sin(t)];
  };
  const n1 = (v) => (Math.round(v * 10) / 10).toString();

  function arcD(a0, a1, r) {
    const [x0, y0] = polar(a0, r), [x1, y1] = polar(a1, r);
    const large = Math.abs(a1 - a0) > 180 ? 1 : 0;
    const sweep = a1 >= a0 ? 1 : 0;
    return `M${n1(x0)} ${n1(y0)}A${r} ${r} 0 ${large} ${sweep} ${n1(x1)} ${n1(y1)}`;
  }
  function wedgeD(a0, a1, r) {
    if (Math.abs(a1 - a0) < 0.25) return `M${GX} ${GY}L${GX} ${GY}Z`;
    const [x0, y0] = polar(a0, r), [x1, y1] = polar(a1, r);
    const large = Math.abs(a1 - a0) > 180 ? 1 : 0;
    const sweep = a1 >= a0 ? 1 : 0;
    return `M${GX} ${GY}L${n1(x0)} ${n1(y0)}A${r} ${r} 0 ${large} ${sweep} ${n1(x1)} ${n1(y1)}Z`;
  }

  /* =====================================================
     7세그먼트 기하
     ===================================================== */
  const W = 88, H = 120, T = 16, GAP = 12;
  const SKEW = Math.tan(8 * Math.PI / 180);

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

  /* =====================================================
     게이지 SVG 생성
     ===================================================== */
  const gaugeSvg = $('#gaugeSvg');

  function buildGauge() {
    const NT = 96, NF = 24;
    const line = (cls, a, r0, r1) => {
      const [x1, y1] = polar(a, r0), [x2, y2] = polar(a, r1);
      return `<line class="${cls}" x1="${n1(x1)}" y1="${n1(y1)}" x2="${n1(x2)}" y2="${n1(y2)}"/>`;
    };
    let dim = '', lit = '';
    for (let i = 0; i <= NT; i++) {
      const a = A0 + ASW * i / NT;
      const major = i % 8 === 0 ? ' major' : '';
      dim += line('tk' + major, a, GR - 12, GR + 12);
      lit += line('tk ring-lit' + major, a, GR - 12, GR + 12);
    }
    let fanL = '', fanLitL = '', fanR = '', fanLitR = '';
    for (let i = 0; i < NF; i++) {
      const aL = 180 - FAN / 2 + FAN * i / (NF - 1);
      fanL += line('tk fan-tick', aL, RF - 16, RF + 16);
      fanLitL += line('tk fan-tick fan-lit', aL, RF - 16, RF + 16);
      const aR = FAN / 2 - FAN * i / (NF - 1);
      fanR += line('tk fan-tick', aR, RF - 16, RF + 16);
      fanLitR += line('tk fan-tick fan-lit', aR, RF - 16, RF + 16);
    }
    const [plx, ply] = polar(180 - FAN / 2 - 2, RF - 16);
    const [prx, pry] = polar(FAN / 2 + 2, RF - 16);
    const pump = (x, y) => `<g class="pump" transform="translate(${n1(x)} ${n1(y)})">` +
      `<rect x="-5" y="-8" width="10" height="16" rx="2"/>` +
      `<rect class="win" x="-2.6" y="-5.6" width="5.2" height="4.4" rx="1"/>` +
      `<path d="M5 -5h2.6a2.2 2.2 0 0 1 2.2 2.2V3a2 2 0 0 0 2 2 2 2 0 0 0 2-2V-3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>` +
      `</g>`;

    gaugeSvg.innerHTML =
      `<defs>` +
        `<filter id="softGlow" x="-70%" y="-70%" width="240%" height="240%"><feGaussianBlur stdDeviation="5"/></filter>` +
        `<filter id="bigGlow" x="-70%" y="-70%" width="240%" height="240%"><feGaussianBlur stdDeviation="15"/></filter>` +
        `<linearGradient id="arcGrad" x1="0" y1="1" x2="0" y2="0">` +
          `<stop offset="0" class="s1"/><stop offset=".55" class="s2"/><stop offset="1" class="s3"/>` +
        `</linearGradient>` +
        `<radialGradient id="coreGlow"><stop offset="0" class="cg1"/><stop offset="1" class="cg2"/></radialGradient>` +
        `<clipPath id="clipRing"><path id="wedgeRing" d=""/></clipPath>` +
        `<clipPath id="clipFanL"><path id="wedgeFanL" d=""/></clipPath>` +
        `<clipPath id="clipFanR"><path id="wedgeFanR" d=""/></clipPath>` +
      `</defs>` +
      `<circle class="halo" cx="${GX}" cy="${GY}" r="${GR}"/>` +
      `<circle class="core-glow" cx="${GX}" cy="${GY}" r="138"/>` +
      `<path class="arc-track" d="${arcD(A0, A0 + ASW, GR)}"/>` +
      `<path class="arc-track-line" d="${arcD(A0, A0 + ASW, GR - 13)}"/>` +
      `<path class="arc-track-line" d="${arcD(A0, A0 + ASW, GR + 13)}"/>` +
      `<g>${dim}</g>` +
      `<g class="fans">` +
        `<path class="fan-band" d="${arcD(180 - FAN / 2 - 2, 180 + FAN / 2 + 2, RF)}"/>` +
        `<path class="fan-band" d="${arcD(-FAN / 2 - 2, FAN / 2 + 2, RF)}"/>` +
        `<path class="fan-edge" d="${arcD(180 - FAN / 2 - 2, 180 + FAN / 2 + 2, RF + 22)}"/>` +
        `<path class="fan-edge" d="${arcD(180 - FAN / 2 - 2, 180 + FAN / 2 + 2, RF - 22)}"/>` +
        `<path class="fan-edge" d="${arcD(-FAN / 2 - 2, FAN / 2 + 2, RF + 22)}"/>` +
        `<path class="fan-edge" d="${arcD(-FAN / 2 - 2, FAN / 2 + 2, RF - 22)}"/>` +
        `<g>${fanL}</g><g>${fanR}</g>` + pump(plx, ply) + pump(prx, pry) +
        `<g clip-path="url(#clipFanL)"><g>${fanLitL}</g></g>` +
        `<g clip-path="url(#clipFanR)"><g>${fanLitR}</g></g>` +
      `</g>` +
      `<path class="arc-glow" id="arcGlow" d=""/>` +
      `<path class="arc-fill" id="arcFill" d=""/>` +
      `<g clip-path="url(#clipRing)"><g>${lit}</g></g>` +
      `<circle class="knob-halo" id="knobHalo" r="13" cx="0" cy="0"/>` +
      `<circle class="knob" id="knob" r="5.4" cx="0" cy="0"/>` +
      `<text class="g-lbl" x="${GX}" y="150">거리</text>` +
      `<text class="g-dist" x="${GX}" y="180"><tspan id="distTop">0.0</tspan><tspan class="u"> km</tspan></text>` +
      `<text class="g-unit" x="${GX}" y="346">KM/H</text>`;

    gaugeSvg.appendChild(speedSvg);
  }

  /* 속도 숫자 (게이지 안쪽에 겹쳐 놓는 별도 SVG) */
  const speedSvg = document.createElementNS(NS, 'svg');
  speedSvg.setAttribute('id', 'speedSvg');
  speedSvg.setAttribute('class', 'digits-wrap');
  speedSvg.setAttribute('x', String(GX - 160));
  speedSvg.setAttribute('y', String(GY - 60));
  speedSvg.setAttribute('width', '320');
  speedSvg.setAttribute('height', '120');
  speedSvg.setAttribute('overflow', 'visible');
  speedSvg.setAttribute('aria-hidden', 'true');

  let lastDigitStr = null;
  function buildDigits(str) {
    if (str === lastDigitStr) return;
    lastDigitStr = str;
    const chars = str.split('');
    const cells = Math.max(2, chars.length);
    const totalW = cells * W + (cells - 1) * GAP + H * SKEW;
    const startX = (cells - chars.length) * (W + GAP) / 2;
    speedSvg.setAttribute('viewBox', `0 0 ${totalW.toFixed(1)} ${H}`);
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
    speedSvg.innerHTML =
      `<defs>` +
      `<filter id="ledGlow" x="-35%" y="-35%" width="170%" height="170%"><feGaussianBlur stdDeviation="2.2"/></filter>` +
      `<filter id="ledGlowFar" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="6"/></filter>` +
      `</defs>` +
      `<g class="glow-far" filter="url(#ledGlowFar)">${glow.join('')}</g>` +
      `<g class="glow-near" filter="url(#ledGlow)">${glow.join('')}</g>` +
      `<g class="crisp">${crisp.join('')}</g>`;
  }

  /* =====================================================
     상태
     ===================================================== */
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
    speedAt: 0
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

  /* =====================================================
     화면 갱신
     ===================================================== */
  let elDistSvg = null;
  const elStDist = $('#stDist'), elStTime = $('#stTime'),
        elStAvg = $('#stAvg'), elStMax = $('#stMax'),
        elLimit = $('#limitNum'), limitBtn = $('#limitBtn'),
        elMini = $('#miniFill'), elSr = $('#speedSr'), elMode = $('#modeChip');
  // 게이지 SVG 는 buildGauge() 뒤에 생성되므로 그때 잡는다
  let arcFill, arcGlow, knob, knobHalo, wRing, wFanL, wFanR;

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function fmtTime(ms) {
    const t = Math.floor(ms / 1000);
    const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
    return h > 0 ? `${h}:${pad2(m)}:${pad2(s)}` : `${m}:${pad2(s)}`;
  }
  const km = (m) => (m / 1000).toFixed(1);

  let lastP = -1;
  function renderGauge() {
    let p = state.speed / VMAX;
    p = p < 0 ? 0 : p > 1 ? 1 : p;
    if (Math.abs(p - lastP) < 0.0012) return;
    lastP = p;
    const a1 = A0 + ASW * p;
    const d = arcD(A0, a1, GR);
    arcFill.setAttribute('d', d);
    arcGlow.setAttribute('d', d);
    arcFill.style.opacity = p < 0.004 ? '0' : '1';
    arcGlow.style.opacity = p < 0.004 ? '0' : '';
    const [kx, ky] = polar(a1, GR);
    knob.setAttribute('cx', n1(kx)); knob.setAttribute('cy', n1(ky));
    knobHalo.setAttribute('cx', n1(kx)); knobHalo.setAttribute('cy', n1(ky));
    wRing.setAttribute('d', wedgeD(A0, a1, GR + 30));
    wFanL.setAttribute('d', wedgeD(180 - FAN / 2, 180 - FAN / 2 + FAN * p, RF + 34));
    wFanR.setAttribute('d', wedgeD(FAN / 2, FAN / 2 - FAN * p, RF + 34));
  }

  let uiT = 0;
  function updateUI(dt) {
    const shown = Math.max(0, Math.min(999, Math.round(state.speed)));
    buildDigits(String(shown));
    elSr.textContent = shown + ' km/h';
    elMini.style.width = (Math.min(1, state.speed / VMAX) * 100).toFixed(1) + '%';

    uiT += dt;
    if (uiT < 0.1) return;
    uiT = 0;

    const dTxt = km(state.dist);
    if (elDistSvg) elDistSvg.textContent = dTxt;
    elStDist.textContent = dTxt;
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
    THEMES.forEach((t) => app.classList.remove('theme-' + t));
    app.classList.add('theme-' + state.theme);
    $('#themeBtn').title = '색상 테마: ' + THEME_NAMES[state.theme];
  }
  function renderMirror() { app.classList.toggle('mirror', state.mirror); }
  function renderSound() {
    const b = $('#soundBtn');
    b.classList.toggle('muted', !state.sound);
    b.setAttribute('aria-pressed', String(state.sound));
    b.setAttribute('aria-label', state.sound ? '경고음 끄기' : '경고음 켜기');
  }
  function renderMode() {
    const m = state.paused ? '일시정지' : state.sim ? '시뮬' : '주행';
    elMode.textContent = m;
  }
  function renderPause() {
    app.classList.toggle('paused', state.paused);
    const b = $('#pauseBtn');
    b.setAttribute('aria-label', state.paused ? '계속' : '일시정지');
    b.classList.toggle('active', state.paused);
    renderMode();
  }
  function renderSim() {
    const b = $('#simBtn');
    b.setAttribute('aria-pressed', String(state.sim));
    renderMode();
  }

  /* =====================================================
     경고음
     ===================================================== */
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

  /* =====================================================
     GPS
     ===================================================== */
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

  function showGpsHint(on) {
    const el = document.getElementById('gpsHint');
    if (el) el.hidden = !on;
  }

  function onPos(pos) {
    const c = pos.coords;
    state.accuracy = c.accuracy;
    state.hasFix = true;
    state.gpsErr = null;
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
      if (!state.hasFix && state.gpsErr && !state.sim) showGpsHint(true);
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

  /* =====================================================
     시뮬레이션
     ===================================================== */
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
    if (state.speed > VMAX) state.speed = VMAX;
  }

  /* =====================================================
     메인 루프
     ===================================================== */
  let prev = performance.now();
  function frame(now) {
    let dt = (now - prev) / 1000;
    prev = now;
    if (dt < 0 || dt > 0.5) dt = 0.02;
    if (dt > 0.05) dt = 0.05;

    if (!state.paused) {
      if (state.sim) simulate(dt);
      else if (state.speed > 0 && state.speedAt && now - state.speedAt > 2500) {
        state.speed = Math.max(0, state.speed - 45 * dt);
      }
      if (state.speed > 1) state.started = true;
      if (state.started) state.timeMs += dt * 1000;
      state.dist += (state.speed / 3.6) * dt;
      if (state.speed > state.max) state.max = state.speed;
    }

    const over = state.limit != null && state.speed > state.limit + 0.5;
    if (over !== state.over) {
      state.over = over;
      app.classList.toggle('over', over);
      if (over) lastBeep = 0;
    }
    if (over && !state.paused) {
      if (now - lastBeep > 1100) { lastBeep = now; beep(); }
    }

    renderGauge();
    updateUI(dt);
    requestAnimationFrame(frame);
  }

  /* =====================================================
     버튼
     ===================================================== */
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
    if (state.sound) beep();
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
      showGpsHint(false);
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

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k === ' ') { e.preventDefault(); togglePause(); }
    else if (k === 'r') resetTrip();
    else if (k === 's') toggleSim();
    else if (k === 'c') cycleLimit();
    else if (k === 't') cycleTheme();
    else if (k === 'm') toggleMirror();
  });

  /* =====================================================
     화면 꺼짐 방지
     ===================================================== */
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

  /* =====================================================
     시작
     ===================================================== */
  function fitViewBox() {
    const portrait = window.matchMedia('(max-aspect-ratio: 1/1)').matches;
    gaugeSvg.setAttribute('viewBox', portrait ? '140 40 420 420' : '0 0 700 500');
    placeLimit();
  }
  window.addEventListener('resize', fitViewBox);

  /* 제한속도 배지를 원 아래 끝에 붙인다 (화면비와 무관하게) */
  function placeLimit() {
    const box = gaugeSvg.getBoundingClientRect();
    const vb = gaugeSvg.viewBox.baseVal;
    if (!box.width || !box.height || !vb || !vb.width) return;
    const s = Math.min(box.width / vb.width, box.height / vb.height);
    const offY = (box.height - vb.height * s) / 2;
    const yPx = offY + (GY + GR - 34 - vb.y) * s;   // 원 아래 끝보다 살짝 안쪽(계기 입구)에
    const h = limitBtn.offsetHeight;
    limitBtn.style.bottom = Math.max(2, box.height - yPx - h / 2) + 'px';
  }

  loadPrefs();
  buildGauge();
  fitViewBox();
  if (window.ResizeObserver) new ResizeObserver(placeLimit).observe($('#gauge'));
  elDistSvg = document.getElementById('distTop');
  arcFill = $('#arcFill'); arcGlow = $('#arcGlow');
  knob = $('#knob'); knobHalo = $('#knobHalo');
  wRing = $('#wedgeRing'); wFanL = $('#wedgeFanL'); wFanR = $('#wedgeFanR');
  renderTheme();
  renderMirror();
  renderSound();
  renderPause();
  renderSim();
  renderLimit();
  renderGps();
  buildDigits('0');
  renderGauge();
  startGps();
  requestWake();
  requestAnimationFrame((t) => { prev = t; frame(t); });

  /* 테스트용 훅 (화면에는 영향 없음) */
  window.__speedo = {
    state,
    setSpeed(v) { state.speed = v; state.simTarget = v; renderGauge(); },
    snapshot() {
      return {
        speed: Math.round(state.speed), dist: km(state.dist), time: fmtTime(state.timeMs),
        avg: elStAvg.textContent, max: elStMax.textContent, limit: state.limit,
        theme: state.theme, sim: state.sim, paused: state.paused, over: state.over,
        mode: elMode.textContent
      };
    },
    errors: errs
  };

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    });
  }
})();
