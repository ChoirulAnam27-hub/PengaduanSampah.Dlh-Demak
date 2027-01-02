import React from 'react';

export const EcoLogoSVG: React.FC<{ className?: string }> = ({ className = 'w-9 h-9' }) => (
  <svg viewBox="0 0 48 48" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect width="48" height="48" rx="14" fill="#10B981" fillOpacity="0.18" />
    <path
      d="M36 12C24 12 15 19.5 14 31C19.5 29.5 25.5 26 29.5 20.5C26 26.5 20 31.5 12 34C14.5 36.5 19 37 23.5 36C32.5 34 37.5 25 36 12Z"
      fill="#34D399"
    />
    <path
      d="M14 34C17.5 27.5 23 22 31 17"
      stroke="#064E3B"
      strokeWidth="2.5"
      strokeLinecap="round"
    />
    <circle cx="34" cy="34" r="6" fill="#D97706" />
    <path
      d="M31.5 34L33.2 35.7L36.8 32.2"
      stroke="white"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const GarbageTruckIllustration: React.FC<{ className?: string }> = ({
  className = 'w-56 h-32',
}) => (
  <svg viewBox="0 0 240 130" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
    <ellipse cx="120" cy="116" rx="108" ry="8" fill="#064E3B" fillOpacity="0.25" />
    <path
      d="M18 108C25 84 52 78 68 96C82 72 115 74 126 98"
      stroke="#34D399"
      strokeWidth="3"
      strokeLinecap="round"
      opacity="0.5"
    />
    {/* Compactor Body */}
    <rect x="24" y="34" width="118" height="62" rx="12" fill="#10B981" />
    <path d="M24 46C24 39.3726 29.3726 34 36 34H142V66H24V46Z" fill="#059669" />
    <path d="M44 34L62 96H76L58 34H44Z" fill="#A7F3D0" fillOpacity="0.35" />
    <path d="M72 34L90 96H100L82 34H72Z" fill="#FDE68A" fillOpacity="0.45" />
    <path
      d="M118 52C109 52 103 58 102 67C108 66 113 63 116 58C113 63 108 67 101 69C103 71 107 72 111 71C118 69 121 62 118 52Z"
      fill="white"
    />
    {/* Truck Cabin */}
    <path
      d="M148 48H182C191 48 198 54 201 63L206 78C207 81 208 84 208 87V96H148V48Z"
      fill="#FAFAF9"
    />
    <path d="M156 56H180C185 56 189 59 191 64L194 73H156V56Z" fill="#064E3B" />
    <rect x="198" y="80" width="10" height="7" rx="2" fill="#D97706" />
    {/* Chassis & Wheels */}
    <rect x="20" y="94" width="190" height="8" rx="4" fill="#022C22" />
    <circle cx="62" cy="104" r="15" fill="#1E293B" />
    <circle cx="62" cy="104" r="7" fill="#CBD5E1" />
    <circle cx="102" cy="104" r="15" fill="#1E293B" />
    <circle cx="102" cy="104" r="7" fill="#CBD5E1" />
    <circle cx="178" cy="104" r="15" fill="#1E293B" />
    <circle cx="178" cy="104" r="7" fill="#CBD5E1" />
  </svg>
);

export const AdminDashboardIllustration: React.FC<{ className?: string }> = ({
  className = 'w-56 h-32',
}) => (
  <svg viewBox="0 0 200 130" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
    {/* Subtle Circular Backdrop */}
    <circle cx="100" cy="65" r="59" fill="#10B981" fillOpacity="0.16" />
    <circle cx="100" cy="65" r="49" stroke="#34D399" strokeOpacity="0.28" strokeWidth="1.5" strokeDasharray="5 5" />

    {/* Headset Band Arc */}
    <path
      d="M65 51C65 27 80 13 96 13C112 13 127 27 127 51"
      stroke="#34D399"
      strokeWidth="6"
      strokeLinecap="round"
    />

    {/* Minimal Admin Head */}
    <circle cx="96" cy="46" r="22" fill="#FAFAF9" />

    {/* Left & Right Headset Earcups */}
    <rect x="60" y="37" width="11" height="23" rx="5.5" fill="#D97706" stroke="#064E3B" strokeWidth="2.5" />
    <rect x="121" y="37" width="11" height="23" rx="5.5" fill="#D97706" stroke="#064E3B" strokeWidth="2.5" />

    {/* Headset Mic Boom & Tip */}
    <path
      d="M126 57C126 67 117 72 104 72"
      stroke="#D97706"
      strokeWidth="4.5"
      strokeLinecap="round"
    />
    <circle cx="101" cy="72" r="4.5" fill="#FDE68A" stroke="#064E3B" strokeWidth="2" />

    {/* Minimal Rounded Torso */}
    <path
      d="M52 117C52 93.8 70.8 75 94 75H98C121.2 75 140 93.8 140 117C140 119.8 137.8 122 135 122H57C54.2 122 52 119.8 52 117Z"
      fill="#10B981"
      stroke="#FAFAF9"
      strokeWidth="3.5"
    />

    {/* Gear / Settings Badge (Bottom Right) */}
    <g transform="translate(143, 98)">
      <circle cx="0" cy="0" r="25" fill="#064E3B" />
      <rect x="-4.5" y="-22" width="9" height="44" rx="3" fill="#D97706" />
      <rect x="-22" y="-4.5" width="44" height="9" rx="3" fill="#D97706" />
      <rect x="-4.5" y="-22" width="9" height="44" rx="3" fill="#D97706" transform="rotate(45)" />
      <rect x="-4.5" y="-22" width="9" height="44" rx="3" fill="#D97706" transform="rotate(135)" />
      <circle cx="0" cy="0" r="15.5" fill="#D97706" />
      <circle cx="0" cy="0" r="8" fill="#FAFAF9" />
      <circle cx="0" cy="0" r="3.8" fill="#064E3B" />
    </g>
  </svg>
);

export const SortedBinsIllustration: React.FC<{
  activeCode?: string;
  className?: string;
}> = ({ activeCode = 'ALL', className = 'w-full max-w-md h-32' }) => (
  <svg viewBox="0 0 360 140" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
    <ellipse cx="180" cy="128" rx="160" ry="7" fill="#064E3B" fillOpacity="0.1" />

    {/* BIN 1: ORGANIK (HIJAU) */}
    <g
      transform={`translate(34, ${activeCode === 'ORG' ? '6' : '16'})`}
      className="transition-transform duration-300"
    >
      <rect x="8" y="24" width="68" height="82" rx="10" fill="#10B981" />
      <rect x="4" y="14" width="76" height="12" rx="6" fill="#059669" />
      <rect x="28" y="8" width="28" height="6" rx="3" fill="#064E3B" />
      <path
        d="M52 50C41 50 34 57 33 68C40 67 46 63 50 57C46 63 40 68 32 70C35 73 39 74 44 73C52 71 56 62 52 50Z"
        fill="#ECFDF5"
      />
      <text x="42" y="92" textAnchor="middle" fill="white" fontSize="9" fontWeight="bold" fontFamily="sans-serif">
        ORGANIK
      </text>
      <circle cx="24" cy="110" r="6" fill="#1E293B" />
      <circle cx="60" cy="110" r="6" fill="#1E293B" />
    </g>

    {/* BIN 2: ANORGANIK (KUNING / AMBER) */}
    <g
      transform={`translate(138, ${activeCode === 'ANORG' ? '6' : '16'})`}
      className="transition-transform duration-300"
    >
      <rect x="8" y="24" width="68" height="82" rx="10" fill="#D97706" />
      <rect x="4" y="14" width="76" height="12" rx="6" fill="#B45309" />
      <rect x="28" y="8" width="28" height="6" rx="3" fill="#92400E" />
      <path d="M42 48L51 64H33L42 48Z" stroke="#FEF3C7" strokeWidth="2.5" strokeLinejoin="round" />
      <text x="42" y="92" textAnchor="middle" fill="white" fontSize="8.5" fontWeight="bold" fontFamily="sans-serif">
        ANORGANIK
      </text>
      <circle cx="24" cy="110" r="6" fill="#1E293B" />
      <circle cx="60" cy="110" r="6" fill="#1E293B" />
    </g>

    {/* BIN 3: B3 (MERAH) */}
    <g
      transform={`translate(242, ${activeCode === 'B3' ? '6' : '16'})`}
      className="transition-transform duration-300"
    >
      <rect x="8" y="24" width="68" height="82" rx="10" fill="#DC2626" />
      <rect x="4" y="14" width="76" height="12" rx="6" fill="#B91C1C" />
      <rect x="28" y="8" width="28" height="6" rx="3" fill="#991B1B" />
      <path d="M42 47L53 66H31L42 47Z" fill="#FEE2E2" />
      <rect x="41" y="54" width="2" height="6" rx="1" fill="#DC2626" />
      <circle cx="42" cy="63" r="1.2" fill="#DC2626" />
      <text x="42" y="92" textAnchor="middle" fill="white" fontSize="8.5" fontWeight="bold" fontFamily="sans-serif">
        LIMBAH B3
      </text>
      <circle cx="24" cy="110" r="6" fill="#1E293B" />
      <circle cx="60" cy="110" r="6" fill="#1E293B" />
    </g>
  </svg>
);

export const EcoHeroPatternSVG: React.FC = () => (
  <svg
    className="absolute right-0 top-0 h-full w-1/2 opacity-15 pointer-events-none"
    viewBox="0 0 400 260"
    fill="none"
  >
    <circle cx="320" cy="50" r="140" stroke="#A7F3D0" strokeWidth="2" />
    <circle cx="320" cy="50" r="105" stroke="#A7F3D0" strokeWidth="1.5" strokeDasharray="6 6" />
    <circle cx="320" cy="50" r="70" stroke="#FDE68A" strokeWidth="1.5" />
    <path d="M240 220C270 150 330 130 390 140" stroke="#6EE7B7" strokeWidth="3" strokeLinecap="round" />
    <path d="M210 250C250 185 315 170 395 180" stroke="#34D399" strokeWidth="2" strokeLinecap="round" />
  </svg>
);
