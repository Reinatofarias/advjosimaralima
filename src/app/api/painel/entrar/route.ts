import { NextRequest } from 'next/server';
import { db, limparAntigos } from '@/lib/painel/db';
import { COOKIE, criarSessao, hashIp, json, painelConfigurado, senhaConfere } from '@/lib/painel/sessao';

export const dynamic = 'force-dynamic';
const LIMITE = 5; // tentativas erradas a cada 15 minutos

export async function POST(req: NextRequest) {
  if (!painelConfigurado()) return json({ erro: 'O painel ainda não foi configurado.' }, 503);
  try {
    const pool = await db();
    const ip = hashIp(req);
    // A tentativa é registrada antes de conferir a senha e só deixa de contar se a senha estiver certa.
    const { rows } = await pool.query(
      `WITH nova AS (INSERT INTO tentativas_login (ip_hash) VALUES ($1))
       SELECT count(*)::int AS n FROM tentativas_login WHERE ip_hash = $1 AND NOT ok AND ts > now() - interval '15 minutes'`, [ip]);
    if (rows[0].n >= LIMITE) return json({ erro: 'Muitas tentativas. Aguarde 15 minutos e tente de novo.' }, 429);

    const corpo = await req.json().catch(() => null);
    if (!senhaConfere(corpo?.senha)) {
      await new Promise((r) => setTimeout(r, 900));
      return json({ erro: 'Senha incorreta.' }, 401);
    }
    await pool.query('UPDATE tentativas_login SET ok = true WHERE ip_hash = $1', [ip]);
    await limparAntigos(pool);
    const s = criarSessao();
    const r = json({ ok: true });
    r.cookies.set(COOKIE, s.valor, { path: '/', httpOnly: true, secure: true, sameSite: 'strict', maxAge: s.maxAge });
    return r;
  } catch (e) {
    console.error('[painel] entrar', (e as Error).message);
    return json({ erro: 'Não foi possível entrar agora. Tente de novo em instantes.' }, 500);
  }
}
