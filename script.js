// =====================================================
// 평행사변형이 되는 조건 — 형성평가
// =====================================================

// ① 설정 상수 ------------------------------------------
const TIME_LIMIT = 100; // 문제당 제한 시간(초)
const POINTS = 80;      // 정답 1문제 점수

const TYPE_NAMES = {
  1: '두 쌍의 대변 평행',
  2: '두 쌍의 대변 길이',
  3: '두 쌍의 대각',
  4: '한 쌍의 대변 평행·길이',
  5: '대각선의 이등분'
};

// ② 순수 함수 -------------------------------------------
function shuffle(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function cleanName(s) {
  return String(s || '').trim().slice(0, 20);
}

function isValidName(s) {
  return cleanName(s).length > 0;
}

// 반·번호: 숫자 1~2자리, 0은 안 됨
function isValidClassNo(s) {
  const t = String(s || '').trim();
  return /^\d{1,2}$/.test(t) && +t > 0;
}

// 시트로 보낼 값 — 키 순서는 apps-script/Code.gs의 FIELDS와 같다.
// 문항 칸은 푼 순서와 상관없이 1-①부터, 정답 O · 오답/시간 초과/안 푼 문항 X
function buildSubmission(results, questions, info) {
  const statusOf = {};
  results.forEach(r => { statusOf[r.qid] = r.status; });
  const d = { class: info.klass, number: info.number, name: info.name, score: summarize(results, questions).total };
  questions.forEach(q => {
    const key = 'q' + q.id.charAt(0) + ('①②'.indexOf(q.id.charAt(2)) + 1);   // '1-①' → 'q11'
    d[key] = statusOf[q.id] === 'correct' ? 'O' : 'X';
  });
  return d;
}

function isValidNumberInput(s) {
  return /^\d{1,3}$/.test(String(s));
}

function gradeChoice(q, chosenText) {
  return chosenText === q.answer;
}

function gradeNumber(q, inputs) {
  const perVar = {};
  q.vars.forEach(v => {
    const s = inputs[v];
    perVar[v] = s !== undefined && isValidNumberInput(s) && parseInt(s, 10) === q.answer[v];
  });
  return { correct: q.vars.every(v => perVar[v]), perVar };
}

function summarize(results, questions) {
  const typeOf = {};
  questions.forEach(q => { typeOf[q.id] = q.type; });
  const count = st => results.filter(r => r.status === st).length;
  const correctCount = count('correct');
  const byType = [1, 2, 3, 4, 5].map(t => ({
    type: t,
    name: TYPE_NAMES[t],
    correct: results.filter(r => typeOf[r.qid] === t && r.status === 'correct').length,
    of: questions.filter(q => q.type === t).length
  }));
  return {
    total: correctCount * POINTS,
    correctCount,
    wrongCount: count('wrong'),
    timeoutCount: count('timeout'),
    byType
  };
}

function formatDate(d) {
  const p = n => String(n).padStart(2, '0');
  return d.getFullYear() + '.' + p(d.getMonth() + 1) + '.' + p(d.getDate());
}

// ③ 그림 함수 (값 → 좌표 → SVG) ---------------------------
// 점은 [x, y] 배열. 수학 좌표(y 위쪽)로 계산하고, 그릴 때만 화면 좌표(y 아래쪽)로 바꾼다.
const rad = d => d * Math.PI / 180;
const add = (p, q) => [p[0] + q[0], p[1] + q[1]];
const sub = (p, q) => [p[0] - q[0], p[1] - q[1]];
const mul = (p, k) => [p[0] * k, p[1] * k];
const len = v => Math.hypot(v[0], v[1]);
const unit = v => mul(v, 1 / len(v));
const lerp = (p, q, t) => add(p, mul(sub(q, p), t));
const dist = (p, q) => len(sub(p, q));

// 평행사변형: B 원점, BC 가로(길이 b), AB 길이 a, ∠B = deg
function para(a, b, deg) {
  const B = [0, 0], C = [b, 0], A = [a * Math.cos(rad(deg)), a * Math.sin(rad(deg))];
  return { A, B, C, D: add(A, [b, 0]) };
}

// ∠(from)(vertex)(to)의 크기(도)
function angleAt(pts, vertex, from, to) {
  const u = unit(sub(pts[from], pts[vertex])), v = unit(sub(pts[to], pts[vertex]));
  const c = Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1]));
  return Math.acos(c) * 180 / Math.PI;
}

// 꼭짓점 V에서 P, Q 쪽 두 반직선 사이의 이등분 방향
function bisectorDir(V, P, Q) {
  return unit(add(unit(sub(P, V)), unit(sub(Q, V))));
}

// 가로·세로 같은 배율로 그림 영역에 맞추기
function fitTransform(pts, W = 340, H = 230, pad = 34) {
  const ps = Object.values(pts);
  const xs = ps.map(p => p[0]), ys = ps.map(p => p[1]);
  const minx = Math.min(...xs), maxx = Math.max(...xs), miny = Math.min(...ys), maxy = Math.max(...ys);
  const s = Math.min((W - 2 * pad) / (maxx - minx), (H - 2 * pad) / (maxy - miny));
  const ox = (W - (maxx - minx) * s) / 2, oy = (H - (maxy - miny) * s) / 2;
  return { s, toScreen: p => [ox + (p[0] - minx) * s, H - (oy + (p[1] - miny) * s)] };
}

// 라벨 속 x, y(앞뒤가 영문자가 아닐 때)를 기울임체로
function it(s) {
  // 구형 Safari 호환을 위해 lookbehind 대신 앞 글자를 함께 잡는다
  return s.replace(/(^|[^a-z])([xy])(?![a-z])/g, '$1<tspan font-style="italic">$2</tspan>');
}

