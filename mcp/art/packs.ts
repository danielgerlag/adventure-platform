// Coordinates are native game pixels. Never interpolate a user's prompt into SVG.
export const packs = ['fantasy', 'noir', 'sci-fi', 'horror', 'tropical', 'cyberpunk'] as const;

// Shadow, wall, raised edge, skyline, horizon, trim, light, accent, foliage.
const schemes = {
  fantasy: ['191531', '38254f', '63517d', '463975', 'ffb287', 'd88b55', 'ffe698', '87fbe2', '298689'],
  noir: ['101622', '253143', '536879', '394b63', 'becfcd', 'aa7354', 'ffdc95', 'ed5842', '806161'],
  'sci-fi': ['0b1431', '22315a', '41638a', '15184d', '5ccfe2', 'ee8863', 'ffe2a9', '8dfff0', '5275d0'],
  horror: ['100f21', '2d1a33', '674458', '49223c', 'fa6c55', 'bd7654', 'ffbc75', 'a5ffc2', '496655'],
  tropical: ['102838', '184355', '388080', 'a44978', 'ffbd71', 'e87343', 'fff6b1', '56ffde', '299b72'],
  cyberpunk: ['100c29', '251949', '603589', '38157c', 'f53b96', 'df387f', 'ffea7e', '39fff7', '416acf'],
} as const;

function random(seed: string) {
  let n = 2166136261;
  for (const c of seed) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  return (max: number) => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return Math.floor((n * max) / 4294967296);
  };
}

