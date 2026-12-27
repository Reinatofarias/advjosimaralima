'use client';

import { useEffect } from 'react';
import { TrackingEvent } from '@/lib/analytics/events';

// Medição do painel administrativo. Não usa cookies nem dados pessoais e não interfere no GTM:
// só escuta o aviso que pushDataLayer dá depois de cada evento.
const TIPO: Partial<Record<TrackingEvent['event'], string>> = { form_open: 'clique', form_start: 'inicio', lead_created: 'lead' };
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

function identificar() {
  let v = '', s = '', novo = false, interno = false;
  try {
    v = localStorage.getItem('jl_v') ?? '';
    if (!v) { v = novoId(); novo = true; localStorage.setItem('jl_v', v); }
    const ultimo = Number(sessionStorage.getItem('jl_st')) || 0;
    s = sessionStorage.getItem('jl_s') ?? '';
    if (!s || Date.now() - ultimo > 30 * 60 * 1000) { s = novoId(); sessionStorage.setItem('jl_s', s); }
    sessionStorage.setItem('jl_st', String(Date.now()));
    interno = localStorage.getItem('jl_interno') === '1'; // navegador que já abriu o painel
  } catch {
    v ||= novoId();
    s ||= novoId();
  }
  return { v, s, novo, interno };
}

export const Medicao: React.FC = () => {
  useEffect(() => {
    const qs = new URLSearchParams(location.search);
    let ref = '';
    try { ref = document.referrer ? new URL(document.referrer).hostname : ''; } catch { /* endereço inválido */ }
    const base = {
      ...identificar(), p: location.pathname, ref: ref === location.hostname ? '' : ref,
      ads: ['gclid', 'gbraid', 'wbraid'].some((k) => qs.has(k)),
      us: qs.get('utm_source') ?? '', um: qs.get('utm_medium') ?? '', uc: qs.get('utm_campaign') ?? '', ux: qs.get('utm_content') ?? '', ut: qs.get('utm_term') ?? '',
    };
    const enviar = (eventos: { tipo: string; alvo?: string; valor?: number }[]) => {
      const corpo = JSON.stringify({ e: eventos.map((e) => ({ ...base, ...e })) });
      try {
        if (navigator.sendBeacon?.('/api/t', new Blob([corpo], { type: 'text/plain' }))) return;
        fetch('/api/t', { method: 'POST', body: corpo, keepalive: true }).catch(() => {});
      } catch { /* a medição nunca atrapalha a página */ }
    };
    enviar([{ tipo: 'view' }]);

    const aoEvento = (ev: Event) => {
      const d = (ev as CustomEvent<TrackingEvent>).detail;
      const tipo = TIPO[d.event];
      if (tipo) enviar([{ tipo, alvo: 'cta_origin' in d ? d.cta_origin : undefined }]);
    };

    let rolagem = 0;
    const aoRolar = () => {
      const total = document.documentElement.scrollHeight - window.innerHeight;
      if (total > 0) rolagem = Math.max(rolagem, Math.min(100, Math.round((window.scrollY / total) * 100)));
    };
    let segundos = 0, desde = document.hidden ? 0 : Date.now();
    const aoMudarAba = () => {
      if (!document.hidden) { desde = Date.now(); return; }
      if (desde) segundos += (Date.now() - desde) / 1000;
      desde = 0;
      enviar([{ tipo: 'tempo', valor: Math.round(segundos) }, { tipo: 'rolagem', valor: rolagem >= 98 ? 100 : rolagem }]);
    };

    window.addEventListener('jl:evento', aoEvento);
    window.addEventListener('scroll', aoRolar, { passive: true });
    document.addEventListener('visibilitychange', aoMudarAba);
    return () => {
      window.removeEventListener('jl:evento', aoEvento);
      window.removeEventListener('scroll', aoRolar);
      document.removeEventListener('visibilitychange', aoMudarAba);
    };
  }, []);

  return null;
};
