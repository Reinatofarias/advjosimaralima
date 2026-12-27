import React from 'react';
import { Header } from '@/components/layout/Header/Header';
import { Footer } from '@/components/layout/Footer/Footer';
import { Hero } from '@/components/sections/Hero/Hero';
import { Services } from '@/components/sections/Services/Services';
import { WhyAnalysis } from '@/components/sections/WhyAnalysis/WhyAnalysis';
import { AboutJosimara } from '@/components/sections/AboutJosimara/AboutJosimara';
import { FAQ } from '@/components/sections/FAQ/FAQ';
import { UtmInitializer } from '@/components/analytics/UtmInitializer';
import { Medicao } from '@/components/analytics/Medicao';
import { ScrollHistory } from '@/components/ui/ScrollHistory/ScrollHistory';

export default function Home() {
  return (
    <>
      <UtmInitializer />
      <Medicao />
      <Header />
      <ScrollHistory />
      <main id="main-content">
        {/* SEÇÃO 01 — HERO */}
        <Hero />

        {/* SEÇÃO 02 — QUEM PODE TER DIREITO */}
        <Services />

        {/* SEÇÃO 03 — COMO FUNCIONA */}
        <WhyAnalysis />

        {/* SEÇÃO 04 — DRA. JOSIMARA LIMA */}
        <AboutJosimara />

        {/* SEÇÃO 05 — FAQ + CTA FINAL */}
        <FAQ />
      </main>
      <Footer />
    </>
  );
}
