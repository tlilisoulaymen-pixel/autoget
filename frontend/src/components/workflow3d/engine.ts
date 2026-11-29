// AUTOGET · 3D workflow model engine. Raw WebGL, no three.js, nothing fetched.
// Draws the plate, the intake dock, one pod per agent, the gateway, the audit ledger and the outputs,
// moves packets through them, and paints labels on a 2D overlay canvas.
// Typed loosely on purpose: it is a self-contained math/render module.
// @ts-nocheck

export interface ModelEngineOptions {
  canvas: HTMLCanvasElement;
  overlay: HTMLCanvasElement;
  box: HTMLElement;
  getSelected: () => string;
  onPick: (id: string, mode: string) => void;
  onCount: (kind: 'posted' | 'held' | 'blocked') => void;
  onJourney: (text: string, step: number) => void;
  onPlaying: (playing: boolean) => void;
  onError: (message: string) => void;
  /** the agents to draw as pods, in display order */
  agents?: Array<{ id: string; name: string; sub: string }>;
  followLabel?: string;
  /** share of packets that post / escalate (the rest are blocked), e.g. from /api/decisions */
  mix?: { post: number; held: number };
}

export interface ModelEngine {
  setMode: (m: 'assembled' | 'layers' | 'follow') => void;
  setCam: (c: 'overview' | 'side' | 'top') => void;
  focus: (id: string) => void;
  pick: (x: number, y: number) => void;
  playing: boolean;
  drag: { x: number; y: number; moved: boolean } | null;
  idle: number;
  goal: { th: number; ph: number; d: number; t: number[] };
  cur: { th: number; ph: number; d: number; t: number[] };
  dispose: () => void;
}

