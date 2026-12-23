// Before / after slider. Left of the handle: the picture in brand colors. Right of it: the same
// picture in grayscale, with every element boxed and labeled (A1, A2 ... B1 ...: letter = section, number = element).
(() => {
  // coordinates are pixels in src/res/website.png: [left, top, right, bottom];
  // add 'right' as a fifth value to put the tab at the box's right end, where it would cover text
  const SIZE = [2213, 1615];
  const SECTIONS = [
    { name: 'Header', color: '#2c58aa', text: '#fff', boxes: [
      [45, 162, 392, 372], [398, 172, 1197, 280], [1715, 174, 2080, 270], [2092, 178, 2176, 260],
      [545, 292, 812, 360], [816, 292, 1118, 360], [1122, 292, 1420, 360], [1424, 292, 1684, 360], [1688, 292, 1866, 360], [1872, 290, 2174, 362]] },
    { name: 'Hero', color: '#f02623', text: '#fff', boxes: [
      [34, 380, 1070, 702], [1102, 415, 2080, 568], [1102, 590, 1545, 674], [1570, 596, 2112, 666]] },
    { name: 'Ticker', color: '#24addc', text: '#1c1f3a', boxes: [[34, 724, 545, 786], [556, 730, 2120, 780]] },
    { name: 'Methods', color: '#e17a3e', text: '#1c1f3a', boxes: [
      [34, 806, 598, 862], [54, 877, 394, 1037], [411, 877, 751, 1037], [54, 1053, 394, 1214], [411, 1053, 751, 1214]] },
    { name: 'Tracker', color: '#3d52a6', text: '#fff', boxes: [
      [792, 806, 1292, 862], [800, 868, 1728, 1228, 'right'], [1738, 877, 2146, 968], [1738, 985, 2146, 1076], [1738, 1093, 2146, 1185]] },
    { name: 'Recruiting', color: '#00bbed', text: '#1c1f3a', boxes: [[34, 1252, 546, 1308], [38, 1324, 390, 1532], [396, 1320, 758, 1514]] },
    { name: 'Plans', color: '#e85f29', text: '#1c1f3a', boxes: [
      [795, 1252, 1160, 1308], [819, 1327, 1078, 1516], [1095, 1327, 1354, 1516], [1371, 1327, 1647, 1516]] },
    { name: 'Testimonials', color: '#3d50a5', text: '#fff', boxes: [[1686, 1252, 1947, 1308], [1697, 1321, 2070, 1413], [1836, 1424, 2156, 1516, 'right']] },
    { name: 'Footer', color: '#f02623', text: '#fff', boxes: [[556, 1570, 1234, 1599], [1240, 1570, 1406, 1599], [1414, 1570, 1658, 1599]] },
  ];
  const pct = (v, i) => `${(v / SIZE[i] * 100).toFixed(3)}%`;

  for (const root of document.querySelectorAll('.before-after')) {
    const after = root.querySelector('.ba-after'), range = root.querySelector('.ba-range');

    SECTIONS.forEach(({ color, text, boxes }, s) => boxes.forEach(([l, t, r, b, side], n) => {
      const box = document.createElement('div'), tab = document.createElement('span');
      box.className = 'ba-box';
      box.style.cssText = `left:${pct(l, 0)};top:${pct(t, 1)};width:${pct(r - l, 0)};height:${pct(b - t, 1)};--c:${color};--t:${text}`;
      tab.className = side === 'right' ? 'ba-tab ba-tab-right' : 'ba-tab';
      tab.textContent = String.fromCharCode(65 + s) + (n + 1);
      box.append(tab);
      after.append(box);
    }));

    const set = v => {
      v = Math.min(100, Math.max(0, v));
      range.value = v;
      root.style.setProperty('--pos', `${v}%`);
    };
    range.addEventListener('input', () => set(+range.value));      // keyboard and screen readers

    // drag from anywhere on the picture; vertical swipes still scroll the page
    const follow = e => {
      const r = root.getBoundingClientRect();
      set((e.clientX - r.left) / r.width * 100);
    };
    root.addEventListener('pointerdown', e => {
      if (e.button) return;
      e.preventDefault();
      root.setPointerCapture(e.pointerId);
      range.focus({ preventScroll: true });
      follow(e);
    });
    root.addEventListener('pointermove', e => { if (root.hasPointerCapture(e.pointerId)) follow(e); });
    set(+range.value);
  }
})();