function drawFigure(spec) {
  const W = 340, H = spec.H || 230;   // 납작한 그림은 spec.H로 칸 높이를 줄인다
  const P = spec.pts, names = Object.keys(P);
  const t = fitTransform(P, W, H);
  const S = {};
  names.forEach(k => { S[k] = t.toScreen(P[k]); });
  const cen = mul(spec.poly.map(k => S[k]).reduce(add, [0, 0]), 1 / spec.poly.length);
  const f = n => n.toFixed(1);
  const pt = p => f(p[0]) + ',' + f(p[1]);
  let o = `<svg class="fig" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">`;
  // 색·굵기는 인자로 받아 속성이 한 번씩만 들어가게 한다
  const line = (p, q, stroke = '#222', width = 1.6) => {
    o += `<line x1="${f(p[0])}" y1="${f(p[1])}" x2="${f(q[0])}" y2="${f(q[1])}" stroke="${stroke}" stroke-width="${width}"/>`;
  };

  o += `<polygon points="${spec.poly.map(k => pt(S[k])).join(' ')}" fill="#f3f7ff" stroke="#222" stroke-width="1.8"/>`;
  (spec.segs || []).forEach(g => {
    if (g.thin) line(S[g.from], S[g.to], '#555', 1.1);
    else line(S[g.from], S[g.to], g.color || '#222', 1.6);
  });

  // 평행 표시(화살촉)
  (spec.arrows || []).forEach(a => {
    const m = lerp(S[a.from], S[a.to], 0.5), u = unit(sub(S[a.to], S[a.from])), n = [-u[1], u[0]];
    for (let i = 0; i < a.count; i++) {
      const c = add(m, mul(u, i * 6 - (a.count - 1) * 3));
      const t1 = add(c, add(mul(u, -6), mul(n, 4))), t2 = add(c, add(mul(u, -6), mul(n, -4)));
      o += `<polyline points="${pt(t1)} ${pt(c)} ${pt(t2)}" fill="none" stroke="#c0392b" stroke-width="1.8"/>`;
    }
  });

  // 같은 길이 눈금
  (spec.ticks || []).forEach(k => {
    const m = lerp(S[k.from], S[k.to], 0.5), u = unit(sub(S[k.to], S[k.from])), n = [-u[1], u[0]];
    for (let i = 0; i < k.count; i++) {
      const c = add(m, mul(u, i * 4 - (k.count - 1) * 2));
      line(add(c, mul(n, 5)), add(c, mul(n, -5)), '#c0392b', 1.6);
    }
  });

  // 각 표시: ∠(from)(vertex)(to)
  (spec.angles || []).forEach(a => {
    const r = a.r || 22, V = S[a.vertex];
    const u1 = unit(sub(S[a.from], V)), u2 = unit(sub(S[a.to], V));
    const a1 = add(V, mul(u1, r)), a2 = add(V, mul(u2, r));
    const sweep = (u1[0] * u2[1] - u1[1] * u2[0]) > 0 ? 1 : 0;
    o += `<path d="M${pt(a1)} A${r} ${r} 0 0 ${sweep} ${pt(a2)}" fill="none" stroke="#2b5bd7" stroke-width="1.4"/>`;
    const L = add(V, mul(bisectorDir(V, S[a.from], S[a.to]), r + 14));
    o += `<text x="${f(L[0])}" y="${f(L[1] + 5)}" text-anchor="middle" fill="#2b5bd7">${it(a.label)}</text>`;
  });

  // 변 길이 라벨(기본은 도형 바깥쪽, inside면 안쪽)
  (spec.lens || []).forEach(l => {
    const m = lerp(S[l.from], S[l.to], 0.5), u = unit(sub(S[l.to], S[l.from]));
    let n = [-u[1], u[0]];
    if (len(sub(add(m, n), cen)) < len(sub(m, cen))) n = mul(n, -1);
    if (l.inside) n = mul(n, -1);
    const w = l.label.length * 7.5, d = 8 + w / 2 * Math.abs(n[0]) + 9 * Math.abs(n[1]);
    const L = add(m, mul(n, d));
    o += `<text x="${f(L[0])}" y="${f(L[1] + 5)}" text-anchor="middle">${it(l.label)}</text>`;
  });

  // 꼭짓점 이름
  names.forEach(k => {
    const off = spec.lab && spec.lab[k] ? spec.lab[k] : unit(sub(S[k], cen));
    const L = add(S[k], mul(off, 15));
    o += `<text class="lab" x="${f(L[0])}" y="${f(L[1] + 6)}" text-anchor="middle">${k}</text>`;
    if (!spec.poly.includes(k)) o += `<circle cx="${f(S[k][0])}" cy="${f(S[k][1])}" r="2.5" fill="#222"/>`;
  });
  return o + '</svg>';
}

// ④ 문제 데이터 -------------------------------------------
const COMMON_OPTIONS = [
  '두 쌍의 대변이 각각 평행하다.',
  '두 쌍의 대변의 길이가 각각 같다.',
  '두 쌍의 대각의 크기가 각각 같다.',
  '한 쌍의 대변이 평행하고, 그 길이가 같다.',
  '두 대각선이 서로 다른 것을 이등분한다.'
];
const NUM_PROMPT = '그림과 같은 □ABCD가 평행사변형이 되도록 하는 $x$, $y$의 값을 각각 구하시오.';
const ABCD = ['A', 'B', 'C', 'D'];