export function createModelEngine(opts: ModelEngineOptions): ModelEngine | null {

const { canvas: cv, overlay: ov, box } = opts;
let disposed = false, raf = 0;
const cleanups = [];
const gl = cv.getContext('webgl', { antialias: true }) || cv.getContext('experimental-webgl');
if (!gl) { opts.onError('WebGL is turned off in this browser. Turn on hardware acceleration and reload.'); return null; }
const ctx = ov.getContext('2d');
const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const C = { plate: hex('#14171C'), metal: hex('#232830'), steel: hex('#2E343D'), dark: hex('#12151A'), ivory: hex('#C3C9D0'), paper: hex('#E8EAED'), orange: hex('#FF7A45'), amber: hex('#F2C14E'), blue: hex('#FFC700'), pink: hex('#FF6B8B'), ink: hex('#12151A'), warm: hex('#22180F'), cool: hex('#1A140C'), gold: hex('#C9A24A'), gatez: hex('#241C0C'), bg: hex('#0B0D10') };
const Z = [0, 0, 0];
const em = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const TAG = { orange: '#FF7A45', amber: '#F2C14E', blue: '#FFC700', pink: '#FF6B8B' };

function sh(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
const prog = gl.createProgram();
gl.attachShader(prog, sh(gl.VERTEX_SHADER, 'attribute vec3 aP;attribute vec3 aN;uniform mat4 uM;uniform mat4 uVP;varying vec3 vN;varying vec3 vW;void main(){vec4 w=uM*vec4(aP,1.0);vW=w.xyz;vN=(uM*vec4(aN,0.0)).xyz;gl_Position=uVP*w;}'));
gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, 'precision mediump float;varying vec3 vN;varying vec3 vW;uniform vec3 uC;uniform vec3 uE;uniform float uA;uniform vec3 uEye;uniform vec3 uFog;void main(){vec3 n=normalize(vN);vec3 L=normalize(vec3(-0.45,1.0,0.6));float d=max(dot(n,L),0.0);float f=max(dot(n,normalize(vec3(0.7,0.35,-0.6))),0.0);float hemi=0.5+0.5*n.y;vec3 V=normalize(uEye-vW);vec3 H=normalize(L+V);vec3 col=uC*(0.2+0.2*hemi+0.8*d+0.22*f)+vec3(pow(max(dot(n,H),0.0),48.0)*0.16)+uE;float fg=smoothstep(24.0,60.0,length(uEye-vW));gl_FragColor=vec4(mix(col,uFog,fg),uA);}'));
gl.linkProgram(prog);
if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
gl.useProgram(prog);
const U = {}; ['uM', 'uVP', 'uC', 'uE', 'uA', 'uEye', 'uFog'].forEach((k) => { U[k] = gl.getUniformLocation(prog, k); });
const aP = gl.getAttribLocation(prog, 'aP'), aN = gl.getAttribLocation(prog, 'aN');
function mesh(d) { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW); return { b, n: d.length / 6 }; }
const cube = (function () { const d = []; [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]].forEach((n) => { const u = n[1] ? [1,0,0] : [0,1,0]; const v = [n[1]*u[2]-n[2]*u[1], n[2]*u[0]-n[0]*u[2], n[0]*u[1]-n[1]*u[0]]; [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]].forEach((q) => { for (let i = 0; i < 3; i++) d.push(0.5*n[i] + 0.5*q[0]*u[i] + 0.5*q[1]*v[i]); d.push(n[0], n[1], n[2]); }); }); return mesh(d); })();
const cyl = (function () { const d = [], N = 32; for (let i = 0; i < N; i++) { const a0 = i / N * Math.PI * 2, a1 = (i + 1) / N * Math.PI * 2; const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1); d.push(c0*.5,-.5,s0*.5,c0,0,s0, c1*.5,-.5,s1*.5,c1,0,s1, c1*.5,.5,s1*.5,c1,0,s1, c0*.5,-.5,s0*.5,c0,0,s0, c1*.5,.5,s1*.5,c1,0,s1, c0*.5,.5,s0*.5,c0,0,s0); d.push(0,.5,0,0,1,0, c0*.5,.5,s0*.5,0,1,0, c1*.5,.5,s1*.5,0,1,0, 0,-.5,0,0,-1,0, c1*.5,-.5,s1*.5,0,-1,0, c0*.5,-.5,s0*.5,0,-1,0); } return mesh(d); })();
let bound = null;
function bind(m) { if (bound === m) return; bound = m; gl.bindBuffer(gl.ARRAY_BUFFER, m.b); gl.enableVertexAttribArray(aP); gl.vertexAttribPointer(aP, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(aN); gl.vertexAttribPointer(aN, 3, gl.FLOAT, false, 24, 12); }
const MM = new Float32Array(16);
function draw(m, x, y, z, sx, sy, sz, c, e, a, ry) { const co = Math.cos(ry || 0), si = Math.sin(ry || 0); MM[0]=co*sx; MM[1]=0; MM[2]=-si*sx; MM[3]=0; MM[4]=0; MM[5]=sy; MM[6]=0; MM[7]=0; MM[8]=si*sz; MM[9]=0; MM[10]=co*sz; MM[11]=0; MM[12]=x; MM[13]=y; MM[14]=z; MM[15]=1; bind(m); gl.uniformMatrix4fv(U.uM, false, MM); gl.uniform3fv(U.uC, c); gl.uniform3fv(U.uE, e || Z); gl.uniform1f(U.uA, a == null ? 1 : a); gl.drawArrays(gl.TRIANGLES, 0, m.n); }
function persp(fov, a, n, f) { const t = 1 / Math.tan(fov / 2); return [t/a,0,0,0, 0,t,0,0, 0,0,(f+n)/(n-f),-1, 0,0,2*f*n/(n-f),0]; }
function look(e, t) { let zx = e[0]-t[0], zy = e[1]-t[1], zz = e[2]-t[2]; let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l; let xx = zz, xz = -zx; l = Math.hypot(xx, xz) || 1; xx /= l; xz /= l; const xy = 0; const yx = zy*xz - zz*xy, yy = zz*xx - zx*xz, yz = zx*xy - zy*xx; return [xx,yx,zx,0, xy,yy,zy,0, xz,yz,zz,0, -(xx*e[0]+xy*e[1]+xz*e[2]), -(yx*e[0]+yy*e[1]+yz*e[2]), -(zx*e[0]+zy*e[1]+zz*e[2]), 1]; }
function mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k*4 + r] * b[c*4 + k]; o[c*4 + r] = s; } return o; }

