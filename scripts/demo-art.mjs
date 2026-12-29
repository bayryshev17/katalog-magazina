const WIDTH = 1200;
const HEIGHT = 1500;

const PALETTES = {
  rose: {
    bg: ['#f7e8df', '#ecd0c2'],
    halo: '#e7b8a7',
    garment: '#8d3346',
    garmentDark: '#6e2636',
    pattern: '#f6dfcf',
    ribbon: '#f4d2ac',
    hanger: '#5c4036',
    floor: '#6a3d2e',
  },
  sage: {
    bg: ['#edf2e6', '#d7e2ce'],
    halo: '#c3d5b6',
    garment: '#e9dfca',
    garmentDark: '#b7a47f',
    pattern: '#7f9973',
    ribbon: '#ffffff',
    hanger: '#52463a',
    floor: '#4e4a37',
  },
  cocoa: {
    bg: ['#f3e9dd', '#e4d4c2'],
    halo: '#d3bca4',
    garment: '#7c5945',
    garmentDark: '#5e4132',
    pattern: '#d9b896',
    ribbon: '#e8c9a8',
    hanger: '#49362d',
    floor: '#543b2c',
  },
  sand: {
    bg: ['#f4eee2', '#e3d5bd'],
    halo: '#d3bd9a',
    garment: '#bb7b55',
    garmentDark: '#8f583b',
    pattern: '#f1d8b7',
    ribbon: '#f0ddc2',
    hanger: '#4b3a30',
    floor: '#59412e',
  },
  blue: {
    bg: ['#e8eef2', '#d1dde5'],
    halo: '#b8c9d6',
    garment: '#476681',
    garmentDark: '#334e65',
    pattern: '#d8e3ea',
    ribbon: '#f3eee5',
    hanger: '#3d3c3c',
    floor: '#3a4650',
  },
  sky: {
    bg: ['#e8f1f7', '#d1e2ed'],
    halo: '#b9d2e2',
    garment: '#5f89a8',
    garmentDark: '#426d8b',
    pattern: '#f2e0ba',
    ribbon: '#f4d8a6',
    hanger: '#3d4347',
    floor: '#415967',
  },
  cocoa_gift: {
    bg: ['#f5e8dc', '#e7cfba'],
    halo: '#d7b698',
    garment: '#a56a43',
    garmentDark: '#7c4b2e',
    pattern: '#f2dcc3',
    ribbon: '#f2d6b0',
    hanger: '#4b392f',
    floor: '#60412f',
  },
};