const QUESTIONS = (function () {
  const sin = d => Math.sin(rad(d));
  const p52 = (function () {  // 5-② 대각선 교점 O 기준
    const u = [Math.cos(rad(150)), Math.sin(rad(150))], v = [Math.cos(rad(20)), Math.sin(rad(20))];
    return { A: mul(u, 6), B: mul(v, -10), C: mul(u, -6), D: mul(v, 10), O: [0, 0] };
  })();
  const p51 = (function () {
    const p = para(6, 10, 60);
    p.E = lerp(p.B, p.D, 0.27); p.F = lerp(p.B, p.D, 0.73); p.O = lerp(p.B, p.D, 0.5);
    return p;
  })();
  const fourAngles = (a, b, c, d) => [
    { vertex: 'A', from: 'B', to: 'D', label: a }, { vertex: 'B', from: 'C', to: 'A', label: b },
    { vertex: 'C', from: 'D', to: 'B', label: c }, { vertex: 'D', from: 'A', to: 'C', label: d }
  ];

  return [
    { id: '1-①', type: 1, kind: 'choice',
      prompt: '그림의 □ABCD에서 $\\angle BAC=\\angle DCA=40^\\circ$, $\\angle DAC=\\angle BCA=30^\\circ$이다. <b>표시된 엇각의 크기 관계로 확인할 수 있는</b> 평행사변형이 되는 조건으로 알맞은 것은?',
      figure: { pts: para(sin(30) * 10, sin(40) * 10, 110), poly: ABCD, segs: [{ from: 'A', to: 'C' }],
        angles: [{ vertex: 'A', from: 'B', to: 'C', label: '40°', r: 26 }, { vertex: 'A', from: 'C', to: 'D', label: '30°', r: 36 },
                 { vertex: 'C', from: 'D', to: 'A', label: '40°', r: 26 }, { vertex: 'C', from: 'A', to: 'B', label: '30°', r: 36 }] },
      options: COMMON_OPTIONS, answer: COMMON_OPTIONS[0],
      explain: '$\\angle BAC=\\angle DCA$ (엇각)이므로 $\\overline{AB}\\,/\\!/\\,\\overline{DC}$, $\\angle DAC=\\angle BCA$ (엇각)이므로 $\\overline{AD}\\,/\\!/\\,\\overline{BC}$이다. 따라서 두 쌍의 대변이 각각 평행하다.' },

    { id: '1-②', type: 1, kind: 'number', vars: ['x', 'y'],
      prompt: NUM_PROMPT,
      figure: { pts: para(sin(35) * 10, sin(50) * 10, 95), poly: ABCD, segs: [{ from: 'A', to: 'C' }],
        angles: [{ vertex: 'A', from: 'B', to: 'C', label: 'y°', r: 26 }, { vertex: 'A', from: 'C', to: 'D', label: 'x°', r: 38 },
                 { vertex: 'C', from: 'D', to: 'A', label: '50°', r: 26 }, { vertex: 'C', from: 'A', to: 'B', label: '35°', r: 38 }] },
      answer: { x: 35, y: 50 },
      explain: '평행사변형이 되려면 $\\overline{AD}\\,/\\!/\\,\\overline{BC}$, $\\overline{AB}\\,/\\!/\\,\\overline{DC}$이어야 하므로 엇각의 크기가 각각 같아야 한다. $\\angle DAC=\\angle BCA$에서 $x^\\circ=35^\\circ$, $\\angle BAC=\\angle DCA$에서 $y^\\circ=50^\\circ$. 따라서 $x=35$, $y=50$' },

    { id: '2-①', type: 2, kind: 'choice',
      prompt: '그림의 □ABCD에서 $\\overline{AB}=\\overline{DC}=6\\,\\text{cm}$, $\\overline{AD}=\\overline{BC}=10\\,\\text{cm}$이다. <b>주어진 네 변의 길이 관계를 그대로 이용하는</b> 평행사변형이 되는 조건으로 알맞은 것은?',
      figure: { pts: para(6, 10, 60), poly: ABCD,
        lens: [{ from: 'A', to: 'B', label: '6 cm' }, { from: 'B', to: 'C', label: '10 cm' },
               { from: 'C', to: 'D', label: '6 cm' }, { from: 'D', to: 'A', label: '10 cm' }] },
      options: COMMON_OPTIONS, answer: COMMON_OPTIONS[1],
      explain: '$\\overline{AB}=\\overline{DC}$, $\\overline{AD}=\\overline{BC}$이므로 두 쌍의 대변의 길이가 각각 같다.' },

    { id: '2-②', type: 2, kind: 'number', vars: ['x', 'y'],
      prompt: NUM_PROMPT,
      figure: { pts: para(8, 12, 65), poly: ABCD,
        lens: [{ from: 'A', to: 'B', label: '8 cm' }, { from: 'B', to: 'C', label: '12 cm' },
               { from: 'C', to: 'D', label: '(x+3) cm' }, { from: 'D', to: 'A', label: '2y cm' }] },
      answer: { x: 5, y: 6 },
      explain: '평행사변형이 되려면 두 쌍의 대변의 길이가 각각 같아야 하므로 $x+3=8$, $2y=12$. 따라서 $x=5$, $y=6$' },

    { id: '3-①', type: 3, kind: 'choice',
      prompt: '그림의 □ABCD에서 $\\angle A=\\angle C=115^\\circ$, $\\angle B=\\angle D=65^\\circ$이다. <b>주어진 대각의 크기 관계를 그대로 이용하여</b> 판단할 때, <b>직접 적용하는</b> 평행사변형이 되는 조건으로 알맞은 것은?',
      figure: { pts: para(6, 9, 65), poly: ABCD, angles: fourAngles('115°', '65°', '115°', '65°') },
      options: COMMON_OPTIONS, answer: COMMON_OPTIONS[2],
      explain: '$\\angle A=\\angle C$, $\\angle B=\\angle D$이므로 두 쌍의 대각의 크기가 각각 같다.<br>(덧붙임: 동측내각의 합이 $180^\\circ$임을 이용해 대변이 평행함을 보일 수도 있지만, 이 문항은 주어진 대각 관계를 직접 쓰는 조건을 묻는다.)' },

    { id: '3-②', type: 3, kind: 'number', vars: ['x', 'y'],
      prompt: NUM_PROMPT,
      figure: { pts: para(6, 10, 70), poly: ABCD, angles: fourAngles('x°', '70°', '110°', 'y°') },
      answer: { x: 110, y: 70 },
      explain: '평행사변형이 되려면 두 쌍의 대각의 크기가 각각 같아야 하므로 $\\angle A=\\angle C$, $\\angle D=\\angle B$이다. 즉 $x^\\circ=110^\\circ$, $y^\\circ=70^\\circ$. 따라서 $x=110$, $y=70$' },

    { id: '4-①', type: 4, kind: 'choice',
      prompt: '$\\overline{AD}\\,/\\!/\\,\\overline{BC}$인 □ABCD가 <b>반드시</b> 평행사변형이 되도록 하는 <b>추가 조건</b>으로 알맞은 것은?',
      figure: null,
      // 피드백 화면에만 보이는 반례: 등변사다리꼴(윗변 6, 아랫변 12, 높이 4 → 빗변 5)
      counterFigure: { H: 160, pts: { A: [3, 4], B: [0, 0], C: [12, 0], D: [9, 4] }, poly: ABCD,
        segs: [{ from: 'A', to: 'C', thin: true }, { from: 'B', to: 'D', thin: true }],
        arrows: [{ from: 'A', to: 'D', count: 1 }, { from: 'B', to: 'C', count: 1 }],
        ticks: [{ from: 'A', to: 'B', count: 1 }, { from: 'D', to: 'C', count: 1 }] },
      counterCaption: '반례 — 등변사다리꼴: $\\overline{AD}\\,/\\!/\\,\\overline{BC}$이고 $\\overline{AB}=\\overline{DC}$, $\\overline{AC}=\\overline{BD}$, $\\angle A=\\angle D$, $\\angle B=\\angle C$이지만 $\\overline{AD}\\neq\\overline{BC}$이므로 평행사변형이 아니다.',
      options: ['$\\overline{AB}=\\overline{DC}$', '$\\overline{AD}=\\overline{BC}$', '$\\angle A=\\angle D$',
                '$\\overline{AC}=\\overline{BD}$', '$\\angle B=\\angle C$'],
      answer: '$\\overline{AD}=\\overline{BC}$',
      explain: '$\\overline{AD}\\,/\\!/\\,\\overline{BC}$이고 $\\overline{AD}=\\overline{BC}$이면 한 쌍의 대변이 평행하고 그 길이가 같으므로 평행사변형이다. $\\overline{AB}=\\overline{DC}$, $\\angle A=\\angle D$, $\\overline{AC}=\\overline{BD}$, $\\angle B=\\angle C$는 평행사변형이 아닌 등변사다리꼴에서도 성립한다.' },

    { id: '4-②', type: 4, kind: 'number', vars: ['x'],
      prompt: '그림과 같이 $\\overline{AD}\\,/\\!/\\,\\overline{BC}$인 □ABCD가 평행사변형이 되도록 하는 $x$의 값을 구하시오.',
      figure: { pts: para(7, 11, 60), poly: ABCD,
        arrows: [{ from: 'A', to: 'D', count: 1 }, { from: 'B', to: 'C', count: 1 }],
        lens: [{ from: 'D', to: 'A', label: '(3x−1) cm' }, { from: 'B', to: 'C', label: '(x+7) cm' }] },
      answer: { x: 4 },
      explain: '$\\overline{AD}\\,/\\!/\\,\\overline{BC}$이므로 $\\overline{AD}=\\overline{BC}$이면 평행사변형이 된다. $3x-1=x+7$에서 $x=4$' },

    { id: '5-①', type: 5, kind: 'choice',
      prompt: '평행사변형 ABCD의 두 대각선 AC, BD의 교점을 O라 하자. 선분 BO, OD의 내부에 각각 점 E, F를 $\\overline{BE}=\\overline{DF}$가 되도록 잡았다. □AECF가 평행사변형임을 보일 때, <b>두 대각선 AC와 EF가 O에서 나뉘는 길이 관계를 이용하는</b> 조건으로 알맞은 것은?',
      figure: { pts: p51, poly: ABCD,
        segs: [{ from: 'A', to: 'C', thin: true }, { from: 'B', to: 'D', thin: true },
               { from: 'A', to: 'E', color: '#2b5bd7' }, { from: 'E', to: 'C', color: '#2b5bd7' },
               { from: 'C', to: 'F', color: '#2b5bd7' }, { from: 'F', to: 'A', color: '#2b5bd7' }],
        ticks: [{ from: 'B', to: 'E', count: 2 }, { from: 'D', to: 'F', count: 2 }],
        lab: { E: [0.2, 1], F: [-0.2, -1], O: [0, 1.2] } },
      options: COMMON_OPTIONS, answer: COMMON_OPTIONS[4],
      explain: '평행사변형 ABCD에서 $\\overline{OA}=\\overline{OC}$, $\\overline{OB}=\\overline{OD}$이다. $\\overline{BE}=\\overline{DF}$이므로 $\\overline{OE}=\\overline{OB}-\\overline{BE}=\\overline{OD}-\\overline{DF}=\\overline{OF}$. 따라서 □AECF의 두 대각선이 서로 다른 것을 이등분한다.' },

    { id: '5-②', type: 5, kind: 'number', vars: ['x', 'y'],
      prompt: '그림과 같은 □ABCD에서 점 O는 두 대각선 AC, BD의 교점이다. $\\overline{OA}=(x+2)\\,\\text{cm}$, $\\overline{OC}=6\\,\\text{cm}$, $\\overline{OB}=2y\\,\\text{cm}$, $\\overline{OD}=10\\,\\text{cm}$일 때, □ABCD가 평행사변형이 되도록 하는 $x$, $y$의 값을 각각 구하시오.',
      figure: { pts: p52, poly: ABCD,
        segs: [{ from: 'A', to: 'C', thin: true }, { from: 'B', to: 'D', thin: true }],
        lens: [{ from: 'A', to: 'O', label: '(x+2)', inside: true }, { from: 'O', to: 'C', label: '6', inside: true },
               { from: 'B', to: 'O', label: '2y', inside: true }, { from: 'O', to: 'D', label: '10', inside: true }],
        lab: { O: [0, 1.3] } },
      answer: { x: 4, y: 5 },
      explain: '평행사변형이 되려면 두 대각선이 서로 다른 것을 이등분해야 하므로 $x+2=6$, $2y=10$. 따라서 $x=4$, $y=5$' }
  ];
})();

