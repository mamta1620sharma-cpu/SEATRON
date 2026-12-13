/* SEATRON 3D & 2D Animated Video Engine (Canvas 3D Projection + MediaRecorder Export) */

window.NovaVideoEngine = (function () {
  const STYLE_PALETTES = {
    seatron: ["#000000", "#8be072", "#aaf794", "#3da828"],
    cyber: ["#020502", "#93e87a", "#c4ffae", "#38bdf8"],
    cosmos: ["#000000", "#8be072", "#aaf794", "#facc15"],
    sunset: ["#0a0408", "#ff5e62", "#ff9966", "#aaf794"],
    minimal: ["#040704", "#93e87a", "#d8ffcb", "#ffffff"],
    playful: ["#040804", "#8be072", "#facc15", "#60a5fa"],
  };

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function generateScriptFromPrompt(prompt, style = "seatron", duration = 10) {
    const clean = (prompt || "SEATRON 3D Motion Showcase").trim();
    const lower = clean.toLowerCase();
    const dur = clamp(Number(duration) || 10, 4, 30);

    let chosenStyle = style || "seatron";
    if (!style && (lower.includes("space") || lower.includes("planet") || lower.includes("solar") || lower.includes("mars") || lower.includes("rocket"))) {
      chosenStyle = "cosmos";
    } else if (!style && (lower.includes("sunset") || lower.includes("synth"))) {
      chosenStyle = "sunset";
    } else if (!style && (lower.includes("cartoon") || lower.includes("fun"))) {
      chosenStyle = "playful";
    }

    const palette = STYLE_PALETTES[chosenStyle] || STYLE_PALETTES.seatron;
    const words = clean.replace(/[^\w\s-]/g, "").split(/\s+/).filter(Boolean);
    const title = words.slice(0, 5).join(" ").toUpperCase() || "SEATRON 3D VIDEO";

    const isSpace = /space|planet|solar|mars|moon|star|galaxy|universe/.test(lower);
    const isRocket = /rocket|launch|ship|shuttle|flight/.test(lower);
    const isProduct = /product|chip|phone|launch|brand|logo|crystal|gem/.test(lower);

    const half = Number((dur / 2).toFixed(1));
    const scenes = [];

    if (isRocket) {
      scenes.push({
        name: "Ignition & Liftoff",
        duration: half,
        caption: title,
        subcaption: "Sequence 01 · Thrusters Engaged",
        camera: { orbitSpeed: 0.45, zoom: 1.0, tilt: 0.2 },
        objects: [
          { type: "starfield", color: "#ffffff", count: 140 },
          { type: "grid", color: palette[2], y: 2.2 },
          { type: "rocket", color: palette[2], accent: palette[1], size: 1.35, y: 0.5, rise: true },
          { type: "particles", color: palette[3], count: 70, mode: "exhaust" },
        ],
      });
      scenes.push({
        name: "Orbital Arrival",
        duration: dur - half,
        caption: "DESTINATION ORBIT",
        subcaption: clean.slice(0, 58),
        camera: { orbitSpeed: 0.7, zoom: 1.12, tilt: 0.32 },
        objects: [
          { type: "starfield", color: "#ffffff", count: 160 },
          { type: "planet", color: palette[1], accent: palette[3], size: 1.4, x: 0.8, y: -0.2, z: 0.5, rings: true },
          { type: "rocket", color: palette[2], accent: palette[3], size: 0.9, orbitRadius: 2.3, spin: 0.8 },
        ],
      });
    } else if (isSpace) {
      scenes.push({
        name: "Solar Core",
        duration: half,
        caption: title,
        subcaption: "3D Orbital Simulation",
        camera: { orbitSpeed: 0.5, zoom: 1.0, tilt: 0.35 },
        objects: [
          { type: "starfield", color: "#ffffff", count: 180 },
          { type: "planet", color: "#ffae38", accent: "#ff5e00", size: 1.25, x: 0, y: 0, z: 0, glow: true },
          { type: "planet", color: palette[2], size: 0.42, orbitRadius: 2.0, spin: 1.3 },
          { type: "planet", color: palette[1], accent: palette[3], size: 0.58, orbitRadius: 3.1, spin: 0.85, rings: true },
          { type: "planet", color: palette[3], size: 0.32, orbitRadius: 4.0, spin: 0.6 },
        ],
      });
      scenes.push({
        name: "Deep Nebula Flyby",
        duration: dur - half,
        caption: "EXPLORING THE COSMOS",
        subcaption: clean.slice(0, 58),
        camera: { orbitSpeed: 0.8, zoom: 1.2, tilt: 0.25 },
        objects: [
          { type: "starfield", color: "#ffffff", count: 200 },
          { type: "planet", color: palette[1], accent: palette[2], size: 1.35, rings: true },
          { type: "crystal", color: palette[2], size: 0.5, orbitRadius: 2.5, spin: 1.8 },
          { type: "particles", color: palette[3], count: 80, mode: "orbit" },
        ],
      });
    } else if (isProduct) {
      scenes.push({
        name: "Hero Reveal",
        duration: half,
        caption: title,
        subcaption: "Next-Generation 3D Showcase",
        camera: { orbitSpeed: 0.75, zoom: 1.08, tilt: 0.28 },
        objects: [
          { type: "grid", color: palette[1], y: 2.0 },
          { type: "crystal", color: palette[2], size: 1.5, spin: 1.2, floatAmp: 0.2 },
          { type: "ring", color: palette[3], size: 2.1, spin: 0.9 },
          { type: "particles", color: palette[2], count: 65, mode: "orbit" },
        ],
      });
      scenes.push({
        name: "Precision Core",
        duration: dur - half,
        caption: "ENGINEERED IN 3D",
        subcaption: clean.slice(0, 58),
        camera: { orbitSpeed: -0.65, zoom: 1.18, tilt: 0.2 },
        objects: [
          { type: "starfield", color: palette[2], count: 100 },
          { type: "cube", color: palette[1], size: 1.35, spin: 1.0 },
          { type: "ring", color: palette[3], size: 2.3, spin: 1.4 },
          { type: "ring", color: palette[2], size: 1.8, spin: -1.1 },
        ],
      });
    } else {
      const seed = hashString(clean);
      const shapeA = ["crystal", "cube", "pyramid"][seed % 3];
      const shapeB = ["pyramid", "crystal", "cube"][(seed + 1) % 3];
      scenes.push({
        name: "Opening Motion",
        duration: half,
        caption: title,
        subcaption: "AI-Directed 3D Animation",
        camera: { orbitSpeed: 0.6, zoom: 1.02, tilt: 0.28 },
        objects: [
          { type: "starfield", color: "#ffffff", count: 120 },
          { type: "grid", color: palette[1], y: 2.1 },
          { type: shapeA, color: palette[2], size: 1.4, spin: 1.1, floatAmp: 0.22 },
          { type: "ring", color: palette[3], size: 2.2, spin: 0.8 },
          { type: "particles", color: palette[2], count: 60, mode: "orbit" },
        ],
      });
      scenes.push({
        name: "Dynamic Finale",
        duration: dur - half,
        caption: "IN MOTION",
        subcaption: clean.slice(0, 58),
        camera: { orbitSpeed: -0.75, zoom: 1.15, tilt: 0.34 },
        objects: [
          { type: "starfield", color: "#ffffff", count: 140 },
          { type: "grid", color: palette[3], y: 2.1 },
          { type: shapeB, color: palette[1], size: 1.2, spin: 1.4, floatAmp: 0.25 },
          { type: "cube", color: palette[2], size: 0.55, orbitRadius: 2.3, spin: 1.6 },
          { type: "cube", color: palette[3], size: 0.55, orbitRadius: 2.3, spin: 1.6, phase: Math.PI },
        ],
      });
    }

    return { title, style: chosenStyle, duration: dur, palette, scenes };
  }

  function rotatePoint(p, rx, ry, rz) {
    let { x, y, z } = p;
    if (rx) {
      const c = Math.cos(rx), s = Math.sin(rx);
      const y1 = y * c - z * s;
      const z1 = y * s + z * c;
      y = y1; z = z1;
    }
    if (ry) {
      const c = Math.cos(ry), s = Math.sin(ry);
      const x1 = x * c + z * s;
      const z1 = -x * s + z * c;
      x = x1; z = z1;
    }
    if (rz) {
      const c = Math.cos(rz), s = Math.sin(rz);
      const x1 = x * c - y * s;
      const y1 = x * s + y * c;
      x = x1; y = y1;
    }
    return { x, y, z };
  }

  function project(pt, w, h, zoom) {
    const camDist = 6.2 / (zoom || 1);
    const denom = camDist + pt.z;
    if (denom <= 0.35) return null;
    const scale = (Math.min(w, h) * 0.85) / denom;
    return {
      x: w * 0.5 + pt.x * scale,
      y: h * 0.5 + pt.y * scale,
      scale,
      z: pt.z,
    };
  }

  function hexToRgba(hex, alpha) {
    const clean = (hex || "#7c5cff").replace("#", "");
    const full = clean.length === 3
      ? clean.split("").map((c) => c + c).join("")
      : clean.padEnd(6, "0").slice(0, 6);
    const num = parseInt(full, 16);
    const r = (num >> 16) & 255;
    const g = (num >> 8) & 255;
    const b = num & 255;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function buildPolyhedron(type, size) {
    const s = size || 1;
    if (type === "pyramid") {
      const verts = [
        { x: 0, y: -s * 1.15, z: 0 },
        { x: -s, y: s * 0.85, z: -s },
        { x: s, y: s * 0.85, z: -s },
        { x: s, y: s * 0.85, z: s },
        { x: -s, y: s * 0.85, z: s },
      ];
      const faces = [[0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 1], [1, 4, 3, 2]];
      return { verts, faces };
    }
    if (type === "crystal") {
      const verts = [
        { x: 0, y: -s * 1.35, z: 0 },
        { x: s * 0.75, y: 0, z: 0 },
        { x: 0, y: 0, z: s * 0.75 },
        { x: -s * 0.75, y: 0, z: 0 },
        { x: 0, y: 0, z: -s * 0.75 },
        { x: 0, y: s * 1.35, z: 0 },
      ];
      const faces = [
        [0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 1],
        [5, 2, 1], [5, 3, 2], [5, 4, 3], [5, 1, 4],
      ];
      return { verts, faces };
    }
    // Cube default
    const h = s * 0.8;
    const verts = [
      { x: -h, y: -h, z: -h }, { x: h, y: -h, z: -h },
      { x: h, y: h, z: -h }, { x: -h, y: h, z: -h },
      { x: -h, y: -h, z: h }, { x: h, y: -h, z: h },
      { x: h, y: h, z: h }, { x: -h, y: h, z: h },
    ];
    const faces = [
      [0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7],
      [1, 5, 6, 2], [4, 5, 1, 0], [3, 2, 6, 7],
    ];
    return { verts, faces };
  }

  function renderFrame(ctx, w, h, script, timeSec) {
    const scenes = script.scenes && script.scenes.length ? script.scenes : generateScriptFromPrompt(script.title).scenes;
    const totalDur = scenes.reduce((acc, s) => acc + (s.duration || 5), 0) || 10;
    const tLoop = ((timeSec % totalDur) + totalDur) % totalDur;

    let elapsed = 0;
    let activeScene = scenes[0];
    let sceneLocalTime = tLoop;
    for (const sc of scenes) {
      const d = sc.duration || 5;
      if (tLoop <= elapsed + d || sc === scenes[scenes.length - 1]) {
        activeScene = sc;
        sceneLocalTime = tLoop - elapsed;
        break;
      }
      elapsed += d;
    }

    const scDur = activeScene.duration || 5;
    const progress = clamp(sceneLocalTime / scDur, 0, 1);
    const palette = script.palette || STYLE_PALETTES[script.style] || STYLE_PALETTES.cyber;

    // Background gradient (pure dark black + warm glow)
    const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.42, w * 0.05, w * 0.5, h * 0.5, Math.max(w, h) * 0.85);
    bgGrad.addColorStop(0, hexToRgba(palette[1], 0.24));
    bgGrad.addColorStop(0.45, palette[0]);
    bgGrad.addColorStop(1, "#000000");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    const cam = activeScene.camera || {};
    const camYaw = timeSec * (cam.orbitSpeed ?? 0.5);
    const camTilt = cam.tilt ?? 0.25;
    const zoom = (cam.zoom ?? 1.0) * (1 + 0.05 * Math.sin(progress * Math.PI));

    const drawables = [];

    for (const obj of activeScene.objects || []) {
      const type = obj.type || "cube";

      if (type === "starfield") {
        const count = obj.count || 120;
        for (let i = 0; i < count; i++) {
          const sx = ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
          const sy = ((Math.sin(i * 78.233) * 19341.123) % 1 + 1) % 1;
          const drift = (sx + timeSec * 0.015 * ((i % 3) + 1) * 0.4) % 1;
          const px = drift * w;
          const py = sy * h;
          const r = (i % 3 === 0 ? 1.8 : 1.0);
          const twinkle = 0.45 + 0.55 * Math.sin(timeSec * 3 + i);
          ctx.fillStyle = hexToRgba(obj.color || "#ffffff", twinkle * 0.85);
          ctx.beginPath();
          ctx.arc(px, py, r, 0, Math.PI * 2);
          ctx.fill();
        }
        continue;
      }

      if (type === "grid") {
        const gy = obj.y ?? 2.0;
        const gridColor = obj.color || palette[1];
        ctx.lineWidth = 1;
        ctx.strokeStyle = hexToRgba(gridColor, 0.35);
        for (let i = -8; i <= 8; i++) {
          const a = project(rotatePoint({ x: i * 0.75, y: gy, z: -6 }, camTilt, camYaw * 0.2, 0), w, h, zoom);
          const b = project(rotatePoint({ x: i * 0.75, y: gy, z: 6 }, camTilt, camYaw * 0.2, 0), w, h, zoom);
          if (a && b) {
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
          }
          const c = project(rotatePoint({ x: -6, y: gy, z: i * 0.75 }, camTilt, camYaw * 0.2, 0), w, h, zoom);
          const d = project(rotatePoint({ x: 6, y: gy, z: i * 0.75 }, camTilt, camYaw * 0.2, 0), w, h, zoom);
          if (c && d) {
            ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.stroke();
          }
        }
        continue;
      }

      if (type === "particles") {
        const count = obj.count || 60;
        for (let i = 0; i < count; i++) {
          let px, py, pz;
          if (obj.mode === "exhaust") {
            const age = ((timeSec * 1.4 + i / count) % 1);
            px = Math.sin(i * 4.3) * age * 0.65;
            py = 1.1 + age * 2.2 - (progress * 1.1);
            pz = Math.cos(i * 3.1) * age * 0.65;
          } else {
            const ang = timeSec * 1.1 + i * 0.45;
            const rad = 1.6 + (i % 5) * 0.38;
            px = Math.cos(ang) * rad;
            py = Math.sin(i * 1.7 + timeSec) * 0.7;
            pz = Math.sin(ang) * rad;
          }
          const wp = rotatePoint({ x: px, y: py, z: pz }, camTilt, camYaw, 0);
          const pr = project(wp, w, h, zoom);
          if (pr) {
            drawables.push({
              z: wp.z,
              draw: () => {
                ctx.fillStyle = hexToRgba(obj.color || palette[2], 0.8);
                ctx.beginPath();
                ctx.arc(pr.x, pr.y, Math.max(1.5, pr.scale * 0.035), 0, Math.PI * 2);
                ctx.fill();
              },
            });
          }
        }
        continue;
      }

      // Compute object center in world space
      let ox = obj.x || 0;
      let oy = obj.y || 0;
      let oz = obj.z || 0;
      if (obj.orbitRadius) {
        const ang = timeSec * (obj.spin ?? 1.0) + (obj.phase || 0);
        ox += Math.cos(ang) * obj.orbitRadius;
        oz += Math.sin(ang) * obj.orbitRadius;
      }
      if (obj.floatAmp) {
        oy += Math.sin(timeSec * 2.2) * obj.floatAmp;
      }
      if (obj.rise) {
        oy -= progress * 1.5;
      }

      if (type === "planet") {
        const wp = rotatePoint({ x: ox, y: oy, z: oz }, camTilt, camYaw, 0);
        const pr = project(wp, w, h, zoom);
        if (!pr) continue;
        const radius = (obj.size || 1) * pr.scale * 0.42;
        drawables.push({
          z: wp.z,
          draw: () => {
            if (obj.glow) {
              const g = ctx.createRadialGradient(pr.x, pr.y, radius * 0.3, pr.x, pr.y, radius * 2.3);
              g.addColorStop(0, hexToRgba(obj.color, 0.75));
              g.addColorStop(1, hexToRgba(obj.color, 0));
              ctx.fillStyle = g;
              ctx.beginPath(); ctx.arc(pr.x, pr.y, radius * 2.3, 0, Math.PI * 2); ctx.fill();
            }
            const sg = ctx.createRadialGradient(
              pr.x - radius * 0.32, pr.y - radius * 0.32, radius * 0.1,
              pr.x, pr.y, radius
            );
            sg.addColorStop(0, "#ffffff");
            sg.addColorStop(0.28, obj.color || palette[1]);
            sg.addColorStop(1, "#050505");
            ctx.fillStyle = sg;
            ctx.beginPath();
            ctx.arc(pr.x, pr.y, radius, 0, Math.PI * 2);
            ctx.fill();

            if (obj.rings) {
              ctx.save();
              ctx.translate(pr.x, pr.y);
              ctx.rotate(-0.28);
              ctx.strokeStyle = hexToRgba(obj.accent || palette[2], 0.85);
              ctx.lineWidth = Math.max(2, radius * 0.12);
              ctx.beginPath();
              ctx.ellipse(0, 0, radius * 1.85, radius * 0.46, 0, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }
          },
        });
        continue;
      }

      if (type === "ring") {
        const segs = 36;
        const r = obj.size || 2;
        const spin = timeSec * (obj.spin ?? 1);
        for (let i = 0; i < segs; i++) {
          const a1 = (i / segs) * Math.PI * 2;
          const a2 = ((i + 1) / segs) * Math.PI * 2;
          const p1 = rotatePoint({ x: Math.cos(a1) * r, y: 0, z: Math.sin(a1) * r }, 0.45, spin, 0.3);
          const p2 = rotatePoint({ x: Math.cos(a2) * r, y: 0, z: Math.sin(a2) * r }, 0.45, spin, 0.3);
          const w1 = rotatePoint({ x: p1.x + ox, y: p1.y + oy, z: p1.z + oz }, camTilt, camYaw, 0);
          const w2 = rotatePoint({ x: p2.x + ox, y: p2.y + oy, z: p2.z + oz }, camTilt, camYaw, 0);
          const pr1 = project(w1, w, h, zoom);
          const pr2 = project(w2, w, h, zoom);
          if (pr1 && pr2) {
            drawables.push({
              z: (w1.z + w2.z) * 0.5,
              draw: () => {
                ctx.strokeStyle = hexToRgba(obj.color || palette[3], 0.9);
                ctx.lineWidth = 3;
                ctx.beginPath(); ctx.moveTo(pr1.x, pr1.y); ctx.lineTo(pr2.x, pr2.y); ctx.stroke();
              },
            });
          }
        }
        continue;
      }

      if (type === "rocket") {
        const s = obj.size || 1.2;
        const wp = rotatePoint({ x: ox, y: oy, z: oz }, camTilt, camYaw, 0);
        const pr = project(wp, w, h, zoom);
        if (!pr) continue;
        const pxScale = pr.scale * 0.38 * s;
        drawables.push({
          z: wp.z,
          draw: () => {
            ctx.save();
            ctx.translate(pr.x, pr.y);
            ctx.rotate(Math.sin(timeSec * 3) * 0.04);
            // Flame
            const flameLen = pxScale * (0.9 + 0.35 * Math.sin(timeSec * 24));
            const fg = ctx.createLinearGradient(0, pxScale * 0.8, 0, pxScale * 0.8 + flameLen);
            fg.addColorStop(0, "#fff7ae");
            fg.addColorStop(0.5, obj.accent || "#ff7b00");
            fg.addColorStop(1, "rgba(255,50,100,0)");
            ctx.fillStyle = fg;
            ctx.beginPath();
            ctx.moveTo(-pxScale * 0.22, pxScale * 0.8);
            ctx.lineTo(0, pxScale * 0.8 + flameLen);
            ctx.lineTo(pxScale * 0.22, pxScale * 0.8);
            ctx.closePath();
            ctx.fill();

            // Fins
            ctx.fillStyle = obj.accent || palette[1];
            ctx.beginPath();
            ctx.moveTo(-pxScale * 0.35, pxScale * 0.35);
            ctx.lineTo(-pxScale * 0.72, pxScale * 0.95);
            ctx.lineTo(-pxScale * 0.25, pxScale * 0.78);
            ctx.closePath();
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(pxScale * 0.35, pxScale * 0.35);
            ctx.lineTo(pxScale * 0.72, pxScale * 0.95);
            ctx.lineTo(pxScale * 0.25, pxScale * 0.78);
            ctx.closePath();
            ctx.fill();

            // Body
            const bg = ctx.createLinearGradient(-pxScale * 0.4, 0, pxScale * 0.4, 0);
            bg.addColorStop(0, "#ffffff");
            bg.addColorStop(0.55, obj.color || palette[2]);
            bg.addColorStop(1, "#121212");
            ctx.fillStyle = bg;
            ctx.beginPath();
            ctx.moveTo(0, -pxScale * 1.25);
            ctx.quadraticCurveTo(pxScale * 0.46, -pxScale * 0.35, pxScale * 0.34, pxScale * 0.8);
            ctx.lineTo(-pxScale * 0.34, pxScale * 0.8);
            ctx.quadraticCurveTo(-pxScale * 0.46, -pxScale * 0.35, 0, -pxScale * 1.25);
            ctx.fill();

            // Porthole window
            ctx.fillStyle = "#091124";
            ctx.strokeStyle = "#e0f2fe";
            ctx.lineWidth = Math.max(2, pxScale * 0.05);
            ctx.beginPath();
            ctx.arc(0, -pxScale * 0.22, pxScale * 0.17, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          },
        });
        continue;
      }

      // 3D Polyhedra (cube, pyramid, crystal)
      const poly = buildPolyhedron(type, obj.size || 1.2);
      const rx = timeSec * (obj.spin ?? 1.0) * 0.6;
      const ry = timeSec * (obj.spin ?? 1.0);
      const worldVerts = poly.verts.map((v) => {
        const rv = rotatePoint(v, rx, ry, 0);
        return rotatePoint({ x: rv.x + ox, y: rv.y + oy, z: rv.z + oz }, camTilt, camYaw, 0);
      });
      const projVerts = worldVerts.map((v) => project(v, w, h, zoom));

      for (let fIdx = 0; fIdx < poly.faces.length; fIdx++) {
        const face = poly.faces[fIdx];
        if (face.some((vi) => !projVerts[vi])) continue;
        const avgZ = face.reduce((s, vi) => s + worldVerts[vi].z, 0) / face.length;
        const faceColor = obj.color || palette[2];
        const shade = clamp(0.95 - (fIdx % 4) * 0.15, 0.35, 1.0);
        drawables.push({
          z: avgZ,
          draw: () => {
            ctx.beginPath();
            face.forEach((vi, i) => {
              const p = projVerts[vi];
              if (i === 0) ctx.moveTo(p.x, p.y);
              else ctx.lineTo(p.x, p.y);
            });
            ctx.closePath();
            ctx.fillStyle = hexToRgba(faceColor, 0.42 * shade);
            ctx.fill();
            ctx.strokeStyle = hexToRgba(faceColor, 0.95);
            ctx.lineWidth = 2;
            ctx.stroke();
          },
        });
      }
    }

    // Painter's algorithm sort (far to near)
    drawables.sort((a, b) => b.z - a.z);
    for (const d of drawables) d.draw();

    // Animated kinetic caption overlay
    const fadeIn = clamp(progress * 4, 0, 1);
    const fadeOut = clamp((1 - progress) * 4, 0, 1);
    const alpha = Math.min(fadeIn, fadeOut);
    if (activeScene.caption) {
      ctx.save();
      ctx.globalAlpha = alpha;
      const titleSize = Math.round(w * 0.042);
      const subSize = Math.round(w * 0.02);
      const slideY = (1 - fadeIn) * 18;

      ctx.fillStyle = "rgba(5, 8, 18, 0.52)";
      const boxH = titleSize + subSize + 34;
      ctx.fillRect(0, h - boxH - 22 + slideY, w, boxH);

      ctx.textAlign = "center";
      ctx.font = `800 ${titleSize}px Inter, Segoe UI, sans-serif`;
      ctx.fillStyle = "#ffffff";
      ctx.shadowColor = palette[2];
      ctx.shadowBlur = 14;
      ctx.fillText(activeScene.caption, w * 0.5, h - subSize - 34 + slideY);

      if (activeScene.subcaption) {
        ctx.shadowBlur = 0;
        ctx.font = `500 ${subSize}px Inter, Segoe UI, sans-serif`;
        ctx.fillStyle = palette[2];
        ctx.fillText(activeScene.subcaption, w * 0.5, h - 28 + slideY);
      }
      ctx.restore();
    }
  }

  function createAmbientAudioStream(durationSec) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    const ctx = new AudioCtx();
    const dest = ctx.createMediaStreamDestination();
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + 0.6);
    master.gain.setValueAtTime(0.14, ctx.currentTime + Math.max(0.7, durationSec - 0.8));
    master.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationSec);
    master.connect(dest);
    master.connect(ctx.destination);

    const freqs = [220, 277.18, 329.63, 440];
    const oscs = freqs.map((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? "sine" : "triangle";
      osc.frequency.setValueAtTime(f, ctx.currentTime);
      const g = ctx.createGain();
      g.gain.value = 0.22 / (idx + 1);
      osc.connect(g);
      g.connect(master);
      osc.start();
      osc.stop(ctx.currentTime + durationSec + 0.1);
      return osc;
    });

    return {
      stream: dest.stream,
      stop: () => {
        oscs.forEach((o) => { try { o.stop(); } catch (_) {} });
        try { ctx.close(); } catch (_) {}
      },
    };
  }

  async function exportWebm(canvas, script, withAudio = true, onProgress = null) {
    if (!canvas.captureStream || typeof MediaRecorder === "undefined") {
      throw new Error("Your browser does not support Canvas video recording (MediaRecorder).");
    }
    const duration = script.duration || 10;
    const stream = canvas.captureStream(30);
    let audioHandle = null;
    if (withAudio) {
      try {
        audioHandle = createAmbientAudioStream(duration);
        if (audioHandle) {
          audioHandle.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
        }
      } catch (_) {}
    }

    const mime = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8", "video/webm"].find((m) =>
      MediaRecorder.isTypeSupported(m)
    ) || "video/webm";

    const recorder = new MediaRecorder(stream, { mimeType: mime });
    const chunks = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    const donePromise = new Promise((resolve) => {
      recorder.onstop = () => {
        if (audioHandle) audioHandle.stop();
        resolve(new Blob(chunks, { type: mime }));
      };
    });

    recorder.start(200);
    const start = performance.now();
    await new Promise((resolve) => {
      function tick(now) {
        const elapsed = (now - start) / 1000;
        renderFrame(canvas.getContext("2d"), canvas.width, canvas.height, script, elapsed);
        if (onProgress) onProgress(clamp(elapsed / duration, 0, 1));
        if (elapsed < duration) {
          requestAnimationFrame(tick);
        } else {
          resolve();
        }
      }
      requestAnimationFrame(tick);
    });

    recorder.stop();
    return donePromise;
  }

  return {
    generateScriptFromPrompt,
    renderFrame,
    exportWebm,
  };
})();