function patternDefs(kind, colors) {
  if (kind === 'blouse') {
    return `<pattern id="fabric" width="118" height="118" patternUnits="userSpaceOnUse">
      <rect width="118" height="118" fill="${colors.garment}"/>
      <g fill="${colors.pattern}" opacity="0.92">
        <circle cx="28" cy="28" r="8"/><circle cx="42" cy="20" r="6"/><circle cx="20" cy="43" r="6"/><circle cx="36" cy="43" r="7"/>
        <circle cx="88" cy="82" r="8"/><circle cx="100" cy="74" r="6"/><circle cx="80" cy="97" r="6"/><circle cx="98" cy="98" r="7"/>
      </g>
      <g fill="${colors.garmentDark}" opacity="0.5">
        <circle cx="31" cy="31" r="3"/><circle cx="90" cy="86" r="3"/>
      </g>
    </pattern>`;
  }

  if (kind === 'skirt' || kind === 'shirt') {
    return `<pattern id="fabric" width="140" height="140" patternUnits="userSpaceOnUse">
      <rect width="140" height="140" fill="${colors.garment}"/>
      <rect x="0" y="0" width="70" height="140" fill="${colors.garmentDark}" opacity="0.22"/>
      <rect x="0" y="0" width="140" height="70" fill="${colors.garmentDark}" opacity="0.18"/>
      <path d="M0 70H140M70 0V140" stroke="${colors.pattern}" stroke-width="5" opacity="0.6"/>
      <path d="M0 35H140M35 0V140 M0 105H140M105 0V140" stroke="${colors.pattern}" stroke-width="2" opacity="0.38"/>
    </pattern>`;
  }

  if (kind === 'kids') {
    return `<pattern id="fabric" width="120" height="96" patternUnits="userSpaceOnUse">
      <rect width="120" height="96" fill="${colors.garment}"/>
      <rect x="0" y="0" width="120" height="27" fill="${colors.pattern}" opacity="0.88"/>
      <rect x="0" y="54" width="120" height="17" fill="${colors.garmentDark}" opacity="0.36"/>
    </pattern>`;
  }

  if (kind === 'cardigan') {
    return `<pattern id="fabric" width="42" height="42" patternUnits="userSpaceOnUse">
      <rect width="42" height="42" fill="${colors.garment}"/>
      <path d="M0 7H42M0 21H42M0 35H42" stroke="${colors.pattern}" stroke-width="3" opacity="0.28"/>
      <path d="M12 0V42M28 0V42" stroke="${colors.garmentDark}" stroke-width="2" opacity="0.16"/>
    </pattern>`;
  }

  return `<pattern id="fabric" width="86" height="86" patternUnits="userSpaceOnUse">
    <rect width="86" height="86" fill="${colors.garment}"/>
    <circle cx="43" cy="30" r="10" fill="${colors.pattern}" opacity="0.92"/>
    <circle cx="43" cy="58" r="10" fill="${colors.pattern}" opacity="0.92"/>
  </pattern>`;
}

function hanger(colors) {
  return `<g fill="none" stroke="${colors.hanger}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" opacity="0.95">
    <path d="M600 104c72 0 72 112-2 130-25 6-36 24-36 43"/>
    <path d="M600 277 326 365"/>
    <path d="M600 277 874 365"/>
    <path d="M326 365 874 365" stroke-width="7" opacity="0.42"/>
  </g>`;
}

function backdrop(colors) {
  return `<defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="${colors.bg[0]}"/>
        <stop offset="1" stop-color="${colors.bg[1]}"/>
      </linearGradient>
      <radialGradient id="halo" cx="50%" cy="42%" r="58%">
        <stop offset="0" stop-color="${colors.halo}" stop-opacity="0.78"/>
        <stop offset="1" stop-color="${colors.halo}" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="floorShade" cx="50%" cy="50%" r="50%">
        <stop offset="0" stop-color="${colors.floor}" stop-opacity="0.24"/>
        <stop offset="1" stop-color="${colors.floor}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#bg)"/>
    <circle cx="600" cy="655" r="485" fill="url(#halo)"/>
    <circle cx="600" cy="655" r="380" fill="none" stroke="#ffffff" stroke-width="2" opacity="0.38"/>
    <circle cx="600" cy="655" r="455" fill="none" stroke="#ffffff" stroke-width="2" opacity="0.22" stroke-dasharray="4 18"/>
    <ellipse cx="600" cy="1375" rx="430" ry="70" fill="url(#floorShade)"/>`;
}

function dress(colors) {
  const silhouette = 'M478 338 Q548 316 600 386 Q652 316 722 338 L776 424 L724 474 L717 592 Q800 1015 895 1320 Q600 1394 305 1320 Q400 1015 483 592 L476 474 L424 424 Z';
  return `${backdrop(colors)}
    ${hanger(colors)}
    <defs>
      ${patternDefs('dress', colors)}
      <clipPath id="clip"><path d="${silhouette}"/></clipPath>
    </defs>
    <path d="${silhouette}" fill="url(#fabric)"/>
    <g clip-path="url(#clip)">
      <path d="M600 386 Q552 444 494 350 Q546 320 600 386Z" fill="${colors.bg[0]}" opacity="0.92"/>
      <path d="M600 386 Q648 444 706 350 Q654 320 600 386Z" fill="${colors.bg[0]}" opacity="0.92"/>
      <path d="M472 610 Q600 665 728 610 L722 664 Q600 720 478 664Z" fill="${colors.garmentDark}"/>
      <path d="M600 662 Q545 930 505 1340 M600 662 Q655 930 695 1340" fill="none" stroke="${colors.garmentDark}" stroke-width="8" opacity="0.28"/>
      <path d="M475 640 Q410 980 330 1330 M725 640 Q790 980 870 1330" fill="none" stroke="${colors.pattern}" stroke-width="5" opacity="0.3"/>
    </g>
    <path d="${silhouette}" fill="none" stroke="${colors.garmentDark}" stroke-width="7" opacity="0.18"/>
  `;
}

