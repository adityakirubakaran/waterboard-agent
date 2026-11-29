import type { NavIcon as NavIconName } from "@/lib/homepage";

/** Line icons in the spirit of the site's menu icons (the real site uses the CA.gov icon font). */
export function NavIcon({ name }: { name: NavIconName | "search" }) {
  const p: Record<NavIconName | "search", React.ReactNode> = {
    board: (
      <>
        <rect x="12" y="3" width="8" height="6" rx="1" />
        <rect x="3" y="21" width="8" height="6" rx="1" />
        <rect x="21" y="21" width="8" height="6" rx="1" />
        <path d="M16 9v6M7 21v-6h18v6M16 15v6" />
        <rect x="12" y="21" width="8" height="6" rx="1" />
      </>
    ),
    programs: (
      <>
        <circle cx="16" cy="16" r="12" />
        <path d="M10 22c0-8 5-12 13-12-1 8-5 12-13 12Z" fill="#fff" />
        <path d="M10 22l8-7" stroke="currentColor" />
      </>
    ),
    drinking: (
      <>
        <path d="M8 4h16l-2 24H10L8 4Z" />
        <path d="M9.2 14h13.6l-1.3 14H10.5Z" fill="currentColor" />
        <path d="M16 18c1.6 2 2.4 3.3 2.4 4.4a2.4 2.4 0 0 1-4.8 0c0-1.1.8-2.4 2.4-4.4Z" fill="#fff" stroke="none" />
      </>
    ),
    quality: (
      <>
        <path d="M12 3h8M13 3v9L5 26a2 2 0 0 0 1.7 3h18.6a2 2 0 0 0 1.7-3l-8-14V3" />
        <path d="M8.5 21h15l2.6 4.8a1 1 0 0 1-.9 1.5H6.8a1 1 0 0 1-.9-1.5Z" fill="currentColor" />
      </>
    ),
    rights: (
      <>
        <path d="M16 4v24M9 28h14M6 9h20" />
        <path d="M6 9l-4 9a4 4 0 0 0 8 0Z M26 9l-4 9a4 4 0 0 0 8 0Z" />
        <circle cx="16" cy="5" r="1.8" fill="currentColor" />
      </>
    ),
    funding: (
      <>
        <circle cx="20" cy="9" r="6" />
        <path d="M20 6v6M18.2 7.5c0-.8.8-1.4 1.8-1.4s1.8.6 1.8 1.3c0 1.9-3.6.9-3.6 2.9 0 .8.8 1.3 1.8 1.3s1.8-.6 1.8-1.4" />
        <path d="M2 20h5l6 2h6a2 2 0 0 1 0 4h-7M7 28h11l11-6a2 2 0 0 0-2-3l-7 3" />
      </>
    ),
    boards: (
      <>
        <rect x="4" y="10" width="11" height="18" />
        <rect x="15" y="4" width="13" height="24" />
        <path d="M7 14h2M11 14h1M7 18h2M11 18h1M7 22h2M11 22h1M18 8h2M23 8h2M18 12h2M23 12h2M18 16h2M23 16h2M18 20h2M23 20h2" />
      </>
    ),
    search: (
      <>
        <circle cx="13" cy="13" r="8.5" />
        <path d="M19.5 19.5 28 28" strokeWidth="3.4" />
      </>
    ),
  };
  return (
    <svg className="nav-icon" viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
      {p[name]}
    </svg>
  );
}

export function SmallIcon({ name }: { name: "remote" | "calendar" | "video" | "gear" | "chat" | "close" | "send" | "up" }) {
  const p: Record<string, React.ReactNode> = {
    remote: <path d="M8 3v8M5 6l3-3 3 3M4 13h8v8H4zM14 9h6v12h-6" />,
    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="1.5" />
        <path d="M3 10h18M8 3v4M16 3v4M7 14h2M11 14h2M15 14h2M7 17h2M11 17h2" />
      </>
    ),
    video: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="1.5" />
        <path d="m10 9 5 3-5 3Z" fill="currentColor" />
      </>
    ),
    gear: (
      <>
        <circle cx="12" cy="12" r="3.2" />
        <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" />
      </>
    ),
    chat: <path d="M4 5h16v11H10l-5 4v-4H4z" />,
    close: <path d="M6 6l12 12M18 6 6 18" />,
    send: <path d="M4 12h15M13 6l6 6-6 6" />,
    up: <path d="m6 15 6-6 6 6" />,
  };
  return (
    <svg className="small-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {p[name]}
    </svg>
  );
}
