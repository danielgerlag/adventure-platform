import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const directory = fileURLToPath(new URL('../public/art/', import.meta.url));
await mkdir(directory, { recursive: true });
let seed = 47;
let count = 0;
const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const rect = (x, y, w, h, color, opacity = 1) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}" opacity="${opacity}"/>`;
const poly = (points, color) => `<polygon points="${points}" fill="${color}"/>`;
const line = (x1, y1, x2, y2, color, width = 1) => `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${color}" stroke-width="${width}" fill="none"/>`;
const ellipse = (x, y, rx, ry, color) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${color}"/>`;
const label = (x, y, content, color = '#9aafbc', size = 4) => `<text x="${x}" y="${y}" fill="${color}" font-family="monospace" font-size="${size}" letter-spacing=".5">${content}</text>`;
const defs = `<defs>
  <linearGradient id="space" x2=".8" y2="1"><stop stop-color="#10162e"/><stop offset="1" stop-color="#283e59"/></linearGradient>
  <linearGradient id="wall" x2="0" y2="1"><stop stop-color="#333b50"/><stop offset="1" stop-color="#172534"/></linearGradient>
  <linearGradient id="floor" x2="0" y2="1"><stop stop-color="#344252"/><stop offset="1" stop-color="#131d2b"/></linearGradient>
  <linearGradient id="hull" x2=".4" y2="1"><stop stop-color="#e1c9a4"/><stop offset=".38" stop-color="#a6a797"/><stop offset=".72" stop-color="#70878a"/><stop offset="1" stop-color="#354d61"/></linearGradient>
  <linearGradient id="glass-shine" x2=".8" y2="1"><stop stop-color="#b9e1c9" stop-opacity=".3"/><stop offset=".4" stop-color="#86c6c5" stop-opacity=".03"/><stop offset="1" stop-color="#11263a" stop-opacity=".2"/></linearGradient>
  <radialGradient id="warm-light"><stop stop-color="#edbe7b" stop-opacity=".25"/><stop offset="1" stop-color="#edbe7b" stop-opacity="0"/></radialGradient>
  <radialGradient id="cool-light"><stop stop-color="#91ded5" stop-opacity=".2"/><stop offset="1" stop-color="#91ded5" stop-opacity="0"/></radialGradient>
  <pattern id="dither" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="1" height="1" fill="#b9d8db" opacity=".035"/><rect x="2" y="2" width="1" height="1" fill="#040b19" opacity=".095"/></pattern>
  <pattern id="grate" width="5" height="3" patternUnits="userSpaceOnUse"><rect width="5" height="3" fill="#172532"/><rect x="1" y="1" width="3" height="1" fill="#415360"/></pattern>
  <pattern id="glass" width="30" height="30" patternUnits="userSpaceOnUse"><path d="M0 30L30 0" stroke="#8ccbc2" opacity=".05" stroke-width="8"/></pattern>
</defs>`;
async function save(name, body, width = 320, height = 200) {
  await writeFile(`${directory}/${name}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" shape-rendering="crispEdges">${defs}${body}</svg>\n`);
  count++;
}
function stars(x, y, width, height, count = 90) {
  let s = '';
  for (let i = 0; i < count; i++) {
    const sx = Math.floor(x + random() * width);
    const sy = Math.floor(y + random() * height);
    s += rect(sx, sy, 1, 1, ['#637b94', '#a4bbc5', '#d6d7c4'][i % 3]);
    if (i % 17 === 0) s += rect(sx - 1, sy, 3, 1, '#bfd1d1', .65) + rect(sx, sy - 1, 1, 3, '#bfd1d1', .65);
  }
  return s;
}
function noise(x, y) {
  const hash = (a, b) => {
    let n = Math.imul(a, 374761393) ^ Math.imul(b, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return (hash(ix, iy) * (1 - u) + hash(ix + 1, iy) * u) * (1 - v)
    + (hash(ix, iy + 1) * (1 - u) + hash(ix + 1, iy + 1) * u) * v;
}
function planet(cx, cy, radius) {
  let output = ellipse(cx, cy, radius + 2, radius + 2, '#416d86');
  for (let y = -radius; y < radius; y++) {
    let previous = '', start = -radius;
    for (let x = -radius; x <= radius; x++) {
      const nx = (x + .5) / radius, ny = (y + .5) / radius;
      const length = nx * nx + ny * ny;
      let color = '';
      if (length < 1) {
        const nz = Math.sqrt(1 - length);
        const longitude = Math.atan2(nx, nz) * 2.8 + 12;
        const latitude = Math.asin(ny) * 3.4 + 19;
        const terrain = noise(longitude, latitude) * .58 + noise(longitude * 2.2, latitude * 2.2) * .28 + noise(longitude * 5, latitude * 5) * .14;
        const land = Math.max(0, Math.min(1, (terrain - .49) * 12));
        const clouds = Math.max(0, Math.min(1, (noise(longitude * 3 + 15, latitude * 9 + Math.sin(longitude * 4) * 2) - .48) * 2.8));
        const light = .15 + Math.max(0, nx * -.6 + ny * -.45 + nz * .65) * .85;
        const rim = Math.pow(1 - nz, 3) * .35;
        const ocean = [36, 102, 136], ground = [100, 136, 112], cloud = [206, 216, 190];
        const channels = ocean.map((value, index) => {
          const surface = value * (1 - land) + ground[index] * land;
          const illuminated = (surface * (1 - clouds) + cloud[index] * clouds) * light;
          return Math.max(0, Math.min(255, Math.round((illuminated + [20, 55, 86][index] * rim) / 4) * 4));
        });
        color = `#${channels.map(channel => channel.toString(16).padStart(2, '0')).join('')}`;
      }
      if (color !== previous) {
        if (previous) output += rect(cx + start, cy + y, x - start, 1, previous);
        previous = color;
        start = x;
      }
    }
  }
  return output;
}
function wear(x, y, width, height, count = 40) {
  let result = '';
  for (let i = 0; i < count; i++) {
    const px = Math.floor(x + random() * width), py = Math.floor(y + random() * height);
    result += rect(px, py, 1 + Math.floor(random() * 4), 1, i % 3 ? '#0c1c2a' : '#cfccb2', .1 + random() * .12);
  }
  return result;
}
function cable(points, color = '#253c47', width = 2) {
  return `<path d="${points}" stroke="#0b1a27" stroke-width="${width + 2}" fill="none"/><path d="${points}" stroke="${color}" stroke-width="${width}" fill="none"/>`;
}
function screen(x, y, width, height, color = '#6ea899') {
  let s = rect(x, y, width, height, '#102a36');
  for (let yy = 2; yy < height - 1; yy += 3) {
    s += rect(x + 2, y + yy, Math.max(1, Math.floor(random() * (width - 5))), 1, color, .45);
    s += rect(x + width - 3, y + yy, 1, 1, '#d7c48a', .6);
  }
  return s + rect(x + 1, y + 1, width - 2, 1, '#a9cdc0', .3);
}
function beam(x, y, width, color, length = 100) {
  return `<g opacity=".045">${poly(`${x},${y} ${x + width},${y} ${x + width + 20},${y + length} ${x - 20},${y + length}`, color)}</g>`
    + rect(x, y, width, 1, color, .7);
}
function rivets(x, y, w, h) {
  return [[x + 2, y + 2], [x + w - 3, y + 2], [x + 2, y + h - 3], [x + w - 3, y + h - 3]]
    .map(([rx, ry]) => rect(rx, ry, 1, 1, '#8c9498') + rect(rx, ry + 1, 1, 1, '#0d1826')).join('');
}
function panel(x, y, w, h, color = '#334554') {
  return rect(x, y, w, h, '#101b29') + rect(x + 1, y + 1, w - 2, h - 2, color)
    + line(x + 1, y + 1, x + w - 2, y + 1, '#85908e') + line(x + 1, y + 2, x + 1, y + h - 2, '#697d80')
    + rect(x + 2, y + h - 2, w - 3, 1, '#152a38') + rect(x + w - 2, y + 2, 1, h - 3, '#152a38')
    + wear(x + 3, y + 3, w - 6, h - 6, Math.floor(w * h / 60)) + rivets(x, y, w, h);
}
function floor() {
  let s = rect(0, 151, 320, 49, 'url(#floor)');
  for (let x = -100; x < 450; x += 47) s += line(160 + (x - 160) * .55, 151, x, 200, '#50606a');
  for (const y of [157, 166, 180, 198]) s += rect(0, y, 320, 1, '#131f2a') + rect(0, y + 1, 320, 1, '#4b555f', .45);
  s += rect(0, 154, 320, 2, '#b18354') + rect(0, 158, 320, 1, '#081723');
  for (let x = 0; x < 320; x += 9) s += poly(`${x},154 ${x + 3},154 ${x + 5},156 ${x + 2},156`, '#272936');
  for (let x = 18; x < 320; x += 48) s += rect(x, 164, 8, 1, '#afd7cd', .45) + rect(x + 1, 165, 6, 1, '#6a9d9d', .3);
  s += `<g opacity=".06">${poly('55,158 65,158 110,198 48,198', '#d4e5d1')}${poly('259,158 267,158 301,198 229,198', '#82c4c7')}</g>`;
  return s + wear(0, 161, 320, 37, 170);
}
function door(x, y, w, h, caption, accent = '#75bfb6') {
  return panel(x, y, w, h, '#435261') + rect(x + 4, y + 5, w - 8, h - 6, '#111c2c')
    + rect(x + 7, y + 12, w - 14, h - 16, '#273645')
    + line(x + w / 2, y + 12, x + w / 2, y + h - 4, '#0b1523', 2)
    + rect(x + 8, y + 14, 2, h - 20, '#607779') + rect(x + w - 11, y + 14, 2, h - 20, '#3c5963')
    + line(x + 10, y + h - 10, x + w / 2 - 2, y + h - 16, '#506568')
    + line(x + w / 2 + 2, y + h - 16, x + w - 10, y + h - 10, '#506568')
    + rect(x + 1, y + h / 2, 2, 8, '#d5b47d') + rect(x + w - 4, y + h / 2, 2, 3, accent)
    + rect(x + 7, y + 7, w - 14, 2, accent) + label(x + 5, y - 4, caption, '#b0b9b5', 3)
    + rect(x + 1, y + h - 3, w - 2, 3, '#6d7578');
}
function pipe(x, y, w, h) {
  return rect(x, y, w, h, '#0e1929') + rect(x + 1, y, w - 2, h, '#53626a') + rect(x + 2, y, 2, h, '#768187')
    + rect(x + w - 3, y, 2, h, '#263d4d')
    + [y + 9, y + h - 15].map(py => rect(x - 1, py, w + 2, 4, '#283647') + rect(x - 1, py, w + 2, 1, '#b5b1a0') + rect(x + 1, py + 1, 1, 2, '#d4c9b0')).join('')
    + wear(x, y, w, h, Math.floor(h / 3));
}
function wall() {
  let s = rect(0, 0, 320, 153, 'url(#wall)');
  for (let x = 0; x < 320; x += 40) s += line(x, 0, x, 153, '#111e2c') + line(x + 1, 0, x + 1, 153, '#4d5662');
  for (let y = 32; y < 151; y += 42) s += rect(0, y, 320, 1, '#101d2b');
  for (let x = 3; x < 320; x += 40) {
    for (let y = 5; y < 153; y += 42) s += rivets(x, y, 33, 24);
    s += rect(x + 6, 8, 23, 2, '#516474', .6) + rect(x + 8, 12, 17, 1, '#263c4e');
  }
  return s + wear(0, 0, 320, 150, 650);
}
function texture() { return rect(0, 0, 320, 200, 'url(#dither)') + wear(0, 0, 320, 200, 160); }

let dock = wall();
dock += rect(91, 12, 175, 111, '#0c1427') + rect(95, 16, 167, 100, 'url(#space)') + stars(96, 17, 165, 98, 105);
dock += `<clipPath id="dock-window">${rect(95, 16, 167, 100, '#fff')}</clipPath><g clip-path="url(#dock-window)">`;
dock += planet(234, 56, 38);
dock += line(182, 91, 268, 29, '#b3c4b4') + line(185, 92, 267, 33, '#718f95') + '</g>';
dock += rect(95, 16, 167, 100, 'url(#glass-shine)') + line(102, 20, 125, 44, '#91b6b6', .5);
dock += rect(177, 15, 4, 92, '#172434') + rect(179, 15, 1, 92, '#526673');
dock += poly('90,104 266,104 277,130 80,130', '#243344') + rect(87, 107, 181, 2, '#637580');
dock += floor();
dock += door(66, 89, 28, 65, 'CONCOURSE') + door(269, 83, 40, 72, 'MAINTENANCE');
dock += panel(17, 100, 36, 54, '#92513d') + rect(20, 103, 30, 3, '#d79464') + line(34, 108, 34, 149, '#462d32');
dock += rect(38, 120, 2, 9, '#d4bc8e') + rect(22, 111, 8, 3, '#bcb3a0') + rect(21, 141, 27, 6, 'url(#grate)');
dock += panel(13, 35, 60, 28, '#18283a') + label(18, 44, 'MERIDIAN', '#c4c7bc', 6)
  + label(19, 56, 'DOCK 07', '#f2b36c', 8);
dock += pipe(5, 69, 7, 84) + pipe(57, 68, 6, 80);
dock += rect(10, 21, 67, 4, '#121e2c') + rect(16, 23, 54, 2, '#d3b18b');
dock += ellipse(161, 153, 60, 5, '#101927');
dock += poly('106,137 119,116 148,103 179,103 198,118 217,138 201,149 120,149', '#333e50');
dock += poly('114,133 128,113 153,99 175,99 195,115 206,134 187,142 132,142', 'url(#hull)');
dock += poly('128,113 153,99 175,99 186,112 164,117 137,119', '#c5bbaa');
dock += poly('137,118 147,106 173,104 187,116 180,126 141,126', '#1a354a');
dock += poly('146,113 153,107 169,106 179,113 174,117 146,118', '#588b99');
dock += line(160, 106, 160, 124, '#a6b3a9', 2) + rect(135, 128, 49, 3, '#565c64');
dock += poly('107,138 102,146 124,147 135,135 126,131', '#aaa093') + poly('187,135 199,148 220,147 211,137 199,132', '#857d77');
dock += rect(140, 134, 37, 8, '#60646a') + label(145, 140, 'M-07', '#c6c6b2', 4);
dock += rect(116, 138, 10, 5, '#d79664') + rect(195, 138, 10, 5, '#d79664');
dock += rect(129, 147, 5, 8, '#242333') + rect(185, 146, 5, 9, '#242333') + rect(126, 153, 12, 2, '#56606a') + rect(182, 153, 12, 2, '#56606a');
dock += panel(235, 125, 23, 25, '#41515a') + rect(239, 129, 15, 9, '#172833') + label(240, 135, 'WAIT', '#c98c59', 3);
dock += rect(0, 0, 320, 7, '#172d40') + rect(0, 7, 320, 2, '#6b7c81') + rect(1, 9, 318, 1, '#172c3e');
for (let x = 3; x < 320; x += 22) dock += poly(`${x},0 ${x + 5},0 ${x + 15},7 ${x + 10},7`, '#41596b') + rect(x + 2, 1, 1, 1, '#c4bd9e');
dock += cable('M10 64H49V87H57', '#65736d') + cable('M277 10V55Q277 65 289 65H314', '#827663');
dock += panel(278, 26, 27, 31, '#2f4654') + screen(283, 31, 17, 13, '#719ca8') + rect(282, 49, 19, 3, 'url(#grate)');
dock += label(281, 62, 'AIRLOCK', '#819b9d', 3) + label(239, 143, 'STANDBY', '#b99b74', 2);
dock += line(129, 113, 138, 114, '#ede0b8') + line(135, 127, 130, 137, '#4f6673') + line(183, 127, 190, 137, '#40566a');
dock += poly('146,108 151,106 178,108 182,111 155,111', '#b8d3c7') + rect(148, 119, 28, 1, '#73aab7');
dock += rect(139, 130, 40, 1, '#c1c0a4') + rect(145, 143, 26, 3, '#20394b');
for (let x = 145; x < 172; x += 4) dock += rect(x, 143, 2, 2, '#8d9d92');
dock += line(115, 136, 122, 131, '#e1c7a2') + line(199, 133, 211, 143, '#566471');
for (const [x, y] of [[125, 124], [132, 130], [137, 135], [181, 130], [190, 123], [198, 137]]) dock += rect(x, y, 1, 1, '#ede0b9') + rect(x, y + 1, 1, 1, '#455b6a');
dock += pipe(230, 105, 4, 47) + cable('M232 148H220Q214 148 212 155H192', '#5c6e70', 1);
dock += screen(239, 129, 15, 9, '#9b9974') + rect(100, 150, 18, 2, '#304350');
dock += beam(16, 25, 54, '#f4c386', 129) + beam(277, 89, 21, '#97e0ca', 81);
dock += ellipse(42, 80, 54, 80, 'url(#warm-light)') + ellipse(291, 132, 32, 52, 'url(#cool-light)');
dock += texture();
await save('dock', dock);
await save('dock-front', poly('0,189 40,189 49,200 0,200', '#0b1421') + panel(4, 184, 25, 16, '#283643') + poly('4,184 11,180 35,180 29,184', '#506068') + poly('29,184 35,180 35,200 29,200', '#1b3040') + rect(8, 187, 17, 2, '#6e7d77') + rect(8, 192, 17, 2, '#162d3b') + label(12, 198, '07', '#b6b198', 4) + rect(284, 194, 36, 6, '#0c1825') + line(284, 193, 320, 193, '#4a626d') + rivets(287, 192, 31, 8));

let maintenance = wall();
maintenance += rect(0, 0, 320, 27, '#172536') + rect(0, 25, 320, 5, '#58626b');
for (let x = 10; x < 320; x += 49) maintenance += panel(x, 5, 39, 14, '#253544') + rect(x + 5, 9, 29, 6, 'url(#grate)');
maintenance += pipe(191, 27, 12, 130) + pipe(301, 27, 9, 134);
maintenance += rect(40, 39, 230, 7, '#101b29') + rect(40, 40, 230, 3, '#6b7579') + rect(44, 43, 225, 1, '#92928b');
maintenance += floor() + door(6, 85, 43, 71, 'DOCK 07');
maintenance += panel(64, 97, 55, 57, '#52616a') + panel(69, 103, 45, 45, '#3c4b55');
maintenance += rect(75, 110, 34, 5, '#b1a38a') + label(76, 114, 'SALVAGE', '#283441', 3);
maintenance += rect(76, 122, 27, 15, 'url(#grate)') + rect(104, 124, 3, 8, '#bbb7a0');
maintenance += panel(135, 67, 46, 37, '#9a9b89') + rect(139, 71, 38, 29, '#b9b9a0');
maintenance += line(143, 80, 171, 80, '#526d69') + line(151, 75, 151, 94, '#526d69') + line(162, 80, 162, 96, '#526d69') + line(151, 91, 173, 91, '#526d69');
maintenance += panel(127, 121, 53, 30, '#3c4d57') + rect(130, 121, 50, 4, '#7a827c');
maintenance += rect(132, 128, 39, 2, '#182733') + rect(137, 133, 30, 2, '#182733') + rect(129, 148, 4, 7, '#192632') + rect(173, 148, 4, 7, '#192632');
maintenance += panel(216, 67, 72, 86, '#48575f') + panel(224, 76, 56, 66, '#202f3a');
maintenance += label(228, 74, 'MAIN POWER', '#c5c4a4', 4) + rect(234, 94, 38, 23, '#0d1d2b') + rect(237, 97, 32, 17, '#29423f');
maintenance += rect(236, 121, 13, 13, '#0c1926') + rect(240, 124, 5, 7, '#6b7270') + rect(256, 122, 4, 4, '#bb614a') + rect(264, 122, 4, 4, '#ae9858');
maintenance += rect(254, 130, 17, 3, '#617470') + rect(291, 95, 5, 40, '#283f46');
maintenance += label(131, 54, 'KEEP THE LIGHTS ON.', '#7e9497', 4) + rect(125, 35, 48, 3, '#d4bda2');
maintenance += cable('M61 31V74Q61 84 79 84H113V99', '#a4845d') + cable('M211 29V52H296V147', '#657e75');
maintenance += cable('M134 109Q144 119 164 108Q185 99 187 126V153', '#b08c61', 1);
maintenance += pipe(53, 91, 5, 65) + pipe(207, 58, 5, 99);
maintenance += panel(72, 51, 43, 29, '#3d505a') + screen(77, 56, 32, 14, '#83b8a5') + rect(78, 74, 29, 2, '#253747');
maintenance += panel(265, 48, 31, 13, '#475451') + label(270, 57, 'DANGER', '#d5a569', 4);
maintenance += rect(70, 119, 4, 23, '#617574') + rect(109, 119, 2, 25, '#233b4b');
maintenance += rect(80, 122, 4, 16, '#6b8379') + rect(94, 122, 3, 16, '#839186') + rect(79, 128, 22, 1, '#182e3c');
maintenance += rect(135, 116, 6, 5, '#a6a791') + rect(147, 118, 11, 2, '#bd9972') + rect(164, 112, 3, 9, '#678c94');
maintenance += screen(237, 97, 32, 17, '#638477') + line(243, 106, 248, 101, '#adc29c') + line(248, 101, 252, 110, '#adc29c') + line(252, 110, 264, 104, '#adc29c');
maintenance += label(228, 147, 'FUSE / 240V', '#a8b09b', 3) + rect(227, 84, 6, 3, '#bd7854') + rect(255, 81, 14, 6, 'url(#grate)');
maintenance += rect(54, 163, 66, 5, 'url(#grate)') + rect(192, 178, 75, 5, 'url(#grate)');
maintenance += cable('M169 146V156Q177 169 193 161Q205 152 211 169', '#675d52');
maintenance += ellipse(146, 91, 73, 88, 'url(#warm-light)') + beam(125, 38, 48, '#edce9b', 126);
maintenance += texture();
await save('maintenance', maintenance);
await save('maintenance-front', panel(0, 183, 36, 17, '#273943') + rect(42, 195, 62, 5, '#13222e') + poly('276,190 320,185 320,200 275,200', '#102331') + line(279, 190, 320, 186, '#5e706d'));

let concourse = wall();
concourse += rect(50, 16, 213, 58, '#111f31') + rect(54, 20, 205, 50, 'url(#space)') + stars(56, 22, 199, 46, 80);
concourse += rect(54, 55, 205, 16, '#223747') + poly('54,60 85,46 110,58 140,38 173,57 199,43 225,51 259,42 259,71 54,71', '#293f51');
concourse += rect(109, 19, 4, 53, '#465a65') + rect(203, 19, 4, 53, '#465a65') + rect(48, 72, 216, 5, '#6b787b');
concourse += floor() + door(7, 87, 41, 70, 'DOCK LIFT') + door(274, 79, 39, 79, 'OBSERVATORY', '#d8b273');
concourse += panel(64, 92, 40, 30, '#85785f') + rect(68, 96, 32, 22, '#b8b08e') + label(70, 102, 'EMPLOYEE', '#4c534d', 3) + label(72, 107, 'OF THE MONTH', '#4c534d', 2.5) + rect(78, 110, 12, 6, '#867f65');
concourse += panel(111, 81, 86, 14, '#324550') + label(117, 90, 'PASSENGER SERVICES', '#dac99f', 4);
concourse += rect(117, 141, 82, 13, '#4f5860') + rect(115, 139, 86, 5, '#a29a87') + rect(122, 145, 74, 8, '#313e49');
concourse += label(125, 151, 'PLEASE HAVE YOUR EXISTENCE READY', '#889b9b', 2.5);
concourse += panel(210, 89, 38, 68, '#86644c') + rect(213, 92, 32, 59, '#b18d64') + rect(217, 99, 24, 18, '#203739');
concourse += label(220, 96, 'TEA', '#eee0b0', 4) + rect(219, 122, 20, 22, '#302d2f') + rect(224, 123, 10, 4, '#6e8580') + rect(226, 136, 7, 6, '#b2b9a2');
concourse += rect(216, 147, 26, 2, '#785345') + rect(241, 123, 2, 3, '#c1a774');
concourse += panel(66, 138, 37, 13, '#334955') + rect(69, 135, 31, 5, '#59716e') + rect(69, 150, 3, 6, '#1b2b38') + rect(96, 150, 3, 6, '#1b2b38');
concourse += rect(55, 21, 203, 49, 'url(#glass-shine)');
for (let x = 62; x < 252; x += 11) concourse += rect(x, 57 + Math.floor(random() * 8), 3, 1, '#dbb784', .5);
concourse += panel(113, 28, 86, 30, '#1b3542') + label(119, 35, 'DEPARTURES', '#d5c79e', 4);
for (let y = 39; y < 54; y += 5) concourse += label(119, y, ['VEGA  21:40', 'SOL   DELAY', 'HOME  --:--'][(y - 39) / 5], '#7ba9a5', 3) + rect(181, y - 2, 10, 1, '#ba9c67');
concourse += rect(57, 79, 51, 2, '#b5cfbf') + beam(57, 80, 51, '#aad9c6', 81);
concourse += rect(72, 126, 26, 3, '#243c49') + label(71, 118, 'VACANT', '#745f47', 3);
concourse += rect(121, 133, 13, 5, '#b6ae90') + poly('125,131 135,131 140,138 125,138', '#728b88') + rect(181, 131, 10, 7, '#27434b') + rect(182, 132, 8, 2, '#8daf9f');
concourse += rect(205, 83, 48, 3, '#3e545f') + label(215, 116, 'EARL GREY', '#aebf9e', 2.5);
concourse += rect(215, 94, 2, 53, '#e3be8d') + rect(242, 96, 2, 52, '#725d51') + rect(218, 143, 22, 3, 'url(#grate)');
concourse += rect(224, 131, 11, 1, '#788d87') + rect(225, 135, 7, 1, '#ddca9f');
concourse += cable('M252 97H259V150Q258 157 268 157', '#4c6268', 1);
concourse += panel(260, 106, 8, 21, '#536960') + rect(262, 109, 4, 2, '#a9b5a1') + rect(262, 117, 2, 2, '#dd9864');
concourse += ellipse(228, 130, 43, 65, 'url(#warm-light)') + ellipse(83, 107, 52, 70, 'url(#cool-light)');
concourse += texture();
await save('concourse', concourse);
await save('concourse-front', rect(0, 195, 320, 5, '#0b1825') + rect(16, 184, 6, 16, '#233c43') + poly('5,180 31,180 27,195 9,195', '#46564d') + poly('7,181 1,165 11,170 15,153 20,172 31,163 28,181', '#355a50') + line(0, 194, 320, 194, '#40545a'));

let observatory = rect(0, 0, 320, 155, 'url(#space)') + stars(0, 0, 320, 150, 180);
observatory += planet(196, 48, 65);
observatory += rect(47, 13, 267, 122, 'url(#glass-shine)');
observatory += poly('0,0 320,0 320,13 47,13 47,153 0,153', '#243344');
observatory += rect(43, 10, 7, 146, '#5c717b') + poly('50,13 56,13 84,151 77,151', '#3b5363') + rect(126, 13, 4, 122, '#395264');
observatory += poly('279,13 286,13 272,151 265,151', '#354f61') + rect(314, 12, 6, 145, '#607680');
observatory += rect(48, 135, 272, 19, '#243746') + rect(48, 134, 272, 3, '#6b8589') + rect(51, 145, 262, 5, 'url(#grate)');
observatory += floor() + door(4, 80, 40, 77, 'CONCOURSE');
observatory += poly('178,131 191,116 235,116 245,134 244,158 179,158', '#718185');
observatory += poly('183,131 195,120 230,120 240,132', '#243c43') + poly('189,129 196,122 226,122 234,130', '#4b766f');
observatory += rect(184, 137, 54, 16, '#354951') + rect(189, 140, 24, 3, '#acbaab') + rect(223, 139, 10, 2, '#131f2a') + rect(224, 143, 7, 3, '#c79564');
observatory += label(76, 148, 'CELESTIAL NAVIGATION / MERIDIAN', '#b2c1b6', 3);
observatory += rect(97, 123, 25, 10, '#455b63') + rect(109, 132, 4, 20, '#536973') + ellipse(111, 154, 15, 2, '#1c2d3a');
for (const x of [46, 127, 271, 316]) {
  for (let y = 20; y < 132; y += 14) observatory += rect(x, y, 1, 2, '#bac6b6') + rect(x + 1, y + 2, 1, 1, '#102938');
}
observatory += cable('M54 18H118V22', '#71858a', 1) + label(59, 28, 'MERIDIAN / 04.72 AU', '#93b5b7', 3);
observatory += `<path d="M69 45L87 64L106 55L119 86L95 102" stroke="#72a7b0" stroke-width=".4" fill="none" opacity=".4"/>`;
for (const [x, y] of [[69, 45], [87, 64], [106, 55], [119, 86], [95, 102]]) observatory += rect(x - 1, y, 3, 1, '#b0ccc4') + rect(x, y - 1, 1, 3, '#b0ccc4');
observatory += screen(99, 125, 20, 6, '#82b2a4') + rect(110, 137, 1, 13, '#93a8a1');
observatory += poly('195,121 225,121 233,130 188,130', '#193c48');
observatory += `<ellipse cx="211" cy="125" rx="12" ry="3" stroke="#72b7a1" stroke-width=".7" fill="none"/>` + rect(210, 123, 2, 3, '#d0d0a3');
for (let x = 192; x < 232; x += 4) observatory += rect(x, 132, 2, 1, '#adbaab');
observatory += rect(182, 142, 2, 12, '#a4b5a8') + rect(237, 140, 3, 14, '#364c5d') + label(190, 151, 'NAV-03', '#aebda7', 3);
observatory += rect(73, 139, 82, 2, '#a6c8bc', .6) + rect(278, 139, 24, 2, '#a6c8bc', .6);
observatory += `<g opacity=".06">${poly('81,158 128,158 154,191 42,191', '#a6d9d1')}${poly('180,158 243,158 282,193 163,193', '#b9dace')}</g>`;
observatory += ellipse(200, 145, 111, 42, 'url(#cool-light)') + wear(47, 16, 266, 113, 65);
observatory += texture();
await save('observatory', observatory);
await save('observatory-front', rect(0, 194, 320, 6, '#0a1928') + line(0, 194, 320, 194, '#526a73') + rect(279, 177, 5, 23, '#263f4d') + rect(300, 177, 5, 23, '#263f4d') + rect(276, 176, 33, 3, '#687e80'));

let garden = rect(0, 0, 320, 200, '#132e36') + rect(0, 0, 320, 144, 'url(#space)') + stars(0, 0, 320, 132, 60);
garden += ellipse(98, 40, 18, 18, '#afc7b1') + ellipse(104, 36, 17, 17, '#223e4b');
garden += poly('0,116 32,66 61,97 83,57 106,99 135,70 173,98 207,57 239,87 283,60 320,91 320,153 0,153', '#224b48');
garden += poly('0,136 27,103 48,123 91,91 124,127 160,98 195,117 221,94 261,125 300,97 320,111 320,156 0,156', '#2e6053');
for (let i = 0; i < 100; i++) {
  const x = Math.floor(random() * 320), y = 91 + Math.floor(random() * 49);
  garden += ellipse(x, y, 2 + Math.floor(random() * 6), 2 + Math.floor(random() * 4), ['#28534e', '#3a6958', '#47795f'][i % 3]);
}
garden += rect(0, 0, 320, 156, 'url(#glass)');
for (let x = 0; x < 320; x += 54) garden += rect(x, 0, 4, 156, '#566e67') + rect(x, 0, 1, 156, '#a0b29b');
garden += rect(0, 62, 320, 4, '#6d8070') + rect(0, 145, 320, 12, '#4a6251') + rect(0, 155, 320, 45, '#526957');
for (const y of [160, 169, 181, 196]) {
  garden += line(0, y, 320, y, '#344b45') + line(0, y + 1, 320, y + 1, '#7c8b70');
  for (let x = (y % 3) * 13; x < 320; x += 35) garden += line(x, y, x + 5, y + 10, '#3b5048');
}
for (let i = 0; i < 240; i++) garden += rect(Math.floor(random() * 320), 157 + Math.floor(random() * 43), 2, 1, i % 2 ? '#607967' : '#3c584d');
garden += poly('0,0 320,0 320,13 161,13 0,25', '#263c38') + line(0, 24, 160, 10, '#8a9a80', 2);
garden += poly('246,156 246,91 257,70 283,70 295,91 295,156', '#263f3a');
garden += poly('251,154 251,94 261,77 279,77 290,94 290,154', '#172e32');
for (let x = 255; x < 291; x += 8) garden += rect(x, 92, 3, 62, '#8a8c66');
garden += rect(252, 112, 37, 4, '#8a8c66') + rect(252, 141, 37, 4, '#8a8c66') + rect(278, 121, 3, 3, '#dcc58b');
for (const [x, y, color] of [[25, 135, '#477958'], [63, 144, '#376b50'], [205, 143, '#537d58'], [306, 143, '#47745c']]) {
  garden += poly(`${x - 12},${y} ${x + 12},${y} ${x + 8},${y + 18} ${x - 8},${y + 18}`, '#997158');
  garden += rect(x - 13, y - 1, 26, 3, '#ca9e71') + line(x - 8, y + 4, x - 5, y + 15, '#c1946d', 2) + line(x + 8, y + 4, x + 5, y + 15, '#694f43', 2);
  for (let i = 0; i < 16; i++) {
    const dx = Math.floor(random() * 29) - 14;
    const dy = Math.floor(random() * 30);
    garden += line(x, y, x + dx, y - dy, '#728d60', 2) + ellipse(x + dx, y - dy, 5, 3, color);
    garden += line(x + dx - 3, y - dy, x + dx + 3, y - dy - 1, '#9eb57d', .6);
  }
}
garden += poly('140,139 176,139 170,155 146,155', '#9a715c') + rect(138, 137, 40, 5, '#c59a75');
garden += rect(156, 115, 2, 22, '#8ba370') + poly('156,130 145,121 148,118 157,125', '#73a67f') + poly('158,123 167,115 170,119 158,128', '#83b58a');
garden += poly('154,115 152,109 156,105 161,110 159,117', '#a1aca4');
garden += label(143, 147, 'LUNA', '#e5c69c', 3) + line(143, 142, 146, 150, '#ccaa7e');
for (const x of [3, 56, 218, 313]) {
  garden += cable(`M${x} 12Q${x + 18} 42 ${x + 5} 71Q${x - 10} 99 ${x + 7} 125`, '#537458', 1);
  for (let y = 18; y < 128; y += 13) {
    garden += ellipse(x + (y % 2 ? 8 : 1), y, 5, 2, '#658766') + line(x - 2, y, x + 8, y - 1, '#a1b281', .5);
  }
}
garden += beam(89, 60, 12, '#b7d9bd', 120) + beam(138, 14, 9, '#b7d9bd', 142);
garden += rect(48, 69, 12, 2, '#9bab8c') + rect(54, 71, 2, 26, '#8c9b85') + rect(53, 91, 4, 4, '#cab493');
garden += ellipse(154, 129, 41, 49, 'url(#cool-light)') + wear(0, 14, 320, 139, 95);
garden += texture();
await save('garden', garden);
await save('garden-front', poly('0,184 17,188 25,178 30,200 0,200', '#254d44') + poly('266,200 276,180 283,189 293,172 298,190 320,179 320,200', '#20483f') + rect(0, 198, 320, 2, '#182e32'));
await save('bloom', poly('10,0 14,6 21,5 17,11 19,16 12,15 9,19 6,14 0,13 4,8 2,3 8,5', '#dbe3c5') + rect(8, 7, 5, 5, '#e7c58e') + rect(9, 8, 2, 2, '#fff3bf'), 21, 19);

function character(coat, highlight, hair) {
  let sheet = '';
  for (let frame = 0; frame < 5; frame++) {
    const x = frame * 20;
    const bob = frame === 2 ? 1 : 0;
    let body = poly(`${x + 6},1 ${x + 13},0 ${x + 15},3 ${x + 15},9 ${x + 12},11 ${x + 13},13 ${x + 17},15 ${x + 16},25 ${x + 5},25 ${x + 3},16 ${x + 6},11 ${x + 5},7`, '#172b37');
    body += rect(x + 7, 2 + bob, 7, 7, '#c49a79') + rect(x + 11, 3 + bob, 3, 5, '#e2bb91')
      + rect(x + 14, 5 + bob, 2, 2, '#d7ad85') + rect(x + 13, 4 + bob, 1, 1, '#203d48')
      + rect(x + 10, 8 + bob, 4, 2, '#a47762') + rect(x + 9, 10 + bob, 3, 2, '#d6b28a')
      + rect(x + 6, 1 + bob, 8, 3, hair) + rect(x + 5, 3 + bob, 3, 7, hair)
      + rect(x + 4, 7 + bob, 2, 5, hair) + rect(x + 8, 2 + bob, 5, 1, '#916954')
      + rect(x + 7, 6 + bob, 2, 2, '#b18b70')
      + poly(`${x + 6},12 ${x + 12},12 ${x + 15},15 ${x + 14},24 ${x + 6},24 ${x + 4},17`, coat)
      + rect(x + 7, 13 + bob, 2, 8, highlight) + rect(x + 11, 13, 1, 9, '#765746')
      + rect(x + 7, 12 + bob, 5, 1, '#ddd0a7') + rect(x + 12, 15, 2, 3, '#d8c89b')
      + rect(x + 6, 20, 3, 1, '#9c6a50') + rect(x + 6, 23, 9, 2, '#344651')
      + rect(x + 10, 23, 2, 2, '#d2b98b') + rect(x + 5, 23, 2, 3, '#8a917e');
    if (frame === 4) body += rect(x + 14, 14, 3, 6, coat) + rect(x + 16, 15, 3, 3, highlight) + rect(x + 18, 12, 2, 5, '#d9b38b');
    else body += rect(x + 14, 14 + bob, 3, 7, coat) + rect(x + 15, 15 + bob, 1, 5, highlight) + rect(x + 14, 20 + bob, 3, 2, '#c5b58b') + rect(x + 15, 22 + bob, 2, 2, '#d6ad84');
    body += rect(x + 3, 16 + bob, 3, 6, '#986e52') + rect(x + 3, 21 + bob, 2, 3, '#c19a7b');
    if (frame === 1) body += poly(`${x + 6},25 ${x + 10},25 ${x + 8},30 ${x + 4},34 ${x + 2},32`, '#506575') + rect(x + 11, 25, 3, 8, '#334b5d') + rect(x + 1, 33, 6, 3, '#192d3c') + rect(x + 11, 33, 6, 3, '#192d3c') + line(x + 6, 28, x + 3, 32, '#81918e');
    else if (frame === 3) body += rect(x + 6, 25, 3, 8, '#334b5d') + poly(`${x + 10},25 ${x + 14},25 ${x + 17},33 ${x + 14},34`, '#506575') + rect(x + 4, 33, 6, 3, '#192d3c') + rect(x + 14, 33, 6, 3, '#192d3c') + line(x + 13, 28, x + 16, 32, '#81918e');
    else body += rect(x + 6, 25, 4, 9, '#506575') + rect(x + 12, 25, 3, 9, '#334b5d') + rect(x + 6, 26, 1, 6, '#83938f') + rect(x + 12, 29, 2, 1, '#6c8083') + rect(x + 4, 33, 7, 3, '#192d3c') + rect(x + 12, 33, 6, 3, '#192d3c') + rect(x + 5, 33, 4, 1, '#70837e') + rect(x + 13, 33, 3, 1, '#70837e');
    sheet += body;
  }
  return sheet;
}
await save('mara', character('#bf7852', '#e1a36e', '#493c43'), 100, 36);
await save('gardener', character('#719678', '#acc292', '#564944'), 100, 36);
await save('pip',
  rect(5, 3, 15, 15, '#96ada9') + rect(4, 6, 17, 10, '#a4b9ab') + rect(7, 9, 11, 5, '#263e47')
  + rect(8, 10, 3, 2, '#8cf5d7') + rect(14, 10, 3, 2, '#8cf5d7') + rect(9, 16, 7, 2, '#4b7071')
  + rect(11, 0, 2, 4, '#7f9c9b') + rect(10, 0, 4, 1, '#e7b06f')
  + rect(9, 19, 7, 3, '#476574') + poly('5,22 19,22 22,38 3,38', '#6b8d89')
  + rect(7, 24, 11, 10, '#b5b8a2') + rect(10, 27, 6, 3, '#c47d54') + rect(0, 24, 4, 13, '#94aaa0') + rect(21, 24, 4, 13, '#94aaa0')
  + rect(6, 5, 2, 3, '#d0d4b7') + rect(18, 7, 2, 9, '#607f82') + rect(8, 10, 1, 1, '#ecf4ca')
  + rect(14, 10, 1, 1, '#ecf4ca') + rect(10, 18, 5, 1, '#d5c6a4') + rect(10, 20, 1, 2, '#bdc0a2')
  + rect(5, 24, 2, 11, '#c5c8ac') + rect(18, 25, 2, 10, '#405e66') + rect(9, 32, 8, 2, '#758c83')
  + rect(1, 30, 3, 2, '#45636c') + rect(21, 30, 3, 2, '#45636c') + rect(0, 35, 5, 4, '#b6bca2') + rect(20, 35, 5, 4, '#b6bca2')
  + rect(5, 38, 15, 4, '#59777e') + rect(5, 38, 2, 4, '#9eb5a5') + label(8, 37, 'PIP', '#354b53', 3), 25, 47);
await save('multitool', `<g stroke="#233d47" stroke-width="1" stroke-linejoin="miter">${poly('6,2 11,2 11,8 9,11 16,19 12,23 5,14 2,10 2,5 5,2 5,7 8,8 8,4', '#a1b9b9')}${poly('8,13 11,12 17,19 13,23', '#b37553')}</g>`
  + line(3, 6, 3, 9, '#e0e6cd') + line(3, 10, 8, 13, '#d1dcca') + line(10, 3, 10, 7, '#5b7981')
  + line(9, 14, 14, 20, '#e0aa72') + line(12, 14, 15, 18, '#8d5a48') + rect(12, 19, 2, 2, '#283e48') + rect(12, 19, 1, 1, '#ead0a0'), 24, 24);
await save('fuse', rect(7, 3, 10, 18, '#253e48') + rect(8, 4, 8, 16, '#779a9b') + rect(9, 6, 6, 12, '#d0c397')
  + rect(7, 3, 10, 4, '#65868c') + rect(7, 17, 10, 4, '#65868c') + rect(8, 3, 8, 1, '#c2d2bd') + rect(8, 17, 8, 1, '#c2d2bd')
  + rect(8, 4, 2, 2, '#a5c1b4') + rect(8, 18, 2, 2, '#a5c1b4') + rect(10, 7, 1, 10, '#fff0c5')
  + line(12, 9, 13, 11, '#907a59') + line(13, 11, 12, 14, '#907a59') + rect(11, 15, 3, 1, '#ae9569'), 24, 24);
await save('tea', rect(4, 8, 15, 13, '#29444f') + rect(18, 10, 5, 9, '#29444f') + rect(18, 11, 4, 7, '#c5cbbb') + rect(18, 13, 2, 3, '#293d4a')
  + rect(5, 9, 13, 11, '#c5cbbb') + rect(6, 11, 2, 7, '#efead0') + rect(15, 11, 3, 8, '#8caaa4')
  + rect(7, 20, 10, 2, '#647f80') + rect(8, 20, 7, 1, '#acbfb0') + rect(6, 9, 11, 2, '#835737') + rect(7, 9, 8, 1, '#c29860')
  + line(9, 7, 10, 5, '#cbded0') + line(10, 5, 9, 3, '#cbded0') + line(13, 6, 14, 3, '#b0cbc4') + rect(13, 1, 1, 2, '#b0cbc4'), 24, 24);
await save('pass', rect(2, 4, 20, 17, '#2a454e') + rect(3, 5, 18, 15, '#dad2af') + rect(3, 5, 18, 1, '#fff0c6') + rect(3, 6, 18, 3, '#81bcae')
  + rect(6, 11, 5, 5, '#537777') + rect(7, 12, 2, 2, '#c7c7a4') + rect(7, 14, 3, 1, '#95b6a5')
  + rect(13, 12, 5, 1, '#8b937d') + rect(13, 15, 5, 1, '#8b937d') + rect(5, 18, 14, 1, '#b29466')
  + rect(17, 7, 1, 1, '#dcdcad') + rect(19, 6, 1, 3, '#527e76') + rect(20, 9, 1, 11, '#a79879'), 24, 24);
await save('rain', rect(8, 2, 8, 6, '#2a454c') + rect(7, 6, 10, 4, '#2a454c') + rect(5, 9, 14, 13, '#2a454c')
  + rect(9, 2, 6, 4, '#b29b70') + rect(9, 2, 5, 1, '#dbc398') + rect(10, 4, 1, 2, '#806e53')
  + rect(8, 6, 8, 3, '#a2c2bd') + rect(9, 6, 2, 2, '#e0e8cd') + rect(6, 9, 12, 12, '#699d9e') + rect(7, 12, 10, 8, '#80b8ba')
  + rect(8, 10, 2, 8, '#c1ded2') + rect(15, 10, 2, 10, '#457980') + rect(10, 19, 5, 1, '#b0d2c2')
  + rect(12, 13, 1, 1, '#d8e6ce') + rect(11, 16, 1, 1, '#d8e6ce'), 24, 24);
await save('mark', poly('12,0 16,8 24,12 16,16 12,24 8,16 0,12 8,8', '#dcac76') + rect(10, 10, 4, 4, '#172533'), 24, 24);
process.stdout.write(`Generated ${count} original, deterministic SVG assets in public/art.\n`);
// Imported and illustrated originals are already at their game resolution.
for (const file of ['lantern.png', 'winding-key.svg']) {
  await copyFile(new URL('./art/' + file, import.meta.url), directory + file);
}