const P = (g, p, s, c, e, anim) => ({ g, p, s, c, e, anim });
const S = [], byId = {};
function st(id, name, sub, tag, base, layer, ly, labelY, parts) { const s = { id, name, sub, tag, base, layer, ly, labelY, parts, pos: [base[0], 0, base[1]] }; S.push(s); byId[id] = s; }
st('trigger', 'Intake', 'needs · emails · telemetry', 'orange', [-6.4, 0], [-6.8, 0], 3.4, 2.0, [P(cube,[0,.25,0],[1.3,.5,2.1],C.metal), P(cube,[.1,.53,-.6],[.9,.06,.32],C.dark), P(cube,[.1,.53,0],[.9,.06,.32],C.dark,em(C.orange,.5)), P(cube,[.1,.53,.6],[.9,.06,.32],C.dark), P(cyl,[-.45,1.05,-.8],[.1,1.1,.1],C.steel), P(cyl,[-.45,1.68,-.8],[.24,.16,.24],C.orange,em(C.orange,.9),'pulse')]);
const pods = (opts.agents && opts.agents.length ? opts.agents : [{ id: 'agent', name: 'Agent', sub: '' }]).map((a) => [a.id, a.name, a.sub]);
const podGap = pods.length > 5 ? Math.min(1.3, 7.4 / Math.max(1, pods.length - 1)) : 1.3, podS = pods.length > 5 ? 0.82 : 1;
pods.forEach((q, i) => { const z = -((pods.length - 1) * podGap) / 2 + i * podGap; st(q[0], q[1], q[2], 'orange', [-3.3, z], [-3.8, z * 1.3], 3.4, 1.55, [P(cyl,[0,.06,0],[1*podS,.12,1*podS],C.dark), P(cyl,[0,.2,0],[.84*podS,.06,.84*podS],C.orange,em(C.orange,.55)), P(cyl,[0,.55,0],[.72*podS,.66,.72*podS],C.ivory), P(cyl,[0,.92,0],[.56*podS,.08,.56*podS],C.orange,em(C.orange,.2)), P(cube,[0,1.12,0],[.14,.14,.14],C.orange,em(C.orange,1),'think' + i)]); });
st('gate', 'Gateway', 'permission matrix · policies', 'amber', [0, 0], [0, 0], 1.7, 3.4, [P(cube,[0,.11,0],[1.5,.22,3.3],C.metal), P(cube,[0,1.35,-1.3],[.34,2.5,.34],C.steel), P(cube,[0,1.35,1.3],[.34,2.5,.34],C.steel), P(cube,[0,1.35,-1.11],[.07,2.3,.05],C.amber,em(C.amber,.8)), P(cube,[0,1.35,1.11],[.07,2.3,.05],C.amber,em(C.amber,.8)), P(cube,[0,2.72,0],[.56,.32,3.0],C.amber,em(C.amber,.12)), P(cube,[0,1,0],[.1,.1,2.15],C.amber,em(C.amber,1.2),'scan')].concat([0,1,2,3,4,5].map((k) => P(cube,[.77,.14,-1 + k*.4],[.04,.1,.26],C.amber,em(C.amber,.9),'rule' + k))));
const slabs = []; for (let k = 0; k < 7; k++) { slabs.push(P(cube,[0,.32 + k*.27,0],[1.75,.17,2.35],C.paper,null,k === 6 ? 'post' : null)); slabs.push(P(cube,[0,.215 + k*.27,0],[1.78,.035,2.38],C.blue,em(C.blue,.45))); }
st('ledger', 'Audit ledger', 'SHA-256 hash chain', 'blue', [3.5, 0], [3.5, 0], 0, 2.9, [P(cube,[0,.1,0],[2.1,.2,2.7],C.dark)].concat(slabs));
const outs = [['invoice','Invoices','issued · validated',[P(cube,[0,.18,0],[.72,.04,.96],C.paper), P(cube,[.03,.23,0],[.72,.04,.96],C.paper), P(cube,[-.02,.28,0],[.72,.04,.96],C.paper)]], ['journal','Books','double entry',[P(cube,[0,.33,0],[.82,.32,1],C.paper), P(cube,[-.38,.33,0],[.08,.34,1.02],C.ink)]], ['email','Customers','quotes · comms',[P(cube,[0,.45,0],[.9,.6,.12],C.dark), P(cube,[0,.45,.07],[.8,.48,.02],C.blue,em(C.blue,.7))]], ['bank','Bank','payments · AML',[0,1,2,3].map((k) => P(cyl,[0,.17 + k*.09,0],[.62,.08,.62],C.gold,em(C.gold,.08)))]];
outs.forEach((q, i) => { const z = -2.55 + i * 1.7; st(q[0], q[1], q[2], 'blue', [6.5, z], [6.9, z * 1.1], 0, 1.3, [P(cube,[0,.06,0],[1.15,.12,1.15],C.dark)].concat(q[3])); });
st('board', 'Owner queue', 'escalations · HITL', 'amber', [0, 3.7], [0, 4.1], 1.7, 1.0, [P(cube,[0,.04,0],[1.6,.06,1],C.gatez), P(cube,[0,.12,-.5],[1.6,.1,.05],C.amber,em(C.amber,.8)), P(cube,[0,.12,.5],[1.6,.1,.05],C.amber,em(C.amber,.8)), P(cube,[-.8,.12,0],[.05,.1,1],C.amber,em(C.amber,.8)), P(cube,[.8,.12,0],[.05,.1,1],C.amber,em(C.amber,.8))]);
st('reject', 'Blocked', 'reason stored', 'pink', [0, -3.7], [0, -4.1], 1.7, 1.0, [P(cube,[0,.06,0],[1.5,.12,.9],hex('#2A1A1F')), P(cube,[0,.15,-.45],[1.5,.08,.05],C.pink,em(C.pink,.7)), P(cube,[0,.15,.45],[1.5,.08,.05],C.pink,em(C.pink,.7))]);
const plate = [P(cube,[0,-.2,0],[15.8,.4,9.8],C.plate), P(cube,[-4.7,.005,0],[6.2,.02,9],C.warm), P(cube,[4.7,.005,0],[5.8,.02,9],C.cool), P(cube,[0,.005,0],[2.2,.02,9.2],C.gatez), P(cube,[0,-.12,4.91],[15.4,.05,.03],C.orange,em(C.orange,.9))];
const podIds = pods.map((q) => q[0]), outIds = outs.map((q) => q[0]);

