// De onde a pessoa veio, em palavras que o relatório usa.
export function origemDe(d: { anuncio?: boolean; utm_source?: string | null; utm_medium?: string | null; ref_host?: string | null; app?: string | null }) {
  const s = (d.utm_source ?? '').toLowerCase();
  const m = (d.utm_medium ?? '').toLowerCase();
  const r = (d.ref_host ?? '').toLowerCase();
  if (d.anuncio || (/google|adwords/.test(s) && /cpc|ppc|paid|ads/.test(m))) return 'Google Ads';
  if (s) {
    if (/^(ig|insta)/.test(s)) return 'Instagram';
    if (/^(fb|face)/.test(s)) return 'Facebook';
    if (/whats|^wa$/.test(s)) return 'WhatsApp';
    if (/google/.test(s)) return 'Google (busca)';
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  if (d.app) return d.app;
  if (/google\./.test(r)) return 'Google (busca)';
  if (/instagram/.test(r)) return 'Instagram';
  if (/facebook|fb\.|messenger/.test(r)) return 'Facebook';
  if (/whatsapp|wa\.me/.test(r)) return 'WhatsApp';
  if (/bing\.|yahoo\.|duckduckgo/.test(r)) return 'Outros buscadores';
  if (r && !/josimaralimadv/.test(r)) return 'Outros sites';
  return 'Direto (link salvo, WhatsApp, digitado)';
}

export function hostDe(url: string) {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}
