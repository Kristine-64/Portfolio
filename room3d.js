// <iso-room> — moody low-poly isometric cutaway room, three.js + hand-rolled orbit controls.
(function () {
  const THREE_URL = "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";

  class IsoRoom extends HTMLElement {
    connectedCallback() {
      if (this._booted) return;
      this._booted = true;
      this.style.display = "block";
      this.style.position = "relative";
      this.style.width = "100%";
      this.style.height = "100%";
      this.style.minHeight = "420px";
      import(THREE_URL).then(m => this.boot(m)).catch(e => {
        this.innerHTML = '<div style="padding:24px;font:13px ui-monospace,monospace;color:#cbbadb">3D scene failed to load</div>';
        console.error(e);
      });
    }

    disconnectedCallback() {
      this._alive = false;
      if (this._ro) this._ro.disconnect();
      if (this._onKey) window.removeEventListener("keydown", this._onKey);
      if (this._renderer) this._renderer.dispose();
    }

    boot(THREE) {
      this._alive = true;
      const host = this;
      const scene = new THREE.Scene();
      scene.fog = new THREE.FogExp2("#241733", 0.014);

      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setClearColor(0x000000, 0);
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.domElement.style.display = "block";
      renderer.domElement.style.cursor = "grab";
      host.appendChild(renderer.domElement);
      this._renderer = renderer;

      const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);

      // ---------- materials
      const mat = (color, o) => new THREE.MeshStandardMaterial(Object.assign({
        color, roughness: 0.6, metalness: 0.1, flatShading: true
      }, o || {}));
      const glow = (color, i) => new THREE.MeshStandardMaterial({
        color, emissive: new THREE.Color(color), emissiveIntensity: i,
        roughness: 0.35, metalness: 0.05, flatShading: true
      });

      // soft additive halo, stands in for bloom
      const haloTex = (() => {
        const c = document.createElement("canvas"); c.width = c.height = 128;
        const g = c.getContext("2d").createRadialGradient(64, 64, 0, 64, 64, 64);
        g.addColorStop(0, "rgba(255,255,255,0.85)");
        g.addColorStop(0.35, "rgba(255,255,255,0.28)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        const ctx = c.getContext("2d"); ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
        return new THREE.CanvasTexture(c);
      })();
      const halos = [];
      const halo = (color, size, x, y, z, parent) => {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({
          map: haloTex, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.75
        }));
        s.scale.set(size, size, 1); s.position.set(x, y, z);
        (parent || scene).add(s); halos.push(s); return s;
      };

      const woodA = mat("#a97b52", { roughness: 0.68 }), woodB = mat("#9c6f49", { roughness: 0.7 });
      const wallM = mat("#9c92b3", { roughness: 0.85, metalness: 0.04 });
      const wallM2 = mat("#8f85a8", { roughness: 0.85, metalness: 0.04 });
      const trimM = mat("#cfc5de", { roughness: 0.5, metalness: 0.15 });

      const box = (w, h, d, m, x, y, z, ry) => {
        const g = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
        g.position.set(x, y, z); if (ry) g.rotation.y = ry;
        g.castShadow = true; g.receiveShadow = true;
        return g;
      };

      const room = new THREE.Group();
      scene.add(room);

      // ---------- floor planks (exactly fills the room footprint)
      const SIZE = 12.5, PLANKS = 12, PLANK = SIZE / PLANKS;
      for (let i = 0; i < PLANKS; i++) {
        const p = box(PLANK * 0.95, 0.3, SIZE, i % 2 ? woodA : woodB, -SIZE / 2 + PLANK / 2 + i * PLANK, -0.15, 0);
        p.castShadow = false; room.add(p);
      }

      // ---------- tall cutaway walls + wainscot
      const WH = 7.2;
      room.add(box(SIZE, WH, 0.3, wallM, 0, WH / 2, -SIZE / 2));
      room.add(box(0.3, WH, SIZE, wallM2, -SIZE / 2, WH / 2, 0));
      room.add(box(SIZE, 1.5, 0.14, mat("#aa9fc0", { roughness: 0.72 }), 0, 0.75, -SIZE / 2 + 0.2));
      room.add(box(0.14, 1.5, SIZE, mat("#9e93b5", { roughness: 0.72 }), -SIZE / 2 + 0.2, 0.75, 0));
      room.add(box(SIZE, 0.16, 0.42, trimM, 0, 1.56, -SIZE / 2 + 0.12));
      room.add(box(0.42, 0.16, SIZE, trimM, -SIZE / 2 + 0.12, 1.56, 0));
      room.add(box(SIZE, 0.2, 0.5, trimM, 0, 0.1, -SIZE / 2 + 0.14));
      room.add(box(0.5, 0.2, SIZE, trimM, -SIZE / 2 + 0.14, 0.1, 0));

      // ---------- patterned rug (turned to sit square with the couch/TV axis)
      const rugG = new THREE.Group();
      rugG.position.set(0.4, 0, 1.8);
      rugG.rotation.y = Math.PI / 2;
      const rug = box(7.0, 0.06, 5.2, mat("#7b3f5c", { roughness: 0.95, metalness: 0 }), 0, 0.03, 0);
      rug.castShadow = false; rugG.add(rug);
      const rugIn = box(6.1, 0.02, 4.3, mat("#a8556f", { roughness: 0.95, metalness: 0 }), 0, 0.07, 0);
      rugIn.castShadow = false; rugG.add(rugIn);
      for (let i = 0; i < 5; i++) {
        const s = box(5.4, 0.02, 0.22, mat(i % 2 ? "#e0a58a" : "#d98da8", { roughness: 0.95, metalness: 0 }), 0, 0.09, -1.7 + i * 0.82);
        s.castShadow = false; rugG.add(s);
      }
      const diamond = box(1.5, 0.02, 1.5, mat("#f0c9a8", { roughness: 0.95, metalness: 0 }), 0, 0.1, 0, Math.PI / 4);
      diamond.castShadow = false; rugG.add(diamond);
      room.add(rugG);

      // ---------- arcade machine
      const arcade = new THREE.Group();
      arcade.position.set(-4.3, 0, -4.6);
      arcade.rotation.y = 0.2;
      const cab = mat("#2a2340", { roughness: 0.55, metalness: 0.2 });
      arcade.add(box(1.9, 4.3, 1.5, cab, 0, 2.15, 0));
      arcade.add(box(1.96, 0.9, 0.1, glow("#ffae52", 0.9), 0, 3.75, 0.74));
      arcade.add(box(1.9, 1.5, 0.14, mat("#221a38", { roughness: 0.4, metalness: 0.2 }), 0, 2.62, 0.66));
      arcade.add(box(1.6, 1.2, 0.08, glow("#5fe6f5", 0.8), 0, 2.62, 0.74));
      arcade.add(box(1.95, 0.28, 0.9, mat("#3a3157", { roughness: 0.5, metalness: 0.18 }), 0, 1.78, 0.5));
      arcade.add(box(0.14, 0.34, 0.14, mat("#2b2340"), -0.45, 2.03, 0.55));
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), mat("#ff6b6b", { roughness: 0.35, metalness: 0.2 }));
      ball.position.set(-0.45, 2.24, 0.55); ball.castShadow = true; arcade.add(ball);
      [0, 1, 2].forEach(i => {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.07, 10), glow(i === 1 ? "#ffd694" : "#ff8b5c", 1.1));
        b.position.set(0.16 + i * 0.26, 1.96, 0.6); arcade.add(b);
      });
      arcade.add(box(1.9, 0.5, 1.5, mat("#221c36"), 0, 0.25, 0));
      room.add(arcade);
      halo("#5fe6f5", 3.6, -4.0, 2.7, -3.7);
      halo("#ffae52", 2.2, -4.0, 3.8, -3.75);
      const arcadeLight = new THREE.PointLight("#5fe6f5", 5.5, 11, 2);
      arcadeLight.position.set(-3.9, 2.9, -3.4); room.add(arcadeLight);
      const arcadeSpot = new THREE.SpotLight("#5fe6f5", 14, 14, 0.72, 0.55, 1.6);
      arcadeSpot.position.set(-3.9, 2.7, -3.5);
      arcadeSpot.target.position.set(-2.4, 0, -0.6);
      arcadeSpot.castShadow = true;
      arcadeSpot.shadow.mapSize.set(1024, 1024);
      arcadeSpot.shadow.bias = -0.0015;
      room.add(arcadeSpot); room.add(arcadeSpot.target);
      const arcadeMag = new THREE.PointLight("#5fb8ff", 1.8, 8, 2);
      arcadeMag.position.set(-4.6, 3.4, -5.0); room.add(arcadeMag);

      // ---------- bookshelf
      const shelf = new THREE.Group();
      shelf.position.set(0.9, 0, -5.5);
      const shelfM = mat("#8a5c3d", { roughness: 0.65 });
      shelf.add(box(4.0, 4.4, 0.3, shelfM, 0, 2.2, -0.38));
      shelf.add(box(0.22, 4.4, 0.95, shelfM, -1.9, 2.2, 0));
      shelf.add(box(0.22, 4.4, 0.95, shelfM, 1.9, 2.2, 0));
      shelf.add(box(4.0, 0.2, 0.98, shelfM, 0, 4.35, 0));
      const bookCols = ["#e8845c", "#f0c078", "#7fc9ae", "#d47a9c", "#7f92d8", "#efe3cf", "#c85f5f"];
      [0.55, 1.6, 2.65, 3.7].forEach((y, r) => {
        shelf.add(box(4.0, 0.14, 0.95, shelfM, 0, y, 0));
        let x = -1.7;
        while (x < 1.62) {
          const w = 0.14 + Math.random() * 0.15, h = 0.6 + Math.random() * 0.22;
          if (Math.random() > 0.87) { x += 0.28; continue; }
          const bi = (((r + Math.round(x * 7) + 7) % bookCols.length) + bookCols.length) % bookCols.length;
          shelf.add(box(w, h, 0.68, mat(bookCols[bi], { roughness: 0.75 }), x + w / 2, y + 0.07 + h / 2, 0));
          x += w + 0.03;
        }
      });
      // leaning books + small plant on top
      shelf.add(box(0.16, 0.75, 0.6, mat("#7fc9ae", { roughness: 0.75 }), 1.35, 1.05, 0, 0));
      const topPlant = new THREE.Group();
      topPlant.position.set(-1.3, 4.45, 0);
      topPlant.add(box(0.5, 0.42, 0.5, mat("#c07a5c", { roughness: 0.6 }), 0, 0.21, 0));
      [[0, 0.75, 0, 0, 0.5], [0.2, 0.62, 0.12, 0.6, 0.4], [-0.22, 0.6, -0.1, -0.7, 0.4]].forEach(([x, y, z, rz, s]) => {
        const l = box(0.1, s * 1.6, 0.34, mat("#5fa88c", { roughness: 0.7 }), x, y, z);
        l.rotation.z = rz; topPlant.add(l);
      });
      shelf.add(topPlant);
      room.add(shelf);

      // fairy lights draped along the top shelf
      const fairy = new THREE.Group();
      fairy.position.set(0.9, 4.47, -5.04);
      const bulbGeo = new THREE.SphereGeometry(0.075, 8, 6);
      const bulbMat = glow("#ffcc66", 1.6);
      const wireMat = mat("#3a3350", { roughness: 0.6 });
      const fairyBulbs = [];
      for (let i = 0; i <= 14; i++) {
        const t = i / 14;
        const x = -1.85 + t * 3.7;
        const y = -Math.sin(t * Math.PI * 3) * 0.13 - 0.02;
        const b = new THREE.Mesh(bulbGeo, bulbMat.clone());
        b.position.set(x, y, 0);
        fairy.add(b); fairyBulbs.push(b);
        if (i < 14) {
          const nx = -1.85 + ((i + 1) / 14) * 3.7;
          const ny = -Math.sin(((i + 1) / 14) * Math.PI * 3) * 0.13 - 0.02;
          const w = new THREE.Mesh(new THREE.BoxGeometry(nx - x, 0.018, 0.018), wireMat);
          w.position.set((x + nx) / 2, (y + ny) / 2, 0);
          w.rotation.z = Math.atan2(ny - y, nx - x);
          fairy.add(w);
        }
      }
      room.add(fairy);
      halo("#ffcc66", 3.4, 0.9, 4.45, -4.95).material.opacity = 0.42;
      const fairyLight = new THREE.PointLight("#ffcc66", 2.2, 8, 2);
      fairyLight.position.set(0.9, 4.4, -4.6); room.add(fairyLight);

      // ---------- wall art on back wall
      const frame = (w, h, x, y, c1, c2) => {
        const g = new THREE.Group();
        g.add(box(w, h, 0.1, mat("#2b2140", { roughness: 0.5, metalness: 0.2 }), 0, 0, 0));
        g.add(box(w - 0.22, h - 0.22, 0.05, mat(c1, { roughness: 0.8 }), 0, 0, 0.05));
        g.add(box((w - 0.22) * 0.55, (h - 0.22) * 0.45, 0.03, mat(c2, { roughness: 0.8 }), 0, -h * 0.1, 0.08));
        g.position.set(x, y, -SIZE / 2 + 0.2);
        room.add(g); return g;
      };
      const frames = [
        frame(1.5, 1.9, 3.9, 4.6, "#e6b482", "#c8607f"),
        frame(1.1, 1.1, 5.3, 5.3, "#8fa8e0", "#efe3cf"),
        frame(1.1, 1.4, 5.3, 3.85, "#7fc9ae", "#2b2140")
      ];
      // wall shelf with books + mug
      room.add(box(2.4, 0.14, 0.6, mat("#8a5c3d", { roughness: 0.65 }), 3.6, 2.9, -SIZE / 2 + 0.4));
      room.add(box(0.6, 0.5, 0.4, mat("#e8845c", { roughness: 0.75 }), 3.0, 3.22, -SIZE / 2 + 0.4));
      room.add(box(0.55, 0.16, 0.42, mat("#7f92d8", { roughness: 0.75 }), 3.05, 3.55, -SIZE / 2 + 0.4));
      const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.28, 12), mat("#efe3cf", { roughness: 0.55 }));
      mug.position.set(4.3, 3.11, -SIZE / 2 + 0.4); mug.castShadow = true; room.add(mug);
      // air-conditioner high on back wall
      const ac = new THREE.Group();
      ac.position.set(-0.4, 6.2, -SIZE / 2 + 0.35);
      ac.add(box(2.6, 0.9, 0.55, mat("#e4dced", { roughness: 0.5, metalness: 0.12 }), 0, 0, 0));
      ac.add(box(2.3, 0.12, 0.1, mat("#b9aecb", { roughness: 0.5 }), 0, -0.3, 0.28));
      ac.add(box(0.24, 0.1, 0.06, glow("#7fe0b8", 1.2), 1.0, 0.18, 0.3));
      room.add(ac);

      // ---------- window + blinds on left wall (cool light)
      const win = new THREE.Group();
      win.position.set(-SIZE / 2 + 0.2, 4.3, -1.4);
      win.rotation.y = Math.PI / 2;
      win.add(box(3.4, 3.0, 0.12, mat("#2b2140", { roughness: 0.5, metalness: 0.2 }), 0, 0, 0));
      win.add(box(3.05, 2.65, 0.06, glow("#7aa2ff", 0.8), 0, 0, 0.06));
      win.add(box(0.1, 2.65, 0.1, mat("#2b2140"), 0, 0, 0.1));
      win.add(box(3.05, 0.1, 0.1, mat("#2b2140"), 0, 0, 0.1));
      for (let i = 0; i < 5; i++) win.add(box(3.2, 0.16, 0.12, mat("#cfc3de", { roughness: 0.6 }), 0, 1.15 - i * 0.34, 0.16));
      win.add(box(3.6, 0.18, 0.5, trimM, 0, -1.6, 0.1));
      room.add(win);

      // ---------- wall calendar (left wall, between TV top and window frame)
      const cal = new THREE.Group();
      cal.position.set(-SIZE / 2 + 0.2, 4.55, 1.85);
      cal.rotation.y = Math.PI / 2;
      cal.add(box(1.24, 1.56, 0.06, mat("#2b2140", { roughness: 0.5, metalness: 0.18 }), 0, 0, 0));
      cal.add(box(1.14, 1.46, 0.05, mat("#f6f1e6", { roughness: 0.75 }), 0, 0, 0.05));
      cal.add(box(1.14, 0.34, 0.04, mat("#f0b48a", { roughness: 0.7 }), 0, 0.56, 0.07));
      cal.add(box(0.62, 0.1, 0.03, mat("#8a5c3d", { roughness: 0.7 }), 0, 0.56, 0.09));
      for (let r = 0; r < 5; r++) {
        for (let c2 = 0; c2 < 7; c2++) {
          const today = r === 2 && c2 === 3;
          const cell = box(0.11, 0.11, 0.03,
            mat(today ? "#e0708f" : (r + c2) % 3 === 0 ? "#b9aecb" : "#d8d0e2", { roughness: 0.8 }),
            -0.45 + c2 * 0.15, 0.26 - r * 0.17, 0.08);
          cell.castShadow = false; cal.add(cell);
        }
      }
      room.add(cal);
      halo("#7aa2ff", 5.0, -SIZE / 2 + 0.9, 4.3, -1.4);
      const winLight = new THREE.PointLight("#7aa2ff", 4.0, 14, 2);
      winLight.position.set(-4.8, 4.4, -1.4); room.add(winLight);
      // moonlight angled through the blinds onto the console and floor
      const moon = new THREE.SpotLight("#8fb4ff", 22, 22, 0.6, 0.7, 1.4);
      moon.position.set(-9.5, 7.2, -2.6);
      moon.target.position.set(-2.6, 0, 2.6);
      moon.castShadow = true;
      moon.shadow.mapSize.set(1024, 1024);
      moon.shadow.bias = -0.0015;
      room.add(moon); room.add(moon.target);
      const accentLight = new THREE.PointLight("#9a6bff", 2.6, 13, 2);
      accentLight.position.set(2.4, 5.2, -4.8); room.add(accentLight);

      // ---------- TV console
      const tv = new THREE.Group();
      tv.position.set(-5.1, 0, 1.8);
      tv.rotation.y = Math.PI / 2;
      tv.add(box(4.4, 1.0, 1.4, mat("#8a5c3d", { roughness: 0.65 }), 0, 0.5, 0));
      tv.add(box(4.2, 0.1, 1.2, mat("#6f4730", { roughness: 0.7 }), 0, 0.62, 0));
      tv.add(box(1.3, 0.72, 1.1, mat("#6f4730", { roughness: 0.7 }), -1.4, 0.42, 0.05));
      tv.add(box(0.5, 0.16, 1.0, mat("#2b2340", { roughness: 0.45, metalness: 0.2 }), -1.2, 1.12, 0));
      tv.add(box(0.24, 0.05, 0.34, glow("#7fe0b8", 1.4), -1.2, 1.22, 0));
      tv.add(box(0.42, 0.1, 0.62, mat("#efe3cf", { roughness: 0.55 }), 1.1, 1.08, 0.1));
      tv.add(box(0.42, 0.1, 0.62, mat("#d47a9c", { roughness: 0.55 }), 1.6, 1.08, 0.1));
      tv.add(box(0.5, 0.14, 0.9, mat("#241c3a"), 0, 1.1, 0));
      tv.add(box(3.6, 2.1, 0.16, mat("#241c3a", { roughness: 0.4, metalness: 0.25 }), 0, 2.3, 0));
      tv.add(box(3.35, 1.85, 0.06, glow("#ff8fc8", 0.8), 0, 2.3, 0.1));
      room.add(tv);
      halo("#ff8fc8", 4.4, -4.4, 2.3, 1.8);
      const tvLight = new THREE.PointLight("#ff8fc8", 5.0, 12, 2);
      tvLight.position.set(-4.0, 2.4, 1.8); room.add(tvLight);
      // screen glow thrown at the couch and floor
      const tvSpot = new THREE.SpotLight("#ffa0cf", 16, 15, 0.78, 0.6, 1.5);
      tvSpot.position.set(-4.5, 2.3, 1.8);
      tvSpot.target.position.set(2.0, 0.3, 1.8);
      tvSpot.castShadow = true;
      tvSpot.shadow.mapSize.set(1024, 1024);
      tvSpot.shadow.bias = -0.0015;
      room.add(tvSpot); room.add(tvSpot.target);

      // ---------- vinyl player
      const vinyl = new THREE.Group();
      vinyl.position.set(4.6, 0, -3.8);
      vinyl.rotation.y = -0.34;
      vinyl.add(box(1.9, 1.5, 1.5, mat("#8a5c3d", { roughness: 0.65 }), 0, 0.75, 0));
      [-0.7, 0.7].forEach(x => vinyl.add(box(0.12, 0.55, 0.12, mat("#6f4730"), x, 0.25, 0.55)));
      vinyl.add(box(1.7, 0.28, 1.3, mat("#efe3cf", { roughness: 0.5 }), 0, 1.64, 0));
      const platter = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.08, 24), mat("#2b2340", { roughness: 0.4, metalness: 0.25 }));
      platter.position.set(-0.15, 1.8, 0); platter.castShadow = true; vinyl.add(platter);
      const rec = new THREE.Group(); rec.position.set(-0.15, 1.86, 0);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.03, 24), mat("#171327", { roughness: 0.35, metalness: 0.3 }));
      const lbl = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.035, 16), mat("#e8845c", { roughness: 0.7 }));
      lbl.position.y = 0.006; rec.add(disc); rec.add(lbl); vinyl.add(rec);
      this._record = rec;
      vinyl.add(box(0.06, 0.05, 0.8, mat("#cfc3de", { roughness: 0.45, metalness: 0.3 }), 0.55, 1.84, -0.18, -0.35));
      vinyl.add(box(0.34, 0.06, 0.34, glow("#ffd694", 1.0), 0.55, 1.82, 0.42));
      // vinyl crate beside it
      vinyl.add(box(1.0, 0.9, 0.9, mat("#6f4730", { roughness: 0.7 }), 1.5, 0.45, 0.3));
      ["#7f92d8", "#e8845c", "#7fc9ae"].forEach((c, i) =>
        vinyl.add(box(0.85, 0.8, 0.05, mat(c, { roughness: 0.75 }), 1.5, 0.5, 0.05 + i * 0.12)));
      room.add(vinyl);

      // ---------- standing floor lamp, back-right corner
      const floorLamp = new THREE.Group();
      floorLamp.position.set(5.5, 0, -5.2);
      floorLamp.add(box(1.0, 0.12, 1.0, mat("#241c3a", { roughness: 0.45, metalness: 0.35 }), 0, 0.06, 0));
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 4.4, 10), mat("#b9aecb", { roughness: 0.4, metalness: 0.4 }));
      stem.position.set(0, 2.2, 0); stem.castShadow = true; floorLamp.add(stem);
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.66, 0.8, 16, 1, true), glow("#ffcb8a", 0.8));
      cone.material.side = THREE.DoubleSide;
      cone.position.set(0, 4.55, 0); floorLamp.add(cone);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), glow("#fff1d0", 1.1));
      bulb.position.set(0, 4.3, 0); floorLamp.add(bulb);
      room.add(floorLamp);
      halo("#ffb457", 4.6, 5.5, 4.4, -5.2);
      const floorLampLight = new THREE.PointLight("#ffb457", 2.0, 16, 1.7);
      floorLampLight.position.set(5.5, 4.25, -5.2);
      floorLampLight.castShadow = true;
      floorLampLight.shadow.mapSize.set(1024, 1024);
      floorLampLight.shadow.bias = -0.0015;
      room.add(floorLampLight);
      const cornerFill = new THREE.PointLight("#ff9d5c", 1.6, 10, 2);
      cornerFill.position.set(4.6, 2.2, -4.4); room.add(cornerFill);

      // ---------- couch (pulled in close)
      const couch = new THREE.Group();
      couch.position.set(2.3, 0, 1.8);
      couch.rotation.y = -Math.PI / 2 + 0.04;
      const couchM = mat("#5f74b8", { roughness: 0.8 }), cushM = mat("#7d92d4", { roughness: 0.8 });
      couch.add(box(4.5, 0.75, 1.95, couchM, 0, 0.38, 0));
      couch.add(box(4.5, 1.6, 0.55, couchM, 0, 1.1, -0.88));
      couch.add(box(0.5, 1.15, 1.95, couchM, -2.0, 0.87, 0));
      couch.add(box(0.5, 1.15, 1.95, couchM, 2.0, 0.87, 0));
      couch.add(box(1.85, 0.3, 1.65, cushM, -0.93, 0.9, 0.1));
      couch.add(box(1.85, 0.3, 1.65, cushM, 0.93, 0.9, 0.1));
      couch.add(box(0.8, 0.7, 0.26, mat("#d47a9c", { roughness: 0.85 }), -1.1, 1.4, -0.58, 0.22));
      couch.add(box(0.8, 0.7, 0.26, mat("#f0c078", { roughness: 0.85 }), 1.15, 1.4, -0.58, -0.18));
      couch.add(box(1.5, 0.12, 1.1, mat("#c8607f", { roughness: 0.9 }), 1.3, 0.82, 0.55, 0.1)); // throw blanket
      room.add(couch);

      // ---------- side table + lamp (warm key glow)
      const side = new THREE.Group();
      side.position.set(2.4, 0, 4.5);
      side.add(box(1.3, 0.12, 1.3, mat("#8a5c3d", { roughness: 0.65 }), 0, 1.0, 0));
      [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]].forEach(([x, z]) =>
        side.add(box(0.1, 1.0, 0.1, mat("#6f4730"), x, 0.5, z)));
      side.add(box(0.7, 0.1, 0.5, mat("#7f92d8", { roughness: 0.75 }), -0.1, 1.11, 0.2));
      side.add(box(0.66, 0.09, 0.46, mat("#e8845c", { roughness: 0.75 }), -0.1, 1.2, 0.2));
      side.add(box(0.16, 0.9, 0.16, mat("#b9aecb", { roughness: 0.4, metalness: 0.35 }), 0.25, 1.5, -0.2));
      const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 0.62, 14, 1, true), glow("#ffcb8a", 0.9));
      shade.material.side = THREE.DoubleSide;
      shade.position.set(0.25, 2.15, -0.2); side.add(shade);
      room.add(side);
      halo("#ffcb8a", 4.2, 2.65, 2.15, 4.3);
      const lampLight = new THREE.PointLight("#ffb457", 7.0, 13, 2);
      lampLight.position.set(2.65, 2.15, 4.3);
      lampLight.castShadow = true;
      lampLight.shadow.mapSize.set(512, 512);
      room.add(lampLight);

      // ---------- coffee table between couch and TV
      const coffee = new THREE.Group();
      coffee.position.set(-0.4, 0, 1.8);
      coffee.rotation.y = Math.PI / 2;
      coffee.add(box(2.9, 0.14, 1.7, mat("#8a5c3d", { roughness: 0.65 }), 0, 0.66, 0));
      coffee.add(box(2.6, 0.1, 1.4, mat("#6f4730", { roughness: 0.7 }), 0, 0.44, 0));
      [[-1.25, -0.68], [1.25, -0.68], [-1.25, 0.68], [1.25, 0.68]].forEach(([x, z]) =>
        coffee.add(box(0.13, 0.66, 0.13, mat("#6f4730", { roughness: 0.7 }), x, 0.33, z)));
      // books resting on the table top
      coffee.add(box(0.9, 0.14, 0.66, mat("#e8845c", { roughness: 0.75 }), -0.6, 0.8, -0.2));
      coffee.add(box(0.86, 0.13, 0.62, mat("#7f92d8", { roughness: 0.75 }), -0.58, 0.94, -0.18, 0.12));
      coffee.add(box(0.8, 0.12, 0.58, mat("#f0c078", { roughness: 0.75 }), -0.62, 1.07, -0.22, -0.1));
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.3, 12), mat("#efe3cf", { roughness: 0.55 }));
      cup.position.set(0.75, 0.88, 0.3); cup.castShadow = true; coffee.add(cup);
      coffee.add(box(0.5, 0.05, 0.34, mat("#2b2340", { roughness: 0.5, metalness: 0.2 }), 0.3, 0.75, -0.5, 0.2));
      room.add(coffee);

      // ---------- global lighting: dark, low ambient
      scene.add(new THREE.HemisphereLight("#6a5aa8", "#1a1024", 0.28));
      scene.add(new THREE.AmbientLight("#5b4a8c", 0.22));
      const key = new THREE.DirectionalLight("#c9b0ff", 0.55);
      key.position.set(10, 15, 8);
      key.castShadow = true;
      key.shadow.mapSize.set(2048, 2048);
      key.shadow.bias = -0.0005;
      const c = key.shadow.camera;
      c.left = -15; c.right = 15; c.top = 15; c.bottom = -15; c.near = 1; c.far = 55;
      scene.add(key);

      // ---------- orbit controls (clamped to the open quadrant)
      const T_MIN = 0.18, T_MAX = Math.PI / 2 - 0.18, T_HOME = Math.PI * 0.28;
      const st = { theta: T_HOME, phi: Math.PI * 0.33, dist: 27, target: new THREE.Vector3(0, 1.8, 0) };
      const tgt = { theta: st.theta, phi: st.phi, dist: st.dist, target: st.target.clone() };
      const el = renderer.domElement;
      let drag = null;
      const pos = e => ({ x: e.clientX, y: e.clientY });
      el.addEventListener("pointerdown", e => {
        el.setPointerCapture(e.pointerId);
        drag = { ...pos(e), pan: e.button === 2 || e.shiftKey, moved: 0 };
        el.style.cursor = "grabbing";
      });
      el.addEventListener("pointermove", e => {
        if (!drag) return;
        const p = pos(e), dx = p.x - drag.x, dy = p.y - drag.y;
        drag.x = p.x; drag.y = p.y;
        drag.moved += Math.abs(dx) + Math.abs(dy);
        if (drag.pan) {
          const s = tgt.dist * 0.0016;
          const right = new THREE.Vector3(Math.cos(tgt.theta), 0, -Math.sin(tgt.theta));
          const fwd = new THREE.Vector3(Math.sin(tgt.theta), 0, Math.cos(tgt.theta));
          tgt.target.addScaledVector(right, -dx * s).addScaledVector(fwd, -dy * s);
          tgt.target.x = THREE.MathUtils.clamp(tgt.target.x, -9, 9);
          tgt.target.z = THREE.MathUtils.clamp(tgt.target.z, -9, 9);
        } else {
          tgt.theta = THREE.MathUtils.clamp(tgt.theta - dx * 0.0062, T_MIN, T_MAX);
          tgt.phi = THREE.MathUtils.clamp(tgt.phi - dy * 0.005, 0.12, Math.PI * 0.46);
        }
      });
      const end = e => {
        lastMoved = drag ? drag.moved : 0;
        drag = null;
        el.style.cursor = hovered ? "pointer" : "grab";
      };
      el.addEventListener("pointerup", end);
      el.addEventListener("pointercancel", end);
      el.addEventListener("contextmenu", e => e.preventDefault());
      el.addEventListener("wheel", e => {
        e.preventDefault();
        tgt.dist = THREE.MathUtils.clamp(tgt.dist * (1 + Math.sign(e.deltaY) * 0.09), 11, 44);
      }, { passive: false });

      const resize = () => {
        const parent = host.parentElement;
        const w = host.clientWidth || (parent && parent.clientWidth) || 800;
        const h = host.clientHeight || (parent && parent.clientHeight) || Math.round(w * 0.62);
        renderer.setSize(w, h);
        renderer.domElement.style.width = w + "px";
        renderer.domElement.style.height = h + "px";
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      };
      this._ro = new ResizeObserver(resize);
      this._ro.observe(host);
      if (host.parentElement) this._ro.observe(host.parentElement);
      resize();
      requestAnimationFrame(resize);

      // ---------- interactive hotspots: raycasting, hover, tooltip, modal
      const HOME = { theta: T_HOME, phi: Math.PI * 0.33, dist: 27, target: new THREE.Vector3(0, 1.8, 0) };
      const spots = [
        {
          root: shelf, label: "Favourite Books", title: "Favourite Books",
          items: ["Heaven Official's Blessing", "Global Examination", "Married Thrice to Salted Fish", "Grandmaster of Demonic Cultivation", "Thousand Autumns"],
          note: "A shelf of placeholder spines \u2014 swap in the real list any time.",
          view: { target: new THREE.Vector3(0.9, 2.5, -4.6), dist: 13, theta: 0.72, phi: 0.98 }
        },
        {
          root: vinyl, label: "Favourite Songs", title: "Favourite Songs",
          items: ["Nonummy Nibh (feat. Ipsum)", "Volutpat Nights", "Aliquam Erat", "Wisi Enim Ad Minim", "Exerci Tation"],
          note: "Still spinning.",
          view: { target: new THREE.Vector3(4.4, 1.9, -3.4), dist: 11, theta: 0.62, phi: 1.02 }
        },
        {
          root: arcade, label: "Favourite Games", title: "Favourite Games",
          items: ["GTA: San Andreas", "Hitman", "Infinity Nikki", "Crime Scene Cleaner", "Mobile Legends"],
          note: "One credit, to glory.",
          view: { target: new THREE.Vector3(-4.0, 2.5, -4.0), dist: 12, theta: 0.5, phi: 1.0 }
        },
        {
          root: frames, label: "Photo Gallery", title: "Photo Gallery",
          items: ["Lorem in the hills", "Ipsum by the sea", "Dolor at golden hour", "Sit amet, roadside", "Consectetuer, indoors"],
          note: "Framed placeholders waiting for real photos.",
          view: { target: new THREE.Vector3(4.6, 4.6, -5.2), dist: 12, theta: 0.5, phi: 1.16 }
        },
        {
          root: cal, label: "Trip Planning Excel", title: "Trip Planning Excel",
          items: ["China 2026 \u2014 Lorem coast", "Week 2 \u2014 Ipsum highlands", "Budget tab (placeholder)", "Packing list (placeholder)", "Bookings (placeholder)"],
          note: "The spreadsheet lives here in spirit.",
          view: { target: new THREE.Vector3(-5.0, 4.4, 1.85), dist: 10.5, theta: 1.24, phi: 1.16 }
        },
        {
          root: tv, label: "Favourite Shows", title: "Favourite Shows",
          items: ["Mysterious Lotus Casebook", "Sword Art Online", "K Project", "Black Butler"],
          note: "Placeholder queue, always one more episode.",
          view: { target: new THREE.Vector3(-4.6, 2.4, 1.8), dist: 11, theta: 1.2, phi: 1.04 }
        }
      ];
      const roots = [];
      spots.forEach(s => {
        s.groups = Array.isArray(s.root) ? s.root : [s.root];
        s.groups.forEach(g => { g.userData.spot = s; g.userData.baseScale = g.scale.x; roots.push(g); });
      });

      // ---------- modal content builders
      const uiStyle = document.createElement("style");
      uiStyle.textContent =
        "@keyframes isoSpin{to{transform:rotate(360deg)}}" +
        "@keyframes isoWave{0%,100%{transform:scaleY(0.25)}50%{transform:scaleY(1)}}" +
        ".iso-cover{width:100%;aspect-ratio:2/3;border-radius:8px;object-fit:cover;display:block;background:#33224a}" +
        ".iso-poster{width:100%;aspect-ratio:16/9;border-radius:8px;object-fit:cover;display:block;background:#33224a}" +
        ".iso-tile{font-size:12px;line-height:1.4;color:#e2d6ee}" +
        ".iso-btn{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;padding:13px 16px;" +
        "border-radius:10px;cursor:pointer;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.16);" +
        "color:#f2ecf7;font-family:Karla,Helvetica,sans-serif;font-size:13.5px;text-align:left;transition:all 160ms ease}" +
        ".iso-btn:hover{background:rgba(255,214,148,0.16);border-color:#ffd694;color:#ffe6bb}" +
        ".iso-polaroid{background:#f6f1e6;padding:10px 10px 34px;border-radius:3px;box-shadow:0 14px 30px rgba(6,2,12,0.55);" +
        "background-image:repeating-linear-gradient(0deg,rgba(0,0,0,0.02) 0 2px,rgba(255,255,255,0) 2px 4px)}" +
        ".iso-polaroid img{width:100%;aspect-ratio:1/1;object-fit:cover;display:block;background:#cfc3de}" +
        ".iso-card{scrollbar-width:none}" +
        ".iso-card::-webkit-scrollbar{display:none}" +
        ".iso-cap{font-family:'Bradley Hand','Segoe Script','Comic Sans MS',cursive;font-size:13px;color:#4a3a2a;" +
        "text-align:center;margin-top:8px}" +
        ".iso-deck{position:relative;width:min(215px,62vw,24vh);aspect-ratio:215/262;margin:0 auto;}" +
        ".iso-deck .iso-polaroid{position:absolute;top:0;left:0;width:100%;height:auto;cursor:pointer;padding:10px 10px 30px;" +
        "transition:transform 420ms cubic-bezier(0.22,1,0.36,1),opacity 300ms ease;will-change:transform}" +
        ".iso-crt{position:relative;border-radius:12px;padding:18px 18px 16px;overflow:hidden;" +
        "background:radial-gradient(120% 100% at 50% 0%,#123 0%,#08111c 55%,#05080e 100%);" +
        "border:1px solid rgba(95,230,245,0.28);box-shadow:inset 0 0 60px rgba(95,230,245,0.14),0 18px 50px rgba(3,8,16,0.6)}" +
        ".iso-crt:after{content:'';position:absolute;inset:0;pointer-events:none;border-radius:12px;" +
        "background:repeating-linear-gradient(180deg,rgba(0,0,0,0.28) 0 1px,rgba(0,0,0,0) 1px 3px)}" +
        ".iso-crt:before{content:'';position:absolute;inset:0;pointer-events:none;border-radius:12px;" +
        "box-shadow:inset 0 0 90px rgba(0,0,0,0.75)}" +
        ".iso-px{font-family:'Press Start 2P',ui-monospace,monospace;line-height:1.7;-webkit-font-smoothing:none}" +
        ".iso-row{display:grid;grid-template-columns:22px 34px 1fr auto;align-items:center;gap:12px;padding:7px 8px;border-radius:4px}" +
        ".iso-thumb{width:34px;height:34px;image-rendering:pixelated;border:1px solid rgba(95,230,245,0.35);display:block}";
      const pxFont = document.createElement("link");
      pxFont.rel = "stylesheet";
      pxFont.href = "https://fonts.googleapis.com/css2?family=Press+Start+2P&display=swap";
      document.head.appendChild(pxFont);
      host.appendChild(uiStyle);

      const img = (seed, w, h) => "https://picsum.photos/seed/" + seed + "/" + w + "/" + h;
      const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");

      const coverGrid = (rows, cls) =>
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(' + (cls === "iso-cover" ? "88px" : "150px") + ',1fr));gap:14px;">' + rows.map(r =>
          '<div><img class="' + cls + '" src="' + r.src + '" alt="" /><div class="iso-tile" style="margin-top:8px">' +
          esc(r.title) + '</div></div>').join("") + '</div>';

      const makePdf = title => {
        const text = "BT /F1 22 Tf 60 720 Td (" + title.replace(/[()\\]/g, "") + ") Tj ET\n" +
          "BT /F1 12 Tf 60 680 Td (Placeholder trip document - lorem ipsum dolor sit amet.) Tj ET";
        const objs = [
          "1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n",
          "2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n",
          "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 5 0 R>>>>/Contents 4 0 R>>endobj\n",
          "4 0 obj<</Length " + text.length + ">>stream\n" + text + "\nendstream endobj\n",
          "5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\n"
        ];
        let pdf = "%PDF-1.4\n", offsets = [];
        objs.forEach(o => { offsets.push(pdf.length); pdf += o; });
        const xref = pdf.length;
        pdf += "xref\n0 6\n0000000000 65535 f \n" +
          offsets.map(o => String(o).padStart(10, "0") + " 00000 n \n").join("") +
          "trailer<</Size 6/Root 1 0 R>>\nstartxref\n" + xref + "\n%%EOF";
        return URL.createObjectURL(new Blob([pdf], { type: "application/pdf" }));
      };

      const bodies = {
        "Favourite Books": () => coverGrid([
          { title: "Heaven Official's Blessing", src: "uploads/Heaven-Officials-Blessing.jpg", width: 300, height: 450 },
          { title: "Global Examination", src: "uploads/Global-Examination.jpg", width: 300, height: 450 },
          { title: "Married Thrice to Salted Fish", src: "uploads/Married-Thrice-to-Salted-Fish.jpg", width: 300, height: 450 },
          { title: "Grandmaster of Demonic Cultivation", src: "uploads/Grandmaster-of-Demonic-Cultivation.jpg", width: 300, height: 450 },
          { title: "Thousand Autumns", src: "uploads/Thousand-Autumns.jpg", width: 300, height: 450 }
        ], "iso-cover"),

        "Favourite Shows": () => coverGrid([
          { title: "Mysterious Lotus Casebook", src: "uploads/Mysterious-Lotus-Casebook.webp", width: 480, height: 270 },
          { title: "Sword Art Online", src: "uploads/Sword-Art-Online.webp", width: 480, height: 270 },
          { title: "K Project", src: "uploads/K-Project.webp", width: 480, height: 270 },
          { title: "Black Butler", src: "uploads/Black-Butler.webp", width: 480, height: 270 }
        ], "iso-poster"),

        "Favourite Games": () => {
          const rows = [
            ["GTA: San Andreas", "982,400", "#ff6b6b"],
            ["Hitman", "871,150", "#5fe6f5"],
            ["Infinity Nikki", "744,020", "#ffd694"],
            ["Crime Scene Cleaner", "612,880", "#8fe58a"],
            ["Mobile Legends", "509,330", "#c98bff"]
          ];
          const sprite = c => {
            const bits = [[0,1,1,1,1,0],[1,0,1,1,0,1],[1,1,1,1,1,1],[1,1,0,0,1,1],[1,0,1,1,0,1],[0,1,0,0,1,0]];
            let px = "";
            bits.forEach((r, y) => r.forEach((v, x) => {
              if (v) px += '<rect x="' + x + '" y="' + y + '" width="1" height="1" fill="' + c + '"/>';
            }));
            return '<svg class="iso-thumb" viewBox="0 0 6 6">' + px + '</svg>';
          };
          return '<div class="iso-crt"><div class="iso-px" style="display:flex;justify-content:space-between;font-size:8.5px;' +
            'color:#5fe6f5;letter-spacing:0.05em;margin-bottom:14px;"><span>HIGH SCORES</span><span style="color:#ffd694;">1 CREDIT</span></div>' +
            rows.map(([g, sc, c], i) =>
              '<div class="iso-row" style="background:rgba(95,230,245,' + (i === 0 ? "0.10" : "0.03") + ');">' +
              '<span class="iso-px" style="font-size:9px;color:' + (i === 0 ? "#ffd694" : "#6f8ea8") + ';">' + (i + 1) + '</span>' +
              sprite(c) +
              '<span class="iso-px" style="font-size:8px;color:#dff6fb;">' + g + '</span>' +
              '<span class="iso-px" style="font-size:8px;color:' + c + ';">' + sc + '</span></div>').join("") +
            '<div class="iso-px" style="font-size:7.5px;color:#5fe6f5;text-align:center;margin-top:14px;opacity:0.75;">' +
            'INSERT COIN TO CONTINUE</div></div>';
        },

        "Favourite Songs": () => {
          // [title, duration, artist · album, cover url, spotify track id]
          const art = id => "https://i.scdn.co/image/ab67616d0000b273" + id;
          const tracks = [
            ["Teenage Dream", "3:47", "Katy Perry · Teenage Dream", art("f619042d5f6b2149a4f5e0ca"), "235LXPXfi0SmOaS9TaCh3c"],
            ["California Gurls", "3:54", "Katy Perry, Snoop Dogg · The Complete Confection", art("937af329667311f4b2831616"), "6tS3XVuOyu10897O3ae7bi"],
            ["マジLOVE1000% -RAINBOW STAR ver.-", "3:40", "ST☆RISH", art("30420d1058c9d3faecfa11ae"), "5IV5to6WYkkD3tIeCHlH27"],
            ["滄海一聲笑", "2:54", "Sam Hui · 電影《笑傲江湖》主題曲", art("f4809f9129353f41bbe349f9"), "1Q1wqjzUrLPcJFGAIJ9q04"],
            ["Born To Die", "4:45", "Lana Del Rey · Born To Die", art("ebc8cfac8b586bc475b04918"), "4Ouhoi2lAhrLJKFzUqEzwl"]
          ];
          return '<div data-spotify style="margin-bottom:14px;"><iframe src="https://open.spotify.com/embed/track/' + tracks[0][4] +
            '?utm_source=generator&theme=0" width="100%" height="152" frameborder="0" style="border-radius:12px;display:block;" ' +
            'allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy"></iframe></div>' +
            '<div data-tracks style="display:flex;flex-direction:column;gap:2px;">' + tracks.map(([t, d, al, cover, sid], i) =>
              '<div data-track="' + i + '" data-t="' + esc(t) + '" data-al="' + esc(al) + '" data-src="' + cover + '" data-sid="' + esc(sid || "") + '" ' +
              'style="display:flex;justify-content:space-between;gap:12px;padding:9px 12px;border-radius:8px;cursor:pointer;' +
              'transition:background 180ms ease,color 180ms ease;' +
              'background:rgba(255,255,255,' + (i === 0 ? "0.09" : "0.03") + ');color:#e2d6ee;font-size:13.5px;">' +
              '<span>' + (i + 1) + ". " + t + '</span><span style="color:#a992bd;font-family:ui-monospace,Menlo,monospace;">' + d + '</span></div>').join("") +
            '</div>';
        },

        "Photo Gallery": () => {
          const shots = [["Hakone", "uploads/Hakone.jpg", -5], ["Ginzan Onsen", "uploads/Ginzan-Onsen.jpg", 3.5],
            ["Disney Cruise", "uploads/Disney-Cruise.jpg", -2], ["Shirakawago", "uploads/Shirakawago.jpg", 4.5],
            ["Zhang Jia Jie", "uploads/ZZJ.jpg", -3.5], ["Tianmen Mountain", "uploads/Tianmen-Mountain.jpg", 2.5],
            ["72 Qilou", "uploads/72-Qilou.jpg", -4], ["Furong Town", "uploads/Furong-Town.jpg", 3],
            ["Kawagoe Fukuroya", "uploads/Kawagoe-Fukuroya.jpg", -2.5]];
          return '<div data-deck class="iso-deck">' + shots.map(([cap, seed, rot]) =>
            '<div class="iso-polaroid" data-rot="' + rot + '"><img src="' + seed + '" alt="" />' +
            '<div class="iso-cap">' + cap + '</div></div>').join("") + '</div>' +
            '<div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:6px 14px;margin:22px 0 10px;">' +
            '<span style="font-family:ui-monospace,Menlo,monospace;font-size:11.5px;letter-spacing:0.14em;color:#ffd694;" data-count>1 / 5</span>' +
            '<span style="font-size:11.5px;color:#a992bd;">click the photo to flick it back \u2192</span></div>';
        },

        "Trip Planning Excel": () => '<div style="display:flex;flex-direction:column;gap:10px;">' +
          [["China 2026 \u2014 Heng Dian, Suzhou, Shanghai", "uploads/China-2026.pdf"], ["China 2025 \u2014 Hangzhou, Zhang Jia Jie", "uploads/China-2025.pdf"],
           ["Japan 2025 \u2014 Gifu, Nagoya, Yokohama, Tokyo", "uploads/Japan-2025.pdf"], ["Japan 2024 \u2014 Yamagata, Kamakura, Hakone, Niseko", "uploads/Japan-2024.pdf"],
           ["Japan 2022 \u2014 Osaka, Kyoto, Tokyo", "uploads/Japan-2022.pdf"]]
            .map(([t, file]) => '<button class="iso-btn" data-pdf="' + esc(t) + '" data-file="' + file + '"><span>' + esc(t) +
              '</span><span style="font-family:ui-monospace,Menlo,monospace;font-size:11px;color:#ffd694;">Open \u2197</span></button>').join("") +
          '</div><p style="margin:16px 0 0;font-size:12.5px;color:#a992bd;">Need some ideas? \u2014 Each opens a preview in a new tab.</p>'
      };

      const ui = document.createElement("div");
      ui.style.cssText = "position:absolute;inset:0;pointer-events:none;font-family:Karla,Helvetica,sans-serif;";
      host.appendChild(ui);

      const banner = document.createElement("div");
      banner.textContent = "\u2728 Click objects around the room to explore";
      banner.style.cssText = "position:absolute;top:18px;left:50%;transform:translateX(-50%);padding:9px 20px;border-radius:999px;" +
        "background:rgba(36,23,51,0.55);border:1px solid rgba(255,255,255,0.16);backdrop-filter:blur(10px);" +
        "color:#f2ecf7;font-size:12.5px;letter-spacing:0.06em;white-space:nowrap;";
      ui.appendChild(banner);

      const tip = document.createElement("div");
      tip.style.cssText = "position:absolute;padding:7px 13px;border-radius:999px;background:rgba(20,11,34,0.82);" +
        "border:1px solid rgba(255,214,148,0.45);color:#ffd694;font-size:12px;letter-spacing:0.04em;" +
        "max-width:min(240px,86%);text-align:center;text-wrap:pretty;pointer-events:none;" +
        "opacity:0;transition:opacity 140ms ease;transform:translate(-50%,-150%);";
      ui.appendChild(tip);

      const modal = document.createElement("div");
      modal.style.cssText = "position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:clamp(12px,4vw,28px);" +
        "background:rgba(14,7,24,0.5);backdrop-filter:blur(9px);opacity:0;pointer-events:none;transition:opacity 260ms ease;";
      modal.innerHTML =
        '<div data-card class="iso-card" style="position:relative;max-width:440px;width:100%;padding:clamp(20px,4vw,30px) clamp(18px,4vw,32px) clamp(20px,4vw,32px);border-radius:16px;' +
        'background:rgba(38,25,54,0.82);border:1px solid rgba(255,255,255,0.14);box-shadow:0 30px 80px rgba(8,3,16,0.6);' +
        'max-height:calc(100% - 24px);overflow-y:auto;overscroll-behavior:contain;transform:translateY(14px) scale(0.98);transition:transform 260ms cubic-bezier(0.22,1,0.36,1);">' +
        '<button data-x style="position:absolute;top:14px;right:14px;width:32px;height:32px;border-radius:50%;cursor:pointer;' +
        'background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.2);color:#f2ecf7;font-size:15px;line-height:1;">\u00d7</button>' +
        '<div data-kicker style="font-family:ui-monospace,Menlo,monospace;font-size:10.5px;letter-spacing:0.18em;text-transform:uppercase;color:#ffd694;margin-bottom:10px;">≧◡≦</div>' +
        '<h4 data-title style="font-family:Montserrat,Helvetica,sans-serif;font-size:23px;font-weight:700;margin:0 0 18px;color:#f6f1fa;"></h4>' +
        '<div data-body></div></div>';
      ui.appendChild(modal);
      const card = modal.querySelector("[data-card]");

      const wireDeck = () => {
        const deck = modal.querySelector("[data-deck]");
        if (!deck) return;
        const cards = Array.from(deck.children);
        const counter = modal.querySelector("[data-count]");
        let top = 0, busy = false;
        const restack = (animate, skip) => {
          cards.forEach((c, idx) => {
            const off = (idx - top + cards.length) % cards.length;
            c.style.transition = (animate && idx !== skip) ? "" : "none";
            c.style.zIndex = String(cards.length - off);
            c.style.opacity = off > 3 ? "0" : "1";
            c.style.transform = "translate(" + (off * 5) + "px," + (off * -6) + "px) rotate(" +
              (Number(c.dataset.rot) + off * 1.6) + "deg) scale(" + (1 - off * 0.035) + ")";
            if (!animate || idx === skip) requestAnimationFrame(() => { c.style.transition = ""; });
          });
          if (counter) counter.textContent = (top + 1) + " / " + cards.length;
        };
        restack(false);
        deck.addEventListener("click", () => {
          if (busy) return;
          busy = true;
          const c = cards[top];
          c.style.zIndex = "99";
          c.style.transform = "translate(300px,-40px) rotate(24deg) scale(0.94)";
          c.style.opacity = "0";
          const flicked = top;
          setTimeout(() => { top = (top + 1) % cards.length; restack(true, flicked); busy = false; }, 380);
        });
      };

      let modalOpen = false, hovered = null, lastMoved = 0;
      const openSpot = s => {
        modal.querySelector("[data-title]").textContent = s.title;
        const build = bodies[s.title];
        modal.querySelector("[data-body]").innerHTML = build ? build() : "";
        card.style.maxWidth = s.title === "Favourite Books" ? "640px"
          : s.title === "Photo Gallery" ? "360px"
          : s.title === "Favourite Shows" ? "560px"
          : s.title === "Favourite Songs" ? "620px" : "470px";
        wireDeck();
        modalOpen = true;
        modal.style.opacity = "1";
        modal.style.pointerEvents = "auto";
        card.style.transform = "translateY(0) scale(1)";
        tip.style.opacity = "0";
        tgt.theta = THREE.MathUtils.clamp(s.view.theta, T_MIN, T_MAX);
        tgt.phi = THREE.MathUtils.clamp(s.view.phi, 0.12, Math.PI * 0.46);
        tgt.dist = s.view.dist;
        tgt.target.copy(s.view.target);
      };
      const closeModal = () => {
        modalOpen = false;
        modal.style.opacity = "0";
        modal.style.pointerEvents = "none";
        card.style.transform = "translateY(14px) scale(0.98)";
        tgt.theta = HOME.theta; tgt.phi = HOME.phi; tgt.dist = HOME.dist;
        tgt.target.copy(HOME.target);
      };
      modal.addEventListener("click", e => {
        const pdfBtn = e.target.closest && e.target.closest("[data-pdf]");
        if (pdfBtn) {
          window.open(pdfBtn.getAttribute("data-file") || makePdf(pdfBtn.getAttribute("data-pdf")), "_blank");
          return;
        }
        const row = e.target.closest && e.target.closest("[data-track]");
        if (row) {
          const sid = row.getAttribute("data-sid");
          const sp = modal.querySelector("[data-spotify]");
          if (sp && sid) {
            sp.innerHTML = '<iframe src="https://open.spotify.com/embed/track/' + sid +
              '?utm_source=generator&theme=0" width="100%" height="152" frameborder="0" ' +
              'style="border-radius:12px;display:block;" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy"></iframe>';
          }
          modal.querySelectorAll("[data-track]").forEach(r => {
            const on = r === row;
            r.style.background = "rgba(255,255,255," + (on ? "0.09" : "0.03") + ")";
            r.style.color = on ? "#ffe6bb" : "#e2d6ee";
          });
          return;
        }
        if (e.target === modal || e.target.hasAttribute("data-x")) closeModal();
      });
      this._onKey = e => { if (e.key === "Escape" && modalOpen) closeModal(); };
      window.addEventListener("keydown", this._onKey);

      const ray = new THREE.Raycaster();
      const ndc = new THREE.Vector2();
      let ptr = null;
      const findSpot = obj => {
        let o = obj;
        while (o) { if (o.userData && o.userData.spot) return o; o = o.parent; }
        return null;
      };
      const setPtr = e => {
        const b = el.getBoundingClientRect();
        ptr = { x: e.clientX - b.left, y: e.clientY - b.top, touch: e.pointerType !== "mouse" };
        ndc.set((ptr.x / b.width) * 2 - 1, -(ptr.y / b.height) * 2 + 1);
      };
      el.addEventListener("pointermove", setPtr);
      el.addEventListener("pointerdown", setPtr);
      el.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") ptr = null; });
      const pickAt = e => {
        const b = el.getBoundingClientRect();
        const n = new THREE.Vector2(
          ((e.clientX - b.left) / b.width) * 2 - 1,
          -((e.clientY - b.top) / b.height) * 2 + 1
        );
        ray.setFromCamera(n, camera);
        // touch: widen the effective hit area so small props are tappable
        const near = e.pointerType && e.pointerType !== "mouse" ? 22 : 0;
        let hit = ray.intersectObjects(roots, true)[0];
        if (!hit && near) {
          const steps = [[near, 0], [-near, 0], [0, near], [0, -near],
            [near * 0.7, near * 0.7], [-near * 0.7, near * 0.7], [near * 0.7, -near * 0.7], [-near * 0.7, -near * 0.7]];
          for (const [ox, oy] of steps) {
            const n2 = new THREE.Vector2(
              ((e.clientX - b.left + ox) / b.width) * 2 - 1,
              -((e.clientY - b.top + oy) / b.height) * 2 + 1
            );
            ray.setFromCamera(n2, camera);
            hit = ray.intersectObjects(roots, true)[0];
            if (hit) break;
          }
        }
        return hit ? findSpot(hit.object) : null;
      };
      el.addEventListener("click", e => {
        if (modalOpen || lastMoved > 6) return;
        const g = pickAt(e) || hovered;
        if (g) {
          if (e.pointerType && e.pointerType !== "mouse") { ptr = null; tip.style.opacity = "0"; }
          openSpot(g.userData.spot);
        }
      });
      const pickHover = () => {
        if (modalOpen || !ptr || (drag && drag.moved > 6)) hovered = null;
        else {
          ray.setFromCamera(ndc, camera);
          const hits = ray.intersectObjects(roots, true);
          hovered = hits.length ? findSpot(hits[0].object) : null;
        }
        if (hovered && ptr) {
          tip.textContent = (ptr.touch ? "Tap to view \u201c" : "Click to view \u201c") + hovered.userData.spot.label + "\u201d";
          tip.style.opacity = "1";
          const tw = tip.offsetWidth, th = tip.offsetHeight, W = el.clientWidth, H = el.clientHeight;
          const half = tw / 2 + 8;
          tip.style.left = Math.min(Math.max(ptr.x, half), Math.max(half, W - half)) + "px";
          tip.style.top = (ptr.y - th * 0.5 < 8 ? ptr.y + th * 1.9 : ptr.y) + "px";
          if (!drag) el.style.cursor = "pointer";
        } else {
          tip.style.opacity = "0";
          if (!drag) el.style.cursor = "grab";
        }
        const active = hovered ? hovered.userData.spot : null;
        spots.forEach(s => {
          const want = s === active ? 1.05 : 1;
          s.groups.forEach(g => {
            const b = g.userData.baseScale;
            const cur = g.scale.x / b;
            g.scale.setScalar(b * (cur + (want - cur) * 0.18));
          });
        });
      };

      const auto = () => this.hasAttribute("autorotate") && !drag && !modalOpen;
      const clock = new THREE.Clock();
      let sweep = 0, sweepDir = 1;
      const tick = () => {
        if (!this._alive) return;
        requestAnimationFrame(tick);
        const dt = clock.getDelta(), t = clock.elapsedTime;
        if (auto()) {
          sweep += dt * 0.09 * sweepDir;
          if (sweep > 1) { sweep = 1; sweepDir = -1; }
          if (sweep < -1) { sweep = -1; sweepDir = 1; }
          tgt.theta = THREE.MathUtils.clamp(T_HOME + Math.sin(sweep * Math.PI * 0.5) * 0.5, T_MIN, T_MAX);
        }
        st.theta += (tgt.theta - st.theta) * 0.12;
        st.phi += (tgt.phi - st.phi) * 0.12;
        st.dist += (tgt.dist - st.dist) * 0.12;
        st.target.lerp(tgt.target, 0.12);
        const sp = Math.sin(st.phi);
        camera.position.set(
          st.target.x + st.dist * sp * Math.sin(st.theta),
          st.target.y + st.dist * Math.cos(st.phi),
          st.target.z + st.dist * sp * Math.cos(st.theta)
        );
        camera.lookAt(st.target);
        pickHover();
        this._record.rotation.y += dt * 3.2;
        arcadeLight.intensity = 5.2 + Math.sin(t * 2.1) * 0.7;
        arcadeSpot.intensity = 13.5 + Math.sin(t * 2.1) * 1.6;
        tvSpot.intensity = 15.4 + Math.sin(t * 1.3 + 1) * 1.8;
        floorLampLight.intensity = 2.0 + Math.sin(t * 0.55 + 0.4) * 0.12;
        fairyLight.intensity = 2.1 + Math.sin(t * 0.9) * 0.2;
        fairyBulbs.forEach((b, i) => {
          b.material.emissiveIntensity = 1.35 + Math.sin(t * 1.6 + i * 0.6) * 0.35;
        });
        tvLight.intensity = 4.7 + Math.sin(t * 1.3 + 1) * 0.6;
        lampLight.intensity = 6.8 + Math.sin(t * 0.7) * 0.25;
        halos.forEach((h, i) => { h.material.opacity = 0.62 + Math.sin(t * (1.1 + i * 0.17)) * 0.1; });
        renderer.render(scene, camera);
      };
      tick();
    }
  }

  if (!customElements.get("iso-room")) customElements.define("iso-room", IsoRoom);
})();
