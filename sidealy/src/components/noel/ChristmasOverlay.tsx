import { useEffect, useMemo, useState } from "react";
import "./christmas.css";

type ChristmasOverlayProps = {
  language?: string;
  variant: "home" | "conversation";
};

const STORAGE_KEY = "idealy:christmas-effects";

function isChristmasSeason() {
  const date = new Date();
  return date.getMonth() === 11 ||
    (date.getMonth() === 0 && date.getDate() <= 5);
}

export function ChristmasOverlay({ language = "fr", variant }: ChristmasOverlayProps) {
  const [enabled, setEnabled] = useState(true);
  const isHome = variant === "home";
  const isFrench = language === "fr";
  const isSpanish = language === "es";

  useEffect(() => {
    try {
      if (window.localStorage.getItem(STORAGE_KEY) === "off") setEnabled(false);
    } catch {
      // Effects remain enabled when browser storage is unavailable.
    }
  }, []);

  const snowflakes = useMemo(() => {
    const count = isHome ? 38 : 13;
    return Array.from({ length: count }, (_, index) => ({
      x: (index * 137 + 41) % 1600,
      y: (index * 83 + 19) % 920,
      radius: index % 5 === 0 ? 2.1 : 1.25,
      duration: (isHome ? 9 : 13) + (index % 8) * (isHome ? 1.7 : 2.1),
      delay: -((index * 1.9) % 18),
      opacity: isHome ? 0.22 + (index % 5) * 0.1 : 0.14 + (index % 4) * 0.08,
    }));
  }, [isHome]);

  const label = enabled
    ? (isFrench ? "Désactiver les effets de Noël" : isSpanish ? "Desactivar los efectos navideños" : "Turn off Christmas effects")
    : (isFrench ? "Activer les effets de Noël" : isSpanish ? "Activar los efectos navideños" : "Enable Christmas effects");

  if (!isChristmasSeason()) return null;

  return (
    <div className={"idealy-noel-layer " + (isHome ? "idealy-noel-layer--home" : "idealy-noel-layer--conversation")}>
      {enabled && isHome && (
        <svg className="idealy-noel-illustration" viewBox="0 0 1600 940" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="noel-pine" x1="0" y1="0" x2="1" y2="1">
              <stop stopColor="#1C7658" /><stop offset="1" stopColor="#0B302B" />
            </linearGradient>
            <linearGradient id="noel-snow" x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="#FFFFFF" stopOpacity=".9" /><stop offset="1" stopColor="#B8D9F5" stopOpacity=".12" />
            </linearGradient>
            <filter id="noel-glow" x="-100%" y="-100%" width="300%" height="300%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
          </defs>
          <g opacity=".92">
            <path d="M78 0 C145 36 190 66 248 142 M1522 0 C1460 42 1415 77 1362 151" stroke="#805A35" strokeWidth="5" fill="none" strokeLinecap="round" />
            <path d="M83 5 L117 37 L105 8 M113 22 L151 51 L139 17 M145 39 L184 65 L173 31 M178 58 L217 85 L207 49 M207 82 L244 109 L237 74 M232 111 L266 132 L259 101 M1517 5 L1484 38 L1497 8 M1487 24 L1450 53 L1463 19 M1454 43 L1417 72 L1430 37 M1422 65 L1384 95 L1397 58 M1390 91 L1354 119 L1366 83 M1363 118 L1329 145 L1340 111" stroke="url(#noel-pine)" strokeWidth="10" fill="none" strokeLinecap="round" />
            <g className="idealy-noel-light" filter="url(#noel-glow)">
              <circle cx="123" cy="34" r="4" fill="#F7C96B" /><circle cx="183" cy="67" r="3.5" fill="#F7C96B" /><circle cx="226" cy="105" r="4" fill="#F7C96B" />
              <circle cx="1478" cy="37" r="4" fill="#F7C96B" /><circle cx="1422" cy="76" r="3.5" fill="#F7C96B" /><circle cx="1370" cy="119" r="4" fill="#F7C96B" />
            </g>
          </g>
          <g>
            <path d="M1460 0 V73 M1535 0 V112 M1498 0 V45" stroke="#B99B6B" strokeWidth="1.5" />
            <circle cx="1460" cy="91" r="19" fill="#A51F2B" stroke="#E7B86D" strokeWidth="2" />
            <circle cx="1535" cy="134" r="15" fill="#C28A39" stroke="#F0D49A" strokeWidth="2" />
            <path d="M1498 46 L1505 59 L1520 61 L1509 71 L1512 86 L1498 79 L1484 86 L1487 71 L1476 61 L1491 59 Z" fill="#E8B95D" stroke="#FFE4A5" strokeWidth="1.5" />
          </g>
          <g transform="translate(1450 605)">
            <path d="M0 250 V278" stroke="#795235" strokeWidth="15" strokeLinecap="round" />
            <path d="M0 0 L-77 104 H-39 L-99 174 H-47 L-116 245 H116 L47 174 H99 L39 104 H77 Z" fill="#124B3A" stroke="#2C7659" strokeWidth="3" strokeLinejoin="round" />
            <path d="M-72 108 Q0 128 72 108 M-91 178 Q0 197 91 178 M-108 244 Q0 260 108 244" stroke="#E7F0F4" strokeOpacity=".82" strokeWidth="7" strokeLinecap="round" />
            <path d="M0 -19 L9 -1 L29 2 L14 15 L18 35 L0 25 L-18 35 L-14 15 L-29 2 L-9 -1 Z" fill="#F4C86A" stroke="#FFE7AC" strokeWidth="2" />
            <circle cx="-43" cy="122" r="8" fill="#C83E45" /><circle cx="42" cy="155" r="8" fill="#E6B95F" /><circle cx="-63" cy="205" r="7" fill="#D94A50" /><circle cx="62" cy="220" r="8" fill="#E6B95F" />
            <path d="M-28 78 Q0 92 28 78 M-48 146 Q0 160 48 146 M-65 218 Q0 232 65 218" stroke="#F4D38B" strokeWidth="2.5" strokeDasharray="2 8" strokeLinecap="round" />
          </g>
          <g transform="translate(135 760)">
            <ellipse cx="0" cy="112" rx="49" ry="48" fill="#E8F0F7" /><circle cx="0" cy="48" r="34" fill="#F4F7FA" />
            <path d="M-34 20 Q-26 -18 6 -20 Q37 -15 39 20 Z" fill="#252936" /><path d="M-31 8 Q0 17 35 7 L37 17 Q1 29 -33 18 Z" fill="#B52F3D" />
            <circle cx="-11" cy="45" r="3.5" fill="#242832" /><circle cx="12" cy="45" r="3.5" fill="#242832" />
            <path d="M0 53 L24 59 L0 65 Z" fill="#E98B42" /><path d="M-29 85 Q0 101 29 85 L25 101 Q0 117 -25 101 Z" fill="#B52F3D" />
            <path d="M-26 95 L-20 126 M-16 100 L-11 131 M-6 103 L-2 132 M5 103 L9 131 M17 99 L21 127" stroke="#F1D9D5" strokeWidth="4" strokeLinecap="round" />
            <path d="M-40 102 L-66 82 M40 102 L65 81" stroke="#805A35" strokeWidth="6" strokeLinecap="round" />
          </g>
          <g transform="translate(205 855)">
            <rect x="0" y="0" width="65" height="55" rx="4" fill="#A92331" /><path d="M30 0 V55 M0 18 H65" stroke="#EBC46E" strokeWidth="6" />
            <path d="M30 1 C4 -19 1 -3 14 5 C23 10 30 1 30 1 C45 -17 60 -4 45 5 C36 10 30 1 30 1 Z" fill="#EBC46E" />
            <rect x="78" y="15" width="48" height="40" rx="3" fill="#C17D35" /><path d="M102 15 V55 M78 30 H126" stroke="#F4D68F" strokeWidth="5" />
          </g>
          <path d="M0 918 Q160 875 330 915 T660 914 T990 916 T1300 908 T1600 914 V940 H0 Z" fill="url(#noel-snow)" opacity=".78" />
        </svg>
      )}

      {enabled && snowflakes.map((flake, index) => (
        <span
          key={index}
          className="idealy-noel-flake"
          style={{
            left: (flake.x / 1600) * 100 + "%",
            top: (flake.y / 920) * 100 + "%",
            width: flake.radius * 2 + "px",
            height: flake.radius * 2 + "px",
            opacity: flake.opacity,
            animationDuration: flake.duration + "s",
            animationDelay: flake.delay + "s",
          }}
        />
      ))}

      <button
        type="button"
        className="idealy-noel-toggle"
        onClick={() => {
          const next = !enabled;
          setEnabled(next);
          try { window.localStorage.setItem(STORAGE_KEY, next ? "on" : "off"); } catch {}
        }}
        aria-label={label}
        aria-pressed={enabled}
        title={label}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2v20M3.34 7l17.32 10M3.34 17 20.66 7M8 4l4 3 4-3M8 20l4-3 4 3M3 11l4 1-1 4M21 13l-4-1 1-4" />
        </svg>
        <span>{isFrench ? "Effets de Noël" : isSpanish ? "Efectos navideños" : "Christmas effects"}</span>
        <span className={"idealy-noel-switch " + (enabled ? "is-on" : "")} aria-hidden="true"><i /></span>
      </button>
    </div>
  );
}