function blouse(colors) {
  const silhouette = 'M454 330 L520 292 Q600 390 680 292 L746 330 L914 474 L826 594 L714 516 L714 1128 Q600 1184 486 1128 L486 516 L374 594 L286 474 Z';
  return `${backdrop(colors)}
    ${hanger(colors)}
    <defs>
      ${patternDefs('blouse', colors)}
      <clipPath id="clip"><path d="${silhouette}"/></clipPath>
    </defs>
    <path d="${silhouette}" fill="url(#fabric)"/>
    <g clip-path="url(#clip)">
      <path d="M520 292 Q600 411 680 292 L696 320 Q600 452 504 320Z" fill="${colors.garmentDark}" opacity="0.86"/>
      <path d="M600 392 V1160" fill="none" stroke="${colors.garmentDark}" stroke-width="6" opacity="0.42"/>
      <path d="M382 573 L490 520 M818 573 L710 520" fill="none" stroke="${colors.pattern}" stroke-width="14" opacity="0.75"/>
      <path d="M300 480 Q340 520 367 548 M900 480 Q860 520 833 548" fill="none" stroke="${colors.garmentDark}" stroke-width="8" opacity="0.25"/>
      <g fill="${colors.pattern}" stroke="${colors.garmentDark}" stroke-width="3">
        <circle cx="560" cy="690" r="11"/><circle cx="640" cy="690" r="11"/>
        <circle cx="560" cy="840" r="11"/><circle cx="640" cy="840" r="11"/>
        <circle cx="560" cy="990" r="11"/><circle cx="640" cy="990" r="11"/>
      </g>
    </g>
    <path d="${silhouette}" fill="none" stroke="${colors.garmentDark}" stroke-width="7" opacity="0.22"/>
  `;
}

function cardigan(colors) {
  return `${backdrop(colors)}
    ${hanger(colors)}
    <defs>${patternDefs('cardigan', colors)}</defs>
    <path d="M462 348 Q520 322 568 400 L568 1134 Q512 1180 448 1130 L448 520 L360 600 L274 474 Z" fill="url(#fabric)"/>
    <path d="M738 348 Q680 322 632 400 L632 1134 Q688 1180 752 1130 L752 520 L840 600 L926 474 Z" fill="url(#fabric)"/>
    <path d="M568 400 Q600 450 632 400 L632 1140 Q600 1160 568 1134 Z" fill="${colors.bg[0]}" opacity="0.55"/>
    <path d="M448 340 L400 365 M752 340 L800 365" stroke="${colors.garmentDark}" stroke-width="10" opacity="0.4"/>
    <path d="M568 430 V1120 M632 430 V1120" fill="none" stroke="${colors.garmentDark}" stroke-width="10" opacity="0.32"/>
    <g fill="${colors.pattern}" stroke="${colors.garmentDark}" stroke-width="3">
      <circle cx="547" cy="600" r="10"/><circle cx="653" cy="600" r="10"/>
      <circle cx="547" cy="790" r="10"/><circle cx="653" cy="790" r="10"/>
      <circle cx="547" cy="980" r="10"/><circle cx="653" cy="980" r="10"/>
    </g>
    <rect x="330" y="930" width="152" height="142" rx="20" fill="${colors.garmentDark}" opacity="0.32"/>
    <rect x="718" y="930" width="152" height="142" rx="20" fill="${colors.garmentDark}" opacity="0.32"/>
    <path d="M450 610 568 602 M752 610 632 602" stroke="${colors.pattern}" stroke-width="10" opacity="0.35"/>
  `;
}

