"use client";

import { useEffect, useState } from "react";
import { SLIDES } from "@/lib/homepage";

/** The home page banner: six slides that advance on their own, numbered buttons and a pause button. */
export default function HeroCarousel() {
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setI((n) => (n + 1) % SLIDES.length), 7000);
    return () => clearInterval(t);
  }, [playing]);

  return (
    <section className="header-slideshow" aria-roledescription="carousel" aria-label="Featured">
      {SLIDES.map((s, n) => (
        <div
          key={s.title}
          className={`slide${n === i ? " is-active" : ""}`}
          style={{ backgroundImage: `url("${s.image}")` }}
          aria-hidden={n !== i}
          role="group"
          aria-roledescription="slide"
          aria-label={`${n + 1} of ${SLIDES.length}`}
        >
          <div className="slide-text">
            <h2>{s.title}</h2>
            {s.text && <p>{s.text}</p>}
            <a className="btn btn-primary" href={s.href} tabIndex={n === i ? 0 : -1}>
              Learn More
            </a>
          </div>
        </div>
      ))}
      <div className="banner-pager">
        {SLIDES.map((s, n) => (
          <button
            key={s.title}
            type="button"
            className={`banner-control${n === i ? " active" : ""}`}
            onClick={() => setI(n)}
            aria-label={`Show slide ${n + 1}`}
            aria-current={n === i}
          >
            {n + 1}
          </button>
        ))}
        <button type="button" className="banner-control" onClick={() => setPlaying((p) => !p)} aria-label={playing ? "Pause slides" : "Play slides"}>
          {playing ? (
            <svg viewBox="0 0 12 12" aria-hidden="true">
              <path d="M3 2h2v8H3zM7 2h2v8H7z" fill="currentColor" />
            </svg>
          ) : (
            <svg viewBox="0 0 12 12" aria-hidden="true">
              <path d="M3 2l7 4-7 4z" fill="currentColor" />
            </svg>
          )}
        </button>
      </div>
    </section>
  );
}
