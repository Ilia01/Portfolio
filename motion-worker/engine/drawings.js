// Runs in the page. Keeps every new drawing made on a canvas, with the frame it appeared on.
(() => {
  const kept = new Map();
  const small = document.createElement("canvas");
  window.__keepDrawings = (f, { select, scale }) => {
    for (const c of document.querySelectorAll(select)) {
      const mine = kept.get(c) || kept.set(c, { list: [], last: 0 }).get(c);
      const w = Math.round(c.clientWidth * scale),
        h = Math.round(c.clientHeight * scale);
      if (!w || !h) continue;
      let hash = 7,
        x0 = w,
        y0 = h,
        x1 = -1,
        y1 = -1;
      small.width = w;
      small.height = h;
      const x = small.getContext("2d", { willReadFrequently: true });
      if (getComputedStyle(c).visibility !== "hidden") {
        x.drawImage(c, 0, 0, w, h);
        const px = new Uint32Array(x.getImageData(0, 0, w, h).data.buffer);
        for (let i = 0; i < px.length; i++) {
          if (px[i] >>> 24 < 6) continue;
          hash = Math.imul(hash ^ px[i] ^ i, 16777619);
          const cx = i % w,
            cy = (i / w) | 0;
          if (cx < x0) x0 = cx;
          if (cx > x1) x1 = cx;
          if (cy < y0) y0 = cy;
          if (cy > y1) y1 = cy;
        }
      }
      if (hash === mine.last) continue;
      mine.last = hash;
      if (x1 < 0) {
        mine.list.push({ f, hash, box: null });
        continue;
      }
      const seen = mine.list.find((d) => d.hash === hash),
        box = [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
      let url;
      if (!seen) {
        const cut = document.createElement("canvas");
        cut.width = box[2];
        cut.height = box[3];
        cut.getContext("2d").drawImage(small, -x0, -y0);
        url = cut.toDataURL("image/png");
      }
      mine.list.push({ f, hash, box, url });
    }
  };
  /** Hands over what was drawn in the scene that just ended, placed where each canvas came to rest. */
  window.__takeDrawings = (layers) => {
    const out = [];
    for (const [c, { list }] of kept) {
      // the scene before this one may still have been up for a moment
      if (
        !list.some((d) => d.box) ||
        getComputedStyle(c).visibility === "hidden"
      )
        continue;
      const r = c.getBoundingClientRect();
      let parent = null;
      for (let a = c.parentElement; a && parent === null; a = a.parentElement) {
        const i = window.__els.findIndex((o) => o.e === a);
        if (layers.includes(i)) parent = i;
      }
      // the canvas may be shifted to hold a drawing in place between frames
      const s = getComputedStyle(c);
      out.push({
        i: window.__els.findIndex((o) => o.e === c),
        parent,
        rect: [
          r.left - (parseFloat(s.left) || 0),
          r.top - (parseFloat(s.top) || 0),
          r.width,
          r.height,
        ],
        list,
      });
    }
    kept.clear();
    return out;
  };
})();