const E = { mode: 'assembled', camName: 'overview', playing: !reduce, t: 0, idle: 0, L: 0, flash: 0, vis: true, drag: null, cur: { th: .78, ph: 1.0, d: 20, t: [0, 1, 0] }, goal: { th: .78, ph: 1.0, d: 20, t: [0, 1, 0] } };
if (reduce) opts.onPlaying(false);
const presets = { overview: { th: .78, ph: 1.0, d: 20, y: 1 }, side: { th: 0.02, ph: 1.3, d: 18, y: 1 }, top: { th: 0, ph: 0.15, d: 21, y: 0 } };
const wrap = (a) => ((a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
E.setCam = (n) => { const p = presets[n]; if (!p) return; E.camName = n; if (E.mode === 'follow') E.mode = 'assembled'; E.goal.th = E.cur.th + wrap(p.th - E.cur.th); E.goal.ph = p.ph; const lay = E.mode === 'layers'; E.goal.d = p.d * (lay ? 1.18 : 1); E.goal.t = [0, lay ? 1.7 : p.y, 0]; };
E.setMode = (m) => { E.mode = m; if (m === 'follow') { E.camName = 'follow'; E.goal.ph = 1.0; } else E.setCam('overview'); };
E.focus = (id) => { const s = byId[id]; if (!s) return; if (E.mode === 'follow') E.mode = 'assembled'; E.camName = 'station'; E.goal.t = [s.pos[0], s.pos[1] + .8, s.pos[2]]; E.goal.d = 8; };

let W = 1, H = 1, VP = null, eye = [0, 0, 0];
function project(x, y, z) { if (!VP) return null; const m = VP; const cx = m[0]*x + m[4]*y + m[8]*z + m[12], cy = m[1]*x + m[5]*y + m[9]*z + m[13], cw = m[3]*x + m[7]*y + m[11]*z + m[15]; if (cw <= 0.01) return null; return [(cx / cw * .5 + .5) * W, (1 - (cy / cw * .5 + .5)) * H, cw]; }
E.pick = (x, y) => { let best = null, bd = 80; S.forEach((s) => { const q = project(s.pos[0], s.pos[1] + .7, s.pos[2]); if (!q) return; const d = Math.hypot(q[0] - x, q[1] - y); if (d < bd) { bd = d; best = s; } }); if (best) { E.focus(best.id); opts.onPick(best.id, E.mode); } };

function at(id, ox, oy, oz) { const s = byId[id]; return [s.pos[0] + ox, s.pos[1] + oy, s.pos[2] + oz]; }
function stopPos(p, k) { if (k === 'trigger') return at('trigger', .1, .75, 0); if (k === 'gin') return at('gate', -1.05, .6, 0); if (k === 'gout') return at('gate', 1.05, .6, 0); if (k === 'ledger') return at('ledger', 0, 2.4, 0); if (k === 'board') return at('board', p.ox, .32, p.oz); if (k === 'reject') return at('reject', p.ox, .3, p.oz * .6); if (podIds.indexOf(k) >= 0) return at(k, 0, 1.42, 0); return at(k, 0, .8, 0); }
const packets = []; for (let i = 0; i < 9; i++) packets.push({ i, alive: false, wait: i * .85, seg: 0, pos: [0, 0, 0] });
function spawn(p) { const r = Math.random(), mx = opts.mix || { post: .8, held: .12 }; p.kind = r < mx.post ? 'post' : r < mx.post + mx.held ? 'held' : 'block'; if (p.i === 0 && E.mode === 'follow') p.kind = 'post'; p.pod = podIds[Math.floor(Math.random() * podIds.length)]; const o = Math.random(); p.out = outIds[o < .4 ? 0 : o < .7 ? 1 : o < .85 ? 2 : 3]; p.ox = (Math.random() - .5) * 1.0; p.oz = (Math.random() - .5) * .5; const s = [{ k: 'trigger', dw: .3 }, { k: p.pod, dw: 1.3 }, { k: 'gin', dw: .15 }]; if (p.kind === 'post') s.push({ k: 'gout', dw: 0, tr: 1.4 }, { k: 'ledger', dw: .45 }, { k: p.out, dw: .7 }); else if (p.kind === 'held') s.push({ k: 'board', dw: 2.6, tr: 1.2 }); else s.push({ k: 'reject', dw: 2.0 }); p.stops = s; p.t = 0; p.alive = true; p.flashed = false; p.seg = 0; p.pos = stopPos(p, 'trigger'); }
function stepPacket(p, dt) { p.t += dt; let t = p.t; const s = p.stops; for (let i = 0; i < s.length; i++) { if (t < s[i].dw) { p.pos = stopPos(p, s[i].k); p.seg = i; return; } t -= s[i].dw; if (i === s.length - 1) break; const tr = s[i + 1].tr || 1.0; if (t < tr) { const f = t / tr, e2 = f * f * (3 - 2 * f); const a = stopPos(p, s[i].k), b = stopPos(p, s[i + 1].k); const hop = s[i + 1].k === 'gout' ? 0 : Math.sin(Math.PI * f) * Math.min(1.2, .25 + Math.hypot(b[0] - a[0], b[2] - a[2]) * .12); p.pos = [a[0] + (b[0] - a[0]) * e2, a[1] + (b[1] - a[1]) * e2 + hop, a[2] + (b[2] - a[2]) * e2]; p.seg = i + .5; return; } t -= tr; } p.alive = false; }
function pcolor(p) { if (p.seg < 2.5) return C.orange; if (p.kind === 'block') return C.pink; if (p.kind === 'held') return C.amber; return p.seg < 3.5 ? C.amber : C.blue; }
function jtext(p) { if (!p.alive) return ['Waiting for the next trigger', 0]; const s = p.seg; if (s < 1) return ['Intake · a new need or event arrived', 1]; if (s < 1.5) return ['Agent reasoning · ' + byId[p.pod].name, 2]; if (s < 2.5) return ['Proposed to the gateway', 2]; if (p.kind === 'held') return ['Escalated to the owner · above the agent limit', 3]; if (p.kind === 'block') return ['Blocked · a rule said no, reason stored', 3]; if (s < 3.5) return ['At the gateway · permission matrix check', 3]; if (s < 4.5) return ['Written to the hash-chained ledger', 4]; return ['Delivered · ' + byId[p.out].name, 5]; }
const tracks = []; podIds.forEach((id) => { tracks.push(['trigger', id, C.orange], [id, 'gate', C.orange]); }); tracks.push(['gate', 'ledger', C.amber], ['gate', 'board', C.amber], ['gate', 'reject', C.pink]); outIds.forEach((id) => tracks.push(['ledger', id, C.blue]));

function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function label(x, y, title, sub, col, on, small) { const f1 = (small ? '600 11px' : '600 12px') + ' Inter, system-ui, sans-serif', f2 = '500 10px "JetBrains Mono", monospace'; ctx.font = f1; const w1 = ctx.measureText(title).width; ctx.font = f2; const w2 = sub ? ctx.measureText(sub).width : 0; const w = Math.max(w1, w2) + 20, h = sub ? 36 : 24, lx = x - w / 2, ly = y - h - 14; ctx.beginPath(); ctx.moveTo(x, ly + h); ctx.lineTo(x, y); ctx.strokeStyle = col; ctx.globalAlpha = .7; ctx.lineWidth = 1; ctx.stroke(); ctx.globalAlpha = 1; rr(lx, ly, w, h, 7); ctx.fillStyle = 'rgba(16,18,21,0.9)'; ctx.fill(); ctx.strokeStyle = on ? '#6EA8FF' : col; ctx.lineWidth = on ? 2 : 1; ctx.stroke(); ctx.fillStyle = '#E8EAED'; ctx.font = f1; ctx.fillText(title, lx + 10, ly + (sub ? 15 : 16)); if (sub) { ctx.fillStyle = '#9AA3AD'; ctx.font = f2; ctx.fillText(sub, lx + 10, ly + 28); } ctx.beginPath(); ctx.arc(x, y, 2.5, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill(); }

function size() { W = Math.max(1, box.clientWidth); H = Math.max(1, box.clientHeight); const dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); ov.width = cv.width; ov.height = cv.height; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
size();
if (window.ResizeObserver) { const ro = new ResizeObserver(size); ro.observe(box); cleanups.push(() => ro.disconnect()); }
if (window.IntersectionObserver) { const io = new IntersectionObserver((en) => { E.vis = en[0].isIntersecting; }, { threshold: 0.01 }); io.observe(box); cleanups.push(() => io.disconnect()); }
const wheel = (e) => { e.preventDefault(); E.goal.d = Math.min(42, Math.max(6, E.goal.d * (1 + e.deltaY * 0.0012))); E.idle = 0; };
ov.addEventListener('wheel', wheel, { passive: false });
cleanups.push(() => ov.removeEventListener('wheel', wheel));
gl.disable(gl.CULL_FACE);
let last = performance.now(), lastJ = '';
const frame = (now) => {
if (disposed) return;
raf = requestAnimationFrame(frame);
const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
if (!E.vis || document.hidden) return;
const t = E.t; if (E.playing) E.t += dt; E.idle += dt;
E.L += ((E.mode === 'layers' ? 1 : 0) - E.L) * (1 - Math.exp(-dt * 3));
const L = E.L;
S.forEach((s) => { s.pos[0] = s.base[0] + (s.layer[0] - s.base[0]) * L; s.pos[1] = s.ly * L; s.pos[2] = s.base[1] + (s.layer[1] - s.base[1]) * L; });
if (E.playing) packets.forEach((p) => { if (!p.alive) { p.wait -= dt; if (p.wait <= 0) spawn(p); return; } stepPacket(p, dt); if (p.kind === 'post' && p.seg >= 4 && !p.flashed) { p.flashed = true; E.flash = 1; } if (!p.alive) { p.wait = .4 + Math.random() * 1.6; const k = p.kind === 'post' ? 'posted' : p.kind === 'held' ? 'held' : 'blocked'; opts.onCount(k); } });
E.flash = Math.max(0, E.flash - dt * 1.6);
const p0 = packets[0];
if (E.mode === 'follow') { const j = jtext(p0); if (j[0] !== lastJ) { lastJ = j[0]; opts.onJourney(j[0], j[1]); } if (p0.alive) { E.goal.t = [p0.pos[0], p0.pos[1], p0.pos[2]]; E.goal.d = 8.5; } }
else if (E.camName === 'overview' && E.idle > 6 && E.playing && !reduce) E.goal.th += dt * 0.05;
const k = 1 - Math.exp(-dt * 3.2); E.cur.th += (E.goal.th - E.cur.th) * k; E.cur.ph += (E.goal.ph - E.cur.ph) * k; E.cur.d += (E.goal.d - E.cur.d) * k; for (let i = 0; i < 3; i++) E.cur.t[i] += (E.goal.t[i] - E.cur.t[i]) * k;
const c = E.cur; eye = [c.t[0] + c.d * Math.sin(c.ph) * Math.sin(c.th), c.t[1] + c.d * Math.cos(c.ph), c.t[2] + c.d * Math.sin(c.ph) * Math.cos(c.th)];
VP = mul(persp(0.62, W / H, 0.1, 140), look(eye, c.t));
gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(C.bg[0], C.bg[1], C.bg[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true);
gl.uniformMatrix4fv(U.uVP, false, VP); gl.uniform3fv(U.uEye, eye); gl.uniform3fv(U.uFog, C.bg);
plate.forEach((q) => draw(q.g, q.p[0], q.p[1], q.p[2], q.s[0], q.s[1], q.s[2], q.c, q.e));
const sw = (a, ph) => .5 + .5 * Math.sin(t * a + ph);
S.forEach((s) => { s.parts.forEach((q) => { let y = q.p[1], e = q.e; const a = q.anim; if (a) { if (a === 'pulse') e = em(C.orange, .3 + .8 * sw(3, 0)); else if (a === 'scan') y = .45 + sw(2.2, 0) * 1.75; else if (a === 'post') e = em(C.blue, E.flash * .9); else if (a.indexOf('think') === 0) { const i = +a.slice(5); e = em(C.orange, .25 + .9 * sw(4, i * 1.3)); y += Math.sin(t * 2 + i) * .04; } else if (a.indexOf('rule') === 0) { const i = +a.slice(4); e = ((t * 2 + i * .35) % 3) > .7 ? em(C.amber, 1) : em(C.amber, .1); } } draw(q.g, s.pos[0] + q.p[0], s.pos[1] + y, s.pos[2] + q.p[2], q.s[0], q.s[1], q.s[2], q.c, e); }); });
tracks.forEach((tr) => { const a = byId[tr[0]].pos, b = byId[tr[1]].pos; const ax = a[0], ay = a[1] + .06, az = a[2], bx = b[0], by = b[1] + .06, bz = b[2]; const len = Math.hypot(bx - ax, by - ay, bz - az); const n = Math.max(3, Math.round(len / .34)); const off = (t * .9) % 1; for (let i = 0; i < n; i++) { const f = (i + off) / n; draw(cube, ax + (bx - ax) * f, ay + (by - ay) * f, az + (bz - az) * f, .07, .03, .07, tr[2], em(tr[2], .45)); } });
packets.forEach((p) => { if (!p.alive) return; const col = pcolor(p); const big = E.mode === 'follow' && p.i === 0 ? 1.35 : 1; draw(cube, p.pos[0], p.pos[1] + Math.sin(t * 5 + p.i) * .02, p.pos[2], .36 * big, .07 * big, .48 * big, col, em(col, .55), 1, .18); });
if (L > .02) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); draw(cube, -4.9, 3.38, 0, 6.6, .03, 10.2, C.orange, em(C.orange, .2), .1 * L); draw(cube, 0, 1.68, 0, 2.4, .03, 10.6, C.amber, em(C.amber, .2), .12 * L); gl.depthMask(true); gl.disable(gl.BLEND); }
ctx.clearRect(0, 0, W, H);
const labs = []; S.forEach((s) => { const q = project(s.pos[0], s.pos[1] + s.labelY, s.pos[2]); if (q) labs.push([q, s]); }); labs.sort((a, b) => b[0][2] - a[0][2]);
const selId = opts.getSelected();
labs.forEach((r) => { const s = r[1], q = r[0], on = s.id === selId, pod = podIds.indexOf(s.id) >= 0; label(q[0], q[1], s.name, pod && !on ? '' : s.sub, TAG[s.tag], on, pod); });
if (L > .5) { ctx.globalAlpha = Math.min(1, (L - .5) * 2); [[-8.2, 3.4, 5.1, 'SOFT LAYER · agents propose', '#FF7A45'], [-1.2, 1.7, 5.3, 'GATEWAY · policies decide', '#F2C14E'], [-7.9, 0, 4.9, 'HARD LAYER · ledger disposes', '#FFC700']].forEach((d) => { const q = project(d[0], d[1], d[2]); if (!q) return; ctx.font = '500 11px "JetBrains Mono", monospace'; ctx.fillStyle = d[4]; ctx.fillText(d[3], q[0], q[1]); }); ctx.globalAlpha = 1; }
if (E.mode === 'follow' && p0.alive) { const q = project(p0.pos[0], p0.pos[1], p0.pos[2]); if (q) { ctx.beginPath(); ctx.arc(q[0], q[1], 18 + Math.sin(t * 4) * 2, 0, Math.PI * 2); ctx.strokeStyle = '#E8EAED'; ctx.lineWidth = 2; ctx.stroke(); ctx.font = '500 11px "JetBrains Mono", monospace'; ctx.fillStyle = '#E8EAED'; ctx.fillText(opts.followLabel || 'TRACE', q[0] + 24, q[1] - 10); } }
};
raf = requestAnimationFrame(frame);

E.dispose = () => { disposed = true; cancelAnimationFrame(raf); cleanups.forEach((f) => f()); };
return E;
}
