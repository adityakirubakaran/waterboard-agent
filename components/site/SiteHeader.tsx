"use client";

import { useEffect, useRef, useState } from "react";
import { askAssistant } from "../ask";
import { IMAGES, NAV, SITE, UTILITY_LINKS } from "@/lib/homepage";
import { NavIcon, SmallIcon } from "./Icons";

/**
 * The site's header: the blue utility bar, the logo, and the icon menu with its drop-down lists. On the real
 * site "Search" opens a search box; here that box hands the question to the assistant, which is how the
 * assistant would sit next to site search in the final build.
 */
export default function SiteHeader() {
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [q, setQ] = useState("");
  const [compact, setCompact] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onScroll = () => setCompact(window.scrollY > 140);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (searchOpen) inputRef.current?.focus();
  }, [searchOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenMenu(null);
        setSearchOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <header className={`global-header${compact ? " is-compact" : ""}`} id="top">
      <div className="utility-header">
        <div className="container utility-row">
          <div className="utility-logos">
            <a href="https://www.ca.gov/" aria-label="State of California">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={IMAGES.caLogo} alt="State of California" width={36} height={20} />
            </a>
            <a href="https://calepa.ca.gov/" aria-label="CalEPA">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={IMAGES.calepa} alt="CalEPA" width={20} height={20} />
            </a>
          </div>
          <ul className="utility-links">
            {UTILITY_LINKS.map((l) => (
              <li key={l.label}>
                <a href={l.href}>{l.label}</a>
              </li>
            ))}
            <li>
              <a href={`${SITE}/#siteSettings`} className="utility-settings">
                <SmallIcon name="gear" /> Settings
              </a>
            </li>
          </ul>
        </div>
      </div>

      <div className="branding-nav">
        <div className="container branding-row">
          <a className="org-logo" href="#top" aria-label="State Water Resources Control Board (prototype home)">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={IMAGES.boardLogo} alt="California Water Boards, State Water Resources Control Board" width={201} height={50} />
          </a>
          <nav aria-label="Main menu" onMouseLeave={() => setOpenMenu(null)}>
            <ul className="top-nav">
              {NAV.map((n) => (
                <li
                  key={n.label}
                  className={`nav-item${openMenu === n.label ? " is-open" : ""}`}
                  onMouseEnter={() => setOpenMenu(n.links.length ? n.label : null)}
                >
                  <a
                    href={n.href}
                    className="nav-link"
                    aria-expanded={n.links.length ? openMenu === n.label : undefined}
                    onFocus={() => setOpenMenu(n.links.length ? n.label : null)}
                  >
                    <NavIcon name={n.icon} />
                    <span>{n.label}</span>
                  </a>
                  {n.links.length > 0 && (
                    <div className="sub-nav" role="region" aria-label={`${n.label} links`}>
                      <ul>
                        {n.links.map((l) => (
                          <li key={l.label + l.href}>
                            <a href={l.href}>{l.label}</a>
                          </li>
                        ))}
                      </ul>
                      <a className="sub-nav-more" href={n.href}>
                        More {n.label} &rsaquo;
                      </a>
                    </div>
                  )}
                </li>
              ))}
              <li className="nav-item">
                <button type="button" className="nav-link" onClick={() => setSearchOpen((v) => !v)} aria-expanded={searchOpen}>
                  <NavIcon name="search" />
                  <span>Search</span>
                </button>
              </li>
            </ul>
          </nav>
        </div>
      </div>

      {searchOpen && (
        <div className="search-row">
          <form
            className="container search-form"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              if (!q.trim()) return;
              askAssistant(q.trim());
              setQ("");
              setSearchOpen(false);
            }}
          >
            <label htmlFor="header-search" className="sr-only">
              Search or ask a question
            </label>
            <input
              id="header-search"
              ref={inputRef}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Ask a question, like “How much is the grade 2 wastewater exam?”"
              autoComplete="off"
            />
            <button type="submit" className="btn btn-primary">
              Ask
            </button>
            <button type="button" className="search-close" onClick={() => setSearchOpen(false)} aria-label="Close search">
              <SmallIcon name="close" />
            </button>
          </form>
        </div>
      )}
    </header>
  );
}
