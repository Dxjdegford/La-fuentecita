import { useState } from 'react';

const LOGO_PNG_PATH = '/assets/aistudio/La_fuentecita_6251282c.png';

interface BrandLogoProps {
  size?: number;
}

export function BrandLogo({ size = 48 }: BrandLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (!imgFailed) {
    return (
      <img
        src={LOGO_PNG_PATH}
        alt="Logotipo La fuentecita"
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="shrink-0 rounded-full object-contain"
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 200 200"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
      role="img"
      aria-label="Logotipo La fuentecita"
    >
      <defs>
        <path
          id="fuentecitaTopArc"
          d="M 32,108 A 68,68 0 0,1 168,108"
        />
        <path
          id="fuentecitaBottomArc"
          d="M 42,138 A 68,68 0 0,0 158,138"
        />
      </defs>

      <circle cx="100" cy="100" r="98" fill="#4A5A37" />

      <text
        fill="#FAF6E9"
        fontFamily="'Plus Jakarta Sans', sans-serif"
        fontSize="21"
        fontWeight="700"
        letterSpacing="3.5"
      >
        <textPath
          href="#fuentecitaTopArc"
          startOffset="50%"
          textAnchor="middle"
        >
          LA FUENTECITA
        </textPath>
      </text>

      {/* Cuatro gotas / fuente */}
      <path
        d="M99 91 C92 75 81 73 83 66 C85 61 95 66 99 91 Z"
        fill="#FAF6E9"
      />
      <path
        d="M101 89 C104 68 113 54 118 57 C122 60 113 74 101 89 Z"
        fill="#FAF6E9"
      />
      <path
        d="M95 92 C86 87 76 86 75 90 C74 94 84 93 95 92 Z"
        fill="#FAF6E9"
      />
      <path
        d="M106 90 C114 82 124 80 125 84 C126 88 116 88 106 90 Z"
        fill="#FAF6E9"
      />

      {/* Tazón */}
      <path
        d="M61 99 H141 V105 C141 108 138 110 137 113 C135 119 127 124 114 124 H88 C75 124 67 119 65 113 C64 110 61 108 61 105 V99 Z"
        fill="#FAF6E9"
      />

      {/* Plato base */}
      <path
        d="M40 130 H162 C158 135 150 139 140 139 H62 C52 139 44 135 40 130 Z"
        fill="#FAF6E9"
      />

      <text
        fill="#FAF6E9"
        fontFamily="'Plus Jakarta Sans', sans-serif"
        fontSize="14.5"
        fontWeight="700"
        letterSpacing="2"
      >
        <textPath
          href="#fuentecitaBottomArc"
          startOffset="50%"
          textAnchor="middle"
        >
          - SINCE · 1981 -
        </textPath>
      </text>
    </svg>
  );
}