// ⑤ 진행 상태 ---------------------------------------------
function createSession(questions, rng = Math.random) {
  const items = shuffle(questions, rng).map(q => ({
    q, options: q.kind === 'choice' ? shuffle(q.options, rng) : null
  }));
  const s = {
    items, index: 0, results: [], answered: false, deadline: 0,
    current() { return this.items[this.index]; },
    begin(now) { this.deadline = now + TIME_LIMIT * 1000; this.answered = false; },
    remaining(now) { return Math.max(0, Math.ceil((this.deadline - now) / 1000)); },
    record(r) { this.answered = true; this.results.push(r); return r; },
    submitChoice(text, now) {
      const it = this.current();
      if (this.answered || it.q.kind !== 'choice' || !it.options.includes(text)) return null;
      if (now >= this.deadline) return this.record({ qid: it.q.id, status: 'timeout', chosen: null });
      return this.record({ qid: it.q.id, status: gradeChoice(it.q, text) ? 'correct' : 'wrong', chosen: text });
    },
    submitNumber(inputs, now) {
      const q = this.current().q;
      if (this.answered || q.kind !== 'number' || !q.vars.every(v => isValidNumberInput(inputs[v] || ''))) return null;
      const copy = Object.assign({}, inputs);
      if (now >= this.deadline) return this.record({ qid: q.id, status: 'timeout', inputs: copy });
      const g = gradeNumber(q, inputs);
      return this.record({ qid: q.id, status: g.correct ? 'correct' : 'wrong', perVar: g.perVar, inputs: copy });
    },
    expire(now, inputs = {}) {
      if (this.answered || now < this.deadline) return null;
      return this.record({ qid: this.current().q.id, status: 'timeout', inputs: Object.assign({}, inputs), chosen: null });
    },
    next() {
      if (!this.answered || this.isLast()) return false;
      this.index++; this.answered = false; return true;
    },
    isLast() { return this.index === this.items.length - 1; },
    score() { return this.results.filter(r => r.status === 'correct').length * POINTS; }
  };
  return s;
}

