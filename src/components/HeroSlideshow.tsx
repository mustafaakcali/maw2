import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Stethoscope } from 'lucide-react';
import { HeroSlideInfo } from '../types/clinic';

export const DEFAULT_HERO_SLIDES = [
  '/src/assets/images/hero_dental_clinic_1797536331780.jpg',
  '/src/assets/images/treatment_implant_suite_1797536328846.jpg',
  '/src/assets/images/treatment_aesthetic_smile_1797536329939.jpg',
  '/src/assets/images/surgeon_portrait_clean_1797538899602.jpg',
];

interface HeroSlideshowProps {
  slides: HeroSlideInfo[];
  altBase: string;
  fallbackLabel: string;
  heightPx?: number | null;
}

export function HeroSlideshow({ slides, altBase, fallbackLabel, heightPx }: HeroSlideshowProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});

  const resolvedSlides = useMemo(() => {
    const bySlot = new Map(slides.map((s) => [s.slot, s]));
    return [1, 2, 3, 4].map((slot, idx) => {
      const custom = bySlot.get(slot);
      const src = custom?.isCustom && custom.url ? custom.url : DEFAULT_HERO_SLIDES[idx];
      return { slot, src };
    });
  }, [slides]);

  useEffect(() => {
    if (paused) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % resolvedSlides.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [paused, resolvedSlides.length]);

  function handlePrev() {
    setActiveIndex((prev) => (prev - 1 + resolvedSlides.length) % resolvedSlides.length);
  }

  function handleNext() {
    setActiveIndex((prev) => (prev + 1) % resolvedSlides.length);
  }

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label={altBase}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      style={heightPx ? { height: `${heightPx}px` } : undefined}
      className="relative w-full h-[220px] sm:h-[240px] lg:h-[260px] overflow-hidden border-y border-slate-200 bg-slate-100 group"
    >
      {resolvedSlides.map((slide, index) => {
        const isActive = index === activeIndex;
        const failed = Boolean(failedUrls[slide.src]);
        return (
          <div
            key={slide.slot}
            aria-hidden={!isActive}
            className={`absolute inset-0 transition-opacity duration-700 ease-in-out ${
              isActive ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
            }`}
          >
            {failed ? (
              <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-teal-50/60 p-8 text-center">
                <Stethoscope className="w-8 h-8 text-[#0F5C54] mb-2" />
                <span className="text-sm font-medium text-slate-700">{fallbackLabel}</span>
              </div>
            ) : (
              <img
                src={slide.src}
                alt={`${altBase} ${slide.slot}`}
                referrerPolicy="no-referrer"
                onError={() =>
                  setFailedUrls((prev) => ({
                    ...prev,
                    [slide.src]: true,
                  }))
                }
                className="w-full h-full object-cover"
              />
            )}
          </div>
        );
      })}

      {/* Prev / Next controls */}
      <button
        type="button"
        onClick={handlePrev}
        aria-label="Önceki görsel"
        className="absolute left-3 top-1/2 -translate-y-1/2 z-20 p-2 rounded-full bg-white/85 hover:bg-white text-slate-800 shadow-sm border border-slate-200/70 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={handleNext}
        aria-label="Sonraki görsel"
        className="absolute right-3 top-1/2 -translate-y-1/2 z-20 p-2 rounded-full bg-white/85 hover:bg-white text-slate-800 shadow-sm border border-slate-200/70 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
      >
        <ChevronRight className="w-4 h-4" />
      </button>

      {/* Slide indicators */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900/45 backdrop-blur-sm">
        {resolvedSlides.map((slide, index) => (
          <button
            key={slide.slot}
            type="button"
            onClick={() => setActiveIndex(index)}
            aria-label={`Görsel ${slide.slot}`}
            aria-current={index === activeIndex}
            className={`h-2 rounded-full transition-all cursor-pointer ${
              index === activeIndex ? 'w-6 bg-white' : 'w-2 bg-white/55 hover:bg-white/85'
            }`}
          />
        ))}
      </div>
    </div>
  );
}
