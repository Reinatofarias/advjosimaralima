// Contatos do formulário: lista, muda a situação, anota e apaga.
import { db } from '@/lib/painel/db';
import { MOTIVOS, STATUS_LEAD } from '@/lib/painel/leads';
import { json, protegida } from '@/lib/painel/sessao';

export const dynamic = 'force-dynamic';
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export const GET = protegida(async (req) => {
  const ini = new Date(req.nextUrl.searchParams.get('ini') ?? ''), fim = new Date(req.nextUrl.searchParams.get('fim') ?? '');
  if (isNaN(+ini) || isNaN(+fim)) return json({ erro: 'Período inválido.' }, 400);
  const { rows } = await (await db()).query(
    `SELECT id, ts, nome, telefone, servico, perfil, cta_origin, origem, utm_campaign, utm_term, na_planilha, status, nota, importado, valor::float8 AS valor, motivo
     FROM leads WHERE ts >= $1 AND ts < $2 ORDER BY ts DESC LIMIT 2000`, [ini, fim]);
  return json({ leads: rows });
});

export const PATCH = protegida(async (req) => {
  const c = await req.json().catch(() => null);
  if (!UUID.test(c?.id ?? '')) return json({ erro: 'Contato inválido.' }, 400);
  const status = c.status ?? null, nota = typeof c.nota === 'string' ? c.nota.trim().slice(0, 500) : null;
  if (status !== null && !STATUS_LEAD.includes(status)) return json({ erro: 'Situação inválida.' }, 400);
  // valor e motivo: null apaga; ausente mantém
  const valor = c.valor ?? null, motivo = c.motivo || null;
  if (valor !== null && !(typeof valor === 'number' && valor >= 0 && valor < 1e8)) return json({ erro: 'Valor inválido.' }, 400);
  if (motivo !== null && !MOTIVOS.includes(motivo)) return json({ erro: 'Motivo inválido.' }, 400);
  // respondido_em marca a primeira saída de "novo"; nos importados a hora real do retorno não é conhecida
  const { rowCount } = await (await db()).query(
    `UPDATE leads SET status = coalesce($2, status), nota = coalesce($3, nota),
       valor = CASE WHEN $4 THEN $5::numeric ELSE valor END, motivo = CASE WHEN $6 THEN $7 ELSE motivo END,
       respondido_em = CASE WHEN $2 = 'novo' THEN NULL
         WHEN $2 IS NOT NULL AND $2 <> 'teste' AND status = 'novo' AND NOT importado THEN coalesce(respondido_em, now()) ELSE respondido_em END
     WHERE id = $1`, [c.id, status, nota, 'valor' in c, valor, 'motivo' in c, motivo]);
  return rowCount ? json({ ok: true }) : json({ erro: 'Contato não encontrado.' }, 404);
});

export const DELETE = protegida(async (req) => {
  const id = req.nextUrl.searchParams.get('id') ?? '';
  if (!UUID.test(id)) return json({ erro: 'Contato inválido.' }, 400);
  await (await db()).query('DELETE FROM leads WHERE id = $1', [id]);
  return json({ ok: true });
});
