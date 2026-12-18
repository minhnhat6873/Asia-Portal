"use client";

import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import AboutCompanySection from "./components/AboutCompanySection";
import FreshPressShowcase from "./components/FreshPressShowcase";
import GrowthTimeline from "./components/GrowthTimeline";
import SugarcaneHero from "./components/SugarcaneHero";
import WanaJuiceShowcase from "./components/WanaJuiceShowcase";

export default function VeWanaPage() {
  return (
    <main className="min-h-screen bg-white">
      <Navbar />

      <SugarcaneHero />

      <div className="flex flex-col">
      {/* ══════════════════════════════════
          2. ABOUT — dark green band (text, product, video + stats), mission & vision on cream
         ══════════════════════════════════ */}
      <div className="order-2"><AboutCompanySection /></div>

      {/* ══════════════════════════════════
          2.5 FRESH PRESS — hand swaps the can on the slate board, menu card on the right
         ══════════════════════════════════ */}
      <div className="order-3"><FreshPressShowcase /></div>

      </div>

      {/* 4. TIMELINE — growth path that fills as you scroll */}
      <GrowthTimeline />

      {/* 5. PRODUCTS — Wana juice columns that open into a full product view */}
      <WanaJuiceShowcase />
      <Footer />
    </main>
  );
}