function skirt(colors) {
  return `${backdrop(colors)}
    ${hanger(colors)}
    <defs>${patternDefs('skirt', colors)}</defs>
    <path d="M452 348 748 348 910 1270 Q600 1352 290 1270 Z" fill="url(#fabric)"/>
    <path d="M436 354 Q600 398 764 354 L752 440 Q600 486 448 440Z" fill="${colors.garmentDark}"/>
    <path d="M600 480 V1320" stroke="${colors.garmentDark}" stroke-width="12" opacity="0.2"/>
    <path d="M470 500 Q420 900 340 1290 M730 500 Q780 900 860 1290" fill="none" stroke="${colors.pattern}" stroke-width="6" opacity="0.35"/>
    <circle cx="600" cy="410" r="15" fill="${colors.pattern}" stroke="${colors.garmentDark}" stroke-width="4"/>
  `;
}

function shirt(colors) {
  const silhouette = 'M464 318 L530 288 Q600 374 670 288 L736 318 L944 472 L856 590 L716 508 L716 1150 Q600 1210 484 1150 L484 508 L344 590 L256 472 Z';
  return `${backdrop(colors)}
    ${hanger(colors)}
    <defs>
      ${patternDefs('shirt', colors)}
      <clipPath id="clip"><path d="${silhouette}"/></clipPath>
    </defs>
    <path d="${silhouette}" fill="url(#fabric)"/>
    <g clip-path="url(#clip)">
      <path d="M530 288 Q600 390 670 288 L690 322 Q600 440 510 322Z" fill="${colors.garmentDark}" opacity="0.82"/>
      <path d="M600 378 V1170" fill="none" stroke="${colors.garmentDark}" stroke-width="8" opacity="0.45"/>
      <path d="M350 574 L488 508 M850 574 L712 508" fill="none" stroke="${colors.pattern}" stroke-width="14" opacity="0.55"/>
      <rect x="630" y="630" width="112" height="128" rx="15" fill="${colors.garmentDark}" opacity="0.28" stroke="${colors.pattern}" stroke-width="4"/>
      <g fill="${colors.pattern}" stroke="${colors.garmentDark}" stroke-width="3">
        <circle cx="570" cy="650" r="10"/><circle cx="570" cy="800" r="10"/>
        <circle cx="570" cy="950" r="10"/><circle cx="570" cy="1100" r="10"/>
      </g>
    </g>
    <path d="${silhouette}" fill="none" stroke="${colors.garmentDark}" stroke-width="7" opacity="0.22"/>
  `;
}

function kids(colors) {
  const silhouette = 'M428 436 L492 394 Q600 476 708 394 L772 436 L908 548 L826 664 L748 604 L748 1152 Q600 1212 452 1152 L452 604 L374 664 L292 548 Z';
  return `${backdrop(colors)}
    ${hanger(colors)}
    <defs>${patternDefs('kids', colors)}</defs>
    <path d="${silhouette}" fill="url(#fabric)"/>
    <path d="M492 394 Q600 493 708 394 L694 438 Q600 527 506 438Z" fill="${colors.garmentDark}" opacity="0.7"/>
    <path d="M600 475 V1180" stroke="${colors.garmentDark}" stroke-width="8" opacity="0.25"/>
    <rect x="336" y="948" width="188" height="158" rx="23" fill="${colors.garmentDark}" opacity="0.26"/>
    <rect x="676" y="948" width="188" height="158" rx="23" fill="${colors.garmentDark}" opacity="0.26"/>
    <path d="M390 670 Q600 735 810 670" fill="none" stroke="${colors.pattern}" stroke-width="15" opacity="0.65"/>
    <circle cx="600" cy="572" r="22" fill="${colors.pattern}" stroke="${colors.garmentDark}" stroke-width="4"/>
    <path d="M600 595 V735" stroke="${colors.garmentDark}" stroke-width="7" opacity="0.35"/>
  `;
}

