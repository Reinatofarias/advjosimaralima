import { db, temBanco } from './db';
import { hostDe, origemDe } from './origem';

export const STATUS_LEAD = ['novo', 'atendimento', 'cliente', 'perdido', 'sem_direito', 'sem_resposta', 'teste'];
export const MOTIVOS = ['honorarios', 'outro_advogado', 'desistiu', 'sem_documentos', 'outro'];

interface Lead {
  lead_id: string; nome: string; telefone: string; servico_id: string; perfil: string; cta_origin: string;
  utm_source: string; utm_medium: string; utm_campaign: string; utm_term: string;
  gclid: string; gbraid: string; wbraid: string; referrer: string;
}

// Guarda no painel uma cópia do contato. Nunca lança erro: o formulário não pode depender disto.
export async function guardarLead(l: Lead, naPlanilha: boolean) {
  if (!temBanco()) return;
  try {
    const origem = origemDe({ anuncio: Boolean(l.gclid || l.gbraid || l.wbraid), utm_source: l.utm_source, utm_medium: l.utm_medium, ref_host: hostDe(l.referrer) });
    // Contato enviado numa prévia do site entra como teste e fica fora das contas.
    const status = !process.env.VERCEL_ENV || process.env.VERCEL_ENV === 'production' ? 'novo' : 'teste';
    await (await db()).query(
      `INSERT INTO leads (id, nome, telefone, servico, perfil, cta_origin, origem, utm_source, utm_medium, utm_campaign, utm_term, na_planilha, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [l.lead_id, l.nome.slice(0, 120), l.telefone, l.servico_id, l.perfil.slice(0, 60), l.cta_origin.slice(0, 60), origem,
        l.utm_source.slice(0, 60), l.utm_medium.slice(0, 60), l.utm_campaign.slice(0, 100), l.utm_term.slice(0, 100), naPlanilha, status]);
  } catch (e) {
    console.error('[painel] contato não foi copiado para o painel', { lead_id: l.lead_id, erro: (e as Error).message });
  }
}
