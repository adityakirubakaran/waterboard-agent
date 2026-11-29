import ChatWidget from "@/components/ChatWidget";
import AskPanel from "@/components/site/AskPanel";
import HeroCarousel from "@/components/site/HeroCarousel";
import { SmallIcon } from "@/components/site/Icons";
import SiteHeader from "@/components/site/SiteHeader";
import { DISCLAIMER } from "@/lib/constants";
import { corpusInfo } from "@/lib/corpusInfo";
import {
  ANNOUNCEMENTS,
  COPIED_ON,
  EVENTS,
  EXAMS,
  FOOTER_COLUMNS,
  IN_FOCUS,
  LEADERS,
  LEGAL_LINKS,
  MEETING_LINKS,
  MOST_VISITED,
  SITE,
  SOCIAL,
} from "@/lib/homepage";

export const dynamic = "force-static";

const REPO = "https://github.com/adityakirubakaran/waterboard-agent";

/** Body text with [linked words] turned into links. */
function Linked({ text, links }: { text: string; links?: Record<string, string> }) {
  const parts = text.split(/\[([^\]]+)\]/g);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 === 1 && links?.[p] ? (
          <a key={i} href={links[p]}>
            {p}
          </a>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

export default function Home() {
  const info = corpusInfo();
  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to Main Content
      </a>
      <div className="prototype-bar" role="note">
        <div className="container">
          <strong>{DISCLAIMER}</strong> This mockup of the Water Boards home page (TBG × Google) shows how a chat assistant could
          work on the site. It is not the official site; for that, visit <a href={SITE}>waterboards.ca.gov</a>.
        </div>
      </div>

      <SiteHeader />
      <HeroCarousel />

      <div className="main-content" id="main-content">
        <div className="container section">
          <main className="main-primary">
            <div className="panel panel-default">
              <div className="panel-heading">
                <h2>Upcoming Events</h2>
              </div>
              <div className="panel-body">
                <div className="events-grid">
                  {EVENTS.map((col, ci) => (
                    <div className="events-col" key={ci}>
                      {col.map((e) => (
                        <div className="event" key={e.href}>
                          <a className="event-title" href={e.href}>
                            {e.title}
                          </a>
                          <div className="event-date">
                            {e.date}
                            {e.canceled && <span className="event-canceled"> - Canceled</span>}
                          </div>
                          {e.links && (
                            <div className="event-links">
                              {e.links.map((l, li) => (
                                <span key={l.href}>
                                  {li > 0 && " | "}
                                  <a href={l.href}>{l.label}</a>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                      {ci === EVENTS.length - 1 && (
                        <ul className="meeting-links">
                          {MEETING_LINKS.map((m) => (
                            <li key={m.label}>
                              <SmallIcon name={m.icon} />
                              <span>
                                <a href={m.href}>{m.label}</a>
                                {m.after}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
                <div className="events-footer">
                  <div>
                    <h3>Operator Certification Exams</h3>
                    <ul>
                      {EXAMS.map((x) => (
                        <li key={x.href}>
                          <a href={x.href}>{x.label}</a>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3>Strategic Planning</h3>
                    <ul>
                      <li>
                        <a href={`${SITE}/board_info/priorities/docs/workplan-2026.pdf`}>2026 Annual Strategic Work plan</a>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>

            <div className="panel panel-default">
              <div className="panel-heading">
                <h2>In Focus...</h2>
              </div>
              <div className="panel-body">
                {IN_FOCUS.map((f, i) => (
                  <article className={`news-item${i % 2 === 0 ? " media-left" : ""}`} key={f.title}>
                    <div className="news-media">
                      {f.media.kind === "image" ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={f.media.src} alt={f.media.alt} loading="lazy" />
                      ) : (
                        <a className="video-card" href={f.media.href}>
                          <span className="video-play" aria-hidden="true">
                            <svg viewBox="0 0 24 24">
                              <path d="m9 7 8 5-8 5Z" fill="currentColor" />
                            </svg>
                          </span>
                          <span>{f.media.label}</span>
                        </a>
                      )}
                    </div>
                    <div className="news-text">
                      {"kicker" in f && f.kicker && <p className="news-kicker">{f.kicker}</p>}
                      <h3>{f.title}</h3>
                      {f.body.map((b) => (
                        <p key={b}>
                          <Linked text={b} links={"links" in f ? f.links : undefined} />
                        </p>
                      ))}
                      {"cta" in f && f.cta && (
                        <a className="btn btn-primary" href={f.cta.href}>
                          {f.cta.label}
                        </a>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </div>

            <section className="announcements">
              <h2 className="text-muted">Announcements</h2>
              <ul className="list-standout">
                {ANNOUNCEMENTS.map((a) => (
                  <li key={a.href}>
                    <a href={a.href}>{a.label}</a>
                  </li>
                ))}
              </ul>
              <a className="btn btn-default" href={`${SITE}/press_room/press_releases/`}>
                Visit Our Newsroom
              </a>
            </section>
          </main>

          <aside className="main-secondary">
            <AskPanel />
            {LEADERS.map((l) => (
              <div className="profile-banner" key={l.name}>
                <div className="banner-subtitle">{l.role}</div>
                <div className="banner-title">{l.name}</div>
                <a className="banner-link" href={l.href}>
                  {l.link}
                </a>
              </div>
            ))}

            <div className="panel panel-default">
              <div className="panel-heading">
                <h2>Need Translation or Interpretation Services?</h2>
              </div>
              <div className="panel-body">
                <p>
                  <strong>The California Water Boards provides Language Access services in any language at no cost to you.</strong>
                </p>
                <p>To request these services, or file a complaint, click on the button below to open the request form.</p>
                <p>The form is available in English, Español (Spanish), Tagalog, 中文 (Simplified Chinese), 한국인 (Korean), Tiếng Việt (Vietnamese), ਪੰਜਾਬੀ (Punjabi).</p>
                <div className="btn-row">
                  <a className="btn btn-primary" href={`${SITE}/about_us/public_participation/language-access.html`}>
                    Request Language Services
                  </a>
                </div>
              </div>
            </div>

            <div className="panel panel-default">
              <div className="panel-heading">
                <h2>Get Social with Us!</h2>
              </div>
              <div className="panel-body social-grid">
                {SOCIAL.map((s) => (
                  <a key={s.label} href={s.href}>
                    {s.label}
                  </a>
                ))}
              </div>
            </div>

            <div className="panel panel-default">
              <div className="panel-heading">
                <h2>Join The Water Boards Team</h2>
              </div>
              <div className="panel-body link-stack">
                <a href={`${SITE}/about_us/employment/`}>Visit our Employment page</a>
                <a href={`${SITE}/about_us/employment/student_programs.html`}>Visit our Student Programs page</a>
              </div>
            </div>

            <div className="panel panel-default">
              <div className="panel-heading">
                <h2>Can&apos;t find what you&apos;re looking for?</h2>
              </div>
              <div className="panel-body link-stack">
                <a href={`${SITE}/water_issues/programs/`}>Visit our Programs page</a>
                <a href={`${SITE}/resources/website_index.html`}>Visit our Website Index page</a>
                <a href={`${SITE}/water_issues/programs/search_terms.html`}>Visit our key Search Terms page</a>
              </div>
            </div>

            <div className="panel panel-default">
              <div className="panel-heading">
                <h2>Most Visited Program Pages</h2>
              </div>
              <div className="panel-body link-stack">
                {MOST_VISITED.map((m) => (
                  <a key={m.label} href={m.href}>
                    {m.label}
                  </a>
                ))}
              </div>
            </div>
          </aside>
        </div>
      </div>

      <footer>
        <div className="section-primary">
          <div className="container">
            <p className="section-primary-lede">
              Water is a precious resource in California, and maintaining its quality is of utmost importance to safeguard the
              health of the public and the environment.
            </p>
            <div className="footer-columns">
              {FOOTER_COLUMNS.map((c) => (
                <div key={c.title}>
                  <h4>{c.title}</h4>
                  <ul>
                    {c.links.map((l) => (
                      <li key={l.label}>
                        <a href={l.href}>{l.label}</a>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="global-footer">
          <div className="container global-footer-row">
            <ul>
              {LEGAL_LINKS.map((l) => (
                <li key={l.label}>
                  <a href={l.href}>{l.label}</a>
                </li>
              ))}
            </ul>
            <ul className="footer-social">
              {SOCIAL.map((s) => (
                <li key={s.label}>
                  <a href={s.href}>{s.label}</a>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="copyright">
          <div className="container">
            <p>Copyright © 2026 State of California</p>
            <p>
              The California Water Boards include the <a href={SITE}>State Water Resources Control Board</a> and nine{" "}
              <a href={`${SITE}/waterboards_map.html`}>Regional Boards</a>
            </p>
            <p className="prototype-note">
              This page is a student prototype that copies the layout and content of the Water Boards home page as of {COPIED_ON}; every
              link goes to the real site. The assistant answers only from saved Water Board pages
              {info ? ` (${info.ok.toLocaleString("en-US")} pages and files)` : ""} and is not official guidance.{" "}
              <a href={REPO}>Code on GitHub</a>.
            </p>
          </div>
        </div>
      </footer>

      <ChatWidget />
    </>
  );
}
