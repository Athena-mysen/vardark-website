// Statistikk for den private siden /slekt/ (Cloudflare Pages Function + D1, binding DB).
// Lagrer bare summer per dag: ingen IP-adresse, ingen informasjonskapsler, ingen besøks-ID.
// POST { t, h: [[hva, verdi], …] }        → teller. t er avledet av nøkkelen i lenken, så bare den som har lenken kan telle.
// POST { h: [['lenke', 'mangler|feil|nett']] } → teller lenker som ikke virker (uten t).
// GET  ?dager=30, Authorization: Bearer … → tallene, bare for eieren.
interface Env { DB: D1Database }
const MAAL_HASH = '9ffbe137fcbac3616f55e7a4530f16d64434507be1fd62f6f4dac1aecc8e3080';
const TALL_HASH = '88e9d658877d89745d9880159cea216f3cf0201239474fa5d0c811292eeebd4f';
const HVA = new Set(['besok', 'time', 'enhet', 'system', 'inngang', 'last', 'flyt', 'person', 'steg', 'knapp', 'sok', 'kilde', 'gjorde', 'tid', 'feil']);
const VERDI = /^[\wæøåÆØÅ .,:;()'+−–-]{1,80}$/;
// Tak per døgn for alle tellinger til sammen. Holder D1-skrivingen (og databasen kommentarene deler) innenfor normal bruk hvis noen misbruker POST.
const DAGSTAK = 20000;
const TABELL = 'CREATE TABLE IF NOT EXISTS slekt_maaling (dag TEXT NOT NULL, hva TEXT NOT NULL, verdi TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (dag, hva, verdi))';

const svar = (status: number, data?: unknown) =>
  new Response(data === undefined ? null : JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
const hash = async (s: string) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const dag = (forskyv = 0) => new Date(Date.now() + forskyv * 864e5).toLocaleDateString('sv-SE', { timeZone: 'Europe/Oslo' });

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  // Nettlesere sender alltid Origin på POST. Det er ikke tilgangskontroll, men stopper skriving fra andre nettsteder.
  if (request.headers.get('Origin') !== new URL(request.url).origin) return svar(403);
  const lengde = Number(request.headers.get('Content-Length'));
  if (!lengde) return svar(411);
  if (lengde > 12000) return svar(413);
  const tekst = await request.text();
  if (tekst.length > 12000) return svar(413);
  let d: { t?: unknown; h?: unknown };
  try { d = JSON.parse(tekst); } catch { return svar(400); }
  if (!d || !Array.isArray(d.h) || d.h.length > 60) return svar(400);
  const eier = typeof d.t === 'string' && (await hash(d.t)) === MAAL_HASH;
  const sum = new Map<string, [string, string, number]>();
  for (const x of d.h) {
    if (!Array.isArray(x) || typeof x[0] !== 'string' || typeof x[1] !== 'string') continue;
    const [hva, verdi] = x as [string, string];
    if (!(hva === 'lenke' ? ['mangler', 'feil', 'nett'].includes(verdi) : eier && HVA.has(hva) && VERDI.test(verdi))) continue;
    const k = `${hva}|${verdi}`, r = sum.get(k);
    if (r) r[2]++; else sum.set(k, [hva, verdi, 1]);
  }
  if (!sum.size) return svar(400);
  const inn = env.DB.prepare('INSERT INTO slekt_maaling (dag, hva, verdi, n) VALUES (?, ?, ?, ?) ON CONFLICT (dag, hva, verdi) DO UPDATE SET n = n + excluded.n');
  const i = dag();
  // Reserver plass under taket i én setning (D1 kjører skrivinger etter hverandre), så samtidige kall ikke kan gå forbi taket.
  const antall = [...sum.values()].reduce((s, [, , n]) => s + n, 0);
  const [, reservert] = await env.DB.batch([
    env.DB.prepare(TABELL),
    env.DB.prepare("INSERT INTO slekt_maaling (dag, hva, verdi, n) VALUES (?, '_tak', '', ?) ON CONFLICT (dag, hva, verdi) DO UPDATE SET n = slekt_maaling.n + excluded.n WHERE slekt_maaling.n + excluded.n <= ? RETURNING n").bind(i, antall, DAGSTAK),
  ]);
  if (!reservert.results?.length) return svar(429);
  await env.DB.batch([...sum.values()].map(([hva, verdi, n]) => inn.bind(i, hva, verdi, n)));
  return svar(204);
};

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const t = request.headers.get('Authorization')?.replace(/^Bearer /, '') ?? '';
  if ((await hash(t)) !== TALL_HASH) return svar(401, { feil: 'Ikke tilgang' });
  const dager = Math.min(400, Math.max(1, Number(new URL(request.url).searchParams.get('dager')) || 30));
  await env.DB.prepare(TABELL).run();
  const { results } = await env.DB.prepare("SELECT dag, hva, verdi, n FROM slekt_maaling WHERE dag > ? AND hva <> '_tak' ORDER BY dag").bind(dag(-dager)).all();
  return svar(200, { idag: dag(), rader: results });
};
