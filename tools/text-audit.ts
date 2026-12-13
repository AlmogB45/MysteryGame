/**
 * The text checks of the UI audit (tools/ui-audit.ts), as one function that runs in the page: every visible
 * text in every active scene, flagged if a player would see it cut off, crushed or covered. Shared with the
 * all-days sweep (tests/e2e/sweep.spec.ts), which runs it on every case of every day.
 */
export interface Flag {
  kind: 'off-screen' | 'squashed' | 'overflow' | 'overlap' | 'masked' | 'clipped' | 'off-paper' | 'covered' | 'spill';
  scene: string;
  text: string;
  detail: string;
}

/** Runs in the page: every visible text in every active scene, checked. */
export function auditInPage(): Flag[] {
  type GO = Phaser.GameObjects.GameObject & {
    visible?: boolean;
    alpha?: number;
    list?: GO[];
    depth?: number;
    mask?: { geometryMask?: Phaser.GameObjects.Graphics } | null;
    parentContainer?: GO | null;
    getBounds?: () => Phaser.Geom.Rectangle;
    getWorldTransformMatrix?: () => Phaser.GameObjects.Components.TransformMatrix;
  };
  const flags: Flag[] = [];
  const game = window.__ledger!.game;
  const short = (s: string) => s.replace(/\s+/g, ' ').slice(0, 60);
  for (const scene of game.scene.getScenes(true)) {
    const key = scene.scene.key;
    if (key === 'Debug') continue;
    type Paper = GO & { dw: number; dh: number; folded: boolean };
    const texts: { t: Phaser.GameObjects.Text; b: Phaser.Geom.Rectangle; layer: number; masked: boolean; scroller: boolean; paper: Paper | null }[] = [];
    // The corner menu button (☰, touch screens): any text under it is hidden from the player.
    const menus: Phaser.Geom.Rectangle[] = [];
    const walk = (o: GO, layer: number, masked: boolean, scroller: boolean, paper: Paper | null = null) => {
      if (o.visible === false || (o.alpha !== undefined && o.alpha < 0.05)) return;
      // Marked by its scene as overlapping or leaving the screen on purpose (a calendar leaf torn off).
      if ((o as unknown as { getData?: (k: string) => unknown }).getData?.('auditSkip')) return;
      const m = !!o.mask || masked;
      // Lists that scroll under a mask (the Murmur, the assertion sheet, dropdowns) cut text on purpose.
      const sc = scroller || (!!o.mask && o.type === 'Container');
      if (o.type === 'Text') {
        const t = o as unknown as Phaser.GameObjects.Text;
        if (t.text === '☰' && t.parentContainer?.getBounds) menus.push(t.parentContainer.getBounds());
        else if (t.text.trim() && t.getBounds) texts.push({ t, b: t.getBounds(), layer, masked: m, scroller: sc, paper });
      }
      const asPaper = (o as unknown as Paper).dw !== undefined && (o as unknown as Paper).dh !== undefined && o.type === 'Container' ? (o as unknown as Paper) : paper;
      if (asPaper && asPaper.folded) return;
      for (const c of o.list ?? []) walk(c, layer, m, sc, asPaper);
    };
    for (const o of scene.children.list as GO[]) walk(o, o.depth ?? 0, false, false);
    for (const { t, b, masked, scroller, paper, layer } of texts) {
      const s = short(t.text);
      // On a paper: the text's four corners, in the paper's own space, must lie on the paper and clear of
      // the dog-ear (10 px square, top right).
      if (paper && !masked && t.visible && t.alpha > 0.05) {
        const tm = t.getWorldTransformMatrix();
        const pm = paper.getWorldTransformMatrix!();
        const ox = t.displayOriginX,
          oy = t.displayOriginY;
        let off = '';
        for (const [cx, cy] of [[-ox, -oy], [t.width - ox, -oy], [-ox, t.height - oy], [t.width - ox, t.height - oy]] as [number, number][]) {
          const w = tm.transformPoint(cx, cy);
          const l = pm.applyInverse(w.x, w.y);
          if (l.x < -1 || l.y < -1 || l.x > paper.dw + 1 || l.y > paper.dh + 1) off = `past the paper's edge (${Math.round(l.x)},${Math.round(l.y)} on a ${paper.dw}×${paper.dh} paper)`;
        }
        // The dog-ear: the text's top band crossing into the corner square.
        const tl = pm.applyInverse(tm.transformPoint(-ox, -oy).x, tm.transformPoint(-ox, -oy).y);
        const tr = pm.applyInverse(tm.transformPoint(t.width - ox, -oy).x, tm.transformPoint(t.width - ox, -oy).y);
        if (!off && Math.max(tl.x, tr.x) > paper.dw - 11 && Math.min(tl.y, tr.y) < 10) off = 'under the dog-eared corner';
        if (off) flags.push({ kind: 'off-paper', scene: key, text: s, detail: off });
      }
      // A text that declares its box (fitWrapped: the speech bubble, the dialogue box) must stay inside it.
      const box = (t as unknown as { getData(k: string): unknown }).getData('box') as { x: number; y: number; w: number; h: number } | undefined;
      if (box && t.visible && (b.x < box.x - 2 || b.y < box.y - 2 || b.right > box.x + box.w + 3 || b.bottom > box.y + box.h + 3)) flags.push({ kind: 'spill', scene: key, text: s, detail: `out of its box (${Math.round(b.right)},${Math.round(b.bottom)} past ${box.x + box.w},${box.y + box.h})` });
      for (const mb of menus) {
        const ix = Math.min(b.right, mb.right) - Math.max(b.x, mb.x),
          iy = Math.min(b.bottom, mb.bottom) - Math.max(b.y, mb.y);
        if (ix > 2 && iy > 2 && layer < 9500) flags.push({ kind: 'covered', scene: key, text: s, detail: 'under the ☰ menu button' });
      }
      // The credits roll is one text taller than the screen, scrolling through it on purpose.
      if (!masked && key !== 'Credits' && (b.x < -0.5 || b.y < -0.5 || b.right > 640.5 || b.bottom > 360.5)) flags.push({ kind: 'off-screen', scene: key, text: s, detail: `${Math.round(b.x)},${Math.round(b.y)} → ${Math.round(b.right)},${Math.round(b.bottom)}` });
      const m = t.getWorldTransformMatrix();
      const sx = Math.hypot(m.a, m.b),
        sy = Math.hypot(m.c, m.d);
      // Squashed: drawn smaller than three-quarters of its size at the normal text setting (a text fitted to its
      // box at A++ may shrink back toward, but not far under, the size A shows it at), or pulled out of shape.
      const ts = window.__ledger?.services?.settings?.textScale ?? 1;
      if (Math.min(sx, sy) * ts < 0.75 || sx / sy > 1.25 || sy / sx > 1.25) flags.push({ kind: 'squashed', scene: key, text: s, detail: `scale ${sx.toFixed(2)}×${sy.toFixed(2)} at text ×${ts}` });
      const ww = t.style.wordWrapWidth;
      // (The text's own padding is drawn inside its width: speech has a pixel left and three right, B-158.)
      const padX = (t.padding?.left ?? 0) + (t.padding?.right ?? 0);
      if (ww && t.width > ww + padX + 2) flags.push({ kind: 'overflow', scene: key, text: s, detail: `width ${Math.round(t.width)} > wrap ${ww}` });
      // A letter cut by its own canvas: ink on its outermost rows or columns is only a suspicion (a "T"
      // starts at the edge without losing anything). Drawn again with room to spare: if ink now lies outside
      // where the old canvas ended, that ink was being cut off. (A text with a background colour fills its
      // canvas on purpose.)
      if (!t.style.backgroundColor && t.canvas && t.canvas.width > 2 && t.canvas.height > 2) {
        const W = t.canvas.width,
          H = t.canvas.height;
        const edgeInk = (x: number, y: number, w: number, h: number) => {
          const d = t.context.getImageData(x, y, w, h).data;
          for (let k = 3; k < d.length; k += 4) if (d[k]! > 90) return true;
          return false;
        };
        if (edgeInk(0, 0, W, 1) || edgeInk(0, H - 1, W, 1) || edgeInk(0, 0, 1, H) || edgeInk(W - 1, 0, 1, H)) {
          const p = { ...t.padding } as { left: number; top: number; right: number; bottom: number };
          const extra = 8;
          t.setPadding(p.left + extra, p.top + extra, p.right + extra, p.bottom + extra);
          const r = t.style.resolution || 1;
          const W2 = t.canvas.width,
            H2 = t.canvas.height;
          const d = t.context.getImageData(0, 0, W2, H2).data;
          let x0 = W2,
            y0 = H2,
            x1 = -1,
            y1 = -1;
          for (let y = 0; y < H2; y++)
            for (let x = 0; x < W2; x++)
              if (d[(y * W2 + x) * 4 + 3]! > 90) {
                if (x < x0) x0 = x;
                if (x > x1) x1 = x;
                if (y < y0) y0 = y;
                if (y > y1) y1 = y;
              }
          t.setPadding(p.left, p.top, p.right, p.bottom);
          const o = Math.round(extra * r);
          const edges: string[] = [];
          if (x1 >= 0) {
            if (x0 < o) edges.push(`left ${o - x0}px`);
            if (y0 < o) edges.push(`top ${o - y0}px`);
            if (x1 >= o + W) edges.push(`right ${x1 - o - W + 1}px`);
            if (y1 >= o + H) edges.push(`bottom ${y1 - o - H + 1}px`);
          }
          if (edges.length) flags.push({ kind: 'clipped', scene: key, text: s, detail: `cut at the ${edges.join(', ')} (canvas px at ×${r})` });
        }
      }
      if (masked && !scroller) {
        const mk = (t as unknown as GO).mask;
        void mk;
        flags.push({ kind: 'masked', scene: key, text: s, detail: 'under a mask' });
      }
    }
    // Overlap: texts in the same layer whose boxes cover each other (a fifth of the smaller one, or more).
    for (let i = 0; i < texts.length; i++)
      for (let j = i + 1; j < texts.length; j++) {
        const A = texts[i]!,
          B = texts[j]!;
        if (A.layer !== B.layer || A.scroller || B.scroller) continue;
        // Two texts on the same (slightly turned) paper are compared in the paper's own space: their
        // screen boxes, being axis-aligned around turned text, overlap where the lines don't.
        let a = A.b,
          b = B.b;
        if (A.paper && A.paper === B.paper) {
          const pm = A.paper.getWorldTransformMatrix!();
          const local = (t: Phaser.GameObjects.Text) => {
            const m = t.getWorldTransformMatrix();
            const pts = [[-t.displayOriginX, -t.displayOriginY], [t.width - t.displayOriginX, t.height - t.displayOriginY]].map(([x, y]) => {
              const w = m.transformPoint(x!, y!);
              return pm.applyInverse(w.x, w.y);
            });
            return new Phaser.Geom.Rectangle(Math.min(pts[0]!.x, pts[1]!.x), Math.min(pts[0]!.y, pts[1]!.y), Math.abs(pts[1]!.x - pts[0]!.x), Math.abs(pts[1]!.y - pts[0]!.y));
          };
          a = local(A.t);
          b = local(B.t);
        }
        const ix = Math.min(a.right, b.right) - Math.max(a.x, b.x);
        const iy = Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y);
        if (ix <= 3 || iy <= 3) continue;
        const small = Math.min(A.b.width * A.b.height, B.b.width * B.b.height);
        if (small > 0 && (ix * iy) / small > 0.2) flags.push({ kind: 'overlap', scene: key, text: `${short(A.t.text)} ⟂ ${short(B.t.text)}`, detail: `${Math.round(ix)}×${Math.round(iy)}` });
      }
  }
  return flags;
}