function gift(colors) {
  return `${backdrop(colors)}
    <g>
      <ellipse cx="600" cy="1230" rx="330" ry="40" fill="${colors.floor}" opacity="0.16"/>
      <rect x="300" y="690" width="600" height="510" rx="30" fill="${colors.garment}"/>
      <rect x="270" y="592" width="660" height="140" rx="28" fill="${colors.garmentDark}"/>
      <rect x="565" y="592" width="70" height="608" fill="${colors.ribbon}"/>
      <rect x="300" y="900" width="600" height="34" fill="${colors.pattern}" opacity="0.65"/>
      <path d="M600 592 C524 500 432 480 402 540 C376 594 470 608 600 592Z" fill="${colors.ribbon}"/>
      <path d="M600 592 C676 500 768 480 798 540 C824 594 730 608 600 592Z" fill="${colors.ribbon}"/>
      <circle cx="600" cy="592" r="57" fill="${colors.ribbon}" stroke="${colors.garmentDark}" stroke-width="6"/>
      <circle cx="600" cy="592" r="18" fill="${colors.garmentDark}" opacity="0.4"/>
      <g fill="${colors.pattern}" opacity="0.7">
        <circle cx="270" cy="380" r="9"/><circle cx="895" cy="730" r="7"/><circle cx="930" cy="910" r="12"/><circle cx="190" cy="1020" r="6"/>
        <rect x="800" y="300" width="26" height="26" rx="5" transform="rotate(18 813 313)"/>
      </g>
    </g>
  `;
}

const RENDERERS = { dress, blouse, cardigan, skirt, shirt, kids, gift };

export const DEMO_PRODUCTS = [
  {
    title: 'Платье в горошек',
    category: 'women',
    sizes: ['46', '48', '50'],
    images: [{ kind: 'dress', palette: 'rose' }, { kind: 'dress', palette: 'rose', variant: 1 }],
  },
  {
    title: 'Блузка с цветочным принтом',
    category: 'women',
    sizes: ['46', '48', '50'],
    images: [{ kind: 'blouse', palette: 'sage' }],
  },
  {
    title: 'Кардиган «Тёплый вечер»',
    category: 'women',
    sizes: ['S', 'M', 'L'],
    images: [{ kind: 'cardigan', palette: 'cocoa' }],
  },
  {
    title: 'Юбка в клетку',
    category: 'women',
    sizes: ['44', '46', '48'],
    images: [{ kind: 'skirt', palette: 'sand' }],
  },
  {
    title: 'Рубашка в клетку',
    category: 'men',
    sizes: ['48', '50', '52', '54'],
    images: [{ kind: 'shirt', palette: 'blue' }],
  },
  {
    title: 'Детский свитер',
    category: 'kids',
    sizes: [],
    images: [{ kind: 'kids', palette: 'sky' }],
  },
  {
    title: 'Подарочный набор «Для уюта»',
    category: 'gifts',
    sizes: [],
    images: [{ kind: 'gift', palette: 'cocoa_gift' }],
  },
];

export function renderDemoImage({ kind, palette, variant = 0 }) {
  const colors = PALETTES[palette] || PALETTES.rose;
  const renderer = RENDERERS[kind] || dress;
  const shifted = variant
    ? {
      ...colors,
      bg: [...colors.bg].reverse(),
      halo: variant === 1 ? colors.halo : colors.bg[0],
    }
    : colors;

  const inner = renderer(shifted);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
    ${inner}
  </svg>`;
}