// ⑥ 화면 --------------------------------------------------
const app = { screen: 'start', session: null, name: '', klass: '', number: '', selected: null, inputs: {}, activeVar: 'x', timer: null };
const CIRCLED = ['①', '②', '③', '④', '⑤'];
const $ = sel => document.querySelector(sel);

// KaTeX 본체와 자동 렌더가 모두 불러와졌는지 (하나만 실패해도 수식이 깨짐)
function katexReady() {
  return typeof window.katex === 'object' && window.katex !== null && typeof window.renderMathInElement === 'function';
}

function renderMath(el) {
  if (katexReady()) {
    window.renderMathInElement(el, { delimiters: [{ left: '$', right: '$', display: false }], throwOnError: false });
  }
}

function setScreen(name, html) {
  app.screen = name;
  const root = document.getElementById('app');
  root.innerHTML = html;
  renderMath(root);
  window.scrollTo(0, 0);
  return root;
}

// --- 시작 화면 ---
function renderStart() {
  const n = QUESTIONS.length;
  const noKatex = !katexReady();
  setScreen('start', `
    <div class="card start">
      <h1>평행사변형이 되는 조건</h1>
      <p class="info">형성평가 · ${n}문제 · 문제당 ${TIME_LIMIT}초 · 1문제 ${POINTS}점 (만점 ${n * POINTS}점)</p>
      <p class="notice">그림의 모양이나 눈대중이 아니라, 문제에 주어진 길이·각도·기호를 근거로 푸세요.</p>
      ${noKatex ? '<p class="warn">수식 표시 기능을 불러오지 못했습니다. 인터넷 연결을 확인한 후 페이지를 새로고침해 주세요.</p>' : ''}
      <div class="idrow">
        <div><label for="classInput" class="nlabel">반</label>
          <input id="classInput" class="name" maxlength="2" inputmode="numeric" placeholder="예: 3" autocomplete="off"></div>
        <div><label for="numberInput" class="nlabel">번호</label>
          <input id="numberInput" class="name" maxlength="2" inputmode="numeric" placeholder="예: 15" autocomplete="off"></div>
      </div>
      <label for="nameInput" class="nlabel">이름</label>
      <input id="nameInput" class="name" maxlength="20" placeholder="이름을 입력하세요" autocomplete="off">
      <button id="startBtn" class="btn" disabled>시작하기</button>
    </div>`);
  const cls = $('#classInput'), num = $('#numberInput'), input = $('#nameInput'), btn = $('#startBtn');
  cls.value = app.klass; num.value = app.number; input.value = app.name;
  // 수식을 불러오지 못하면 문제를 읽을 수 없으므로 시작하지 못하게 한다
  // 반·번호·이름이 모두 있어야 다 푼 뒤 시트로 보낼 수 있다
  const sync = () => {
    btn.disabled = noKatex || !isValidClassNo(cls.value) || !isValidClassNo(num.value) || !isValidName(input.value);
  };
  [cls, num, input].forEach(el => el.addEventListener('input', sync));
  btn.addEventListener('click', startQuiz);
  sync();
  (cls.value ? input : cls).focus();
}

