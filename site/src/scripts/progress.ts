// Progreso de estudio: solo en el navegador (localStorage). No se envía a ningún servidor ni se asocia a ninguna cuenta.
// Formato: { done: { "diseno/mercado/casos": "2026-12-12" }, last: { route, at } }. Una pieza = una página de unidad.
const KEY = 'networking-progress';

export type Score = { ok: number; total: number; at: string };
export type State = { done: Record<string, string>; last?: { route: string; at: string }; scores?: Record<string, Score> };

const today = () => new Date().toISOString().slice(0, 10);

export function available(): boolean {
  try {
    localStorage.setItem(KEY + '-test', '1');
    localStorage.removeItem(KEY + '-test');
    return true;
  } catch {
    return false;
  }
}

export function read(): State {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');
    const done: Record<string, string> = {};
    if (s && typeof s.done === 'object' && s.done) for (const [k, v] of Object.entries(s.done)) if (typeof v === 'string') done[k] = v;
    const last = s?.last && typeof s.last.route === 'string' ? { route: s.last.route as string, at: String(s.last.at ?? '') } : undefined;
    const scores: Record<string, Score> = {};
    if (s && typeof s.scores === 'object' && s.scores)
      for (const [k, v] of Object.entries<any>(s.scores)) if (v && Number.isFinite(v.ok) && Number.isFinite(v.total)) scores[k] = { ok: v.ok, total: v.total, at: String(v.at ?? '') };
    return { done, last, scores };
  } catch {
    return { done: {} };
  }
}

function write(s: State) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* sin almacenamiento: no se guarda */
  }
  dispatchEvent(new CustomEvent('progress:change'));
}

export function setDone(routes: string[], value: boolean) {
  const s = read();
  for (const r of routes) {
    if (value) s.done[r] = s.done[r] ?? today();
    else delete s.done[r];
  }
  write(s);
}

export function visit(route: string) {
  const s = read();
  s.last = { route, at: today() };
  write(s);
}

/** Último resultado de un test (solo en este navegador). */
export function saveScore(route: string, ok: number, total: number) {
  const s = read();
  s.scores = { ...s.scores, [route]: { ok, total, at: today() } };
  write(s);
}

export function reset() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nada que borrar */
  }
  dispatchEvent(new CustomEvent('progress:change'));
}

/** Avisa de cambios hechos en esta pestaña o en otra del mismo navegador. */
export function onChange(fn: () => void) {
  addEventListener('progress:change', fn);
  addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) fn(); });
}
