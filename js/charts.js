/* Caretta LightLab – Bağımsız SVG grafik kütüphanesi (çevrimdışı çalışır) */
(function (global) {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const C = {
    series: ['#257de0', '#f47230', '#00b894', '#f2a600'],
    seq: ['#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1757ac', '#0e3d7e'],
    text: '#1d2b3a', text2: '#5b6b7c', grid: '#e3e8ee', axis: '#9aa8b6', surface: '#ffffff'
  };
  const fmt = (v, d) => (v == null || isNaN(v) ? '–' : Number(v).toFixed(d).replace('.', ','));

  function el(tag, attrs, parent, text) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function svgRoot(container, w, h, title) {
    container.innerHTML = '';
    const s = el('svg', { viewBox: `0 0 ${w} ${h}`, width: '100%', role: 'img', 'aria-label': title || 'grafik',
      'font-family': 'Segoe UI, Roboto, Helvetica, Arial, sans-serif', 'font-size': 12 }, container);
    el('rect', { x: 0, y: 0, width: w, height: h, fill: C.surface }, s);
    return s;
  }
  function niceTicks(min, max, count) {
    if (min === max) { min -= 1; max += 1; }
    const span = max - min, step0 = span / (count || 5);
    const mag = Math.pow(10, Math.floor(Math.log10(step0)));
    const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= step0);
    const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
    const ticks = []; for (let v = lo; v <= hi + step / 2; v += step) ticks.push(+v.toFixed(10));
    return { lo, hi, ticks, step };
  }
  // ---- Ortak ipucu (tooltip) ----
  let tip;
  function bindTip(node, html) {
    if (!tip) { tip = document.createElement('div'); tip.className = 'viz-tip'; document.body.appendChild(tip); }
    node.addEventListener('mousemove', e => {
      tip.innerHTML = html; tip.style.display = 'block';
      tip.style.left = Math.min(e.clientX + 14, window.innerWidth - 240) + 'px'; tip.style.top = (e.clientY + 12) + 'px';
    });
    node.addEventListener('mouseleave', () => { tip.style.display = 'none'; });
  }
  function yAxis(s, sc, m, w, label, dec) {
    sc.ticks.forEach(v => {
      const y = sc.y(v);
      el('line', { x1: m.l, x2: w - m.r, y1: y, y2: y, stroke: v === 0 ? C.axis : C.grid, 'stroke-width': 1 }, s);
      el('text', { x: m.l - 8, y: y + 4, 'text-anchor': 'end', fill: C.text2 }, s, fmt(v, dec));
    });
    if (label) el('text', { x: 14, y: (m.t + sc.y(sc.lo)) / 2, transform: `rotate(-90 14 ${(m.t + sc.y(sc.lo)) / 2})`, 'text-anchor': 'middle', fill: C.text2 }, s, label);
  }
  function legend(s, items, x, y) {
    let cx = x;
    items.forEach(it => {
      el('rect', { x: cx, y: y - 9, width: 12, height: 12, rx: 3, fill: it.color }, s);
      const t = el('text', { x: cx + 17, y: y + 1, fill: C.text }, s, it.name);
      cx += 30 + it.name.length * 7;
    });
  }

  /** Gruplanmış çubuk grafik (hata çubuklu) */
  function bars(container, o) {
    const w = 720, h = 360, m = { l: 62, r: 16, t: 40, b: 52 };
    const s = svgRoot(container, w, h, o.title);
    const all = o.series.flatMap(se => se.values.map((v, i) => v == null ? null : [v - (se.errors ? se.errors[i] || 0 : 0), v + (se.errors ? se.errors[i] || 0 : 0)])).filter(Boolean).flat();
    let mn = Math.min(0, ...all), mx = Math.max(0, ...all);
    if (o.yMin != null) mn = o.yMin; if (o.yMax != null) mx = o.yMax;
    const sc = niceTicks(mn, mx, 5);
    sc.y = v => m.t + (h - m.t - m.b) * (1 - (v - sc.lo) / (sc.hi - sc.lo));
    yAxis(s, sc, m, w, o.yLabel, o.tickDec != null ? o.tickDec : 1);
    const gw = (w - m.l - m.r) / o.categories.length, ns = o.series.length;
    const bw = Math.min(46, (gw * 0.76 - (ns - 1) * 2) / ns);
    o.categories.forEach((cat, ci) => {
      const gx = m.l + gw * ci + gw / 2 - (ns * bw + (ns - 1) * 2) / 2;
      el('text', { x: m.l + gw * ci + gw / 2, y: h - m.b + 20, 'text-anchor': 'middle', fill: C.text }, s, cat);
      o.series.forEach((se, si) => {
        const v = se.values[ci]; if (v == null || isNaN(v)) return;
        const x = gx + si * (bw + 2), y0 = sc.y(0), y1 = sc.y(v);
        const top = Math.min(y0, y1), hh = Math.max(1, Math.abs(y1 - y0)), r = Math.min(4, hh / 2, bw / 2);
        // yalnız veri ucu yuvarlatılmış çubuk
        const d = v >= 0
          ? `M${x},${y0} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${y0} Z`
          : `M${x},${y0} V${top + hh - r} Q${x},${top + hh} ${x + r},${top + hh} H${x + bw - r} Q${x + bw},${top + hh} ${x + bw},${top + hh - r} V${y0} Z`;
        el('path', { d, fill: se.color }, s);
        const e = se.errors && se.errors[ci];
        if (e) {
          const cx = x + bw / 2;
          el('line', { x1: cx, x2: cx, y1: sc.y(v - e), y2: sc.y(v + e), stroke: C.text, 'stroke-width': 1.5 }, s);
          [v - e, v + e].forEach(yy => el('line', { x1: cx - 5, x2: cx + 5, y1: sc.y(yy), y2: sc.y(yy), stroke: C.text, 'stroke-width': 1.5 }, s));
        }
        const hit = el('rect', { x: x - 1, y: m.t, width: bw + 2, height: h - m.t - m.b, fill: 'transparent' }, s);
        bindTip(hit, `<b>${cat} · ${se.name}</b><br>${o.valueLabel || 'Değer'}: ${fmt(v, o.dec || 2)}${o.unit || ''}${e ? '<br>± SS: ' + fmt(e, o.dec || 2) : ''}${se.n ? '<br>n = ' + se.n[ci] : ''}`);
      });
    });
    if (o.xLabel) el('text', { x: (m.l + w - m.r) / 2, y: h - 10, 'text-anchor': 'middle', fill: C.text2 }, s, o.xLabel);
    if (o.series.length > 1) legend(s, o.series, m.l, 20);
    return s;
  }

  /** Saçılım grafiği + regresyon doğrusu */
  function scatter(container, o) {
    const w = 720, h = 380, m = { l: 62, r: 16, t: 40, b: 52 };
    const s = svgRoot(container, w, h, o.title);
    const xs = o.points.map(p => p.x), ys = o.points.map(p => p.y);
    const sx = niceTicks(o.xMin != null ? o.xMin : Math.min(...xs), o.xMax != null ? o.xMax : Math.max(...xs), 6);
    const sy = niceTicks(o.yMin != null ? o.yMin : Math.min(0, ...ys), o.yMax != null ? o.yMax : Math.max(...ys), 5);
    sx.x = v => m.l + (w - m.l - m.r) * (v - sx.lo) / (sx.hi - sx.lo);
    sy.y = v => m.t + (h - m.t - m.b) * (1 - (v - sy.lo) / (sy.hi - sy.lo));
    yAxis(s, sy, m, w, o.yLabel, o.yDec != null ? o.yDec : 1);
    sx.ticks.forEach(v => {
      el('line', { x1: sx.x(v), x2: sx.x(v), y1: m.t, y2: h - m.b, stroke: v === 0 ? C.axis : C.grid }, s);
      el('text', { x: sx.x(v), y: h - m.b + 18, 'text-anchor': 'middle', fill: C.text2 }, s, fmt(v, o.xDec != null ? o.xDec : 1));
    });
    el('text', { x: (m.l + w - m.r) / 2, y: h - 10, 'text-anchor': 'middle', fill: C.text2 }, s, o.xLabel);
    if (o.fit) {
      const x0 = sx.lo, x1 = sx.hi;
      const clip = el('clipPath', { id: 'clp' + Math.random().toString(36).slice(2) }, s);
      el('rect', { x: m.l, y: m.t, width: w - m.l - m.r, height: h - m.t - m.b }, clip);
      el('line', { x1: sx.x(x0), y1: sy.y(o.fit.intercept + o.fit.slope * x0), x2: sx.x(x1), y2: sy.y(o.fit.intercept + o.fit.slope * x1),
        stroke: C.text, 'stroke-width': 2, 'stroke-dasharray': '6 5', 'clip-path': `url(#${clip.id})` }, s);
    }
    o.points.forEach(p => {
      const col = o.groups ? o.groups.find(g => g.name === p.group).color : C.series[0];
      const c = el('circle', { cx: sx.x(p.x), cy: sy.y(p.y), r: 5.5, fill: col, 'fill-opacity': 0.85, stroke: C.surface, 'stroke-width': 2 }, s);
      bindTip(c, p.tip || `${fmt(p.x, 3)} ; ${fmt(p.y, 2)}`);
    });
    if (o.groups && o.groups.length > 1) legend(s, o.groups, m.l, 20);
    if (o.note) el('text', { x: w - m.r, y: 22, 'text-anchor': 'end', fill: C.text, 'font-weight': 600 }, s, o.note);
    return s;
  }

  /** Isı haritası (sıralı tek renk tonu) */
  function heatmap(container, o) {
    const w = 720, h = 70 + o.rows.length * 56 + 40, m = { l: 110, r: 20, t: 30, b: 40 };
    const s = svgRoot(container, w, h, o.title);
    const cw = (w - m.l - m.r) / o.cols.length, ch = 52;
    const vals = o.values.flat().filter(v => v != null);
    const lo = o.min != null ? o.min : Math.min(...vals), hi = o.max != null ? o.max : Math.max(...vals);
    o.cols.forEach((c, j) => el('text', { x: m.l + cw * j + cw / 2, y: m.t - 10, 'text-anchor': 'middle', fill: C.text }, s, c));
    o.rows.forEach((r, i) => {
      el('text', { x: m.l - 10, y: m.t + i * (ch + 4) + ch / 2 + 4, 'text-anchor': 'end', fill: C.text }, s, r);
      o.cols.forEach((c, j) => {
        const v = o.values[i][j];
        const k = v == null ? -1 : Math.round((C.seq.length - 1) * (v - lo) / ((hi - lo) || 1));
        const fill = k < 0 ? '#f1f3f5' : C.seq[k];
        const rc = el('rect', { x: m.l + cw * j + 2, y: m.t + i * (ch + 4), width: cw - 4, height: ch, rx: 4, fill }, s);
        el('text', { x: m.l + cw * j + cw / 2, y: m.t + i * (ch + 4) + ch / 2 + 5, 'text-anchor': 'middle',
          fill: k >= 3 ? '#ffffff' : C.text, 'font-weight': 600 }, s, v == null ? 'veri yok' : fmt(v, o.dec || 0) + (o.unit || ''));
        bindTip(rc, `<b>${r} · ${c}</b><br>${o.valueLabel}: ${v == null ? 'veri yok' : fmt(v, o.dec || 0) + (o.unit || '')}`);
      });
    });
    // renk ölçeği
    const ly = h - 22;
    el('text', { x: m.l, y: ly + 4, 'text-anchor': 'end', fill: C.text2, dx: -6 }, s, fmt(lo, o.dec || 0));
    C.seq.forEach((c, i) => el('rect', { x: m.l + i * 28, y: ly - 8, width: 26, height: 12, rx: 2, fill: c }, s));
    el('text', { x: m.l + C.seq.length * 28 + 6, y: ly + 4, fill: C.text2 }, s, fmt(hi, o.dec || 0) + (o.unit || '') + '  ' + o.valueLabel);
    return s;
  }

  /** Zaman serisi (simülatör yönelim izi) */
  function line(container, o) {
    const w = 720, h = 240, m = { l: 56, r: 16, t: 20, b: 40 };
    const s = svgRoot(container, w, h, o.title);
    const xmax = Math.max(1, ...o.series.flatMap(se => se.points.map(p => p.x)));
    const sx = niceTicks(0, xmax, 6); const sy = niceTicks(o.yMin, o.yMax, 6);
    sx.x = v => m.l + (w - m.l - m.r) * (v - sx.lo) / (sx.hi - sx.lo);
    sy.y = v => m.t + (h - m.t - m.b) * (1 - (v - sy.lo) / (sy.hi - sy.lo));
    yAxis(s, sy, m, w, o.yLabel, 0);
    sx.ticks.forEach(v => el('text', { x: sx.x(v), y: h - m.b + 18, 'text-anchor': 'middle', fill: C.text2 }, s, fmt(v, 1)));
    el('text', { x: (m.l + w - m.r) / 2, y: h - 6, 'text-anchor': 'middle', fill: C.text2 }, s, o.xLabel);
    (o.bands || []).forEach(b => el('rect', { x: m.l, width: w - m.l - m.r, y: sy.y(b.to), height: sy.y(b.from) - sy.y(b.to), fill: b.color, opacity: 0.12 }, s));
    o.series.forEach(se => {
      if (!se.points.length) return;
      el('path', { d: se.points.map((p, i) => (i ? 'L' : 'M') + sx.x(p.x).toFixed(1) + ',' + sy.y(p.y).toFixed(1)).join(''),
        fill: 'none', stroke: se.color, 'stroke-width': 2, 'stroke-linejoin': 'round' }, s);
      const lp = se.points[se.points.length - 1];
      el('text', { x: Math.min(sx.x(lp.x) + 6, w - 60), y: sy.y(lp.y) - 6, fill: C.text, 'font-weight': 600 }, s, se.name);
    });
    return s;
  }

  /** SVG'yi PNG olarak indir (rapora eklemek için) */
  function downloadPNG(svg, name) {
    const xml = new XMLSerializer().serializeToString(svg);
    const vb = svg.viewBox.baseVal, scale = 2;
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement('canvas'); cv.width = vb.width * scale; cv.height = vb.height * scale;
      const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.drawImage(img, 0, 0, cv.width, cv.height);
      const a = document.createElement('a'); a.download = name + '.png'; a.href = cv.toDataURL('image/png'); a.click();
    };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
  }

  global.Charts = { bars, scatter, heatmap, line, downloadPNG, colors: C };
})(window);
