// Contatos do formulário: lista, muda a situação, anota e apaga.
import { db } from '@/lib/painel/db';
import { STATUS_LEAD } from '@/lib/painel/leads';
import { json, protegida } from '@/lib/painel/sessao';

export const dynamic = 'force-dynamic';
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export const GET = protegida(async (req) => {
  const ini = new Date(req.nextUrl.searchParams.get('ini') ?? ''), fim = new Date(req.nextUrl.searchParams.get('fim') ?? '');
  if (isNaN(+ini) || isNaN(+fim)) return json({ erro: 'Período inválido.' }, 400);
  const { rows } = await (await db()).query(
    `SELECT id, ts, nome, telefone, servico, perfil, cta_origin, origem, utm_campaign, utm_term, na_planilha, status, nota, importado
     FROM leads WHERE ts >= $1 AND ts < $2 ORDER BY ts DESC LIMIT 2000`, [ini, fim]);
  return json({ leads: rows });
});

export const PATCH = protegida(async (req) => {
  const c = await req.json().catch(() => null);
  if (!UUID.test(c?.id ?? '')) return json({ erro: 'Contato inválido.' }, 400);
  const status = c.status ?? null, nota = typeof c.nota === 'string' ? c.nota.trim().slice(0, 500) : null;
  if (status !== null && !STATUS_LEAD.includes(status)) return json({ erro: 'Situação inválida.' }, 400);
  const { rowCount } = await (await db()).query(
    'UPDATE leads SET status = coalesce($2, status), nota = coalesce($3, nota) WHERE id = $1', [c.id, status, nota]);
  return rowCount ? json({ ok: true }) : json({ erro: 'Contato não encontrado.' }, 404);
});

export const DELETE = protegida(async (req) => {
  const id = req.nextUrl.searchParams.get('id') ?? '';
  if (!UUID.test(id)) return json({ erro: 'Contato inválido.' }, 400);
  await (await db()).query('DELETE FROM leads WHERE id = $1', [id]);
  return json({ ok: true });
});