function startQuiz() {
  const input = $('#nameInput'), cls = $('#classInput'), num = $('#numberInput');
  if (!input || !isValidName(input.value) || !isValidClassNo(cls.value) || !isValidClassNo(num.value) || !katexReady()) return;
  app.klass = String(+cls.value.trim());   // '03' → '3'
  app.number = String(+num.value.trim());
  app.name = cleanName(input.value);
  app.session = createSession(QUESTIONS);
  showQuestion();
}

// --- 문제 화면 ---
function showQuestion() {
  const q = app.session.current().q;
  app.selected = null;
  app.inputs = {};
  (q.vars || []).forEach(v => { app.inputs[v] = ''; });
  app.activeVar = q.vars ? q.vars[0] : null;
  renderQuestion();
  startTimer();
}

function headerHtml() {
  const s = app.session;
  return `<div class="sticky"><div class="top"><b>${s.index + 1} / ${s.items.length}</b>
      <span id="sec">⏱ ${TIME_LIMIT}초</span><span>점수 ${s.score()}</span></div>
    <div class="bar"><div id="barFill"></div></div></div>`;
}

function questionBodyHtml(q) {
  return (q.figure ? `<div class="figbox">${drawFigure(q.figure)}</div>` : '') +
    `<div class="q">${q.prompt}</div>`;
}

function renderQuestion() {
  const item = app.session.current(), q = item.q;
  let input;
  if (q.kind === 'choice') {
    input = '<div class="opts">' + item.options.map((o, i) =>
      `<button class="opt" data-i="${i}" aria-pressed="false"><span class="num">${CIRCLED[i]}</span><span>${o}</span></button>`).join('') + '</div>';
  } else {
    input = '<div class="ans">' + q.vars.map(v =>
      `<span class="vl">$${v}=$</span><button class="box" data-v="${v}" aria-label="${v}의 값"></button>`).join('') + '</div>' +
      (q.vars.length > 1 ? '<p class="move">입력할 칸을 누르거나 Tab·Enter 키로 옮기세요.</p>' : '') +
      `<p class="hint" id="hint">${q.vars.length > 1 ? 'x와 y의 값을 모두 입력해야 제출할 수 있습니다.' : 'x의 값을 입력해야 제출할 수 있습니다.'}</p>` +
      '<div class="pad">' + ['7', '8', '9', '4', '5', '6', '1', '2', '3', 'clear', '0', 'back'].map(k =>
        `<button data-k="${k}" class="${k.length > 1 ? 'op' : ''}">${k === 'clear' ? '지우기' : k === 'back' ? '⌫' : k}</button>`).join('') + '</div>';
  }
  setScreen('question', `<div class="card">${headerHtml()}${questionBodyHtml(q)}${input}
    <button id="submitBtn" class="btn" disabled>제출</button></div>`);

  if (q.kind === 'choice') {
    document.querySelectorAll('.opt').forEach(b => b.addEventListener('click', () => {
      if (deadlinePassed()) return;
      app.selected = +b.dataset.i;
      document.querySelectorAll('.opt').forEach(x => {
        x.classList.toggle('sel', x === b);
        x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
      });
      $('#submitBtn').disabled = false;
    }));
  } else {
    document.querySelectorAll('.box').forEach(b => {
      b.addEventListener('click', () => { app.activeVar = b.dataset.v; updateNumberUI(true); });
      // Shift+Tab 등으로 칸에 포커스가 오면 그 칸을 선택
      b.addEventListener('focus', () => { if (app.activeVar !== b.dataset.v) { app.activeVar = b.dataset.v; updateNumberUI(); } });
    });
    document.querySelectorAll('.pad button').forEach(b => b.addEventListener('click', () => pressKey(b.dataset.k)));
    updateNumberUI();
  }
  $('#submitBtn').addEventListener('click', submitCurrent);
}

function allFilled() {
  return Object.keys(app.inputs).every(v => app.inputs[v] !== '');
}

// moveFocus: 칸을 옮긴 경우 실제 포커스도 그 칸으로 (처음 그릴 때는 화면이 움직이지 않게 옮기지 않음)
function updateNumberUI(moveFocus) {
  document.querySelectorAll('.box').forEach(b => {
    const v = b.dataset.v, val = app.inputs[v];
    b.textContent = val;
    b.setAttribute('aria-label', v + '의 값' + (val ? ' ' + val : ', 비어 있음'));
    b.classList.toggle('on', v === app.activeVar);
    if (moveFocus && v === app.activeVar && document.activeElement !== b) b.focus();
  });
  $('#hint').style.visibility = allFilled() ? 'hidden' : 'visible';
  $('#submitBtn').disabled = !allFilled();
}

// 마감이 지났는데 아직 화면이 안 바뀐 짧은 순간이면 바로 시간 초과로 처리하고 true
function deadlinePassed() {
  if (app.screen !== 'question' || app.session.remaining(Date.now()) > 0) return false;
  tick();
  return true;
}

