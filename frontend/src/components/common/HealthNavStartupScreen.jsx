import './healthnav-startup-screen.css';

export default function HealthNavStartupScreen() {
  return (
    <main className="healthnav-startup" role="status" aria-live="polite" aria-busy="true">
      <svg
        className="healthnav-startup__map"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <path className="healthnav-startup__map-route" d="M-30 590C170 560 205 690 390 650S690 510 825 560s250 175 430 100 185-80 250-30" />
        <path className="healthnav-startup__map-route healthnav-startup__map-route--secondary" d="M95 170c115 80 165 205 330 195s215-115 340-75 135 145 300 135 210-80 355-20" />
        <circle className="healthnav-startup__map-node" cx="390" cy="650" r="5" />
        <circle className="healthnav-startup__map-node" cx="825" cy="560" r="5" />
        <circle className="healthnav-startup__map-node" cx="765" cy="290" r="5" />
        <circle className="healthnav-startup__map-dot" cx="0" cy="0" r="5" />
        <circle className="healthnav-startup__map-dot healthnav-startup__map-dot--secondary" cx="0" cy="0" r="3" />
      </svg>

      <div className="healthnav-startup__content">
        <div className="healthnav-startup__brand" aria-label="HealthNav">
          <img className="healthnav-startup__canonical-logo" src="/healthnav-logo.svg" alt="HealthNav" />
          <svg className="healthnav-startup__animated-logo" viewBox="0 0 260 64" aria-hidden="true">
            <defs>
              <clipPath id="healthnav-startup-lens-clip">
                <circle cx="40" cy="37" r="11" />
              </clipPath>
              <linearGradient id="healthnav-startup-shine" x1="0" x2="1" y1="0" y2="1">
                <stop offset="0" stopColor="#FFFFFF" stopOpacity="0" />
                <stop offset="0.5" stopColor="#FFFFFF" stopOpacity="0.95" />
                <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
              </linearGradient>
            </defs>

            <g className="healthnav-startup__hospital">
              <path d="M10 53V23l15-12 15 12v30H10Z" fill="#CCFBF1" stroke="#1E293B" strokeLinejoin="round" strokeWidth="3" />
              <path d="M21 19h8m-4-4v8" fill="none" stroke="#0F766E" strokeLinecap="round" strokeWidth="3.5" />
              <path d="M16 31h5v5h-5zm13 0h5v5h-5zm-13 11h5v5h-5zm13 0h5v5h-5z" fill="#0F766E" />
            </g>

            <text className="healthnav-startup__wordmark" x="76" y="42" fontFamily="Inter, Arial, sans-serif" fontSize="29" fontWeight="700" letterSpacing="-1.1">
              <tspan fill="#0F766E">Health</tspan><tspan fill="#1E293B">Nav</tspan>
            </text>

            <g className="healthnav-startup__glass">
              <circle cx="40" cy="37" r="14" fill="#FFFFFF" fillOpacity=".72" stroke="#0F766E" strokeWidth="4" />
              <g className="healthnav-startup__lens-scene" clipPath="url(#healthnav-startup-lens-clip)">
                <path d="M32 44V35l8-6 8 6v9H32Z" fill="#CCFBF1" stroke="#1E293B" strokeWidth="1.2" />
                <path d="M38 40h4v4h-4z" fill="#0F766E" />
                <path className="healthnav-startup__route" d="M30 43c4 0 4-5 8-5s4 4 9 2" fill="none" stroke="#0F766E" strokeLinecap="round" strokeWidth="1.2" />
                <circle className="healthnav-startup__marker" cx="47" cy="39" r="2.4" fill="#0F766E" />
                <path className="healthnav-startup__shine" d="M27 29 44 46" fill="none" stroke="url(#healthnav-startup-shine)" strokeLinecap="round" strokeWidth="4" />
              </g>
              <path d="m50 47 9 9" fill="none" stroke="#0F766E" strokeLinecap="round" strokeWidth="5" />
            </g>
          </svg>
        </div>

        <div className="healthnav-startup__copy">
          <p className="healthnav-startup__tagline">Your Health. Your Direction.</p>
          <p className="healthnav-startup__supporting">Finding the right direction to better healthcare.</p>
        </div>
      </div>
    </main>
  );
}