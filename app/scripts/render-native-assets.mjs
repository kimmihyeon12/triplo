/**
 * Play 앱(Capacitor)의 아이콘·시작 화면 원본을 브랜드 SVG(public/brand/triplo-app-icon.svg)와 같은 글자·색으로 만든다.
 * 실행: node scripts/render-native-assets.mjs resources && npx capacitor-assets generate --android --assetPath resources
 */
import sharp from 'sharp';
const glyph = (tx, ty, s, color) => `<g transform="translate(${tx} ${ty}) scale(${s})" fill="none" stroke="${color}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 7.5C9.8 6.6 14.6 6.2 19.5 6.6M13.2 6.9C12.6 12.4 12.3 16.6 12.6 19.2C12.8 21.1 13.6 21.9 15.1 21.6C16.4 21.3 17.7 20.3 19 18.6"/></g>`;
// 글자 중심(13, 14)을 캔버스 가운데에 둔다.
const centered = (size, s, color) => glyph(size / 2 - 13 * s, size / 2 - 14.2 * s, s, color);
const svg = (size, body) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${body}</svg>`);
const out = process.argv[2];
const blue = '#2f5fdb';
await sharp(svg(1024, `<rect width="1024" height="1024" fill="${blue}"/>${centered(1024, 15.7, '#ffffff')}`)).png().toFile(`${out}/icon-only.png`);
await sharp(svg(1024, centered(1024, 15.7, '#ffffff'))).png().toFile(`${out}/icon-foreground.png`);
await sharp(svg(1024, `<rect width="1024" height="1024" fill="${blue}"/>`)).png().toFile(`${out}/icon-background.png`);
const splash = (bg) => svg(2732, `<rect width="2732" height="2732" fill="${bg}"/><rect x="1110" y="1110" width="512" height="512" rx="114" fill="${blue}"/>${centered(2732, 7.86, '#ffffff')}`);
await sharp(splash('#ffffff')).png().toFile(`${out}/splash.png`);
await sharp(splash('#18191c')).png().toFile(`${out}/splash-dark.png`);