function pressKey(k) {
  const v = app.activeVar;
  if (!v || deadlinePassed()) return;
  if (/^\d$/.test(k)) { if (app.inputs[v].length < 3) app.inputs[v] += k; }
  else if (k === 'back') app.inputs[v] = app.inputs[v].slice(0, -1);
  else if (k === 'clear') app.inputs[v] = '';
  updateNumberUI();
}

function moveToNextVar(onlyEmpty) {
  const vars = Object.keys(app.inputs), i = vars.indexOf(app.activeVar);
  for (let step = 1; step <= vars.length; step++) {
    const v = vars[(i + step) % vars.length];
    if (!onlyEmpty || app.inputs[v] === '') { app.activeVar = v; break; }
  }
  updateNumberUI(true);
}

// 키보드: 처음 한 번만 등록하고, 현재 화면에 따라 처리
function onKey(e) {
  if (e.isComposing || e.keyCode === 229) return;    // 한글 조합 중인 Enter 등은 무시
  if (e.repeat) return;                              // 키를 누르고 있을 때의 반복 입력 무시
  if (e.ctrlKey || e.metaKey || e.altKey) return;    // Ctrl+숫자(탭 이동) 등 브라우저 단축키는 그대로
  if (app.screen === 'start') {
    if (e.key === 'Enter') { e.preventDefault(); startQuiz(); }
    return;
  }
  if (app.screen === 'question') {
    const q = app.session.current().q;
    if (q.kind === 'number') {
      if (/^\d$/.test(e.key)) { e.preventDefault(); pressKey(e.key); }
      else if (e.key === 'Backspace') { e.preventDefault(); pressKey('back'); }
      else if (e.key === 'Tab') {
        // 입력 칸(또는 아무 데도 포커스가 없을 때)에서만 x→y(Shift+Tab은 y→x) 칸 이동,
        // 끝 칸이나 키패드·제출 버튼에서는 브라우저 기본 이동
        const f = document.activeElement;
        const onBox = !f || f === document.body || f.classList.contains('box');
        const vars = Object.keys(app.inputs), i = vars.indexOf(app.activeVar), j = i + (e.shiftKey ? -1 : 1);
        if (onBox && j >= 0 && j < vars.length) { e.preventDefault(); app.activeVar = vars[j]; updateNumberUI(true); }
      }
      else if (e.key === 'Enter') {
        e.preventDefault();
        if (allFilled()) submitCurrent(); else moveToNextVar(true);
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const focused = document.activeElement;
      // 포커스된 보기가 아직 선택 전이면 '선택', 이미 선택된 보기면 제출
      if (focused && focused.classList.contains('opt') && +focused.dataset.i !== app.selected) focused.click();
      else if (app.selected !== null) submitCurrent();
    }
    return;
  }
  if (app.screen === 'feedback' && e.key === 'Enter') { e.preventDefault(); goNext(); }
}

// --- 타이머 (실제 마감 시각 기준) ---
function stopTimer() {
  if (app.timer) { clearInterval(app.timer); app.timer = null; }
}

function startTimer() {
  stopTimer();
  app.session.begin(Date.now());
  tick();
  app.timer = setInterval(tick, 250);
}

function tick() {
  if (app.screen !== 'question' || !app.session) return;
  const s = app.session, now = Date.now(), rem = s.remaining(now);
  const sec = $('#sec'), bar = $('#barFill');
  if (sec) sec.textContent = '⏱ ' + rem + '초';
  if (bar) {
    bar.style.width = Math.max(0, (s.deadline - now) / (TIME_LIMIT * 1000) * 100) + '%';
    bar.classList.toggle('low', rem <= 10);
  }
  if (rem === 0) {
    const r = s.expire(now, app.inputs);
    if (r) { stopTimer(); renderFeedback(r); }
  }
}

// --- 제출 ---
function submitCurrent() {
  if (app.screen !== 'question') return;
  const s = app.session, item = s.current();
  const r = item.q.kind === 'choice'
    ? (app.selected === null ? null : s.submitChoice(item.options[app.selected], Date.now()))
    : s.submitNumber(app.inputs, Date.now());
  if (!r) return;
  stopTimer();
  renderFeedback(r);
}

// --- 피드백 ---
function renderFeedback(r) {
  const s = app.session, item = s.current(), q = item.q;
  const badge = { correct: `<div class="badge ok">○ 정답 +${POINTS}점</div>`,
                  wrong: '<div class="badge no">× 오답</div>',
                  timeout: '<div class="badge to">⏱ 시간 초과</div>' }[r.status];
  let body;
  if (q.kind === 'choice') {
    body = '<div class="opts">' + item.options.map((o, i) => {
      let cls = '', mark = '';
      if (o === q.answer) { cls = 'ok'; mark = '○'; }
      else if (r.status === 'wrong' && o === r.chosen) { cls = 'no'; mark = '×'; }
      return `<div class="opt ${cls}"><span class="num">${CIRCLED[i]}</span><span>${o}</span><span class="mark">${mark}</span></div>`;
    }).join('') + '</div>';
  } else if (r.status === 'timeout') {
    body = '<table class="tt"><tr><th>항목</th><th>입력한 값</th><th>정답</th></tr>' +
      q.vars.map(v => `<tr><td>$${v}$</td><td>${r.inputs[v] ? r.inputs[v] : '미입력'}</td><td>${q.answer[v]}</td></tr>`).join('') +
      '</table><p class="small">제한 시간 안에 제출하지 않아 채점되지 않았습니다.</p>';
  } else {
    body = '<div class="pervar">' + q.vars.map(v => r.perVar[v]
      ? `<div class="ok">$${v}=${r.inputs[v]}$ ○</div>`
      : `<div class="no">$${v}=${r.inputs[v]}$ × 정답은 ${q.answer[v]}</div>`).join('') + '</div>';
  }
  setScreen('feedback', `<div class="card">
    <div class="top"><b>${s.index + 1} / ${s.items.length}</b><span></span><span>점수 ${s.score()}</span></div>
    ${badge}${questionBodyHtml(q)}${body}
    <div class="explain"><b>풀이</b><br>${q.explain}</div>
    ${q.counterFigure ? `<div class="counter"><div class="figbox">${drawFigure(q.counterFigure)}</div><p>${q.counterCaption}</p></div>` : ''}
    <button id="nextBtn" class="btn">${s.isLast() ? '결과 보기' : '다음 문제 →'}</button></div>`);
  $('#nextBtn').addEventListener('click', goNext);
}

function goNext() {
  if (app.screen !== 'feedback') return;
  const s = app.session;
  if (s.isLast()) { renderResult(); return; }
  if (s.next()) showQuestion();
}

// --- 결과 ---
function renderResult() {
  stopTimer();
  const s = app.session, sum = summarize(s.results, QUESTIONS), max = QUESTIONS.length * POINTS;
  const typeOf = {};
  QUESTIONS.forEach(q => { typeOf[q.id] = q.type; });
  const mark = { correct: '<span class="ok">○</span>', wrong: '<span class="no">×</span>', timeout: '<span class="to">시간 초과</span>' };
  const rows = s.results.map((r, i) =>
    `<tr><td>${i + 1}</td><td class="l">${TYPE_NAMES[typeOf[r.qid]]}</td><td>${r.qid}</td><td>${mark[r.status]}</td></tr>`).join('');
  const types = sum.byType.map(b =>
    `<div class="tline"><span>${b.name}</span><b>${b.correct}/${b.of}</b></div>`).join('');
  setScreen('result', `<div class="card result">
    <div class="rtitle">평행사변형이 되는 조건 — 형성평가</div>
    <div class="who"><span id="resName"></span> · ${formatDate(new Date())}</div>
    <div class="big">${sum.total} <small>/ ${max}점</small></div>
    <div class="counts">정답 ${sum.correctCount}문제 · 오답 ${sum.wrongCount}문제 · 시간 초과 ${sum.timeoutCount}문제</div>
    <table class="rt"><tr><th>순서</th><th>유형</th><th>문항</th><th>결과</th></tr>${rows}</table>
    <div class="types"><div class="ttl">유형별 성취</div>${types}</div>
    <p class="sendst wait" id="sendSt" role="status">선생님께 보내는 중…</p>
    <button id="resendBtn" class="btn" hidden>다시 보내기</button>
    <p class="capture">📸 이 화면을 캡처해서 제출하세요</p>
    <button id="againBtn" class="btn gray">다시 풀기</button></div>`);
  $('#resName').textContent = app.klass + '반 ' + app.number + '번 ' + app.name;
  // 결과 화면이 뜨면 저절로 시트로 보낸다. 못 보냈을 때만 [다시 보내기]가 나온다
  const data = buildSubmission(s.results, QUESTIONS, app);
  const send = () => submitToSheet(data, $('#resendBtn'), $('#sendSt'));
  $('#resendBtn').addEventListener('click', send);
  send();
  $('#againBtn').addEventListener('click', () => {
    if (window.confirm('결과 화면을 캡처했나요? 다시 풀면 지금 결과는 사라집니다.')) restart();
  });
}

// --- 시트로 보내기 (구글 Apps Script 웹 앱) ---
// 선생님이 받은 웹 앱 주소(끝이 /exec)를 여기에 넣는다
const SUBMIT_URL = '';

// data의 키는 apps-script/Code.gs의 FIELDS와 같아야 한다.
// no-cors라서 '제출했습니다'는 요청이 나갔다는 뜻이고, 실제 성공은 시트에 줄이 생겼는지로 확인한다
function submitToSheet(data, btn, status) {
  const show = (cls, text) => { status.className = 'sendst ' + cls; status.textContent = text; };
  if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(SUBMIT_URL)) {
    show('wait', '아직 시트 주소가 연결되지 않았습니다. 선생님께 알려 주세요.');
    btn.hidden = true;
    return;
  }
  const body = new URLSearchParams();
  Object.keys(data).forEach(k => { body.append(k, data[k]); });
  btn.disabled = true;   // 보내는 동안 잠가 연속 클릭으로 두 번 가지 않게
  show('wait', '선생님께 보내는 중…');
  fetch(SUBMIT_URL, { method: 'POST', mode: 'no-cors', body: body })
    .then(() => {
      show('', '✅ 선생님께 제출했습니다 (' + new Date().toLocaleTimeString('ko-KR') + ')');
      btn.hidden = true; btn.disabled = false;
    })
    .catch(() => {
      show('fail', '보내지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.');
      btn.hidden = false; btn.disabled = false;
    });
}

function restart() {
  stopTimer();
  app.session = null;
  app.selected = null;
  app.inputs = {};
  renderStart();
}

if (document.getElementById('app')) {
  document.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
  // 상단 헤더가 화면 위에 붙어 있을 때만 모서리를 직각으로(틈으로 내용이 비치지 않게)
  window.addEventListener('scroll', () => {
    const st = document.querySelector('.sticky');
    if (st) st.classList.toggle('stuck', window.scrollY > 0 && st.getBoundingClientRect().top <= 0);
  }, { passive: true });
  renderStart();
}
