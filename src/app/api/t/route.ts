// Recebe a medição da página (visita, clique, formulário, tempo, rolagem).
// Não guarda IP, nome nem telefone: só um identificador aleatório do navegador.
import { NextRequest } from 'next/server';
import { db, temBanco } from '@/lib/painel/db';
import { origemDe } from '@/lib/painel/origem';

export const dynamic = 'force-dynamic';

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp\/|headless|lighthouse|pingdom|uptime|curl|wget|python|axios|node-fetch|go-http/i;
const TIPOS = new Set(['view', 'clique', 'inicio', 'lead', 'tempo', 'rolagem']);
const corta = (v: unknown, n: number) => (typeof v === 'string' && v ? v.slice(0, n) : null);

function lerUA(ua: string) {
  const dispositivo = /ipad|tablet/i.test(ua) ? 'Tablet' : /mobi|android|iphone/i.test(ua) ? 'Celular' : 'Computador';
  const so = /iphone|ipad/i.test(ua) ? 'iOS' : /android/i.test(ua) ? 'Android' : /windows/i.test(ua) ? 'Windows'
    : /mac os/i.test(ua) ? 'macOS' : /linux/i.test(ua) ? 'Linux' : 'Outro';
  const app = /instagram/i.test(ua) ? 'Instagram' : /fban|fbav|fb_iab/i.test(ua) ? 'Facebook' : null;
  const navegador = app ? `App ${app}` : /\bGSA\//.test(ua) ? 'App Google' : /edg\//i.test(ua) ? 'Edge' : /samsungbrowser/i.test(ua) ? 'Samsung Internet'
    : /opr\/|opera/i.test(ua) ? 'Opera' : /firefox|fxios/i.test(ua) ? 'Firefox' : /crios|chrome/i.test(ua) ? 'Chrome'
    : /safari/i.test(ua) ? 'Safari' : 'Outro';
  return { dispositivo, so, navegador, app };
}

const vazio = () => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });

export async function POST(req: NextRequest) {
  const ua = req.headers.get('user-agent') ?? '';
  if (!temBanco() || !ua || BOT.test(ua)) return vazio();
  try {
    const texto = await req.text();
    if (texto.length > 16384) return vazio();
    const lista = JSON.parse(texto)?.e;
    if (!Array.isArray(lista)) return vazio();
    const u = lerUA(ua);
    const cidade = req.headers.get('x-vercel-ip-city');
    const geo = [
      corta(req.headers.get('x-vercel-ip-country'), 4),
      corta(req.headers.get('x-vercel-ip-country-region'), 8),
      corta(cidade && decodeURIComponent(cidade), 80),
    ];
    const previa = Boolean(process.env.VERCEL_ENV) && process.env.VERCEL_ENV !== 'production';
    const pool = await db();
    for (const e of lista.slice(0, 20)) {
      if (!e || !TIPOS.has(e.tipo)) continue;
      const valor = Number.isFinite(e.valor) ? Math.max(0, Math.min(86400, Math.round(e.valor))) : null;
      const ref = corta(e.ref, 120), fonte = corta(e.us, 60), meio = corta(e.um, 60);
      await pool.query(
        `INSERT INTO eventos (tipo, alvo, valor, visitante, sessao, novo, pagina, origem, ref_host, utm_source, utm_medium,
           utm_campaign, utm_content, dispositivo, so, navegador, pais, estado, cidade, interno, utm_term)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)`,
        [e.tipo, corta(e.alvo, 60), valor, corta(e.v, 40), corta(e.s, 40), e.novo === true, corta(e.p, 120),
          origemDe({ anuncio: e.ads === true, utm_source: fonte, utm_medium: meio, ref_host: ref, app: u.app }),
          ref, fonte, meio, corta(e.uc, 100), corta(e.ux, 100), u.dispositivo, u.so, u.navegador, ...geo, previa || e.interno === true, corta(e.ut, 100)]);
    }
  } catch (e) {
    console.error('[t] falha ao gravar evento', (e as Error).message);
  }
  return vazio();
}