export function draw(pack: string, kind: string, variant: number, seed: string): string {
  const theme = packs.find((p) => p === pack);
  if (!theme || !Number.isSafeInteger(variant) || variant < 0) throw new Error('Unknown artwork pack or variant');
  const rnd = random(seed + '/' + variant);
  // Shift generated illustrations toward one shared tint while retaining contrast.
  const tint = random(seed);
  const shifts = [tint(73) - 36, tint(73) - 36, tint(73) - 36];
  function color(c: string) {
    if (!seed) return '#' + c;
    return (
      '#' +
      shifts
        .map((offset, i) => {
          const channel = parseInt(c.slice(i * 2, i * 2 + 2), 16);
          return Math.min(255, Math.max(0, channel + offset))
            .toString(16)
            .padStart(2, '0');
        })
        .join('')
    );
  }
  const [ink, wall, edge, sky, sun, gold, white, glow, leaf] = schemes[theme].map(color) as [
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
  ];
  const organic = theme === 'fantasy' || theme === 'horror' || theme === 'tropical';
  const city = theme === 'noir' || theme === 'cyberpunk';
  const room = variant % 5;
  let body = '';
  const path = (c: string, d: string) => {
    body += `<path fill="${c}" d="${d}"/>`;
  };
  const box = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}h-${w}z`;
  function rect(c: string, x: number, y: number, w: number, h: number) {
    path(c, box(x, y, w, h));
  }
  function disc(c: string, x: number, y: number, r: number) {
    body += `<circle fill="${c}" cx="${x}" cy="${y}" r="${r}"/>`;
  }
  function group(x: number, y: number, drawPart: () => void, flip = false) {
    body += `<g transform="translate(${x} ${y})${flip ? ' scale(-1 1)' : ''}">`;
    drawPart();
    body += '</g>';
  }
  function repeat(c: string, count: number, fn: (i: number) => string) {
    path(c, Array.from({ length: count }, (_, i) => fn(i)).join(''));
  }
  function finish(w: number, h: number) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">${body}</svg>`;
  }
  // A stepped frame with a lit top and a shaded lip.
  function panel(x: number, y: number, w: number, h: number, c = wall, trim = edge) {
    rect(ink, x, y, w, h);
    path(trim, `M${x + 1} ${y + 1}h${w - 2}v${h - 3}h-${w - 2}z`);
    rect(c, x + 2, y + 3, w - 4, h - 5);
  }
  function star(x: number, y: number) {
    return `M${x} ${y}l1 3 3 1-3 1-1 3-1-3-3-1 3-1z`;
  }
  function frond(c: string, x: number, y: number) {
    group(x, y, () => {
      for (const flip of [false, true])
        group(
          0,
          0,
          () => {
            path(c, 'M0 0l7-8 12-3 7 3-9 1-5 4 1-3-7 5 13-2 10 5 4 8-9-6 2 4-11-7 1 3-11-2 10 8 3 12-9-11 1 5z');
          },
          flip,
        );
      path(c, 'M0 0l-2-10 4-9 2 10-3 9z');
    });
  }
  function vista() {
    body += `<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="${sky}"/><stop offset=".86" stop-color="${sun}"/></linearGradient><radialGradient id="halo"><stop stop-color="${white}" stop-opacity=".5"/><stop offset="1" stop-color="${sun}" stop-opacity="0"/></radialGradient></defs>`;
    if (room === 2) {
      rect(wall, 0, 0, 320, 156);
      repeat(edge, 12, (i) => box(2 + i * 27, 2, 23, 15));
      return;
    }
    rect('url(#sky)', 0, 0, 320, 130);
    repeat(white, 65, () => box(rnd(320), rnd(68), 1, 1));
    const mx = 132 + rnd(45);
    const my = 48 + rnd(12);
    disc('url(#halo)', mx, my, 67);
    disc(white, mx, my, 23);
    if (theme === 'sci-fi') {
      disc(leaf, mx - 3, my + 2, 22);
      disc(sky, mx - 7, my + 3, 18);
      group(mx, my, () => {
        path(glow, 'M-19 0Q-60 29-6 5Q49-21 17-16L18-17Q57-23-1 7Q-65 34-19 0');
        path(white, star(29, -21) + star(-40, -10));
      });
    }
    if (theme === 'fantasy') disc(sun, mx - 8, my - 5, 20);
    repeat(sun, 15, () => box(rnd(290), 61 + rnd(24), 8 + rnd(48), 1 + rnd(3)));
    if (city || theme === 'sci-fi') {
      for (let x = 0; x < 320; x += 15) {
        const y = 64 + rnd(36);
        path(edge, box(x, y, 15, 110 - y) + box(x + 4, y - 6, 8, 6) + box(x + 7, y - 19, 1, 14));
      }
      for (let x = -2; x < 320; x += 21) {
        const y = 72 + rnd(29);
        path(wall, box(x, y, 21, 124 - y) + box(x + 3, y - 6, 11, 6));
        repeat(rnd(2) ? glow : white, 9, () => box(x + 3 + rnd(4) * 4, y + 4 + rnd(5) * 5, 2, 2));
        if (theme === 'cyberpunk') path(rnd(2) ? glow : sun, box(x, y, 2, 27) + box(x, y, 16, 1));
      }
      if (theme === 'noir') {
        repeat(edge, 55, () => `M${rnd(320)} ${rnd(98)}l1 0-3 7z`);
        path(ink, 'M0 92Q94 122 160 82Q226 122 320 92V94Q225 124 160 84Q94 124 0 94Z');
      }
    } else {
      repeat(edge, 10, (i) => `M${i * 38 - 45} 113l40 -${24 + rnd(29)} 44 53z`);
      if (theme === 'tropical') {
        for (const x of [44, 236, 288]) {
          path(wall, `M${x} 115q2-24-8-50q14 15 14 50z`);
          frond(wall, x - 8, 65);
        }
        path(white, 'M182 103l15-24v24zM199 83l9 20h-9z');
        path(ink, 'M178 105h34l-6 5h-22z');
      } else {
        for (let i = 0; i < 5; i++) {
          const x = 173 + i * 12,
            y = 70 - (2 - Math.abs(i - 2)) * 10 + rnd(8);
          path(wall, box(x, y, 13, 110 - y) + `M${x - 3} ${y}l9-19 10 19z`);
          path(white, box(x + 4, y + 4, 2, 6) + box(x + 8, y + 4, 2, 6));
        }
        repeat(ink, 4, () => `M${mx - 34 + rnd(54)} ${my - 7 + rnd(26)}l5 1 5-3-5 6z`);
        repeat(wall, 31, () => `M${rnd(320)} 112l7 -${9 + rnd(22)} 7 31z`);
      }
    }
    rect(wall, 0, 111, 320, 49);
    repeat(edge, 48, () => box(rnd(320), 111 + rnd(31), 6 + rnd(15), 1));
    repeat(sun, 22, () => box(mx - 18 + rnd(32), 111 + rnd(25), 4 + rnd(10), 1));
    path(ink, 'M0 0h320v151h-32V78l-22-32-45-21H99L54 46 32 78v73H0z');
    path(wall, 'M0 0h320v142h-24V74l-25-34-47-22H96L49 40 24 74v68H0z');
    path(gold, 'M0 13h320v2H0zM0 24h62L25 63H0zM320 24h-62l37 39h25z');
    repeat(ink, 15, (i) => box(3 + i * 23, 3, 18, 7));
    if (organic) {
      for (const x of [6, 40, 73, 246, 279, 312]) {
        frond(ink, x, 14 + rnd(13));
        frond(leaf, x, 8 + rnd(9));
      }
    } else {
      repeat(glow, 6, (i) => box(76 + i * 31, 13, 16, 2));
      for (const x of [34, 282]) path(ink, box(x, 30, 4, 107) + box(x + 6, 27, 2, 110));
    }
    rect(ink, 0, 137, 320, 22);
    repeat(edge, 20, (i) => box(i * 16, 140, 14, 11));
    rect(gold, 0, 137, 320, 2);
  }

  function floor() {
    rect(wall, 0, 156, 320, 44);
    repeat(edge, 4, (i) => box(0, [157, 164, 174, 187][i]!, 320, 1));
    repeat(ink, 13, (i) => `M${10 + i * 25} 156h1l${(i - 6) * 7} 44h-2z`);
    repeat(edge, 70, () => box(rnd(320), 157 + rnd(39), 2 + rnd(7), 1));
    repeat(gold, 16, () => box(rnd(320), 157 + rnd(6), 4, 1));
    repeat(ink, 4, (i) => box(0, [156, 163, 173, 186][i]!, 320, 1));
  }
  function door(x: number, w: number, y = 84) {
    group(x, y, () => {
      const h = 156 - y,
        mid = w / 2;
      path(ink, `M-4 0l8-8h${w - 8}l8 8v${h}H-4z`);
      panel(0, 0, w, h, wall, gold);
      if (organic) repeat(edge, Math.floor(w / 5) - 1, (i) => box(4 + i * 5, 6, 2, h - 9));
      else path(edge, `M4 6h${w - 8}v14l-7 7H4zM4 30h${w - 8}v${h - 36}H4z`);
      rect(ink, mid - 1, 3, 2, h - 3);
      path(ink, box(2, 18, w - 4, 5) + box(2, h - 17, w - 4, 5));
      path(gold, box(3, 18, w - 6, 2) + box(3, h - 17, w - 6, 2));
      disc(ink, mid, 37, 7);
      path(glow, star(mid, 33));
      rect(white, mid - 6, -5, 12, 2);
      rect(edge, -2, h - 2, w + 4, 2);
    });
  }
  function locker(x: number, y: number, w: number) {
    panel(x, y, w, 155 - y, gold, white);
    panel(x + 4, y + 5, w - 8, 146 - y, edge, wall);
    repeat(ink, 3, (i) => box(x + 8, y + 9 + i * 4, w - 16, 2));
    rect(gold, x + 7, y + 23, w - 14, 119 - y);
    rect(ink, x + w - 14, y + 26, 5, 9);
    rect(white, x + w - 13, y + 27, 2, 6);
    rect(ink, x - 1, 152, w + 2, 3);
  }
  function notice(x: number, y: number, w: number, h: number) {
    panel(x, y, w, h, white, gold);
    repeat(wall, 3, (i) => box(x + 5, y + 6 + i * 4, w - 10 - rnd(14), 2));
    disc(gold, x + w - 8, y + h - 7, 4);
  }
  function vessel() {
    if (organic) {
      path(ink, 'M104 126H217L201 149H123Z');
      path(gold, 'M111 129H211L204 137H119ZM126 144H198V146H126Z');
      rect(ink, 156, 79, 3, 52);
      path(white, 'M153 82L112 121H153ZM162 88L197 121H162Z');
      path(gold, 'M153 82L143 121H153ZM162 89L166 121H162ZM159 79H181L160 86Z');
      path(leaf, star(141, 105));
    } else {
      path(ink, 'M105 129L125 103H175L217 132V145H105ZM119 145H133V153H119ZM191 145H205V153H191Z');
      path(gold, 'M107 131L126 106H174L211 132V139H107Z');
      path(edge, 'M111 132L128 108H173L204 132Z');
      path(ink, 'M124 125L132 111H149V125ZM153 111H171L190 125H153Z');
      path(glow, 'M130 119L133 113H147V117ZM155 113H170L179 119L155 117Z');
      path(white, 'M108 132H126V135H108ZM194 132H211V135H194Z');
      if (theme === 'noir')
        for (const x of [128, 190]) {
          disc(ink, x, 143, 11);
          disc(edge, x, 143, 6);
          disc(white, x, 143, 3);
        }
      else repeat(ink, 6, (i) => box(134 + i * 7, 134, 4, 3));
    }
  }
  function lantern(x: number, y: number) {
    rect(ink, x - 1, 0, 2, y);
    disc('url(#halo)', x, y, 18);
    path(ink, `M${x} ${y - 10}l7 6h-2v10h-3l-2 4-2-4h-3V${y - 4}h-2z`);
    path(gold, box(x - 3, y - 4, 6, 9));
    rect(white, x - 2, y - 4, 3, 8);
  }
  function shelves(x: number, y: number, count: number) {
    panel(x, y, count * 8 + 6, 24, ink, edge);
    for (let i = 0; i < count; i++) {
      const pos = x + 4 + i * 8,
        h = 7 + rnd(7);
      rect(rnd(2) ? gold : leaf, pos, y + 21 - h, 6, h);
      rect(edge, pos + 2, y + 17 - h, 2, 4);
      rect(white, pos + 1, y + 22 - h, 2, 3);
    }
  }
  function workshop() {
    rect(wall, 0, 36, 320, 121);
    for (let i = 0; i < 5; i++) {
      const x = 64 * i;
      panel(x, 34, 64, 122);
      path(ink, box(x + 5, 43, 3, 3) + box(x + 56, 43, 3, 3) + box(x + 5, 147, 3, 3) + box(x + 56, 147, 3, 3));
      repeat(ink, 3, (j) => box(x + 12, 47 + j * 4, 40, 2));
    }
    // The tall central furnace leaves space for a pinned chart above the aperture.
    panel(127, 61, 63, 96, edge, gold);
    panel(132, 107, 53, 45, ink, wall);
    rect(gold, 136, 144, 45, 2);
    repeat(
      theme === 'cyberpunk' || theme === 'sci-fi' ? glow : gold,
      10,
      (i) => `M${136 + 4 * i} 144l3 -${6 + rnd(20)}L${144 + 4 * i} 144z`,
    );
    repeat(ink, 7, (i) => box(136 + i * 7, 111, 2, 39));
    for (const x of [52, 201, 293]) {
      rect(ink, x, 26, 13, 130);
      rect(edge, x + 2, 26, 9, 128);
      rect(gold, x + 4, 26, 3, 129);
      repeat(ink, 4, (i) => box(x - 2, 46 + i * 29, 17, 6));
      repeat(edge, 4, (i) => box(x, 47 + i * 29, 12, 2));
    }
    for (const y of [20, 31]) {
      rect(ink, 0, y, 320, 11);
      rect(edge, 0, y + 1, 320, 5);
      rect(gold, 0, y + 2, 320, 1);
      repeat(ink, 9, (i) => box(18 + i * 36, y, 5, 9));
    }
    shelves(65, 68, 7);
    path(ink, 'M3 40Q114 78 158 31Q206 65 288 37V40Q206 69 158 35Q114 82 3 42');
    lantern(27, 55);
    lantern(275, 49);
    disc(ink, 155, 48, 15);
    disc(gold, 155, 48, 12);
    disc(white, 155, 48, 10);
    path(wall, 'M147 42L157 48L155 50Z');
    repeat(wall, 3, (i) => box(150 + i * 5, 52, 2, 2));
  }
  function balcony() {
    for (const x of [55, 108, 202, 264]) {
      panel(x, 24, 10, 127, wall, edge);
      rect(gold, x + 3, 26, 2, 119);
      rect(ink, x - 2, 79, 14, 7);
      rect(gold, x - 1, 81, 12, 2);
    }
    if (organic) {
      path(ink, 'M0 28H320V61H0Z');
      for (let i = 0; i < 20; i++) {
        const x = i * 16;
        path(i % 2 ? gold : white, `M${x} 28h16v30l-8 7-8-7z`);
        path(i % 2 ? wall : edge, `M${x} 54h16v3h-16z`);
      }
      rect(ink, 0, 24, 320, 5);
      rect(gold, 0, 26, 320, 1);
      shelves(62, 125, 6);
      shelves(186, 82, 3);
    } else {
      path(ink, 'M0 16H320V75H245L211 40H109L75 75H0Z');
      path(edge, 'M0 21H320V68H250L218 36H102L70 68H0Z');
      repeat(wall, 4, (i) => box(0, 25 + i * 12, 320, 4));
      repeat(glow, 8, (i) => box(i * 44, 23, 12, 2));
      panel(244, 35, 68, 26, wall, gold);
      path(glow, 'M255 48H297L292 43H298L305 50L298 57H292L297 52H255Z');
      panel(6, 35, 68, 26, wall, gold);
      path(glow, 'M62 48H23L28 43H22L15 50L22 57H28L23 52H62Z');
    }
    lantern(119, 75);
    lantern(193, 75);
    rect(ink, 40, 123, 76, 33);
    repeat(edge, 5, (i) => box(46 + i * 14, 128, 10, 22));
    rect(gold, 40, 123, 76, 2);
    panel(129, 67, 60, 18, ink, edge);
    repeat(glow, 3, (i) => star(142 + i * 17, 72));
  }
  function dome() {
    path(wall, 'M0 0H320V156H0ZM78 30V106H260V30Z');
    repeat(ink, 7, (i) => box(0, 8 + i * 22, 71, 2) + box(267, 8 + i * 22, 53, 2));
    repeat(edge, 10, (i) => box(78 + i * 19, 14, 13, 4));
    path(gold, box(60, 0, 3, 156) + box(274, 0, 3, 156));
    repeat(ink, 7, (i) => box(83 + i * 26, 116, 20, 26));
    repeat(edge, 7, (i) => box(86 + i * 26, 119, 14, 21));
    panel(280, 25, 31, 56, sky, edge);
    path(white, 'M286 64L294 44L302 50L306 36L302 52L294 47Z');
    path(glow, star(286, 60) + star(294, 40) + star(302, 47) + star(306, 32));
    if (organic) lantern(41, 44);
    // Lookout tripod and brass tube.
    path(ink, 'M119 104L89 155H98L120 115V155H126L125 116L146 155H155L125 104Z');
    path(gold, 'M120 104L90 155H93L120 110ZM125 105L150 155H153Z');
    path(ink, 'M72 125L146 84L157 103L77 133Z');
    path(gold, 'M74 125L147 86L154 101L78 131Z');
    path(white, 'M98 114L145 89L147 93Z');
    disc(ink, 121, 107, 8);
    disc(gold, 121, 107, 5);
    disc(white, 120, 106, 2);
    path(ink, 'M140 84L147 81L159 103L151 106Z');
    path(glow, 'M145 83L148 82L158 103L155 104Z');
  }
  function garden() {
    path(ink, 'M28 148V67L89 17H230L292 67V148H287V69L228 21H91L33 69V148ZM95 19H100V145H95ZM218 19H223V145H218Z');
    rect(ink, 30, 81, 255, 3);
    rect(gold, 30, 81, 255, 1);
    for (const x of [13, 48, 85, 105, 210, 229, 273, 309]) {
      const h = 29 + rnd(33);
      rect(ink, x, 17, 2, h - 17);
      rect(leaf, x, 17, 1, h - 17);
      repeat(leaf, 5, (i) => `M${x} ${h - i * 5}l${i % 2 ? -6 : 6}-3v4l${i % 2 ? 6 : -6} 2z`);
      path(gold, star(x, h));
    }
    lantern(66, 59);
    lantern(202, 33);
    path(ink, 'M42 125H108V133H105V151H101V133H49V151H45V133H42Z');
    rect(gold, 42, 125, 66, 2);
    for (const x of [55, 77, 94]) {
      path(leaf, `M${x} 116l-9-10 7 2 2-13 3 13 8-3-8 11z`);
      path(white, star(x, 95));
      rect(gold, x - 6, 115, 13, 10);
      rect(ink, x - 6, 117, 13, 2);
    }
  }
  // Frame both sides of the stage without covering interaction targets.
  function trim() {
    for (const flip of [false, true])
      group(
        flip ? 320 : 0,
        0,
        () => {
          switch (theme) {
            case 'fantasy':
              path(ink, 'M0 3H99L63 19H0Z');
              path(gold, 'M0 4H88L65 15H0Z');
              path(wall, 'M0 6H76L61 13H0Z');
              repeat(white, 5, (i) => star(7 + i * 12, 5));
              path(ink, 'M1 12H16V57L8 69L1 57Z');
              path(leaf, 'M3 15H14V56L8 64L3 56Z');
              path(white, 'M8 23L10 35L13 40L10 39L8 53L6 39L4 40L6 35Z');
              break;
            case 'horror':
              path(
                ink,
                'M0 115L4 93L2 74L10 61L28 52L34 40L33 33L39 41L32 51L58 46L69 35L75 34L61 49L29 56L11 68L10 86L23 74L30 75L15 82L7 98L8 130H0Z',
              );
              path(edge, 'M0 5L44 0L0 1L0 53L5 6L35 31L6 4L19 45Z');
              path(
                edge,
                'M2 31L10 23L20 18L26 8L32 0L24 8L19 17L10 21L2 29ZM1 42L15 30L28 24L35 11L44 0L34 10L27 23L14 29L1 40Z',
              );
              path(ink, 'M23 17H24V29H23Z');
              disc(ink, 23, 30, 3);
              rect(white, 22, 30, 1, 1);
              break;
            case 'tropical':
              path(ink, 'M0 5L160 24V25L0 7Z');
              repeat(gold, 6, (i) => `M${8 + i * 26} ${7 + i * 3}h11l-5 10z`);
              repeat(white, 6, (i) => `M${20 + i * 26} ${8 + i * 3}h11l-5 10z`);
              frond(leaf, 10, 20);
              break;
            case 'noir':
              repeat(wall, 4, (i) => box(4 + i * 6, 1, 2, 35 - i * 3));
              repeat(ink, 4, (i) => box(3, 3 + i * 6, 48 - i * 5, 3));
              path(ink, 'M0 8H106L52 15V21H0ZM0 29H18L6 56H0Z');
              repeat(white, 4, (i) => box(8 + i * 10, 11, 6, 5));
              break;
            case 'sci-fi':
              path(ink, 'M0 0H105L74 21H32L0 64Z');
              path(edge, 'M0 0H98L72 16H30L0 58Z');
              path(wall, 'M0 0H86L68 12H25L0 45Z');
              repeat(glow, 6, (i) => box(18 + i * 9, 4, 5, 3));
              path(glow, 'M0 49L22 20L0 52Z');
              disc(ink, 9, 14, 7);
              disc(gold, 9, 14, 4);
              disc(white, 9, 14, 2);
              break;
            case 'cyberpunk':
              path(ink, 'M0 0H110L84 13H31L0 52Z');
              path(glow, 'M0 38L26 7H81L71 10H27L0 43Z');
              panel(3, 12, 16, 54, ink, gold);
              path(
                sun,
                'M7 18H15L11 25H15L7 36L10 28H6ZM6 45L11 38L16 45H13L11 42L9 45ZM6 54L11 47L16 54H13L11 51L9 54Z',
              );
              rect(glow, 7, 58, 8, 2);
              break;
          }
        },
        flip,
      );
  }
  function scene() {
    vista();
    floor();
    switch (room) {
      case 0:
        garden();
        door(246, 48, 70);
        for (const x of [0, 27, 54, 80, 207, 231, 314]) {
          frond(ink, x, 138);
          frond(leaf, x, 133);
          path(white, star(x, 123));
        }
        path(leaf, 'M156 144V112H159V130L174 118L171 128L159 135V142ZM156 132L141 123L145 133L156 136Z');
        path(glow, 'M156 120L150 110L157 114L163 109L159 120Z');
        path(ink, 'M141 137H175L170 155H145Z');
        path(gold, 'M144 140H172L168 153H147Z');
        rect(white, 144, 139, 28, 2);
        break;
      case 1:
        lantern(86, 58);
        lantern(283, 43);
        door(65, 30, 88);
        door(268, 40);
        locker(18, 99, 36);
        vessel();
        notice(14, 38, 57, 22);
        break;
      case 2:
        workshop();
        door(7, 42);
        locker(65, 96, 54);
        notice(136, 69, 43, 34);
        panel(219, 71, 66, 78, edge, gold);
        panel(226, 78, 52, 46, wall);
        repeat(gold, 5, (i) => box(232 + 8 * i, 87, 4, 28));
        repeat(white, 5, (i) => box(232 + 8 * i, 90 + rnd(18), 4, 3));
        repeat(ink, 3, (i) => box(230 + 16 * i, 129, 10, 11));
        break;
      case 3:
        balcony();
        door(8, 40, 87);
        door(274, 38, 78);
        notice(65, 92, 39, 29);
        panel(127, 131, 62, 26, gold);
        panel(133, 137, 50, 16, wall);
        path(white, star(158, 141));
        panel(211, 89, 37, 67, edge, gold);
        panel(216, 99, 27, 42, ink);
        path(white, 'M220 122H235V133H232V136H223V133H220ZM235 124H239V130H235Z');
        path(glow, 'M224 121L222 115L225 110L224 116L226 121ZM230 119L228 113L231 109L230 114L232 119Z');
        break;
      case 4:
        dome();
        door(5, 42, 79);
        path(ink, 'M72 24H265V112H72ZM78 30V106H259V30Z');
        path(gold, box(76, 27, 186, 2) + box(75, 108, 188, 2));
        panel(178, 116, 67, 43);
        panel(186, 119, 51, 22, ink);
        repeat(glow, 8, (i) => box(191 + i * 5, 127 + rnd(6), 4, 2));
        repeat(gold, 6, (i) => box(187 + i * 8, 146, 5, 5));
        break;
    }
  }

  function actor() {
    const coat = rnd(2) ? leaf : gold;
    const skin = rnd(3) ? '#e6a673' : '#a05741';
    for (let i = 0; i < 5; i++) {
      const stride = [0, 3, 0, -3, 1][i]!;
      group(i * 20, 0, () => {
        for (const dir of [-1, 1]) {
          const dx = stride * dir;
          const x = dir === -1 ? 6 : 10;
          path(ink, `M${x} 21h4l${dx} 11h2v4h-6z`);
          path(dir === -1 ? wall : edge, `M${x} 22h3l${dx} 9h-3z`);
          rect(gold, x + dx, 32, 4, 1);
        }
        group(i === 4 ? 1 : 0, i === 1 || i === 3 ? 1 : 0, () => {
          path(ink, 'M6 13h7l2 13H4zM4 4h10v11H4z');
          path(coat, 'M7 14h5l2 10H5z');
          path(white, 'M11 15h1v6h-1zM11 22h2v2h-2z');
          rect(wall, 6, 21, 8, 2);
          path(skin, 'M9 5h5v5h2v1h-2v2H9z');
          rect(ink, 12, 8, 1, 2);
          rect(white, 14, 10, 1, 1);
          path(glow, 'M6 13h8v2H6zM6 14l-5 4v-3z');
          path(wall, 'M5 6h4v4H7v3H5z');
          switch (theme) {
            case 'fantasy':
              path(ink, 'M1 8L11 0L15 7H18V9H1Z');
              path(leaf, 'M4 7L11 1L14 7Z');
              path(gold, 'M8 6L13 5V7H8Z');
              break;
            case 'tropical':
            case 'noir':
              path(ink, 'M1 6H5L6 1H13L15 6H18V8H1Z');
              path(theme === 'noir' ? edge : white, 'M3 6H6L7 2H12L14 6H17V7H3Z');
              rect(gold, 6, 5, 8, 1);
              break;
            case 'sci-fi':
              path(edge, 'M3 6L6 2H13L16 5V12H15V7H8V13H4Z');
              path(glow, 'M9 7H16V10H10Z');
              rect(white, 12, 7, 3, 1);
              break;
            case 'horror':
              path(wall, 'M2 14V6L8 1L14 4L16 8H10L8 12Z');
              path(gold, 'M8 12L10 7H15L13 5L9 6Z');
              break;
            case 'cyberpunk':
              path(sun, 'M5 12L2 5L6 6L5 1L9 4L13 1L12 4L17 3L14 7H8Z');
              rect(glow, 11, 8, 4, 1);
          }
          const handX = i === 4 ? 16 : 7 - stride;
          const handY = i === 4 ? 16 : 22;
          path(ink, `M6 15h4L${handX + 2} ${handY + 2}h-5z`);
          path(coat, `M7 15h2L${handX + 1} ${handY}h-3z`);
          rect(skin, handX - 1, handY, 3, 3);
        });
      });
    }
    return finish(100, 36);
  }

  function prop() {
    switch (variant % 6) {
      case 0:
        path(white, 'M10 0L13 6L20 4L16 10L21 15L14 14L10 19L7 14L0 15L5 10L0 4L8 6Z');
        path(glow, 'M10 4L12 8L17 7L14 10L17 13L12 12L10 16L8 12L4 13L7 10L4 7L8 8Z');
        disc(gold, 10, 10, 3);
        return finish(21, 19);
      case 1:
        path(ink, 'M6 14H19L24 42H1Z');
        path(leaf, 'M7 17H18L22 40H3Z');
        panel(2, 4, 21, 16, gold, white);
        rect(ink, 4, 8, 17, 8);
        path(glow, box(7, 10, 3, 4) + box(15, 10, 3, 4));
        rect(ink, 11, 0, 2, 5);
        rect(white, 10, 0, 4, 2);
        path(gold, star(12, 23));
        panel(0, 39, 25, 8);
        return finish(25, 47);
      case 2:
        panel(1, 10, 30, 21, gold, white);
        panel(2, 6, 28, 11, edge, gold);
        path(ink, box(6, 8, 3, 20) + box(23, 8, 3, 20));
        panel(12, 14, 8, 9, white);
        rect(ink, 15, 18, 2, 3);
        break;
      case 3:
        disc(gold, 16, 6, 6);
        disc(ink, 16, 6, 4);
        panel(7, 8, 18, 21, glow, gold);
        path(white, star(16, 14));
        path(ink, box(4, 27, 24, 4) + box(5, 8, 22, 3) + box(11, 11, 1, 16) + box(20, 11, 1, 16));
        break;
      case 4:
        panel(3, 2, 25, 29, leaf, gold);
        rect(white, 6, 25, 21, 4);
        path(white, star(17, 10));
        rect(ink, 8, 3, 2, 21);
        rect(gold, 21, 23, 3, 9);
        break;
      case 5:
        path(ink, 'M2 12L9 3H23L30 12L16 31Z');
        path(leaf, 'M4 12L10 5H22L28 12L16 28Z');
        path(glow, 'M4 12L10 5H22L20 12L16 28L12 12Z');
        path(white, 'M10 5H16L12 12H4ZM20 12L22 5L28 12Z');
        break;
    }
    return finish(32, 32);
  }
  function icon() {
    switch (variant % 6) {
      case 0:
        path(ink, 'M8 1H16V8L21 13V23H3V13L8 8Z');
        path(edge, 'M9 6H15V9L19 13V21H5V13L9 9Z');
        rect(gold, 9, 2, 6, 3);
        rect(glow, 6, 14, 12, 6);
        rect(white, 8, 12, 2, 5);
        break;
      case 1:
        path(ink, 'M2 18L13 7V2L19 0L18 6L23 4L22 10L16 12L6 24Z');
        path(edge, 'M4 18L14 8V3L17 2L16 8L21 6L20 9L15 11L6 22Z');
        path(white, 'M5 18L14 9L15 10L6 19Z');
        break;
      case 2:
        panel(6, 1, 12, 22, glow, gold);
        path(edge, box(5, 2, 14, 5) + box(5, 17, 14, 5));
        path(white, box(6, 3, 10, 2) + box(6, 18, 10, 2) + box(9, 7, 2, 10));
        break;
      case 3:
        panel(13, 9, 10, 9, gold);
        panel(2, 8, 16, 14, white, gold);
        path(ink, 'M5 10H16V12H5Z');
        path(glow, 'M7 8L4 5L8 0L7 4L9 7ZM13 7L11 4L14 0L13 4L15 7Z');
        break;
      case 4:
        panel(1, 4, 22, 16, white, gold);
        path(wall, box(4, 9, 6, 7) + box(12, 9, 8, 2) + box(12, 13, 5, 2));
        rect(glow, 5, 10, 3, 4);
        break;
      case 5:
        path(ink, 'M1 6L6 1H12V9L22 18V23H16L9 13H1Z');
        path(gold, 'M3 7L7 3H10V9L21 19V21H18L10 11H3Z');
        rect(ink, 6, 5, 3, 3);
        path(white, 'M10 10L12 11L20 19H18Z');
        break;
    }
    return finish(24, 24);
  }
  switch (kind) {
    case 'background':
      scene();
      trim();
      return finish(320, 200);
    case 'foreground':
      for (const flip of [false, true])
        group(
          flip ? 320 : 0,
          0,
          () => {
            const x = 18 + rnd(21);
            if (organic) {
              frond(leaf, x, 198);
              if (theme === 'fantasy') path(white, star(x - 5, 184));
              if (theme === 'horror') path(ink, 'M0 200V163L4 182L17 174L7 192L25 186L8 198Z');
              frond(ink, x + 7, 201);
              frond(ink, 2, 181);
            } else {
              path(ink, `M0 174h${x}l19 20h36v6H0Z`);
              path(edge, `M0 177h${x - 2}l10 11H0Z`);
              rect(glow, 4, 181, 9, 2);
            }
          },
          flip,
        );
      return finish(320, 200);
    case 'character':
      return actor();
    case 'prop':
      return prop();
    case 'icon':
      return icon();
    default:
      throw new Error('Unknown artwork kind');
  }
}
