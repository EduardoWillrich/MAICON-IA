/* Cérebro da IA — rede neural em canvas (nós se movem; cena fixa) */

type Grupo = "agentes" | "dados" | "modelo" | "aprendizado";
type RGB = [number, number, number];
type Kind = "core" | "L" | "n";

export type NoRede = {
  id: string;
  cor: Grupo;
  x: number;
  y: number;
  espaco: readonly [number, number, number];
};

interface Point3D {
  x: number; y: number; z: number;
  ph: number;
  k?: Kind;
  sx: number; sy: number; s: number; z2: number; fog: number;
}

interface Node3D extends Point3D {
  id: number;
  k: Kind;
  no?: NoRede;
  g: Grupo;
  c: RGB;
  adj: Node3D[];
}

interface Edge { a: Node3D; b: Node3D; strong: boolean }
interface Pulse { a: Node3D; b: Node3D; c: RGB; hop: number; sp: number; big: boolean; t: number }
const COLORS: Record<Grupo, RGB> = {
  agentes: [52, 211, 153],
  dados: [96, 165, 250],
  modelo: [251, 113, 133],
  aprendizado: [167, 139, 250],
};

export function montarRedeCerebro(
  cv: HTMLCanvasElement,
  botoes: ReadonlyMap<string, HTMLButtonElement>,
  centro: NoRede,
  externos: readonly NoRede[],
) {
  const NEURON_COUNT = 430;
  const DUST_COUNT = 110;
  const FOCAL = 1700;
  const YAW = -0.18;
  const PITCH = -0.12;
  const MAX_PULSES = 130;

  const ctx = cv.getContext("2d");
  if (!ctx) return;
  const contexto = ctx;

  const rnd = Math.random;

  /* ---------- Construção do grafo ---------- */
  const nodes: Node3D[] = [];
  const edges: Edge[] = [];
  const edgeKeys = new Set<string>();
  let uid = 0;

  const makeNode = (p: Pick<Node3D, "x" | "y" | "z" | "k" | "no" | "g" | "c">): Node3D => ({
    ...p, id: uid++, adj: [], ph: rnd() * 6.28, sx: 0, sy: 0, s: 1, z2: 0, fog: 1,
  });

  const core = makeNode({ x: 0, y: 0, z: 0, k: "core", no: centro, g: centro.cor, c: COLORS[centro.cor] });
  nodes.push(core);

  const labeled = externos.map(no => {
    const [x, y, z] = no.espaco;
    const n = makeNode({ x, y, z, k: "L", no, g: no.cor, c: COLORS[no.cor] });
    nodes.push(n);
    return n;
  });

  // Neurônios: dois hemisférios, mais densos perto da superfície.
  const neurons: Node3D[] = [];
  const WHITE_BLUE: RGB = [190, 205, 255];
  for (let i = 0; i < NEURON_COUNT; i++) {
    let ux: number, uy: number, uz: number, d: number;
    do {
      ux = rnd() * 2 - 1; uy = rnd() * 2 - 1; uz = rnd() * 2 - 1;
      d = ux * ux + uy * uy + uz * uz;
    } while (d > 1 || d < 0.02);
    d = Math.sqrt(d);
    ux /= d; uy /= d; uz /= d;

    const rr = 0.55 + 0.45 * Math.pow(rnd(), 0.4);
    const x = ux * 230 * rr + (ux > 0 ? 10 : -10); // fissura entre hemisférios
    const y = uy * (uy > 0 ? 125 : 165) * rr;
    const z = uz * 150 * rr;

    // Cor do neurônio = grupo mais próximo
    let best = labeled[0];
    let bestDist = Infinity;
    for (const l of labeled) {
      const dd = (l.x - x) ** 2 + (l.y - y) ** 2 + (l.z - z) ** 2;
      if (dd < bestDist) { bestDist = dd; best = l; }
    }
    const t = 0.62;
    const c = best.c.map((v, k) => Math.round(v * t + WHITE_BLUE[k] * (1 - t))) as RGB;

    const n = makeNode({ x, y, z, k: "n", g: best.g, c });
    nodes.push(n);
    neurons.push(n);
  }

  const link = (a: Node3D, b: Node3D, strong: boolean): void => {
    const key = a.id < b.id ? `${a.id}-${b.id}` : `${b.id}-${a.id}`;
    if (edgeKeys.has(key)) return;
    edgeKeys.add(key);
    edges.push({ a, b, strong });
    a.adj.push(b);
    b.adj.push(a);
  };

  const nearest = (p: Node3D, pool: Node3D[], k: number): Node3D[] =>
    pool
      .filter((q) => q !== p)
      .map((q): [number, Node3D] => [(p.x - q.x) ** 2 + (p.y - q.y) ** 2 + (p.z - q.z) ** 2, q])
      .sort((u, v) => u[0] - v[0])
      .slice(0, k)
      .map((u) => u[1]);

  neurons.forEach((n) => nearest(n, neurons, 3).forEach((m) => link(n, m, false)));
  labeled.forEach((l) => {
    link(l, core, true);
    nearest(l, neurons, 3).forEach((m) => link(l, m, true));
  });
  nearest(core, neurons, 8).forEach((m) => link(core, m, true));

  const dust: Point3D[] = Array.from({ length: DUST_COUNT }, () => ({
    x: (rnd() * 2 - 1) * 900, y: (rnd() * 2 - 1) * 600, z: (rnd() * 2 - 1) * 800,
    ph: rnd() * 6.28, sx: 0, sy: 0, s: 1, z2: 0, fog: 1,
  }));

  /* ---------- Tamanho e escala ---------- */
  let W = 0, H = 0, cx = 0, cy = 0, zoom = 1;
  let T = 0;
  let last: number | undefined;
  let paused = true;
  let request: number | undefined;
  let hover: string | undefined;

  function agendar(): void {
    request ??= requestAnimationFrame(frame);
  }

  function resize(): void {
    const { width, height } = cv.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = width;
    H = height;
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    contexto.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx = W / 2;
    cy = H / 2;
    zoom = Math.min(W / 920, H / 680);
    agendar();
  }

  const observador = new ResizeObserver(resize);
  observador.observe(cv);
  resize();

  let tLabel = 0, tCore = 0, tNeuron = 0;
  const pulses: Pulse[] = [];

  const pick = <T,>(arr: T[]): T | undefined => arr[(rnd() * arr.length) | 0];
  const rgba = (c: RGB, a: number): string => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const brighten = (c: RGB, v: number): RGB => c.map((n) => Math.min(255, n + v)) as RGB;

  const pulse = (a: Node3D, b: Node3D, c: RGB, hop: number, sp: number, big: boolean): void => {
    if (pulses.length < MAX_PULSES) pulses.push({ a, b, c, hop, sp, big, t: 0 });
  };

  /* ---------- Projeção (cena fixa; só os nós oscilam) ---------- */
  const cyw = Math.cos(YAW), syw = Math.sin(YAW), cpt = Math.cos(PITCH), spt = Math.sin(PITCH);

  function project(p: Point3D): void {
    const amp = p.k === "L" ? 14 : p.k === "core" ? 5 : p.k === "n" ? 7 : 0;
    const ox = p.x + amp * Math.sin(T * 0.7 + p.ph);
    const oy = p.y + amp * Math.cos(T * 0.9 + p.ph * 1.3);
    const oz = p.z + amp * Math.sin(T * 0.6 + p.ph * 0.7);
    const x1 = ox * cyw + oz * syw;
    const z1 = -ox * syw + oz * cyw;
    const y1 = oy * cpt - z1 * spt;
    const z2 = oy * spt + z1 * cpt;
    const s = FOCAL / (FOCAL + z2);
    p.sx = cx + x1 * s * zoom;
    p.sy = cy + y1 * s * zoom;
    p.s = s;
    p.z2 = z2;
    p.fog = 0.15 + 0.85 * Math.min(1, Math.max(0, 0.5 - z2 / 700));
  }

  /* ---------- Desenho ---------- */
  function posicionarBotao(n: Node3D): void {
    if (!n.no) return;
    const botao = botoes.get(n.no.id);
    if (!botao) return;
    const margemX = botao.offsetWidth / 2 + 2;
    const margemY = botao.offsetHeight / 2 + 2;
    if (W < 580) {
      n.sx = W * n.no.x / 100 + Math.sin(T * .7 + n.ph) * 2;
      n.sy = H * n.no.y / 100 + Math.cos(T * .9 + n.ph) * 2;
    }
    n.sx = Math.min(Math.max(n.sx, margemX), W - margemX);
    n.sy = Math.min(Math.max(n.sy, margemY), H - margemY);
    botao.style.left = n.sx + "px";
    botao.style.top = n.sy + "px";
  }

  function drawPulses(dt: number): void {
    for (let i = pulses.length - 1; i >= 0; i--) {
      const p = pulses[i];
      if (!paused) p.t += dt * p.sp;

      if (p.t >= 1) {
        pulses.splice(i, 1);
        if (p.b.k === "core") {
          for (let k = 0; k < 2; k++) {
            const m = pick(p.b.adj);
            if (m) pulse(p.b, m, p.c, 2, 1.1, false);
          }
        } else if (p.hop < 7 && rnd() < 0.88) {
          const m = pick(p.b.adj.filter((q) => q !== p.a));
          if (m) pulse(p.b, m, p.c, p.hop + 1, 1.5, false);
        }
        continue;
      }

      const { a, b, t } = p;
      const x = a.sx + (b.sx - a.sx) * t;
      const y = a.sy + (b.sy - a.sy) * t;
      const t0 = Math.max(0, t - 0.14);
      const x0 = a.sx + (b.sx - a.sx) * t0;
      const y0 = a.sy + (b.sy - a.sy) * t0;
      const f = Math.min(1, Math.min(a.fog, b.fog) + 0.1);
      const r = (p.big ? 3.2 : 1.8) * zoom * (a.s + b.s) / 2;

      const trail = contexto.createLinearGradient(x0, y0, x, y);
      trail.addColorStop(0, rgba(p.c, 0));
      trail.addColorStop(1, rgba(p.c, f));
      contexto.strokeStyle = trail;
      contexto.lineWidth = r * 0.9;
      contexto.beginPath(); contexto.moveTo(x0, y0); contexto.lineTo(x, y); contexto.stroke();

      const head = contexto.createRadialGradient(x, y, 0, x, y, r * 4);
      head.addColorStop(0, rgba(brighten(p.c, 70), f));
      head.addColorStop(1, rgba(p.c, 0));
      contexto.fillStyle = head;
      contexto.beginPath(); contexto.arc(x, y, r * 4, 0, 6.28); contexto.fill();
    }
  }

  function frame(now: number): void {
    request = undefined;
    if (W <= 0 || H <= 0) return;
    const dt = last === undefined ? 0 : Math.min(.05, (now - last) / 1000);
    last = now;

    if (!paused) {
      T += dt; tLabel += dt; tCore += dt; tNeuron += dt;
      if (tLabel > 0.45) {
        tLabel = 0;
        const l = pick(labeled);
        if (l) pulse(l, core, l.c, 0, 0.75, true);
      }
      if (tCore > 1.1) {
        tCore = 0;
        const l = pick(labeled);
        if (l) pulse(core, l, l.c, 0, 0.65, true);
      }
      if (tNeuron > 0.1) {
        tNeuron = 0;
        const n = pick(neurons);
        const m = n && pick(n.adj);
        if (n && m) pulse(n, m, n.c, 0, 1.6, false);
      }
    }

    nodes.forEach(project);
    dust.forEach(project);
    posicionarBotao(core);
    labeled.forEach(posicionarBotao);

    contexto.clearRect(0, 0, W, H);
    contexto.globalCompositeOperation = "lighter";

    // poeira de fundo
    for (const d of dust) {
      const a = d.fog * 0.35 * (0.6 + 0.4 * Math.sin(T * 1.2 + d.ph));
      contexto.fillStyle = `rgba(200,210,255,${a})`;
      contexto.beginPath(); contexto.arc(d.sx, d.sy, 0.6 + d.s * 0.7, 0, 6.28); contexto.fill();
    }

    // conexões
    for (const e of edges) {
      const { a, b } = e;
      const hv = hover !== undefined && (a.no?.id === hover || b.no?.id === hover);
      const alpha = Math.min(a.fog, b.fog) * (hv ? 0.7 : e.strong ? 0.24 : 0.12);
      contexto.strokeStyle = rgba(e.strong ? (a.k === "n" ? b.c : a.c) : a.c, alpha);
      contexto.lineWidth = (hv ? 1.8 : e.strong ? 1.1 : 0.7) * Math.min(a.s, b.s) * zoom;
      contexto.beginPath(); contexto.moveTo(a.sx, a.sy); contexto.lineTo(b.sx, b.sy); contexto.stroke();
    }

    // neurônios
    for (const n of neurons) {
      const twinkle = 0.65 + 0.35 * Math.sin(T * 1.6 + n.ph);
      contexto.fillStyle = rgba(n.c, n.fog * 0.85 * twinkle);
      contexto.beginPath(); contexto.arc(n.sx, n.sy, (1.1 + n.s * 1.3) * zoom, 0, 6.28); contexto.fill();
    }

    drawPulses(dt);

    // halo fixo do núcleo
    const R = 170 * core.s * zoom;
    const halo = contexto.createRadialGradient(core.sx, core.sy, 0, core.sx, core.sy, R);
    halo.addColorStop(0, "rgba(251,113,133,.425)");
    halo.addColorStop(0.5, "rgba(167,139,250,.1)");
    halo.addColorStop(1, "rgba(0,0,0,0)");
    contexto.fillStyle = halo;
    contexto.fillRect(core.sx - R, core.sy - R, R * 2, R * 2);

    if (!paused) agendar();
  }

  return {
    pausar(pausa: boolean) {
      if (paused === pausa) return;
      paused = pausa;
      last = undefined;
      agendar();
    },
    destacar(id?: string) {
      hover = id;
      agendar();
    },
    destruir() {
      observador.disconnect();
      if (request !== undefined) cancelAnimationFrame(request);
    },
  };
}
