/* The Drape Room — 3D tour of the draped room (WebGL2, no dependencies).
   Exposes window.DrapeScene(canvas, onInteract) -> { setFabric, setFinish, setAuto, destroy } or null. */
(function () {
"use strict";
const BACKDROPS = {
  // Seamless "infinity cove" backdrops: floor colour, wall colour, ceiling colour, [glow strength, glow radius]
  void:      null,
  noir:      { floor: '#1B1816', wall: '#2B2622', top: '#0D0B0A', glow: [0.55, 16] },
  champagne: { floor: '#CDBFA8', wall: '#E7DDCC', top: '#F1EBE0', glow: [0.10, 18] },
  greige:    { floor: '#8F857B', wall: '#B3A99E', top: '#C9C1B7', glow: [0.18, 16] },
  bordeaux:  { floor: '#2A0C10', wall: '#4A141B', top: '#1A0709', glow: [0.45, 16] },
  // Floating: no floor or walls. The room hovers over a soft shadow in a dark, glowing void (CSS gradient behind a transparent canvas).
  ember:    { float: true, pool: '#B08A5E', poolA: 0.42, css: 'radial-gradient(ellipse 70% 75% at 50% 46%, #3B2F27 0%, #211B17 42%, #0D0B0A 78%, #080707 100%)', fog: '#120F0D' },
  // A white, panelled ballroom with a glossy checkered floor, chandelier and roses (as in the styled photo)
  ballroom: { room: true, wall: '#EFE6D8', fog: '#E9DFCF' },
  midnight: { float: true, pool: '#7D86A8', poolA: 0.34, css: 'radial-gradient(ellipse 70% 75% at 50% 46%, #2A2C36 0%, #17181F 42%, #0A0A0E 78%, #060608 100%)', fog: '#0E0F14' }
};
function buildScene(canvas, onInteract, opts) {
    const bd = BACKDROPS[(opts && opts.backdrop) || 'void'] || null;
    const room = !!(bd && bd.room);
    const gl = canvas.getContext('webgl2', { antialias: true });
    if (!gl) return null;
    const lin = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.pow(c / 255, 2.2)); };
    const H = 9, W = 16, D = 10, HD2 = D / 2;
    const OW = 3.6, XO = W / 2 - 0.6 - OW / 2, OL = XO - OW / 2, OR = XO + OW / 2;
    const computeN = (g) => {
      const n = new Array(g.p.length).fill(0);
      for (let k = 0; k < g.i.length; k += 3) {
        const a = g.i[k] * 3, b = g.i[k + 1] * 3, c = g.i[k + 2] * 3;
        const ux = g.p[b] - g.p[a], uy = g.p[b + 1] - g.p[a + 1], uz = g.p[b + 2] - g.p[a + 2];
        const vx = g.p[c] - g.p[a], vy = g.p[c + 1] - g.p[a + 1], vz = g.p[c + 2] - g.p[a + 2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        [a, b, c].forEach((q) => { n[q] += nx; n[q + 1] += ny; n[q + 2] += nz; });
      }
      for (let q = 0; q < n.length; q += 3) { const l = Math.hypot(n[q], n[q + 1], n[q + 2]) || 1; n[q] /= l; n[q + 1] /= l; n[q + 2] /= l; }
      g.n = n; return g;
    };
    const grid = (nu, nv, fn) => {
      const g = { p: [], uv: [], i: [] };
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = fn(i / nu, j / nv); g.p.push(q[0], q[1], q[2]); g.uv.push(i / nu, j / nv); }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; g.i.push(a, c, b, b, c, d); }
      return computeN(g);
    };
    const merge = (list) => {
      const g = { p: [], uv: [], i: [], n: [] };
      list.forEach((m) => { const off = g.p.length / 3; g.p.push(...m.p); g.n.push(...m.n); g.uv.push(...m.uv); m.i.forEach((x) => g.i.push(x + off)); });
      return g;
    };
    const xf = (g, o) => {
      const s = o.s || [1, 1, 1], t = o.t || [0, 0, 0], rx = o.rx || 0, ry = o.ry || 0;
      for (let q = 0; q < g.p.length; q += 3) {
        let x = g.p[q] * s[0], y = g.p[q + 1] * s[1], z = g.p[q + 2] * s[2];
        if (rx) { const c = Math.cos(rx), sn = Math.sin(rx); const y2 = y * c - z * sn; z = y * sn + z * c; y = y2; }
        if (ry) { const c = Math.cos(ry), sn = Math.sin(ry); const x2 = x * c + z * sn; z = -x * sn + z * c; x = x2; }
        g.p[q] = x + t[0]; g.p[q + 1] = y + t[1]; g.p[q + 2] = z + t[2];
      }
      return computeN(g);
    };
    const box = (w, h, d) => merge([
      grid(1, 1, (u, v) => [(u - 0.5) * w, (v - 0.5) * h, d / 2]), grid(1, 1, (u, v) => [(u - 0.5) * w, (v - 0.5) * h, -d / 2]),
      grid(1, 1, (u, v) => [w / 2, (v - 0.5) * h, (u - 0.5) * d]), grid(1, 1, (u, v) => [-w / 2, (v - 0.5) * h, (u - 0.5) * d]),
      grid(1, 1, (u, v) => [(u - 0.5) * w, h / 2, (v - 0.5) * d]), grid(1, 1, (u, v) => [(u - 0.5) * w, -h / 2, (v - 0.5) * d])]);
    const cyl = (rt, rb, h, seg) => merge([
      grid(seg, 1, (u, v) => { const a = u * Math.PI * 2, r = rb + (rt - rb) * v; return [Math.cos(a) * r, (v - 0.5) * h, Math.sin(a) * r]; }),
      grid(seg, 1, (u, v) => { const a = u * Math.PI * 2; return [Math.cos(a) * rt * v, h / 2, Math.sin(a) * rt * v]; }),
      grid(seg, 1, (u, v) => { const a = u * Math.PI * 2; return [Math.cos(a) * rb * v, -h / 2, Math.sin(a) * rb * v]; })]);
    const sphere = (r, seg) => grid(seg, Math.round(seg / 2), (u, v) => { const a = u * Math.PI * 2, b = v * Math.PI; return [Math.cos(a) * Math.sin(b) * r, Math.cos(b) * r, Math.sin(a) * Math.sin(b) * r]; });
    const torus = (R, r, s1, s2) => grid(s1, s2, (u, v) => { const a = u * Math.PI * 2, b = v * Math.PI * 2; return [(R + r * Math.cos(b)) * Math.cos(a), (R + r * Math.cos(b)) * Math.sin(a), r * Math.sin(b)]; });
    const tube = (pts, r, up) => {
      const n = pts.length; const fr = pts.map((p, k) => {
        const a = pts[Math.max(0, k - 1)], b = pts[Math.min(n - 1, k + 1)];
        let T = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const tl = Math.hypot(...T); T = T.map((x) => x / tl);
        let N = [T[1] * up[2] - T[2] * up[1], T[2] * up[0] - T[0] * up[2], T[0] * up[1] - T[1] * up[0]]; const nl = Math.hypot(...N) || 1; N = N.map((x) => x / nl);
        const B = [T[1] * N[2] - T[2] * N[1], T[2] * N[0] - T[0] * N[2], T[0] * N[1] - T[1] * N[0]];
        return [N, B];
      });
      return grid(n - 1, 10, (u, v) => { const k = Math.round(u * (n - 1)); const [N, B] = fr[k]; const a = v * Math.PI * 2, c = Math.cos(a) * r, s = Math.sin(a) * r; const p = pts[k]; return [p[0] + N[0] * c + B[0] * s, p[1] + N[1] * c + B[1] * s, p[2] + N[2] * c + B[2] * s]; });
    };
    const bez = (a, c, b, steps) => { const out = []; for (let k = 0; k <= steps; k++) { const t = k / steps, m = 1 - t; out.push([0, 1, 2].map((q) => m * m * a[q] + 2 * m * t * c[q] + t * t * b[q])); } return out; };
    const rrOutline = (w, h, r) => {
      const pts = []; const cs = [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, Math.PI / 2], [-w / 2 + r, -h / 2 + r, Math.PI], [w / 2 - r, -h / 2 + r, Math.PI * 1.5]];
      cs.forEach(([cx, cy, a0]) => { for (let k = 0; k <= 8; k++) { const a = a0 + (k / 8) * Math.PI / 2; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } });
      return pts;
    };
    const extrude = (w, h, r, d) => {
      const o = rrOutline(w, h, r); const n = o.length;
      const cap = (z) => { const g = { p: [0, 0, z], uv: [0.5, 0.5], i: [] }; o.forEach((q) => { g.p.push(q[0], q[1], z); g.uv.push(0, 0); }); for (let k = 0; k < n; k++) g.i.push(0, 1 + k, 1 + ((k + 1) % n)); return computeN(g); };
      const side = grid(n, 1, (u, v) => { const q = o[Math.round(u * n) % n]; return [q[0], q[1], (v - 0.5) * d]; });
      return merge([cap(d / 2), cap(-d / 2), side]);
    };
    const pleat = (width, h0, fnY, dir) => {
      const seed = Math.random() * 10;
      return grid(Math.round(width * 70), Math.max(8, Math.round(h0 * (dir ? 8 : 5.3))), (u, v) => {
        const x = (u - 0.5) * width, vv = 1 - v;
        const wob = Math.sin(x * 1.7 + seed) * 0.6 + Math.sin(x * 0.53 + seed * 2) * 0.9 + (room ? Math.sin(x * 0.27 + seed * 3) * 1.6 : 0);
        const amp = (room ? 0.15 : 0.085) * (1 + 0.35 * vv) * (1 + (room ? 0.45 : 0.15) * Math.sin(x * 0.9 + seed));
        const per = room ? 0.62 + 0.18 * Math.sin(x * 0.41 + seed) : 0.34;
        let z = amp * Math.sin((x / per) * Math.PI * 2 + wob) + (room ? 0.05 * Math.sin((x / 0.23) * Math.PI * 2 + seed) * (0.4 + vv) : 0.04 * Math.sin((x / 0.11) * Math.PI * 2) * vv);
        if (vv > 0.96 && h0 > 2) z += (vv - 0.96) * 4;
        let y = fnY(v);
        if (dir && y < 1.35) { // velvet pooling on the floor, as on the real booth (extra length runs onto the floor)
          const f = Math.pow(1 - y / 1.35, 1.6), rip = Math.sin(x * 2.3 + seed) * 0.6 + Math.sin(x * 5.1 + seed * 3) * 0.4;
          const ends = Math.pow(Math.min(1, Math.abs(x) / (width / 2)), 5);   // 0 mid-wall, 1 at the ends
          const lump = Math.pow(Math.max(0, Math.sin(x * 0.75 + seed * 1.3)), 2) * 0.6 + Math.pow(Math.max(0, Math.sin(x * 1.9 + seed * 2.1)), 2) * 0.4; // gentle swells along the hem
          z += dir * f * (0.5 + 0.22 * lump + 0.45 * ends + 0.18 * rip); y -= f * (0.2 + 0.05 * Math.sin(x * 3.7 + seed));
        }
        return [x, y, z];
      });
    };
    const meshes = [];
    const add = (g, m) => meshes.push({ g, m });
    const M = (hex, o) => Object.assign({ color: lin(hex), emissive: [0, 0, 0], rough: 0.5, metal: 0, kind: 0 }, o || {});
    const fabric = M('#E3D6BE', { rough: 0.85, kind: 1, sheen: 0.75, gloss: 0 });
    const gold = M('#c8a865', { metal: 0.9, rough: 0.3 });
    const gloss = M('#0d0c0e', { rough: 0.22, metal: 0.2 });
    const led = M('#ff3a44', { emissive: lin('#ff2a36').map((x) => x * 3) });
    // Each wall runs a little past the corners (CE) so neighbouring drapes overlap and no corner shows a gap
    const CE = 0.55;
    add(xf(pleat(W + 2 * CE, H, (v) => v * H, -1), { t: [0, 0, -HD2] }), fabric);
    add(xf(pleat(D + 2 * CE, H, (v) => v * H, -1), { ry: Math.PI / 2, t: [-W / 2, 0, 0] }), fabric);
    add(xf(pleat(D + 2 * CE, H, (v) => v * H, -1), { ry: -Math.PI / 2, t: [W / 2, 0, 0] }), fabric);
    add(xf(pleat(OL + W / 2 + CE, H, (v) => v * H, 1), { t: [(OL - W / 2 - CE) / 2, 0, HD2] }), fabric);
    add(xf(pleat(W / 2 - OR + CE, H, (v) => v * H, 1), { t: [(OR + W / 2 + CE) / 2, 0, HD2] }), fabric);
    const YT = 3.6;
    [[OL, 1], [OR, -1]].forEach(([edge, dir]) => {
      add(grid(140, 90, (u, v) => {
        const y = v * H; const w = y >= YT ? 0.5 + 1.55 * Math.pow((y - YT) / (H - YT), 0.75) : 0.5 + 0.7 * Math.pow((YT - y) / YT, 1.3);
        let z = 0.07 * Math.sqrt(2.05 / w) * Math.sin(u * 7 * Math.PI * 2) + 0.18 * Math.exp(-Math.pow((y - YT) / 0.9, 2)) * u;
        if (y < 1.2) z += Math.pow((1.2 - y) / 1.2, 1.6) * (0.8 + 0.2 * Math.sin(u * 9)) * (0.4 + u);
        return [edge + dir * u * w, y, HD2 + 0.18 + z];
      }), fabric);
      add(xf(torus(0.3, 0.12, 40, 16), { s: [1, 0.7, 1], rx: Math.PI / 2, t: [edge + dir * 0.3, YT, HD2 + 0.26] }), gold);
      add(xf(sphere(0.19, 20), { s: [1, 1.4, 0.85], t: [edge + dir * 0.4, YT - 0.06, HD2 + 0.44] }), gold);
    });
    // Two swags across the top front, meeting in the middle
    const SW = (W + 0.4) / 2;
    [-1, 1].forEach((side) => {
      const cx = side * SW / 2;
      add(grid(Math.round(32 * SW), 36, (u, v) => {
        const x = cx + (u - 0.5) * SW, uu = (x - cx) / (SW / 2), vv = 1 - v, sag = 1 - uu * uu;
        return [x, H - 0.75 + 0.8 - vv * 1.35 * (0.45 + 0.55 * sag), HD2 + 0.35 + 0.26 * Math.sin(Math.PI * vv) * sag + 0.06 * Math.sin(vv * 22 + uu * 3 + side) * sag];
      }), fabric);
    });
    add(xf(pleat(W + 0.4, 0.8, (v) => H - 0.75 + v * 0.8), { t: [0, 0, HD2 + 0.4] }), fabric);
    // Velvet piled softly on the floor at each corner and at the foot of the entrance curtains
    const pile = (cx, cz, R, Hp, ox, oz, sd) => grid(64, 22, (u, v) => {
      const a = u * Math.PI * 2, r = v * R * (1 + 0.18 * Math.sin(a * 3 + sd) + 0.08 * Math.sin(a * 7 + sd * 2));
      const t = r / R, wr = Math.sin(a * 11 + t * 5 + sd) * 0.5 + Math.sin(a * 5 - t * 7 + sd * 3) * 0.5;
      const y = Math.max(0.005, Hp * Math.pow(Math.max(0, 1 - t * t), 1.4) * (1 + 0.28 * wr) + 0.03 * wr * (1 - t));
      return [cx + ox + Math.cos(a) * r, y, cz + oz + Math.sin(a) * r];
    });
    [[-W / 2, -HD2, -1, -1], [W / 2, -HD2, 1, -1], [-W / 2, HD2, -1, 1], [W / 2, HD2, 1, 1]].forEach(([cx, cz, sx, sz], k) => {
      add(pile(cx, cz, 1.25, 0.42, sx * 0.35, sz * 0.35, k * 1.7), fabric);
    });
    add(pile(OL + 0.55, HD2 + 0.55, 0.85, 0.3, 0, 0, 5.1), fabric);
    add(pile(OR - 0.55, HD2 + 0.55, 0.85, 0.3, 0, 0, 6.3), fabric);
    // "Photo Booth" sign hanging from the top-left corner of the front
    const SGW = 3.0, SGH = 1.3, SGX = -W / 2 + SGW / 2 + 0.55, SGY = H - 2.35, SGZ = HD2 + 0.36;
    add(xf(box(SGW + 0.12, SGH + 0.12, 0.05), { t: [SGX, SGY, SGZ - 0.03] }), gold);                                            // frame
    add(grid(1, 1, (u, v) => [SGX + (u - 0.5) * SGW, SGY + (v - 0.5) * SGH, SGZ]), M('#ffffff', { kind: 3.2, rough: 0.55 }));    // face
    // two straight gold rods from the sign up into the frame, behind the swag
    [-1, 1].forEach((sd) => {
      const rx = SGX + sd * (SGW / 2 - 0.3), y0 = SGY + SGH / 2 + 0.06, y1 = H - 0.4;
      add(merge([xf(cyl(0.035, 0.035, y1 - y0, 14), { t: [rx, (y0 + y1) / 2, SGZ - 0.05] }), xf(sphere(0.06, 12), { t: [rx, y0, SGZ - 0.05] })]), gold);
    });
    const roofAt = meshes.length;
    add(grid(Math.round(W * 26), 40, (u, v) => {
      const x = (u - 0.5) * W, z = (v - 0.5) * D, sag = (1 - Math.pow(2 * u - 1, 2)) * (1 - Math.pow(2 * v - 1, 2));
      return [x, H - 0.05 - 0.55 * sag - 0.035 * Math.abs(Math.sin((x / 0.55) * Math.PI)) * (0.4 + sag), z];
    }), fabric);
    meshes[roofAt].roof = true;
    let floorAt = -1;
    const RH = 24;   // ballroom ceiling height
    if (room) {
      const RX = 44, RZ = 42;
      floorAt = meshes.length;
      add(grid(1, 1, (u, v) => [(v - 0.5) * 2 * RX, 0, (u - 0.5) * 2 * RZ]), M('#ECE6DC', { rough: 0.15, kind: 2.25 })); // glossy checkered marble
      const wallM = M('#000000', { kind: 6 });
      add(grid(1, 1, (u, v) => [(u - 0.5) * 2 * RX, v * RH, -RZ]), wallM);
      add(grid(1, 1, (u, v) => [(0.5 - u) * 2 * RX, v * RH, RZ]), wallM);
      add(grid(1, 1, (u, v) => [-RX, v * RH, (0.5 - u) * 2 * RZ]), wallM);
      add(grid(1, 1, (u, v) => [RX, v * RH, (u - 0.5) * 2 * RZ]), wallM);
      add(grid(1, 1, (u, v) => [(u - 0.5) * 2 * RX, RH, (v - 0.5) * 2 * RZ]), wallM);
      meshes[meshes.length - 1].ceil = true;
    } else if (bd && bd.float) {
      /* no floor: the shadow quad is added after the rest of the scene */
    } else if (!bd) {
      add(grid(1, 1, (u, v) => [(u - 0.5) * 110, 0, (v - 0.5) * 110]), M('#2A2830', { rough: 0.28, kind: 2 }));
    } else {
      // Profile of a photo-studio cove: flat floor, a wide curve up into the wall, then a domed ceiling.
      const R0 = 60, RC = 22, WH = 46, prof = [];
      for (let k = 0; k <= 14; k++) prof.push([(k / 14) * R0, -0.01]);
      for (let k = 1; k <= 20; k++) { const t = -Math.PI / 2 + (k / 20) * Math.PI / 2; prof.push([R0 + RC * Math.cos(t), RC + RC * Math.sin(t)]); }
      for (let k = 1; k <= 6; k++) prof.push([R0 + RC, RC + (k / 6) * (WH - RC)]);
      for (let k = 1; k <= 14; k++) { const t = (k / 14) * Math.PI / 2; prof.push([(R0 + RC) * Math.cos(t), WH + 30 * Math.sin(t)]); }
      const nP = prof.length - 1;
      add(grid(128, nP, (u, v) => { const q = prof[Math.round(v * nP)], a = u * Math.PI * 2; return [1 + Math.cos(a) * q[0], q[1], Math.sin(a) * q[0]]; }), M('#000000', { kind: 4 }));
    }
    const S1 = HD2 + 3.2, S2 = HD2 + 6.2;
    if (!room) {
    add(xf(box(W, 0.18, D), { t: [0, 0.09, 0] }), M('#ECE6DC', { rough: 0.22, kind: 2.25 })); // checkered marble floor (top face)
    add(xf(box(3.4, 0.02, 7), { t: [XO, 0.01, HD2 + 3.6] }), M('#5C0B16', { rough: 0.95, kind: 2 })); // red carpet
    [[XO - 2.3, S1], [XO + 2.3, S1], [XO - 2.3, S2], [XO + 2.3, S2]].forEach(([x, z]) => {
      add(merge([xf(cyl(0.06, 0.06, 3, 16), { t: [x, 1.5, z] }), xf(cyl(0.28, 0.3, 0.06, 28), { t: [x, 0.03, z] }), xf(sphere(0.1, 14), { t: [x, 3.02, z] })]), gold);
    });
    [XO - 2.3, XO + 2.3].forEach((x) => add(tube(bez([x, 2.85, S1], [x, 2.1, S1 + 1.5], [x, 2.85, S2], 30), 0.06, [1, 0, 0]), M('#5b1a22', { rough: 0.6 })));
    } else {
      // White pedestals with red roses either side of the room
      const rose = M('#5c0614', { rough: 0.5 }), leaf = M('#17301b', { rough: 0.6 });
      let rs = 3; const rr = () => { rs = (rs * 16807) % 2147483647; return rs / 2147483647; };
      [[-W / 2 - 3.2, HD2 + 1.2], [W / 2 + 3.2, HD2 + 1.2]].forEach(([px, pz]) => {
        add(merge([xf(cyl(0.62, 0.62, 4.6, 48), { t: [px, 2.3, pz] }), xf(cyl(0.7, 0.7, 0.12, 48), { t: [px, 4.62, pz] }), xf(cyl(0.3, 0.22, 1.1, 24), { t: [px, 5.2, pz] })]), M('#F4F0E9', { rough: 0.3, gloss: 0.08 }));
        const bl = [], lv = [];
        for (let k = 0; k < 150; k++) {
          const a = rr() * Math.PI * 2, r = Math.pow(rr(), 0.55) * 1.3, up = rr();
          const x = px + Math.cos(a) * r, z = pz + Math.sin(a) * r * 0.9, y = 6.0 + up * 1.8 - r * r * 0.34;
          const sz = 0.12 + rr() * 0.1;
          bl.push(xf(sphere(sz, 10), { s: [1, 0.78, 1], t: [x, y, z] }));
          bl.push(xf(sphere(sz * 0.55, 8), { s: [1, 0.6, 1], t: [x, y + sz * 0.55, z] }));
          if (k % 3 === 0) lv.push(xf(sphere(0.16, 8), { s: [1.6, 0.35, 0.8], ry: a, t: [px + Math.cos(a) * (r + 0.25), y - 0.25, pz + Math.sin(a) * (r + 0.25) * 0.9] }));
        }
        add(merge(bl), rose); add(merge(lv), leaf);
      });
    }
    const BX = -W / 2 + 0.95, BZ = 0, boothFrom = meshes.length;
    const B = [0, room ? 0 : 0.18, 0], HW = 2.0, HH = 3.6, HD = 0.22, HY = B[1] + 4.55, FZ = B[2] + HD / 2 + 0.04;
    add(xf(extrude(HW, HH, 0.38, HD), { t: [0, HY, B[2]] }), gloss);
    [[-1, 1, 1.25, 0.6], [1, 1, 1.25, 0.6], [-1, -1, 0.55, 0.32], [1, -1, 0.55, 0.32]].forEach(([sx, sy, vL, hL]) => {
      const x0 = sx * (HW / 2 - 0.12), y0 = HY + sy * (HH / 2 - 0.12), r = 0.26; const pts = [];
      for (let k = 0; k <= 10; k++) pts.push([x0, y0 - sy * (vL - (vL - r) * k / 10), FZ]);
      bez([x0, y0 - sy * r, FZ], [x0, y0, FZ], [x0 - sx * r, y0, FZ], 8).slice(1).forEach((q) => pts.push(q));
      for (let k = 1; k <= 8; k++) pts.push([x0 - sx * (r + (hL - r) * k / 8), y0, FZ]);
      add(tube(pts, 0.028, [0, 0, 1]), led);
    });
    add(grid(1, 1, (u, v) => [(u - 0.5) * 1.5, HY - 0.15 + (v - 0.5) * 2.35, FZ - 0.005]), M('#050507', { rough: 0.2 }));
    const screenG = grid(1, 1, (u, v) => [(u - 0.5) * 1.36, HY - 0.15 + (v - 0.5) * 2.18, FZ]);
    add(screenG, M('#ffffff', { kind: 3 }));
    add(xf(torus(0.22, 0.035, 48, 12), { t: [0, HY + 1.38, FZ] }), M('#ffffff', { emissive: [3.5, 3.5, 3.5] }));
    add(xf(cyl(0.15, 0.15, 0.01, 32), { rx: Math.PI / 2, t: [0, HY + 1.38, FZ - 0.004] }), M('#0a0a12', { rough: 0.05 }));
    add(xf(box(0.42, 0.1, 0.03), { t: [0, HY - 1.5, FZ] }), M('#2a2a2e', { rough: 0.4, metal: 0.5 }));
    add(xf(box(0.22, 2.7, 0.18), { t: [0, B[1] + 1.5, B[2]] }), gloss);
    add(xf(extrude(2.1, 1.5, 0.35, 0.14), { rx: -Math.PI / 2, t: [0, B[1] + 0.13, B[2]] }), gloss);
    add(xf(extrude(2.16, 1.56, 0.37, 0.025), { rx: -Math.PI / 2, t: [0, B[1] + 0.045, B[2]] }), led);
    for (let k = boothFrom; k < meshes.length; k++) xf(meshes[k].g, { ry: Math.PI / 2, t: [BX, 0, BZ] });
    // Photo printer beside the booth: a rounded black cabinet with a silver print slot, on a splayed stand,
    // with a small pleated lamp and a sign on top (from the real setup photo)
    const TX = BX + 0.1, TZ = 2.45, CB = 2.05, CW = 1.55, CH = 1.25, CD = 1.35;   // cabinet bottom, width (z), height, depth (x)
    const blackSatin = M('#121114', { rough: 0.38, metal: 0.15 });
    // stand: small top plate and four splayed legs
    add(merge([
      xf(box(0.7, 0.06, 0.7), { t: [TX, CB - 0.03, TZ] }),
      ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([sx, sz]) => tube([[TX + sx * 0.22, CB - 0.05, TZ + sz * 0.22], [TX + sx * 0.6, 0.02, TZ + sz * 0.62]], 0.04, [0, 0, 1]))
    ]), blackSatin);
    // cabinet with rounded edges, front facing the guests
    add(xf(extrude(CW, CH, 0.2, CD), { ry: Math.PI / 2, t: [TX, CB + CH / 2, TZ] }), blackSatin);
    const FX = TX + CD / 2;
    add(xf(extrude(0.95, 0.16, 0.07, 0.04), { ry: Math.PI / 2, t: [FX + 0.015, CB + CH * 0.42, TZ] }), M('#c9c9cc', { metal: 0.9, rough: 0.25 })); // silver slot bezel
    add(xf(box(0.03, 0.035, 0.78), { t: [FX + 0.04, CB + CH * 0.42, TZ] }), M('#050506', { rough: 0.6 }));                                      // slot
    add(merge([xf(box(0.05, 0.5, 0.42), { t: [FX + 0.06, CB + CH * 0.18, TZ] }), xf(box(0.34, 0.04, 0.42), { t: [FX + 0.2, CB + 0.02, TZ] })]), blackSatin); // print tray
    // lamp: gold stem, glowing pleated shade
    const LX = TX - 0.15, LZ = TZ - 0.28, LT = CB + CH;
    add(merge([xf(cyl(0.16, 0.18, 0.04, 24), { t: [LX, LT + 0.02, LZ] }), xf(cyl(0.022, 0.022, 0.95, 10), { t: [LX, LT + 0.5, LZ] })]), gold);
    const shade = grid(48, 6, (u, v) => { const a = u * Math.PI * 2, r = (0.36 - 0.13 * v) * (1 + 0.035 * Math.cos(a * 24)); return [LX + Math.cos(a) * r, LT + 0.82 + v * 0.48, LZ + Math.sin(a) * r]; });
    add(shade, M('#fbf3e2', { emissive: [1.6, 1.3, 0.85], rough: 0.8 }));
    // sign: walnut base, black card, gold frame
    const SX = TX + 0.28, SZ = TZ + 0.22;
    add(xf(box(0.22, 0.06, 0.5), { t: [SX, LT + 0.03, SZ] }), M('#5a3a24', { rough: 0.5 }));
    add(xf(box(0.03, 0.26, 0.42), { t: [SX, LT + 0.2, SZ] }), M('#0b0b0c', { rough: 0.4 }));
    add(xf(box(0.02, 0.3, 0.46), { t: [SX - 0.012, LT + 0.2, SZ] }), gold);

    if (bd && bd.float) add(grid(1, 1, (u, v) => [0.5 + (u - 0.5) * 34, -3.4, 3 + (v - 0.5) * 32]), M('#000000', { kind: 5 }));
    const vs = `#version 300 es
in vec3 aPos; in vec3 aNor; in vec2 aUv; uniform mat4 uVP; uniform float uLift, uKind, uMirror; out vec3 vPos; out vec3 vNor; out vec2 vUv;
void main(){ vec3 p=aPos; if(uKind<4.5) p.y+=uLift; if(uMirror>0.5) p.y=-p.y; vPos=aPos; vNor=aNor; vUv=aUv; gl_Position=uVP*vec4(p,1.0); }`;
    const f = (x) => x.toFixed(2);
    const fs = `#version 300 es
precision highp float;
in vec3 vPos; in vec3 vNor; in vec2 vUv;
uniform vec3 uCam, uColor, uEmissive, uBg, uBdF, uBdW, uBdT, uBdP; uniform float uRough, uMetal, uKind, uSheen, uGloss, uVelv, uFloorA, uAmb, uMirror; uniform vec2 uFog, uDetS; uniform sampler2D uTex, uDet, uSign;
uniform vec3 uDirD[3]; uniform vec3 uDirC[3];
uniform vec3 uPP[14]; uniform vec3 uPC[14]; uniform vec4 uPS[14]; uniform float uPR[14]; uniform int uPN;
out vec4 o;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float blob(vec2 p, vec2 c, vec2 r){ vec2 d=(p-c)/r; return exp(-dot(d,d)); }
void main(){
  vec3 N=normalize(vNor); if(!gl_FrontFacing) N=-N;
  vec3 V=normalize(uCam-vPos);
  vec3 base=uColor; vec3 emi=uEmissive; float ao=1.0; float velv=0.5; float isDark=0.0;
  if(uKind>2.5&&uKind<3.1){ base=pow(texture(uTex,vUv).rgb, vec3(2.2)); emi=base*1.1; }
  if(uKind>3.1&&uKind<3.3){ base=pow(texture(uSign,vUv).rgb, vec3(2.2)); emi=base*0.22; }
  if(abs(uKind-2.25)<0.05 && N.y>0.5){
    vec2 t=vec2(vPos.x+vPos.z, vPos.x-vPos.z)*0.70711/2.0; vec2 c=floor(t); vec2 g=abs(fract(t)-0.5);
    bool dark=mod(c.x+c.y,2.0)>0.5; isDark=dark?1.0:0.0;
    vec3 ivory=vec3(0.80,0.77,0.71), noir=vec3(0.018,0.017,0.018);
    float vein=h(floor(vPos.xz*14.0))*0.5+h(floor(vPos.xz*5.0+c))*0.5;
    base=dark? noir*(0.85+0.3*vein) : ivory*(0.94+0.08*vein);
    base*=mix(0.55,1.0,smoothstep(0.485,0.47,max(g.x,g.y)));
  }
  if(uKind>0.5&&uKind<1.5){
    float s=h(vec2(floor(vPos.x*55.0+vPos.z*55.0),1.0)); float f=h(floor(vec2(vPos.x*90.0+vPos.z*90.0, vPos.y*30.0)));
    base*=0.93+0.05*s+0.03*f; ao*=mix(0.6,1.0,smoothstep(0.0,1.4,vPos.y));
    vec2 tc=abs(N.y)>0.75 ? vPos.xz*uDetS : vec2((vPos.x+vPos.z)*uDetS.x, vPos.y*uDetS.y);
    float dv=texture(uDet,tc).r; velv=dv;
    base*=mix(1.0, 0.72+0.56*dv, uVelv);
  }
  if((uKind>1.5&&uKind<2.5)||uKind>3.5){
    float d=min(${f(W/2)}-abs(vPos.x), ${f(HD2)}-abs(vPos.z)); if(d>0.0) ao*=1.0-0.45*exp(-d*3.0);
    ao*=1.0-0.6*blob(vPos.xz, vec2(${f(BX)},${f(BZ)}), vec2(0.9,1.25));
    ao*=1.0-0.4*blob(vPos.xz, vec2(${f(BX + 0.1)},2.45), vec2(0.8,0.85));
    ao*=1.0-0.35*blob(vPos.xz, vec2(${f(XO - 2.3)},${f(S1)}), vec2(0.35)); ao*=1.0-0.35*blob(vPos.xz, vec2(${f(XO + 2.3)},${f(S1)}), vec2(0.35));
    ao*=1.0-0.35*blob(vPos.xz, vec2(${f(XO - 2.3)},${f(S2)}), vec2(0.35)); ao*=1.0-0.35*blob(vPos.xz, vec2(${f(XO + 2.3)},${f(S2)}), vec2(0.35));
  }
  if(uKind>5.5){
    // panelled ballroom walls: cream paint, raised mouldings, warm uplights
    vec3 c=uBdW; float y=vPos.y;
    if(abs(N.y)>0.5){ c*=0.9; float r=length(vPos.xz-vec2(-1.5,${f(HD2 + 3.4)})); c*=1.0+0.35*exp(-r*r/60.0); }
    else {
      float u=abs(N.x)>0.5 ? vPos.z : vPos.x;
      float pw=7.0; float cu=fract(u/pw); float px=abs(cu-0.5)*pw;      // distance from panel centre
      float hw=pw*0.5-0.75;
      float upper=step(4.4,y)*step(y,17.5), lower=step(0.9,y)*step(y,3.4);
      float edgeU=min(hw-px, min(y-4.4, 17.5-y)), edgeL=min(hw-px, min(y-0.9, 3.4-y));
      float e=upper>0.5? edgeU : (lower>0.5? edgeL : 9.0);
      float line=smoothstep(0.22,0.12,abs(e-0.0))+0.7*smoothstep(0.16,0.06,abs(e-0.28));
      c*=1.0-0.22*line;
      c*=1.0-0.12*smoothstep(0.15,0.0,abs(y-3.9))+0.05*smoothstep(0.06,0.0,abs(y-4.05)); // dado rail
      c*=1.0-0.18*smoothstep(0.5,0.0,y);                                                  // skirting
      c*=1.0-0.06*smoothstep(19.0,24.0,y);
      float g=exp(-px*px/2.6)*exp(-max(y-0.3,0.0)/5.5);                                 // uplight between panels
      c+=vec3(1.0,0.7,0.38)*1.1*g;
      c*=0.92;
    }
    vec3 col=c*1.02; col=(col*(2.51*col+0.03))/(col*(2.43*col+0.59)+0.14);
    o=vec4(pow(clamp(col,0.0,1.0),vec3(1.0/2.2))*mix(0.985,1.0,h(floor(gl_FragCoord.xy))), 1.0); return;
  }
  if(uKind>4.5){ float d=length(vUv-0.5)*2.0; float a=exp(-d*d*3.4)*(1.0-smoothstep(0.8,1.0,d)); o=vec4(uBdF, a*uBdP.x); return; }
  if(uKind>3.5){
    vec2 q=vPos.xz-vec2(1.0,0.0); float r=length(q); float y=vPos.y;
    float t=smoothstep(0.0,1.0,clamp((y+max(r-22.0,0.0)*0.45)/34.0,0.0,1.0));
    vec3 c=mix(uBdF,uBdW,t); c=mix(c,uBdT,smoothstep(34.0,74.0,y));
    vec2 g=vPos.xz-vec2(0.0,1.5); c*=1.0+uBdP.x*exp(-dot(g,g)/(uBdP.y*uBdP.y));
    float od=max(abs(vPos.x)-${f(W/2)}, abs(vPos.z)-${f(HD2)}); if(od>0.0&&y<1.0) ao*=1.0-0.38*exp(-od*0.7);
    c*=mix(0.97,1.0,h(floor(gl_FragCoord.xy)));
    o=vec4(clamp(c*ao,0.0,1.0),1.0); return;
  }
  vec3 hemi=mix(vec3(0.02,0.014,0.01), vec3(1.0,0.88,0.74), N.y*0.5+0.5)*uAmb;
  vec3 diff=hemi; vec3 spec=vec3(0.0);
  float sp=mix(8.0,256.0,pow(1.0-uRough,2.0)); float ks=mix(0.04,1.0,uMetal)*(1.0-uRough*0.85)+uGloss;
  for(int i=0;i<3;i++){ vec3 L=normalize(uDirD[i]); float nl=max(dot(N,L),0.0); diff+=uDirC[i]*nl; vec3 Hh=normalize(L+V); spec+=uDirC[i]*pow(max(dot(N,Hh),0.0),sp)*ks*nl; }
  for(int i=0;i<14;i++){
    if(i>=uPN) break;
    vec3 Lv=uPP[i]-vPos; float d=length(Lv); vec3 L=Lv/d;
    float win=clamp(1.0-pow(d/uPR[i],4.0),0.0,1.0); win*=win; float a=win/(1.0+0.25*d*d);
    if(uPS[i].w>-1.5){ float cd=dot(-L, normalize(uPS[i].xyz)); a*=smoothstep(uPS[i].w, uPS[i].w+0.12, cd); }
    float nl=max(dot(N,L),0.0); diff+=uPC[i]*a*nl; vec3 Hh=normalize(L+V); spec+=uPC[i]*a*pow(max(dot(N,Hh),0.0),sp)*ks*nl;
  }
  vec3 col=base*(1.0-uMetal)*diff*ao + spec*mix(vec3(1.0),base,uMetal)*ao;
  if(uMetal>0.5){
    vec3 R=reflect(-V,N);
    float env=0.18+0.95*smoothstep(-0.15,0.35,R.y)+0.9*pow(max(0.0,1.0-abs(R.y+0.05)),14.0);
    env*=0.85+0.15*sin(atan(R.z,R.x)*7.0);
    col=base*env*(uAmb*1.6)+spec*base*1.4;
  }
  if(uKind>0.5&&uKind<1.5){ float fr=pow(1.0-max(dot(N,V),0.0),3.0); col+=fr*uSheen*(0.4+1.2*velv*uVelv+0.6*(1.0-uVelv))*mix(vec3(1.0),base,0.5)*(diff*0.5+0.15)*ao; }
  col+=emi;
  col=mix(col,uBg,smoothstep(uFog.x,uFog.y,length(uCam-vPos)));
  if(uMirror>0.5) col*=0.8;
  col*=1.05; col=(col*(2.51*col+0.03))/(col*(2.43*col+0.59)+0.14);
  float alpha=1.0; if(uFloorA>0.5) alpha=mix(0.84,0.58,isDark);
  o=vec4(pow(clamp(col,0.0,1.0),vec3(1.0/2.2)),alpha);
}`;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s)); return s; };
    const prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(prog)); return null; }
    gl.useProgram(prog);
    const U = {}; ['uVP', 'uCam', 'uColor', 'uEmissive', 'uBg', 'uRough', 'uMetal', 'uKind', 'uSheen', 'uGloss', 'uTex', 'uDirD', 'uDirC', 'uPP', 'uPC', 'uPS', 'uPR', 'uPN', 'uBdF', 'uBdW', 'uBdT', 'uBdP', 'uLift', 'uVelv', 'uDet', 'uMirror', 'uFloorA', 'uAmb', 'uFog', 'uDetS', 'uSign'].forEach((n) => { U[n] = gl.getUniformLocation(prog, n); });
    const aPos = gl.getAttribLocation(prog, 'aPos'), aNor = gl.getAttribLocation(prog, 'aNor'), aUv = gl.getAttribLocation(prog, 'aUv');
    meshes.forEach((m) => {
      m.vao = gl.createVertexArray(); gl.bindVertexArray(m.vao);
      [[aPos, m.g.p, 3], [aNor, m.g.n, 3], [aUv, m.g.uv, 2]].forEach(([loc, data, size]) => {
        if (loc < 0) return; const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      });
      const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(m.g.i), gl.STATIC_DRAW);
      m.count = m.g.i.length; m.g = null;
    });
    gl.bindVertexArray(null);
    const tc = document.createElement('canvas'); tc.width = 512; tc.height = 820; const g2 = tc.getContext('2d');
    const drawScreen = (img) => {
      g2.fillStyle = '#F2EEE5'; g2.fillRect(0, 0, 512, 820);
      g2.fillStyle = '#151413'; g2.fillRect(36, 70, 440, 2); g2.fillRect(36, 236, 440, 1);
      if (img) { const iw = 420, ih = iw * img.height / img.width; g2.drawImage(img, 46, 150 - ih / 2, iw, ih); }
      else { g2.textAlign = 'center'; g2.font = 'italic 54px Georgia, serif'; g2.fillText('The Drape Room', 256, 168); }
      g2.fillStyle = '#5A0D1E'; g2.fillRect(36, 290, 440, 330);
      for (let k = 0; k < 18; k++) { g2.fillStyle = 'rgba(0,0,0,' + (0.18 + 0.12 * Math.sin(k * 1.7)) + ')'; g2.fillRect(36 + k * 24.4, 290, 10, 330); }
      g2.fillStyle = '#151413'; g2.textAlign = 'center'; g2.font = '22px Georgia, serif'; g2.fillText('T O U C H   T O   S T A R T', 256, 690);
      g2.font = 'italic 20px Georgia, serif'; g2.fillStyle = '#6b6258'; g2.fillText('Canada\u2019s first draped photo room', 256, 735);
    };
    drawScreen(null);
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tc); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const upTex = () => { gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tc); gl.generateMipmap(gl.TEXTURE_2D); };
    const scr = new Image(); scr.onload = () => { if (st.dead) return; g2.drawImage(scr, 0, 0, 512, 820); upTex(); }; scr.src = '/assets/img/kiosk-screen.jpg?v=1'; // the real kiosk screen, from the photos
    const sc = document.createElement('canvas'); sc.width = 1024; sc.height = 448; const sg = sc.getContext('2d');
    const signTex = gl.createTexture();
    const drawSign = () => {
      sg.fillStyle = '#141214'; sg.fillRect(0, 0, 1024, 448);
      sg.strokeStyle = '#c8a865'; sg.lineWidth = 6; sg.strokeRect(22, 22, 980, 404); sg.lineWidth = 2; sg.strokeRect(40, 40, 944, 368);
      sg.fillStyle = '#ecdcb4'; sg.textAlign = 'center'; sg.textBaseline = 'alphabetic';
      let fs = 196; const ff = (n) => n + 'px "Parisienne", "Great Vibes", "Brush Script MT", cursive';
      sg.font = ff(fs); while (sg.measureText('Photo Booth').width > 860 && fs > 90) { fs -= 6; sg.font = ff(fs); }
      sg.fillText('Photo Booth', 512, 205 + fs * 0.32);
      sg.fillStyle = '#c8a865'; sg.font = '600 30px "Inter Tight", Arial, sans-serif';
      const label = 'T H E   D R A P E   R O O M'; sg.fillText(label, 512, 360);
      gl.bindTexture(gl.TEXTURE_2D, signTex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sc); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    };
    drawSign();
    if (document.fonts && document.fonts.load) document.fonts.load('196px "Parisienne"').then(() => { if (!st.dead) drawSign(); }).catch(() => {});
    gl.uniform1i(U.uSign, 2);
    const det = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, det);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128, 255]));
    const dimg = new Image(); dimg.onload = () => {
      if (st.dead) return; gl.bindTexture(gl.TEXTURE_2D, det); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, dimg); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    };
    dimg.src = room ? '/assets/img/velvet-crush.jpg?v=1' : '/assets/img/velvet-detail.jpg?v=1';
    gl.uniform2fv(U.uDetS, room ? [0.24, 0.2] : [0.42, 0.11]);
    gl.uniform1f(U.uAmb, room ? 0.85 : 0.42);
    gl.uniform2fv(U.uFog, room ? [120, 240] : [44, 95]);
    gl.uniform1f(U.uMirror, 0); gl.uniform1f(U.uFloorA, 0);
    const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
    gl.uniform3fv(U.uDirD, [...norm([-6, 18, 22]), ...norm([8, 16, -20]), ...norm([-20, 14, -2])]);
    gl.uniform3fv(U.uDirC, [1.6, 1.44, 1.25, 0.9, 0.76, 0.62, 0.7, 0.63, 0.56]);
    const lights = [];
    const amber = [1.0, 0.62, 0.3];
    const spot = (p, t, I) => { const d = norm([t[0] - p[0], t[1] - p[1], t[2] - p[2]]); lights.push({ p, c: amber.map((x) => x * I), s: [...d, Math.cos(0.55)], r: 12 }); };
    [[-W / 2 + 0.6, -HD2 + 0.55], [W / 2 - 0.6, -HD2 + 0.55], [0, -HD2 + 0.55], [W / 2 - 0.5, 0]].forEach(([x, z]) => spot([x, 0.3, z * 0.92], [x + Math.sign(x) * 0.5, 7, z * (x ? 1 : 1.04)], 6));
    [[[-5, HD2 + 0.6], [-5, 7, HD2]], [[OL - 2, HD2 + 0.6], [OL - 2, 7, HD2]], [[0, -HD2 - 0.8], [0, 7, -HD2]], [[-W / 2 - 0.8, 0], [-W / 2, 7, 0]], [[W / 2 + 0.8, 0], [W / 2, 7, 0]]].forEach(([[x, z], t]) => spot([x, 0.3, z], t, 5));
    lights.push({ p: [-1, 8.3, 0], c: [5.5, 4.7, 3.85], s: [0, -1, 0, -2], r: 20 });
    lights.push({ p: [BX + 0.8, HY + 1.2, BZ], c: [4.5, 4.4, 4.2], s: [1, 0, 0, -2], r: 14 });
    lights.push({ p: [BX + 0.9, HY, BZ], c: [2.6, 0.45, 0.5], s: [1, 0, 0, -2], r: 8 });
    lights.push({ p: [BX + 0.9, B[1] + 0.35, BZ], c: [1.0, 0.2, 0.25], s: [1, 0, 0, -2], r: 4 });
    if (room) lights.push({ p: [-1.5, H + 1.2, HD2 + 3.4], c: [9.0, 7.6, 5.6], s: [0, -1, 0, -2], r: 26 });
    gl.uniform3fv(U.uPP, lights.flatMap((l) => l.p)); gl.uniform3fv(U.uPC, lights.flatMap((l) => l.c));
    gl.uniform4fv(U.uPS, lights.flatMap((l) => l.s)); gl.uniform1fv(U.uPR, lights.map((l) => l.r)); gl.uniform1i(U.uPN, lights.length);
    const srgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => c / 255); };
    const bg = lin(bd ? (bd.float || bd.room ? bd.fog : bd.wall) : '#16171F'); gl.uniform3fv(U.uBg, bd && !room ? bg.map((x) => x * 0.8) : bg); gl.uniform1i(U.uTex, 0); gl.uniform1i(U.uDet, 1);
    if (bd && bd.float) { gl.uniform3fv(U.uBdF, srgb(bd.pool)); gl.uniform3fv(U.uBdP, [bd.poolA, 0, 0]); }
    if (room) gl.uniform3fv(U.uBdW, lin(bd.wall).map((x) => x * 1.05));
    if (bd && !bd.float && !room) { gl.uniform3fv(U.uBdF, srgb(bd.floor)); gl.uniform3fv(U.uBdW, srgb(bd.wall)); gl.uniform3fv(U.uBdT, srgb(bd.top)); gl.uniform3fv(U.uBdP, [bd.glow[0], bd.glow[1], 0]); }
    gl.enable(gl.DEPTH_TEST);
    if (bd && bd.float) { canvas.style.background = bd.css; gl.clearColor(0, 0, 0, 0); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
    else if (room) { const t = srgb(bd.wall); gl.clearColor(t[0], t[1], t[2], 1); }
    else if (bd) { const t = srgb(bd.top); gl.clearColor(t[0], t[1], t[2], 1); } else gl.clearColor(Math.pow(bg[0], 1 / 2.2), Math.pow(bg[1], 1 / 2.2), Math.pow(bg[2], 1 / 2.2), 1);

    const EY = 5.0, IN = [XO - 0.9, EY, HD2 - 2.4], YAW0 = Math.atan2((-W / 2 + 0.95 + 0.4) - IN[0], 0 - IN[2]);
    const st = { theta: 0.12, phi: room ? 1.46 : 1.42, rad: room ? 27 : 31, vt: 0, vp: 0, inK: 0, inT: 0, yaw: 0, pitch: -0.04, vy: 0, vpi: 0, velv: 0.85, auto: true, still: !!(opts && opts.still), from: fabric.color.slice(), to: fabric.color.slice(), t0: 0, raf: 0, dead: false };
    let drag = null;
    const stopAuto = () => { if (st.auto) { st.auto = false; if (onInteract) onInteract(); } };
    let engaged = false;
    canvas.addEventListener('pointerdown', (e) => { engaged = true; drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); stopAuto(); });
    canvas.addEventListener('pointerleave', () => { engaged = false; });
    canvas.addEventListener('pointermove', (e) => { if (!drag) return; const dx = e.clientX - drag[0], dy = e.clientY - drag[1]; if (st.inT) { st.vy += dx * 0.0016; st.vpi -= dy * 0.0012; } else { st.vt -= dx * 0.0009; st.vp -= dy * 0.0009; } drag = [e.clientX, e.clientY]; });
    const up = () => { drag = null; }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', (e) => { if (st.inT || (!engaged && !e.ctrlKey)) return; e.preventDefault(); stopAuto(); st.rad = Math.min(room ? 32 : 52, Math.max(8, st.rad * Math.exp(e.deltaY * 0.001))); }, { passive: false });

    const persp = (fov, asp, n, f) => { const t = 1 / Math.tan(fov / 2); return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]; };
    const look = (e, c) => {
      const z = norm([e[0] - c[0], e[1] - c[1], e[2] - c[2]]); const x = norm([z[2], 0, -z[0]]);
      const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
      return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -(x[0] * e[0] + x[1] * e[1] + x[2] * e[2]), -(y[0] * e[0] + y[1] * e[1] + y[2] * e[2]), -(z[0] * e[0] + z[1] * e[1] + z[2] * e[2]), 1];
    };
    const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
    let visible = true;
    if ('IntersectionObserver' in window) new IntersectionObserver((en) => { visible = en[0].isIntersecting; if (visible && !st.dead) { cancelAnimationFrame(st.raf); st.raf = requestAnimationFrame(frame); } }).observe(canvas);
    const frame = () => {
      if (st.dead) return;
      if (!visible || document.hidden) { st.raf = 0; return; }
      const dpr = Math.min(window.devicePixelRatio || 1, 2); const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
      if (w && h && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, canvas.width, canvas.height);
      if (st.auto) st.theta += 0.0012;
      if (bd && bd.float) { const tt = performance.now() / 1000; gl.uniform1f(U.uLift, st.still ? 0 : 0.18 * Math.sin(tt * 0.9)); } else gl.uniform1f(U.uLift, 0);
      st.theta += st.vt; st.phi = Math.min(Math.PI * 0.49, Math.max(0.15, st.phi + st.vp)); st.vt *= 0.88; st.vp *= 0.88;
      if (st.t0) { const k = Math.min(1, (performance.now() - st.t0) / 700); const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; fabric.color = st.from.map((v, i) => v + (st.to[i] - v) * e); if (k === 1) st.t0 = 0; }
      const tg0 = [1, room ? 5.2 : 4, 0]; const oe = [tg0[0] + st.rad * Math.sin(st.phi) * Math.sin(st.theta), tg0[1] + st.rad * Math.cos(st.phi), tg0[2] + st.rad * Math.sin(st.phi) * Math.cos(st.theta)];
      // walk-in: orbit -> in front of the door -> through the opening -> standing inside, looking at the booth
      const now = performance.now(), dt = Math.min(0.1, (now - (st.last || now)) / 1000); st.last = now;
      st.inK += ((st.inT ? 1 : 0) - st.inK) > 0 ? Math.min(dt / 2.4, 1 - st.inK) : -Math.min(dt / 1.8, st.inK);
      st.yaw += st.vy; st.pitch = Math.min(0.6, Math.max(-0.5, st.pitch + st.vpi)); st.vy *= 0.86; st.vpi *= 0.86;
      if (st.inT && st.inK >= 1 && st.auto && !st.still) st.yaw += 0.0007 * Math.sin(performance.now() / 4000);
      const k = st.inK, e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      const P1 = [XO, EY, HD2 + 6.5], P2 = [XO, EY, HD2 + 1.2], P3 = IN, m1 = 1 - e;
      const eye = e <= 0 ? oe : [0, 1, 2].map((i) => m1 * m1 * m1 * oe[i] + 3 * m1 * m1 * e * P1[i] + 3 * m1 * e * e * P2[i] + e * e * e * P3[i]);
      const yw = YAW0 + st.yaw, lookIn = [IN[0] + Math.sin(yw) * Math.cos(st.pitch) * 6, IN[1] + Math.sin(st.pitch) * 6, IN[2] + Math.cos(yw) * Math.cos(st.pitch) * 6];
      const wt = Math.pow(e, 2.2), tg = [0, 1, 2].map((i) => tg0[i] * (1 - wt) + lookIn[i] * wt);
      const vp = mul(persp(((38 + 26 * e) * Math.PI) / 180, canvas.width / Math.max(1, canvas.height), 0.08, 200), look(eye, tg));
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix4fv(U.uVP, false, vp); gl.uniform3fv(U.uCam, eye);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
      const showRoof = st.inK > 0.01 || eye[1] < H - 0.3;
      const showCeil = eye[1] < RH - 0.5;   // above the ballroom ceiling: lift it off, dollhouse-style
      gl.uniform1f(U.uVelv, st.velv);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, det);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, signTex); gl.activeTexture(gl.TEXTURE0);
      const draw = (m) => {
        gl.uniform3fv(U.uColor, m.m.color); gl.uniform3fv(U.uEmissive, m.m.emissive); gl.uniform1f(U.uRough, m.m.rough); gl.uniform1f(U.uMetal, m.m.metal); gl.uniform1f(U.uKind, m.m.kind); gl.uniform1f(U.uSheen, m.m.sheen || 0); gl.uniform1f(U.uGloss, m.m.gloss || 0);
        gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0);
      };
      if (room && floorAt >= 0) {
        // mirror image under the glossy floor, then the floor blended over it
        gl.uniform1f(U.uMirror, 1);
        meshes.forEach((m, k) => { if (k === floorAt || (m.roof && !showRoof) || (m.ceil && !showCeil)) return; draw(m); });
        gl.uniform1f(U.uMirror, 0);
        gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.uniform1f(U.uFloorA, 1);
        draw(meshes[floorAt]);
        gl.uniform1f(U.uFloorA, 0); gl.disable(gl.BLEND);
      }
      meshes.forEach((m, k) => {
        if (k === floorAt) return;
        if (m.roof && !showRoof) return;
        if (m.ceil && !showCeil) return;
        draw(m);
      });
      st.raf = requestAnimationFrame(frame);
    };
    st.raf = requestAnimationFrame(frame);
    return {
      setFabric: (hex) => { const c = lin(hex); if (c.every((v, i) => Math.abs(v - st.to[i]) < 1e-4)) return; st.from = fabric.color.slice(); st.to = c; st.t0 = performance.now(); },
      setAuto: (on) => { st.auto = on; },
      setFinish: (name) => { const f = { velvet: [0.85, 0.75, 0, 0.85], satin: [0.3, 0.15, 0.35, 0.22], matte: [0.92, 0.05, 0, 0.35] }[name]; if (f) { fabric.rough = f[0]; fabric.sheen = f[1]; fabric.gloss = f[2]; st.velv = f[3]; } },
      setInside: (on) => { st.inT = on ? 1 : 0; if (on) { st.yaw = 0; st.pitch = -0.04; } if (!st.dead) { cancelAnimationFrame(st.raf); st.raf = requestAnimationFrame(frame); } },
      destroy: () => { st.dead = true; cancelAnimationFrame(st.raf); },
      wake: () => { if (!st.dead) { cancelAnimationFrame(st.raf); st.raf = requestAnimationFrame(frame); } }
    };
  }
window.DrapeScene = buildScene;
})();
