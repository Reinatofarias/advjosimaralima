// Números do Google Ads. Vêm do Origo OS, que os recebe do script instalado no Google Ads.
// O site se identifica com o token OIDC da Vercel; nenhuma chave do Google fica aqui.
import { getVercelOidcToken } from '@vercel/oidc';
import { json, protegida } from '@/lib/painel/sessao';

export const dynamic = 'force-dynamic';
const ORIGEM = process.env.ORIGO_ORIGEM || 'https://os.origocompany.org/api/metricas';

export const GET = protegida(async () => {
  try {
    const r = await fetch(`${ORIGEM}/google?desde=2026-01-01`, {
      headers: { Authorization: `Bearer ${await getVercelOidcToken()}` },
      cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000),
    });
    const d = await r.json().catch(() => null);
    if (!r.ok || !Array.isArray(d?.dias)) throw new Error(d?.erro ?? `Origo OS respondeu ${r.status}`);
    return json(d);
  } catch (e) {
    console.error('[painel] google', (e as Error).message);
    return json({ erro: 'Os números do Google Ads não puderam ser lidos agora.' }, 502);
  }
});
