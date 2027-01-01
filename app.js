(() => {
  'use strict';

  const AVATAR_COLORS = [
    '#e0b86b', '#4cd495', '#5aa9e6', '#e67e73',
    '#b388eb', '#f2a65a', '#4ecdc4', '#ffffff'
  ];

  const BROKER_URLS = [
    'wss://broker.emqx.io:8084/mqtt',
    'wss://broker.hivemq.com:8884/mqtt'
  ];

  const SFX_BASE = 'https://cdn.jsdelivr.net/npm/jinglescript@1.9.0/samples/sfx/';

  const clientId = 'u_' + Math.random().toString(36).slice(2, 10);
  // Spawn facing the ocean doorway & table
  const spawnAngle = 0.65 + (Math.random() - 0.5) * 1.4;
  const spawnRadius = 5.1;

  const state = {
    roomId: '',
    playerName: localStorage.getItem('trpg3d_name') || `旅人${Math.floor(10 + Math.random() * 89)}`,
    playerColor: localStorage.getItem('trpg3d_color') || AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
    theme: localStorage.getItem('trpg3d_theme') || 'timber',
    handMode: localStorage.getItem('trpg3d_hand') || 'split', // 'split' | 'right' | 'left'
    viewMode: 'third',
    soundEnabled: localStorage.getItem('trpg3d_sound') !== 'false',
    qty: 1,
    mode: null,
    secret: false,
    // Avatar physics
    pos: { x: Math.sin(spawnAngle) * spawnRadius, y: 0, z: Math.cos(spawnAngle) * spawnRadius },
    vy: 0,
    onGround: true,
    crouching: false,
    yaw: spawnAngle, // look toward -Z (table + ocean)
    pitch: -0.22,
    camDist: 5.5,
    walkPhase: 0,
    isMoving: false,
    // Network
    peers: new Map(),
    mqttClient: null,
    brokerIndex: 0,
    bc: null
  };

  const el = {
    canvas: document.getElementById('world-canvas'),
    connStatus: document.getElementById('connection-status'),
    onlineCount: document.getElementById('online-count'),
    btnToggleHand: document.getElementById('btn-toggle-hand'),
    handModeLabel: document.getElementById('hand-mode-label'),
    btnToggleView: document.getElementById('btn-toggle-view'),
    viewModeLabel: document.getElementById('view-mode-label'),
    btnToggleLog: document.getElementById('btn-toggle-log'),
    btnTopDrawer: document.getElementById('btn-top-drawer'),
    topArrow: document.getElementById('top-arrow'),
    topDrawer: document.getElementById('top-drawer'),
    playerNameInput: document.getElementById('player-name-input'),
    btnCycleColor: document.getElementById('btn-cycle-color'),
    btnToggleTheme: document.getElementById('btn-toggle-theme'),
    themeLabel: document.getElementById('theme-label'),
    roomDisplay: document.getElementById('room-code-display'),
    btnSwitchRoom: document.getElementById('btn-switch-room'),
    btnCopyInvite: document.getElementById('btn-copy-invite'),
    btnSoundToggle: document.getElementById('btn-sound-toggle'),
    soundLabel: document.getElementById('sound-label'),
    resultBanner: document.getElementById('result-banner'),
    resultWho: document.getElementById('result-who'),
    resultFormula: document.getElementById('result-formula'),
    resultDetail: document.getElementById('result-detail'),
    critBadge: document.getElementById('crit-badge'),
    resultTotal: document.getElementById('result-total'),
    logDrawer: document.getElementById('log-drawer'),
    rosterChips: document.getElementById('roster-chips'),
    rollLogList: document.getElementById('roll-log-list'),
    btnClearLog: document.getElementById('btn-clear-log'),
    joystickBase: document.getElementById('joystick-base'),
    joystickKnob: document.getElementById('joystick-knob'),
    btnJump: document.getElementById('btn-jump'),
    btnCrouch: document.getElementById('btn-crouch'),
    dicePopup: document.getElementById('dice-popup'),
    btnCollapseDice: document.getElementById('btn-collapse-dice'),
    btnExpandDice: document.getElementById('btn-expand-dice'),
    diceGrid: document.getElementById('dice-grid'),
    modeAdv: document.getElementById('mode-adv'),
    modeDis: document.getElementById('mode-dis'),
    modeSecret: document.getElementById('mode-secret'),
    formulaInput: document.getElementById('formula-input'),
    btnRollFormula: document.getElementById('btn-roll-formula'),
    roomModal: document.getElementById('room-modal'),
    roomCodeInput: document.getElementById('room-code-input'),
    btnRandomRoom: document.getElementById('btn-random-room'),
    btnCancelRoom: document.getElementById('btn-cancel-room'),
    btnConfirmRoom: document.getElementById('btn-confirm-room'),
    toast: document.getElementById('toast')
  };

  // --- SVG Icons ---
  function getDockSvg(sides) {
    const s = Number(sides);
    if (s === 4) return `<svg viewBox="0 0 36 36" fill="none"><polygon points="18,4 32,30 4,30" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/></svg>`;
    if (s === 6) return `<svg viewBox="0 0 36 36" fill="none"><rect x="6" y="6" width="24" height="24" rx="5" stroke="currentColor" stroke-width="2.2"/></svg>`;
    if (s === 8) return `<svg viewBox="0 0 36 36" fill="none"><polygon points="18,4 32,18 18,32 4,18" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><line x1="4" y1="18" x2="32" y2="18" stroke="currentColor" stroke-width="1.4"/></svg>`;
    if (s === 10 || s === 100) return `<svg viewBox="0 0 36 36" fill="none"><polygon points="18,3 31,16 18,33 5,16" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><polyline points="5,16 18,22 31,16" stroke="currentColor" stroke-width="1.4"/></svg>`;
    if (s === 12) return `<svg viewBox="0 0 36 36" fill="none"><polygon points="18,4 31,14 26,30 10,30 5,14" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/></svg>`;
    return `<svg viewBox="0 0 36 36" fill="none"><polygon points="18,3 31,10.5 31,25.5 18,33 5,25.5 5,10.5" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><polygon points="18,10 26,23 10,23" stroke="currentColor" stroke-width="1.3"/></svg>`;
  }
  document.querySelectorAll('[data-die-svg]').forEach((n) => { n.innerHTML = getDockSvg(n.getAttribute('data-die-svg')); });

  // --- Audio Manager (CC0 WAV Samples + Web Audio Fallback) ---
  const SFX = (() => {
    let ctx = null;
    let noiseBuf = null;
    const sampleBuffers = new Map();
    const files = {
      shake: 'dice-shake.wav',
      throw1: 'dice-throw-1.wav',
      throw2: 'dice-throw-2.wav',
      die: 'die-throw.wav',
      bell: 'bell-ding.wav',
      stepWood1: 'footstep-wood-1.wav',
      stepWood2: 'footstep-wood-2.wav',
      stepSand: 'footstep-snow.wav',
      jump: 'cloth-1.wav'
    };

    function getCtx() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!ctx) ctx = new AC();
      if (!noiseBuf && ctx) {
        const len = Math.floor(ctx.sampleRate * 0.08);
        noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.25));
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }

    async function preloadSamples() {
      const c = getCtx();
      if (!c) return;
      Object.entries(files).forEach(async ([key, filename]) => {
        try {
          const res = await fetch(SFX_BASE + filename, { mode: 'cors' });
          if (!res.ok) return;
          const arr = await res.arrayBuffer();
          const decoded = await c.decodeAudioData(arr);
          sampleBuffers.set(key, decoded);
        } catch (_) {}
      });
    }

    function unlock() {
      const c = getCtx();
      if (!c) return;
      try {
        const b = c.createBuffer(1, 1, 22050);
        const s = c.createBufferSource();
        s.buffer = b;
        s.connect(c.destination);
        s.start(0);
      } catch (_) {}
      if (sampleBuffers.size === 0) preloadSamples();
    }
    window.addEventListener('pointerdown', unlock, { capture: true, passive: true, once: true });

    function playBuffer(key, volume = 0.65, rate = 1.0) {
      const c = getCtx();
      const buf = sampleBuffers.get(key);
      if (!c || !buf) return false;
      const src = c.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = rate;
      const gain = c.createGain();
      gain.gain.value = volume;
      src.connect(gain);
      gain.connect(c.destination);
      src.start();
      return true;
    }

    function synthClack(intensity = 0.8) {
      const c = getCtx();
      if (!c) return;
      const now = c.currentTime + 0.004;
      if (noiseBuf) {
        const ns = c.createBufferSource();
        ns.buffer = noiseBuf;
        const f = c.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.setValueAtTime(2100, now);
        const g = c.createGain();
        g.gain.setValueAtTime(0.4 * intensity, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
        ns.connect(f); f.connect(g); g.connect(c.destination);
        ns.start(now); ns.stop(now + 0.035);
      }
      const osc = c.createOscillator();
      const og = c.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.045);
      og.gain.setValueAtTime(0.25 * intensity, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.connect(og); og.connect(c.destination);
      osc.start(now); osc.stop(now + 0.052);
    }

    function play(type, count = 1) {
      if (!state.soundEnabled) return;
      const c = getCtx();
      if (!c) return;
      if (type === 'roll') {
        const key = count >= 2 ? 'shake' : (Math.random() > 0.5 ? 'throw1' : 'throw2');
        if (!playBuffer(key, 0.72, 0.96 + Math.random() * 0.08)) synthClack(0.9);
      } else if (type === 'bounce') {
        if (!playBuffer('die', 0.45, 0.9 + Math.random() * 0.2)) synthClack(0.6);
      } else if (type === 'settle') {
        if (!playBuffer('die', 0.24, 0.85)) synthClack(0.32);
      } else if (type === 'crit-success') {
        if (!playBuffer('bell', 0.6, 1.0)) synthClack(0.7);
      } else if (type === 'crit-fail') {
        synthClack(0.5);
      } else if (type === 'step') {
        const onBeach = state.pos.z < -18.0;
        const key = onBeach ? 'stepSand' : (Math.random() > 0.5 ? 'stepWood1' : 'stepWood2');
        playBuffer(key, 0.2, 0.94 + Math.random() * 0.14);
      } else if (type === 'jump') {
        playBuffer('jump', 0.3, 1.15);
      }
    }

    return { play };
  })();

  // --- 3D Seaside Architectural Villa, Ocean, Refined Furniture & Stylized Avatars ---
  const TABLE_RADIUS = 3.05;
  const TABLE_TOP_Y = 0.96;
  const HOUSE_HALF = 11.2;
  const DOOR_HALF_W = 2.9;

  const World3D = (() => {
    const renderer = new THREE.WebGLRenderer({ canvas: el.canvas, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x88c8ea);
    scene.fog = new THREE.Fog(0xb5dff4, 34, 130);

    const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 180);

    // --- Coastal Sky Dome with Golden Horizon Gradient ---
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 4; skyCanvas.height = 256;
    const sctx = skyCanvas.getContext('2d');
    const skyGrad = sctx.createLinearGradient(0, 0, 0, 256);
    skyGrad.addColorStop(0.0, '#2d7dc4');
    skyGrad.addColorStop(0.38, '#7cc4ea');
    skyGrad.addColorStop(0.52, '#ffe9c6');
    skyGrad.addColorStop(0.65, '#ffcf96');
    skyGrad.addColorStop(1.0, '#2c6b8e');
    sctx.fillStyle = skyGrad;
    sctx.fillRect(0, 0, 4, 256);
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(140, 24, 16),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
    );
    scene.add(skyDome);

    // --- Warm Golden Coastal Sunlight ---
    const hemiLight = new THREE.HemisphereLight(0xfff7e2, 0x8ea6a8, 0.92);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xffe9bf, 1.75);
    sunLight.position.set(18, 22, -26);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 90;
    sunLight.shadow.camera.left = -24;
    sunLight.shadow.camera.right = 24;
    sunLight.shadow.camera.top = 24;
    sunLight.shadow.camera.bottom = -24;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);

    const interiorFill = new THREE.PointLight(0xffdfb0, 0.6, 22, 1.4);
    interiorFill.position.set(0, 4.9, 0);
    scene.add(interiorFill);

    // Sun Disc + Soft Glow Halo over the Ocean Horizon
    const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(3.8, 20, 20), new THREE.MeshBasicMaterial({ color: 0xfff5c4, fog: false }));
    sunDisc.position.set(34, 28, -96);
    const sunHalo = new THREE.Mesh(
      new THREE.SphereGeometry(6.5, 20, 20),
      new THREE.MeshBasicMaterial({ color: 0xffd796, transparent: true, opacity: 0.25, fog: false })
    );
    sunHalo.position.copy(sunDisc.position);
    scene.add(sunDisc, sunHalo);

    // Drifting Layered Clouds
    const clouds = [];
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, fog: false });
    for (let i = 0; i < 10; i++) {
      const cg = new THREE.Group();
      for (let b = 0; b < 3; b++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(2.6 + b * 0.5, 10, 10), cloudMat);
        puff.position.set((b - 1) * 2.7, (b % 2) * 0.55, 0);
        puff.scale.set(1.6, 0.6, 1.0);
        cg.add(puff);
      }
      cg.position.set(-55 + i * 13, 22 + (i % 3) * 3.5, -55 - (i % 4) * 10);
      scene.add(cg);
      clouds.push(cg);
    }

    // --- Animated Ocean, Foam Shoreline, Golden Beach & Distant Islands ---
    const sandMat = new THREE.MeshStandardMaterial({ color: 0xe6cfa2, roughness: 0.96 });
    const sandBeach = new THREE.Mesh(new THREE.PlaneGeometry(180, 90), sandMat);
    sandBeach.rotation.x = -Math.PI / 2;
    sandBeach.position.set(0, -0.04, 14);
    sandBeach.receiveShadow = true;
    scene.add(sandBeach);

    // Gently Sloping Beach Shore toward the water (z = -18 to -32)
    const shoreSlope = new THREE.Mesh(new THREE.PlaneGeometry(180, 18), sandMat);
    shoreSlope.rotation.x = -Math.PI / 2 + 0.055;
    shoreSlope.position.set(0, -0.45, -26.5);
    shoreSlope.receiveShadow = true;
    scene.add(shoreSlope);

    // Animated Turquoise Ocean Mesh
    const oceanGeo = new THREE.PlaneGeometry(240, 130, 56, 30);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanBaseY = new Float32Array(oceanGeo.attributes.position.count);
    for (let i = 0; i < oceanBaseY.length; i++) oceanBaseY[i] = oceanGeo.attributes.position.getY(i);
    const oceanMat = new THREE.MeshStandardMaterial({
      color: 0x1e8eb0,
      roughness: 0.16,
      metalness: 0.25,
      transparent: true,
      opacity: 0.92
    });
    const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    oceanMesh.position.set(0, -0.34, -89);
    oceanMesh.receiveShadow = true;
    scene.add(oceanMesh);

    // Foamy Shoreline Strip
    const foamMat = new THREE.MeshBasicMaterial({ color: 0xf4fcff, transparent: true, opacity: 0.65 });
    const foamStrip = new THREE.Mesh(new THREE.PlaneGeometry(180, 1.3), foamMat);
    foamStrip.rotation.x = -Math.PI / 2;
    foamStrip.position.set(0, -0.26, -24.8);
    scene.add(foamStrip);

    // Distant Coastal Islands / Sea Stacks
    const islandMat = new THREE.MeshStandardMaterial({ color: 0x5c7c66, roughness: 0.95 });
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x867e75, roughness: 0.92 });
    [[-46, -85, 16, 11], [38, -94, 22, 14], [72, -72, 14, 9]].forEach(([ix, iz, ir, ih]) => {
      const isl = new THREE.Mesh(new THREE.ConeGeometry(ir, ih, 10), islandMat);
      isl.position.set(ix, ih * 0.35 - 0.5, iz);
      scene.add(isl);
    });
    // Coastal Boulders along beach sides
    [[-16, -21, 1.8], [-19, -23, 2.5], [16, -20, 2.1], [21, -24, 2.7]].forEach(([rx, rz, rs]) => {
      const b = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 0), rockMat);
      b.position.set(rx, rs * 0.35 - 0.2, rz);
      b.scale.set(1.3, 0.75, 1.1);
      b.castShadow = true; b.receiveShadow = true;
      scene.add(b);
    });

    // Two Gliding Sailboats on the Sea
    const sailboats = [];
    function addSailboat(bx, bz, speed) {
      const sb = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.45, 2.8), new THREE.MeshStandardMaterial({ color: 0xf7f2eb, roughness: 0.6 }));
      hull.position.y = 0.15;
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.8, 6), new THREE.MeshStandardMaterial({ color: 0x5c3c22 }));
      mast.position.y = 1.6;
      const sail = new THREE.Mesh(new THREE.ConeGeometry(1.15, 2.3, 3), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }));
      sail.position.set(0, 1.7, 0.15);
      sail.scale.set(0.15, 1, 1.1);
      sb.add(hull, mast, sail);
      sb.position.set(bx, -0.22, bz);
      sb.rotation.y = Math.PI / 2;
      scene.add(sb);
      sailboats.push({ mesh: sb, speed, baseZ: bz });
    }
    addSailboat(-28, -56, 1.1);
    addSailboat(22, -72, -0.8);

    // Coastal Palm Trees swaying in the breeze!
    const palms = [];
    const palmTrunkMat = new THREE.MeshStandardMaterial({ color: 0x8a6443, roughness: 0.9 });
    const palmLeafMat = new THREE.MeshStandardMaterial({ color: 0x4b9345, roughness: 0.78 });
    function addPalmTree(px, pz, scale = 1, lean = 0.12) {
      const pg = new THREE.Group();
      pg.position.set(px, -0.04, pz);
      const trunkGroup = new THREE.Group();
      for (let i = 0; i < 6; i++) {
        const seg = new THREE.Mesh(new THREE.CylinderGeometry((0.26 - i * 0.025) * scale, (0.3 - i * 0.025) * scale, 0.95 * scale, 7), palmTrunkMat);
        seg.position.set(Math.sin(i * 0.25) * lean * i * 0.45, (i + 0.5) * 0.85 * scale, 0);
        seg.rotation.z = -lean * 0.6;
        seg.castShadow = true;
        trunkGroup.add(seg);
      }
      const crown = new THREE.Group();
      crown.position.set(Math.sin(5 * 0.25) * lean * 2.2, 5.1 * scale, 0);
      for (let f = 0; f < 6; f++) {
        const frond = new THREE.Mesh(new THREE.ConeGeometry(0.45 * scale, 2.5 * scale, 4), palmLeafMat);
        frond.rotation.z = Math.PI / 2.3;
        frond.rotation.y = (f * Math.PI * 2) / 6;
        frond.position.set(Math.cos((f * Math.PI * 2) / 6) * 1.1 * scale, -0.15, Math.sin((f * Math.PI * 2) / 6) * 1.1 * scale);
        frond.castShadow = true;
        crown.add(frond);
      }
      pg.add(trunkGroup, crown);
      scene.add(pg);
      palms.push({ crown, phase: Math.random() * 6 });
    }
    [
      [-14, -17, 1.1, 0.16], [14, -16.5, 1.2, -0.14], [-18, -8, 1.0, 0.12],
      [17, -7, 1.15, -0.15], [-16, 10, 1.05, 0.1], [16, 12, 1.15, -0.12]
    ].forEach(([x, z, s, l]) => addPalmTree(x, z, s, l));

    // --- Seaside Wooden Infinity Terrace & Beach Loungers ---
    const deckMat = new THREE.MeshStandardMaterial({ color: 0xb98d61, roughness: 0.78 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(17.2, 0.2, 7.2), deckMat);
    deck.position.set(0, 0.04, -14.8);
    deck.receiveShadow = true; deck.castShadow = true;
    scene.add(deck);

    // Wide wooden steps down onto the golden sand
    const step1 = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.1, 0.9), deckMat);
    step1.position.set(0, -0.01, -18.7);
    step1.receiveShadow = true;
    scene.add(step1);

    // Sleek Glass Balustrade overlooking the sea (leaves center 5.6m stair exit open!)
    const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x2b2520, roughness: 0.45, metalness: 0.45 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xdff5ff, transparent: true, opacity: 0.2, roughness: 0.06, metalness: 0.1 });
    [[-5.6, -18.3, 5.8], [5.6, -18.3, 5.8]].forEach(([rx, rz, rw]) => {
      const glassRail = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.78, 0.06), glassMat);
      glassRail.position.set(rx, 0.54, rz);
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.06, 0.1), bronzeMat);
      topRail.position.set(rx, 0.95, rz);
      scene.add(glassRail, topRail);
    });
    [[-8.55, -14.8, 7.2], [8.55, -14.8, 7.2]].forEach(([rx, rz, rd]) => {
      const glassRail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.78, rd), glassMat);
      glassRail.position.set(rx, 0.54, rz);
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, rd), bronzeMat);
      topRail.position.set(rx, 0.95, rz);
      scene.add(glassRail, topRail);
    });

    // Two Outdoor Beach Loungers + Coastal Parasol Umbrella on the deck
    const whiteCushionMat = new THREE.MeshStandardMaterial({ color: 0xf9f6f0, roughness: 0.85 });
    const tealAccentMat = new THREE.MeshStandardMaterial({ color: 0x2f8f9d, roughness: 0.75 });
    function addLounger(lx, lz) {
      const lg = new THREE.Group();
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.18, 2.0), deckMat);
      frame.position.y = 0.24; frame.castShadow = true;
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.1, 1.35), whiteCushionMat);
      pad.position.set(0, 0.36, -0.25); pad.castShadow = true;
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.1, 0.65), whiteCushionMat);
      back.position.set(0, 0.54, 0.65); back.rotation.x = -0.55; back.castShadow = true;
      const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 0.26), tealAccentMat);
      pillow.position.set(0, 0.66, 0.76); pillow.rotation.x = -0.55;
      lg.add(frame, pad, back, pillow);
      lg.position.set(lx, 0.14, lz);
      scene.add(lg);
    }
    addLounger(-5.6, -15.2);
    addLounger(-4.1, -15.2);

    // Coastal Parasol Umbrella
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.6, 8), bronzeMat);
    pole.position.set(-4.85, 1.44, -14.5); pole.castShadow = true;
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.75, 0.55, 8), whiteCushionMat);
    canopy.position.set(-4.85, 2.68, -14.5); canopy.castShadow = true;
    scene.add(pole, canopy);

    // --- Architectural Glass Pavilion / Villa ---
    const indoorFloorMat = new THREE.MeshStandardMaterial({ color: 0xc2986b, roughness: 0.7 });
    const indoorFloor = new THREE.Mesh(new THREE.PlaneGeometry(HOUSE_HALF * 2, HOUSE_HALF * 2), indoorFloorMat);
    indoorFloor.rotation.x = -Math.PI / 2;
    indoorFloor.position.y = 0.005;
    indoorFloor.receiveShadow = true;
    scene.add(indoorFloor);

    // Inset Architectural Floor Border & Concentric Woven Rug
    const rugOuterMat = new THREE.MeshStandardMaterial({ color: 0xdccbb4, roughness: 0.96 });
    const rugInnerMat = new THREE.MeshStandardMaterial({ color: 0x326b73, roughness: 0.96 });
    const rugOuter = new THREE.Mesh(new THREE.CylinderGeometry(4.7, 4.7, 0.018, 40), rugOuterMat);
    rugOuter.position.y = 0.012; rugOuter.receiveShadow = true;
    const rugInner = new THREE.Mesh(new THREE.CylinderGeometry(3.85, 3.85, 0.022, 40), rugInnerMat);
    rugInner.position.y = 0.014; rugInner.receiveShadow = true;
    scene.add(rugOuter, rugInner);

    // Architectural Walls with Full Panoramic Curtain Glass & Wide Seaside Opening
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xf4ede2, roughness: 0.88 });
    function addWindowWall(x, z, rotY, width = 22.4, hasDoor = false) {
      const wg = new THREE.Group();
      wg.position.set(x, 0, z);
      wg.rotation.y = rotY;
      if (hasDoor) {
        const sideW = (width - 5.8) / 2;
        [-1, 1].forEach((dir) => {
          const low = new THREE.Mesh(new THREE.BoxGeometry(sideW, 0.55, 0.32), wallMat);
          low.position.set(dir * (2.9 + sideW / 2), 0.275, 0); low.castShadow = true; low.receiveShadow = true;
          const top = new THREE.Mesh(new THREE.BoxGeometry(sideW, 0.72, 0.32), wallMat);
          top.position.set(dir * (2.9 + sideW / 2), 5.44, 0); top.castShadow = true;
          const glass = new THREE.Mesh(new THREE.PlaneGeometry(sideW - 0.5, 4.5), glassMat);
          glass.position.set(dir * (2.9 + sideW / 2), 2.85, 0);
          const sill = new THREE.Mesh(new THREE.BoxGeometry(sideW, 0.1, 0.42), bronzeMat);
          sill.position.set(dir * (2.9 + sideW / 2), 0.56, 0);
          wg.add(low, top, glass, sill);
        });
        const lintel = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.85, 0.38), bronzeMat);
        lintel.position.set(0, 5.38, 0); lintel.castShadow = true;
        [-2.95, 2.95].forEach((jx) => {
          const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 5.0, 0.38), bronzeMat);
          jamb.position.set(jx, 2.5, 0); jamb.castShadow = true;
          wg.add(jamb);
        });
        wg.add(lintel);
      } else {
        const low = new THREE.Mesh(new THREE.BoxGeometry(width, 0.6, 0.32), wallMat);
        low.position.set(0, 0.3, 0); low.castShadow = true; low.receiveShadow = true;
        const header = new THREE.Mesh(new THREE.BoxGeometry(width, 0.75, 0.32), wallMat);
        header.position.set(0, 5.42, 0); header.castShadow = true;
        const sill = new THREE.Mesh(new THREE.BoxGeometry(width, 0.1, 0.42), bronzeMat);
        sill.position.set(0, 0.62, 0);
        const glass = new THREE.Mesh(new THREE.PlaneGeometry(width - 1.0, 4.45), glassMat);
        glass.position.set(0, 2.85, 0);
        wg.add(low, header, sill, glass);
        [-7.4, -2.5, 2.5, 7.4].forEach((mx) => {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 4.5, 0.34), bronzeMat);
          post.position.set(mx, 2.85, 0); post.castShadow = true;
          wg.add(post);
        });
      }
      scene.add(wg);
    }

    addWindowWall(0, -HOUSE_HALF, 0, HOUSE_HALF * 2, true);        // Open Oceanfront Doorway!
    addWindowWall(0, HOUSE_HALF, Math.PI, HOUSE_HALF * 2, false);
    addWindowWall(HOUSE_HALF, 0, Math.PI / 2, HOUSE_HALF * 2, false);
    addWindowWall(-HOUSE_HALF, 0, -Math.PI / 2, HOUSE_HALF * 2, false);

    // Corner Architectural Columns
    [[-11.1, -11.1], [11.1, -11.1], [-11.1, 11.1], [11.1, 11.1]].forEach(([cx, cz]) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.65, 5.9, 0.65), bronzeMat);
      col.position.set(cx, 2.95, cz); col.castShadow = true;
      scene.add(col);
    });

    // Architectural Ceiling with Rhythmic Timber Pergola Skylight
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xf4ede2, roughness: 0.9 });
    [
      [0, 5.82, -8.0, 22.8, 0.26, 6.8],
      [0, 5.82, 8.0, 22.8, 0.26, 6.8],
      [-8.0, 5.82, 0, 6.8, 0.26, 9.4],
      [8.0, 5.82, 0, 6.8, 0.26, 9.4]
    ].forEach(([rx, ry, rz, rw, rh, rd]) => {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(rw, rh, rd), roofMat);
      slab.position.set(rx, ry, rz); slab.castShadow = true; slab.receiveShadow = true;
      scene.add(slab);
    });

    // Skylight glass + warm cedar louver beams overhead casting rhythmic shadows!
    const skyGlass = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 9.4), glassMat);
    skyGlass.rotation.x = Math.PI / 2; skyGlass.position.y = 5.88;
    scene.add(skyGlass);
    const cedarMat = new THREE.MeshStandardMaterial({ color: 0x7a4e2c, roughness: 0.7 });
    for (let bx = -3.6; bx <= 3.6; bx += 1.8) {
      const louver = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.26, 9.4), cedarMat);
      louver.position.set(bx, 5.74, 0); louver.castShadow = true;
      scene.add(louver);
    }

    // --- Exquisite / Refined Interior Furniture ---
    // 1. Centerpiece Designer Octagonal Walnut & Brass Gaming Table
    const walnutMat = new THREE.MeshStandardMaterial({ color: 0x4f311c, roughness: 0.55 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.35, metalness: 0.65 });
    const tableSurfaceMat = new THREE.MeshStandardMaterial({ color: 0x1a3a35, roughness: 0.9 });

    const tableBase = new THREE.Mesh(new THREE.CylinderGeometry(TABLE_RADIUS + 0.16, TABLE_RADIUS + 0.04, 0.16, 8), walnutMat);
    tableBase.position.y = TABLE_TOP_Y - 0.08; tableBase.castShadow = true; tableBase.receiveShadow = true;
    const brassTrim = new THREE.Mesh(new THREE.CylinderGeometry(TABLE_RADIUS + 0.18, TABLE_RADIUS + 0.18, 0.035, 8), brassMat);
    brassTrim.position.y = TABLE_TOP_Y - 0.02;
    const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(TABLE_RADIUS - 0.14, TABLE_RADIUS - 0.14, 0.03, 8), tableSurfaceMat);
    tableTop.position.y = TABLE_TOP_Y - 0.005; tableTop.receiveShadow = true;
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.3, TABLE_TOP_Y - 0.12, 8), walnutMat);
    pedestal.position.y = (TABLE_TOP_Y - 0.12) / 2; pedestal.castShadow = true;
    const pedestalRing = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.42, 0.06, 8), brassMat);
    pedestalRing.position.y = 0.03;
    scene.add(tableBase, brassTrim, tableTop, pedestal, pedestalRing);

    // 2. Six Sculpted Designer Dining Chairs (Curved wrap backrest + padded cushions + tapered legs)
    function addDesignerChair(angle) {
      const ch = new THREE.Group();
      // Cushion seat
      const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 14), whiteCushionMat);
      seat.position.y = 0.48; seat.castShadow = true;
      const seatRim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.04, 14), walnutMat);
      seatRim.position.y = 0.43;
      // Curved wrap-around backrest (3-segment arc)
      [-0.45, 0, 0.45].forEach((rot, idx) => {
        const seg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 0.06), walnutMat);
        seg.position.set(Math.sin(rot) * 0.28, 0.72, Math.cos(rot) * 0.26);
        seg.rotation.y = rot;
        seg.castShadow = true;
        ch.add(seg);
        if (idx === 1) {
          const backPad = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.04), whiteCushionMat);
          backPad.position.set(0, 0.72, 0.22);
          ch.add(backPad);
        }
      });
      // Tapered walnut legs
      [[-0.2, -0.18], [0.2, -0.18], [-0.22, 0.2], [0.22, 0.2]].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.02, 0.44, 6), walnutMat);
        leg.position.set(lx, 0.22, lz); leg.castShadow = true;
        ch.add(leg);
      });
      ch.add(seat, seatRim);
      const r = 3.75;
      ch.position.set(Math.cos(angle) * r, 0, Math.sin(angle) * r);
      ch.lookAt(0, 0, 0);
      ch.rotateY(Math.PI);
      scene.add(ch);
    }
    for (let i = 0; i < 6; i++) addDesignerChair((i * Math.PI * 2) / 6 + 0.35);

    // 3. Designer L-Shaped Linen Sofa + Travertine Coffee Table + Ceramic Tea Set
    const sofaGroup = new THREE.Group();
    const sBase1 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.36, 0.95), whiteCushionMat);
    sBase1.position.set(0, 0.24, 0); sBase1.castShadow = true;
    const sBase2 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.36, 1.85), whiteCushionMat);
    sBase2.position.set(1.12, 0.24, -1.35); sBase2.castShadow = true;
    const sBack1 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.65, 0.22), whiteCushionMat);
    sBack1.position.set(0, 0.65, 0.37); sBack1.castShadow = true;
    const sArm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.54, 0.95), whiteCushionMat);
    sArm.position.set(-1.5, 0.5, 0); sArm.castShadow = true;
    // Throw Pillows
    [[-1.0, 0.58, 0.16, 0x2f8f9d], [-0.45, 0.58, 0.16, 0xe0b86b], [1.1, 0.58, 0.16, 0x2f8f9d]].forEach(([px, py, pz, col]) => {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.36, 0.14), new THREE.MeshStandardMaterial({ color: col, roughness: 0.85 }));
      pil.position.set(px, py, pz); pil.rotation.x = -0.25; pil.castShadow = true;
      sofaGroup.add(pil);
    });
    sofaGroup.add(sBase1, sBase2, sBack1, sArm);
    sofaGroup.position.set(-7.6, 0, 1.8);
    sofaGroup.rotation.y = Math.PI / 2;
    scene.add(sofaGroup);

    // Sculpted Coffee Table + Ceramic Teapot
    const coffeeTable = new THREE.Group();
    const ctTop = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.07, 20), new THREE.MeshStandardMaterial({ color: 0xeae3d7, roughness: 0.45 }));
    ctTop.position.y = 0.42; ctTop.castShadow = true;
    const ctBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 0.4, 16), walnutMat);
    ctBase.position.y = 0.2; ctBase.castShadow = true;
    const teapot = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), tealAccentMat);
    teapot.position.set(0.1, 0.55, 0); teapot.scale.set(1.1, 0.85, 1.1);
    const cup1 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.09, 10), whiteCushionMat);
    cup1.position.set(-0.22, 0.5, 0.15);
    coffeeTable.add(ctTop, ctBase, teapot, cup1);
    coffeeTable.position.set(-5.8, 0, 1.4);
    scene.add(coffeeTable);

    // 4. Designer Walnut Credenza + Framed Coastal Art + Warm Dome Lamp + Bookshelves
    function addDesignerCredenza(cx, cz) {
      const cg = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.72, 0.65), walnutMat);
      body.position.y = 0.56; body.castShadow = true; body.receiveShadow = true;
      [[-1.4, -0.22], [1.4, -0.22], [-1.4, 0.22], [1.4, 0.22]].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.02, 0.22, 6), brassMat);
        leg.position.set(lx, 0.11, lz);
        cg.add(leg);
      });
      // Brass Dome Table Lamp
      const lStem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.4, 8), brassMat);
      lStem.position.set(-1.1, 1.12, 0);
      const lShade = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), brassMat);
      lShade.position.set(-1.1, 1.32, 0);
      // Decorative Books & Vase
      const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.34, 10), tealAccentMat);
      vase.position.set(1.05, 1.09, 0);
      for (let b = 0; b < 4; b++) {
        const bk = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.055, 0.24), new THREE.MeshStandardMaterial({ color: [0x3b6e8c, 0xd4a345, 0xb94a3e, 0xeae3d7][b] }));
        bk.position.set(0.2, 0.95 + b * 0.06, 0);
        cg.add(bk);
      }
      cg.add(body, lStem, lShade, vase);
      cg.position.set(cx, 0, cz);
      scene.add(cg);
    }
    addDesignerCredenza(0, 9.8);

    function addBookshelf(bx, bz) {
      const bg = new THREE.Group();
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.75, 0.52), walnutMat);
      frame.position.y = 1.375; frame.castShadow = true; frame.receiveShadow = true;
      bg.add(frame);
      const bookColors = [0xb94a3e, 0x3b6e8c, 0xd4a345, 0x2f8f9d, 0xf2e9dc];
      for (let row = 0; row < 3; row++) {
        for (let b = 0; b < 7; b++) {
          const bk = new THREE.Mesh(
            new THREE.BoxGeometry(0.18, 0.38 + (b % 3) * 0.06, 0.34),
            new THREE.MeshStandardMaterial({ color: bookColors[(row + b) % bookColors.length], roughness: 0.72 })
          );
          bk.position.set(-0.75 + b * 0.24, 0.58 + row * 0.75, 0.12);
          bg.add(bk);
        }
      }
      bg.position.set(bx, 0, bz);
      scene.add(bg);
    }
    addBookshelf(-7.8, 9.7);
    addBookshelf(7.8, 9.7);

    // Fluted Ceramic Planters with Lush Monstera-style Leaves
    function addPlant(px, pz) {
      const pg = new THREE.Group();
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.26, 0.58, 12), new THREE.MeshStandardMaterial({ color: 0xeee8dc, roughness: 0.75 }));
      pot.position.y = 0.29; pot.castShadow = true;
      pg.add(pot);
      for (let i = 0; i < 6; i++) {
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 8), palmLeafMat);
        const a = (i * Math.PI * 2) / 6;
        leaf.position.set(Math.cos(a) * 0.24, 0.78 + (i % 2) * 0.22, Math.sin(a) * 0.24);
        leaf.scale.set(1.25, 0.65, 0.85);
        leaf.castShadow = true;
        pg.add(leaf);
      }
      pg.position.set(px, 0, pz);
      scene.add(pg);
    }
    addPlant(-9.8, -9.8);
    addPlant(9.8, -9.8);
    addPlant(9.6, 4.2);

    // Theme Switch (Seaside Sunlight vs Minimalist Monochrome Coastal Pavilion)
    function applyTheme(theme) {
      if (theme === 'mono') {
        skyDome.visible = false;
        scene.background.setHex(0xeef1f3);
        scene.fog.color.setHex(0xeef1f3);
        sandMat.color.setHex(0xdcdcdc);
        oceanMat.color.setHex(0x2d2d2d);
        deckMat.color.setHex(0xe4e4e4);
        indoorFloorMat.color.setHex(0xf5f5f5);
        rugOuterMat.color.setHex(0xdedede);
        rugInnerMat.color.setHex(0x222222);
        wallMat.color.setHex(0xffffff);
        bronzeMat.color.setHex(0x141414);
        roofMat.color.setHex(0xf2f2f2);
        cedarMat.color.setHex(0x222222);
        walnutMat.color.setHex(0x1d1d1d);
        tableSurfaceMat.color.setHex(0x111111);
      } else {
        skyDome.visible = true;
        scene.background.setHex(0x88c8ea);
        scene.fog.color.setHex(0xb5dff4);
        sandMat.color.setHex(0xe6cfa2);
        oceanMat.color.setHex(0x1e8eb0);
        deckMat.color.setHex(0xb98d61);
        indoorFloorMat.color.setHex(0xc2986b);
        rugOuterMat.color.setHex(0xdccbb4);
        rugInnerMat.color.setHex(0x326b73);
        wallMat.color.setHex(0xf4ede2);
        bronzeMat.color.setHex(0x2b2520);
        roofMat.color.setHex(0xf4ede2);
        cedarMat.color.setHex(0x7a4e2c);
        walnutMat.color.setHex(0x4f311c);
        tableSurfaceMat.color.setHex(0x1a3a35);
      }
    }

    // --- Stylized Voxel/Geometric Character Model (Previous Version's Clean Model + Jump & MC Crouch) ---
    function createNameTagSprite(name, color, dimmed = false) {
      const c = document.createElement('canvas');
      c.width = 256; c.height = 64;
      const ctx = c.getContext('2d');
      ctx.fillStyle = dimmed ? 'rgba(15,15,15,0.42)' : 'rgba(15,15,15,0.82)';
      ctx.beginPath();
      ctx.roundRect(12, 10, 232, 44, 22);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = dimmed ? 'rgba(255,255,255,0.55)' : '#ffffff';
      ctx.font = '700 24px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(name.slice(0, 10), 128, 33);
      const tex = new THREE.CanvasTexture(c);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
      sp.scale.set(1.5, 0.375, 1);
      sp.position.y = 2.25;
      return sp;
    }

    function createAvatar(name, colorHex, showTag = true) {
      const root = new THREE.Group();
      const bodyGroup = new THREE.Group();
      root.add(bodyGroup);

      const bodyMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(colorHex), roughness: 0.5 });
      const darkMat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.7 });
      const skinMat = new THREE.MeshStandardMaterial({ color: 0xf0d5be, roughness: 0.65 });

      const legGeo = new THREE.BoxGeometry(0.18, 0.55, 0.18);
      const legL = new THREE.Mesh(legGeo, darkMat); legL.position.set(-0.12, 0.275, 0); legL.castShadow = true;
      const legR = new THREE.Mesh(legGeo, darkMat); legR.position.set(0.12, 0.275, 0); legR.castShadow = true;

      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.62, 0.28), bodyMat);
      torso.position.y = 0.88; torso.castShadow = true;

      const armGeo = new THREE.BoxGeometry(0.15, 0.52, 0.16);
      const armL = new THREE.Mesh(armGeo, bodyMat); armL.position.set(-0.34, 0.88, 0); armL.castShadow = true;
      const armR = new THREE.Mesh(armGeo, bodyMat); armR.position.set(0.34, 0.88, 0); armR.castShadow = true;

      const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), skinMat);
      head.position.y = 1.46; head.castShadow = true;
      const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.04), darkMat); eyeL.position.set(-0.1, 1.48, -0.21);
      const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.04), darkMat); eyeR.position.set(0.1, 1.48, -0.21);

      bodyGroup.add(legL, legR, torso, armL, armR, head, eyeL, eyeR);

      const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(colorHex), transparent: true, opacity: 0.68, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.44, 24), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.025;
      root.add(ring);

      const avatarObj = {
        root,
        bodyGroup,
        nameSprite: null,
        updateAppearance(newName, newColor, dimmed = false) {
          bodyMat.color.set(newColor);
          ringMat.color.set(newColor);
          if (this.nameSprite) {
            root.remove(this.nameSprite);
            this.nameSprite.material.map.dispose();
            this.nameSprite.material.dispose();
          }
          if (showTag) {
            this.nameSprite = createNameTagSprite(newName, newColor, dimmed);
            root.add(this.nameSprite);
          }
        },
        updatePose(walkPhase, moving, crouching, inAir) {
          const targetY = crouching ? -0.32 : 0;
          const targetLean = crouching ? -0.26 : 0;
          bodyGroup.position.y += (targetY - bodyGroup.position.y) * 0.25;
          bodyGroup.rotation.x += (targetLean - bodyGroup.rotation.x) * 0.25;
          bodyGroup.scale.y += ((crouching ? 0.84 : 1.0) - bodyGroup.scale.y) * 0.25;
          if (this.nameSprite) this.nameSprite.position.y = crouching ? 1.78 : 2.25;

          const swing = inAir ? 0.42 : (moving ? Math.sin(walkPhase) * (crouching ? 0.35 : 0.58) : 0);
          legL.rotation.x = swing;
          legR.rotation.x = -swing;
          armL.rotation.x = inAir ? -0.75 : -swing * 0.8;
          armR.rotation.x = inAir ? -0.75 : swing * 0.8;
        }
      };

      if (showTag) {
        avatarObj.nameSprite = createNameTagSprite(name, colorHex, false);
        root.add(avatarObj.nameSprite);
      }
      return avatarObj;
    }

    const localAvatar = createAvatar(state.playerName, state.playerColor, false);
    scene.add(localAvatar.root);

    // --- 3D Tabletop Polyhedral Dice ---
    const textureCache = new Map();
    function createFaceMaterial(label, darkDie) {
      const key = `${label}_${darkDie ? 'B' : 'W'}`;
      if (textureCache.has(key)) return textureCache.get(key);
      const c = document.createElement('canvas');
      c.width = 256; c.height = 256;
      const ctx = c.getContext('2d');
      ctx.fillStyle = darkDie ? '#181818' : '#f7f7f7';
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = darkDie ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.16)';
      ctx.lineWidth = 6; ctx.strokeRect(8, 8, 240, 240);
      const text = String(label);
      ctx.fillStyle = darkDie ? '#ffffff' : '#111111';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `800 ${text.length >= 3 ? 82 : text.length === 2 ? 104 : 124}px -apple-system, sans-serif`;
      ctx.fillText(text, 128, 132);
      if (text === '6' || text === '9') ctx.fillRect(98, 186, 60, 8);
      const tex = new THREE.CanvasTexture(c);
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72, metalness: 0.0 });
      textureCache.set(key, mat);
      return mat;
    }

    function buildFacetedGeometry(polygons, radius, uvScale = 0.65, yBias = 0) {
      const positions = []; const normals = []; const uvs = []; const faceFrames = [];
      const geo = new THREE.BufferGeometry(); let start = 0;
      polygons.forEach((poly, fIdx) => {
        const pts = poly.map((p) => p.clone().normalize().multiplyScalar(radius));
        const normal = new THREE.Vector3().crossVectors(new THREE.Vector3().subVectors(pts[1], pts[0]), new THREE.Vector3().subVectors(pts[2], pts[0])).normalize();
        const center = pts.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(pts.length);
        if (normal.dot(center) < 0) normal.negate();
        const vAxis = new THREE.Vector3().subVectors(pts[0], center).normalize();
        const uAxis = new THREE.Vector3().crossVectors(vAxis, normal).normalize();
        faceFrames.push({ normal: normal.clone(), up: vAxis.clone() });
        for (let i = 1; i < pts.length - 1; i++) {
          const tri = [pts[0], pts[i], pts[i + 1]];
          if (new THREE.Vector3().crossVectors(new THREE.Vector3().subVectors(tri[1], tri[0]), new THREE.Vector3().subVectors(tri[2], tri[0])).dot(normal) < 0) tri.reverse();
          tri.forEach((v) => {
            positions.push(v.x, v.y, v.z); normals.push(normal.x, normal.y, normal.z);
            const rel = new THREE.Vector3().subVectors(v, center);
            uvs.push(0.5 + (rel.dot(uAxis) / radius) * uvScale, 0.5 + yBias + (rel.dot(vAxis) / radius) * uvScale);
          });
        }
        const count = (pts.length - 2) * 3;
        geo.addGroup(start, count, fIdx); start += count;
      });
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      return { geo, faceFrames };
    }

    function extractPolys(threeGeo) {
      const pos = threeGeo.attributes.position; const groups = new Map();
      for (let i = 0; i < pos.count; i += 3) {
        const a = new THREE.Vector3().fromBufferAttribute(pos, i);
        const b = new THREE.Vector3().fromBufferAttribute(pos, i + 1);
        const c = new THREE.Vector3().fromBufferAttribute(pos, i + 2);
        const n = new THREE.Vector3().crossVectors(new THREE.Vector3().subVectors(b, a), new THREE.Vector3().subVectors(c, a)).normalize();
        const k = `${n.x.toFixed(3)}_${n.y.toFixed(3)}_${n.z.toFixed(3)}`;
        if (!groups.has(k)) groups.set(k, { normal: n, verts: [] });
        groups.get(k).verts.push(a, b, c);
      }
      const polys = [];
      for (const { normal, verts } of groups.values()) {
        const uniq = []; verts.forEach((v) => { if (!uniq.some((u) => u.distanceToSquared(v) < 1e-4)) uniq.push(v); });
        const center = uniq.reduce((acc, v) => acc.add(v), new THREE.Vector3()).divideScalar(uniq.length);
        const ref = new THREE.Vector3().subVectors(uniq[0], center).normalize();
        const tan = new THREE.Vector3().crossVectors(normal, ref).normalize();
        uniq.sort((p, q) => Math.atan2(new THREE.Vector3().subVectors(p, center).dot(tan), new THREE.Vector3().subVectors(p, center).dot(ref)) - Math.atan2(new THREE.Vector3().subVectors(q, center).dot(tan), new THREE.Vector3().subVectors(q, center).dot(ref)));
        polys.push(uniq);
      }
      return polys;
    }

    const dieTemplates = {};
    function getDieTemplate(sides) {
      const s = Number(sides);
      if (dieTemplates[s]) return dieTemplates[s];
      const R = 0.28;
      if (s === 6) {
        const geo = new THREE.BoxGeometry(0.42, 0.42, 0.42);
        const faceFrames = [
          { normal: new THREE.Vector3(1, 0, 0), up: new THREE.Vector3(0, 1, 0) },
          { normal: new THREE.Vector3(-1, 0, 0), up: new THREE.Vector3(0, 1, 0) },
          { normal: new THREE.Vector3(0, 1, 0), up: new THREE.Vector3(0, 0, -1) },
          { normal: new THREE.Vector3(0, -1, 0), up: new THREE.Vector3(0, 0, 1) },
          { normal: new THREE.Vector3(0, 0, 1), up: new THREE.Vector3(0, 1, 0) },
          { normal: new THREE.Vector3(0, 0, -1), up: new THREE.Vector3(0, 1, 0) }
        ];
        dieTemplates[6] = { geo, faceFrames, labels: [1, 6, 2, 5, 3, 4], radius: 0.22 };
        return dieTemplates[6];
      }
      if (s === 4) {
        const v = [new THREE.Vector3(1, 1, 1), new THREE.Vector3(1, -1, -1), new THREE.Vector3(-1, 1, -1), new THREE.Vector3(-1, -1, 1)];
        dieTemplates[4] = { ...buildFacetedGeometry([[v[0], v[2], v[1]], [v[0], v[1], v[3]], [v[0], v[3], v[2]], [v[1], v[2], v[3]]], R * 1.15, 0.45, -0.06), labels: [1, 2, 3, 4], radius: 0.22 };
        return dieTemplates[4];
      }
      if (s === 8) {
        dieTemplates[8] = { ...buildFacetedGeometry(extractPolys(new THREE.OctahedronGeometry(R, 0)), R, 0.56), labels: [1, 2, 3, 4, 5, 6, 7, 8], radius: 0.23 };
        return dieTemplates[8];
      }
      if (s === 10) {
        const H = 1.02; const h = H * 0.10557;
        const top = new THREE.Vector3(0, H, 0); const bot = new THREE.Vector3(0, -H, 0);
        const u = []; const l = [];
        for (let k = 0; k < 5; k++) {
          const a1 = (k * 2 * Math.PI) / 5; const a2 = ((k + 0.5) * 2 * Math.PI) / 5;
          u.push(new THREE.Vector3(Math.cos(a1), h, Math.sin(a1)));
          l.push(new THREE.Vector3(Math.cos(a2), -h, Math.sin(a2)));
        }
        const polys = [];
        for (let k = 0; k < 5; k++) { const n = (k + 1) % 5; polys.push([top, u[n], l[k], u[k]], [bot, l[k], u[n], l[n]]); }
        dieTemplates[10] = { ...buildFacetedGeometry(polys, R, 0.65), labels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], radius: 0.23 };
        return dieTemplates[10];
      }
      if (s === 12) {
        dieTemplates[12] = { ...buildFacetedGeometry(extractPolys(new THREE.DodecahedronGeometry(R, 0)), R, 0.68), labels: Array.from({ length: 12 }, (_, i) => i + 1), radius: 0.24 };
        return dieTemplates[12];
      }
      dieTemplates[20] = { ...buildFacetedGeometry(extractPolys(new THREE.IcosahedronGeometry(R, 0)), R, 0.58), labels: Array.from({ length: 20 }, (_, i) => i + 1), radius: 0.24 };
      return dieTemplates[20];
    }

    function computeUpwardQuaternion(faceFrame, viewerYaw) {
      const worldNormal = new THREE.Vector3(0, 1, 0);
      const worldUp = new THREE.Vector3(-Math.sin(viewerYaw), 0, -Math.cos(viewerYaw)).normalize();
      const worldRight = new THREE.Vector3().crossVectors(worldUp, worldNormal).normalize();
      const worldBasis = new THREE.Matrix4().makeBasis(worldRight, worldUp, worldNormal);
      const n = faceFrame.normal.clone().normalize();
      const u = faceFrame.up.clone().normalize();
      const r = new THREE.Vector3().crossVectors(u, n).normalize();
      return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().multiplyMatrices(worldBasis, new THREE.Matrix4().makeBasis(r, u, n).transpose()));
    }

    let tableDice = [];
    let diceAnimState = null;

    function clearTableDice() {
      tableDice.forEach((d) => scene.remove(d.mesh));
      tableDice = [];
      diceAnimState = null;
    }

    function launchDiceOnTable(diceList, originX, originZ, originYaw, onDone) {
      clearTableDice();
      const visualDice = [];
      diceList.forEach((d) => {
        if (d.sides === 100) {
          const tens = d.value === 100 ? 0 : Math.floor(d.value / 10) * 10;
          const units = d.value === 100 ? 0 : d.value % 10;
          visualDice.push({ sides: 10, label: tens === 0 ? '00' : String(tens), dark: true, isTens: true, dropped: d.dropped });
          visualDice.push({ sides: 10, label: String(units), dark: false, dropped: d.dropped });
        } else {
          visualDice.push({ sides: d.sides, label: String(d.value), dark: Boolean(d.dropped), dropped: d.dropped });
        }
      });

      const count = visualDice.length;
      const cols = count <= 4 ? count : Math.ceil(count / 2);
      const rows = Math.ceil(count / cols);
      const fwdX = -Math.sin(originYaw); const fwdZ = -Math.cos(originYaw);
      const rightX = Math.cos(originYaw); const rightZ = -Math.sin(originYaw);

      visualDice.forEach((vd, idx) => {
        const tmpl = getDieTemplate(vd.sides);
        const mats = tmpl.labels.map((lbl, fIdx) => {
          let text = lbl;
          if (vd.isTens) text = fIdx === 0 ? vd.label : String((fIdx * 10) % 100).padStart(2, '0');
          else if (vd.sides === 10) text = fIdx === 0 ? vd.label : String((fIdx + 1) % 10);
          else if (fIdx === 0) text = vd.label;
          else if (String(lbl) === vd.label) text = String(tmpl.labels[0]);
          return createFaceMaterial(text, vd.dark);
        });

        const mesh = new THREE.Mesh(tmpl.geo, mats);
        mesh.castShadow = true;
        mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(tmpl.geo, 12), new THREE.LineBasicMaterial({ color: vd.dark ? 0x666666 : 0x222222, transparent: true, opacity: 0.75 })));

        const col = idx % cols; const row = Math.floor(idx / cols);
        const targetX = rightX * ((col - (cols - 1) / 2) * 0.65) - fwdX * ((row - (rows - 1) / 2) * 0.65) + (Math.random() - 0.5) * 0.1;
        const targetZ = rightZ * ((col - (cols - 1) / 2) * 0.65) - fwdZ * ((row - (rows - 1) / 2) * 0.65) + (Math.random() - 0.5) * 0.1;

        const clampR = Math.min(Math.hypot(originX, originZ), 2.5);
        const ang = Math.atan2(originZ, originX);
        const startX = Math.cos(ang) * clampR + (Math.random() - 0.5) * 0.3;
        const startZ = Math.sin(ang) * clampR + (Math.random() - 0.5) * 0.3;

        mesh.position.set(startX, TABLE_TOP_Y + 0.85, startZ);
        mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        if (vd.dropped) mesh.scale.setScalar(0.82);
        scene.add(mesh);

        tableDice.push({
          mesh, startX, startZ, targetX, targetZ,
          baseY: TABLE_TOP_Y + tmpl.radius * 1.02,
          targetQuat: computeUpwardQuaternion(tmpl.faceFrames[0], originYaw),
          spinAxis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
          spinSpeed: 14 + Math.random() * 4,
          bouncePhase: Math.random() * 0.22
        });
      });

      diceAnimState = { startTime: performance.now(), duration: 1050, count, clack1: false, clack2: false, clack3: false, onDone };
    }

    function resize() {
      renderer.setSize(window.innerWidth, window.innerHeight);
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
    }
    window.addEventListener('resize', resize);
    resize();

    // --- Collision & Ground Height (Includes Beach Shoreline!) ---
    function getGroundHeight(x, z, currentY) {
      if (Math.hypot(x, z) <= TABLE_RADIUS && currentY >= TABLE_TOP_Y - 0.22) {
        return TABLE_TOP_Y;
      }
      if (Math.abs(x) <= 8.55 && z <= -HOUSE_HALF && z >= -18.3) {
        return 0.14;
      }
      if (z < -18.3) {
        return Math.max(-0.32, -0.04 - Math.max(0, -18.3 - z) * 0.048);
      }
      return 0;
    }

    function resolveHorizontalCollisions(nx, nz, prevX, prevZ, y) {
      nx = Math.max(-44, Math.min(44, nx));
      nz = Math.max(-25.2, Math.min(40, nz)); // Walk right up to the ocean water's edge!

      if (y < TABLE_TOP_Y - 0.22) {
        const r = Math.hypot(nx, nz);
        if (r < 3.65 && r > 0.001) {
          nx = (nx / r) * 3.65;
          nz = (nz / r) * 3.65;
        }
      }

      const wallPad = 0.45;
      const wasInside = Math.abs(prevX) < HOUSE_HALF && Math.abs(prevZ) < HOUSE_HALF;

      if (wasInside) {
        nx = Math.max(-HOUSE_HALF + wallPad, Math.min(HOUSE_HALF - wallPad, nx));
        nz = Math.min(HOUSE_HALF - wallPad, nz);
        if (nz < -HOUSE_HALF + wallPad && Math.abs(nx) > DOOR_HALF_W - 0.35) {
          nz = -HOUSE_HALF + wallPad;
        }
      } else {
        const inHouseX = Math.abs(nx) < HOUSE_HALF + wallPad;
        const inHouseZ = Math.abs(nz) < HOUSE_HALF + wallPad;
        if (inHouseX && inHouseZ) {
          const throughDoor = prevZ <= -HOUSE_HALF + wallPad && Math.abs(nx) <= DOOR_HALF_W - 0.35;
          if (!throughDoor) {
            if (Math.abs(prevX) >= HOUSE_HALF + wallPad) nx = Math.sign(prevX) * (HOUSE_HALF + wallPad);
            if (Math.abs(prevZ) >= HOUSE_HALF + wallPad) nz = Math.sign(prevZ) * (HOUSE_HALF + wallPad);
          }
        }
      }
      return { x: nx, z: nz };
    }

    // --- Input Handling ---
    const keys = new Set();
    const joyVec = { x: 0, y: 0 };

    function triggerJump() {
      if (state.onGround) {
        state.vy = 7.4;
        state.onGround = false;
        SFX.play('jump');
      }
    }
    function setCrouch(next) {
      state.crouching = Boolean(next);
      el.btnCrouch.classList.toggle('active', state.crouching);
    }

    window.addEventListener('keydown', (e) => {
      if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
      const k = e.key.toLowerCase();
      keys.add(k);
      if (k === 'v') toggleViewMode();
      if (k === ' ') { e.preventDefault(); triggerJump(); }
      if (k === 'c') setCrouch(!state.crouching);
      if (e.key === 'Shift') setCrouch(true);
    });
    window.addEventListener('keyup', (e) => {
      keys.delete(e.key.toLowerCase());
      if (e.key === 'Shift') setCrouch(false);
    });

    el.btnJump.addEventListener('pointerdown', (e) => { e.stopPropagation(); triggerJump(); });
    el.btnCrouch.addEventListener('click', () => setCrouch(!state.crouching));

    let draggingCam = false;
    let lastCamPtr = { x: 0, y: 0 };
    el.canvas.addEventListener('pointerdown', (e) => { draggingCam = true; lastCamPtr = { x: e.clientX, y: e.clientY }; });
    window.addEventListener('pointermove', (e) => {
      if (!draggingCam) return;
      const dx = e.clientX - lastCamPtr.x;
      const dy = e.clientY - lastCamPtr.y;
      lastCamPtr = { x: e.clientX, y: e.clientY };
      state.yaw -= dx * 0.0055;
      state.pitch = Math.max(-1.1, Math.min(0.65, state.pitch - dy * 0.0045));
    });
    window.addEventListener('pointerup', () => { draggingCam = false; });

    el.canvas.addEventListener('wheel', (e) => {
      if (state.viewMode === 'third') state.camDist = Math.max(2.8, Math.min(10.5, state.camDist + e.deltaY * 0.003));
    }, { passive: true });

    let joyPointerId = null;
    function updateJoystick(cx0, cy0) {
      const rect = el.joystickBase.getBoundingClientRect();
      const cx = rect.left + rect.width / 2; const cy = rect.top + rect.height / 2;
      const maxR = rect.width * 0.36;
      let dx = cx0 - cx; let dy = cy0 - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) { dx = (dx / dist) * maxR; dy = (dy / dist) * maxR; }
      el.joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
      joyVec.x = dx / maxR; joyVec.y = dy / maxR;
    }
    el.joystickBase.addEventListener('pointerdown', (e) => {
      e.stopPropagation(); joyPointerId = e.pointerId;
      el.joystickBase.setPointerCapture(e.pointerId);
      updateJoystick(e.clientX, e.clientY);
    });
    el.joystickBase.addEventListener('pointermove', (e) => { if (e.pointerId === joyPointerId) updateJoystick(e.clientX, e.clientY); });
    const resetJoy = (e) => {
      if (e.pointerId === joyPointerId) {
        joyPointerId = null; joyVec.x = 0; joyVec.y = 0;
        el.joystickKnob.style.transform = 'translate(0, 0)';
      }
    };
    el.joystickBase.addEventListener('pointerup', resetJoy);
    el.joystickBase.addEventListener('pointercancel', resetJoy);

    // --- Main Render & Animation Loop ---
    let lastTime = performance.now();
    let stepTimer = 0;

    function tick(now) {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const sec = now * 0.001;

      // Animate Ocean Waves & Foam
      const posAttr = oceanGeo.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vz = posAttr.getZ(i);
        const wave = Math.sin(vx * 0.16 + sec * 1.4) * 0.14 + Math.cos(vz * 0.22 + sec * 1.1) * 0.12;
        posAttr.setY(i, oceanBaseY[i] + wave);
      }
      posAttr.needsUpdate = true;
      oceanGeo.computeVertexNormals();
      foamStrip.position.z = -24.7 + Math.sin(sec * 1.2) * 0.45;
      foamMat.opacity = 0.48 + Math.sin(sec * 1.2) * 0.22;

      // Swaying Palms, Sailboats & Drifting Clouds
      palms.forEach((p) => { p.crown.rotation.z = Math.sin(sec * 1.3 + p.phase) * 0.045; });
      sailboats.forEach((sb) => {
        sb.mesh.position.x += sb.speed * dt;
        sb.mesh.position.y = -0.22 + Math.sin(sec * 1.5 + sb.baseZ) * 0.06;
        if (sb.mesh.position.x > 65) sb.mesh.position.x = -65;
        if (sb.mesh.position.x < -65) sb.mesh.position.x = 65;
      });
      clouds.forEach((c) => {
        c.position.x += dt * 0.35;
        if (c.position.x > 65) c.position.x = -65;
      });

      // Horizontal Movement
      let moveFwd = -joyVec.y; let moveRight = joyVec.x;
      if (keys.has('w') || keys.has('arrowup')) moveFwd += 1;
      if (keys.has('s') || keys.has('arrowdown')) moveFwd -= 1;
      if (keys.has('d') || keys.has('arrowright')) moveRight += 1;
      if (keys.has('a') || keys.has('arrowleft')) moveRight -= 1;

      const mag = Math.hypot(moveFwd, moveRight);
      if (mag > 0.05) {
        const speed = state.crouching ? 2.4 : 4.6;
        const nf = moveFwd / Math.max(1, mag);
        const nr = moveRight / Math.max(1, mag);
        const sinY = Math.sin(state.yaw); const cosY = Math.cos(state.yaw);
        const vx = (-sinY * nf + cosY * nr) * speed * dt;
        const vz = (-cosY * nf - sinY * nr) * speed * dt;

        const next = resolveHorizontalCollisions(state.pos.x + vx, state.pos.z + vz, state.pos.x, state.pos.z, state.pos.y);
        state.pos.x = next.x;
        state.pos.z = next.z;
        state.walkPhase += dt * (state.crouching ? 7.5 : 11);
        state.isMoving = true;

        stepTimer += dt;
        if (state.onGround && stepTimer > (state.crouching ? 0.52 : 0.36)) {
          stepTimer = 0;
          SFX.play('step');
        }
      } else {
        state.isMoving = false;
      }

      // Vertical Jump & Gravity Physics
      state.vy += -20.0 * dt;
      state.pos.y += state.vy * dt;
      const groundY = getGroundHeight(state.pos.x, state.pos.z, state.pos.y);
      if (state.pos.y <= groundY) {
        state.pos.y = groundY;
        state.vy = 0;
        state.onGround = true;
      } else {
        state.onGround = false;
      }

      localAvatar.root.position.set(state.pos.x, state.pos.y, state.pos.z);
      localAvatar.root.rotation.y = state.yaw;
      localAvatar.root.visible = state.viewMode === 'third';
      localAvatar.updatePose(state.walkPhase, state.isMoving, state.crouching, !state.onGround);

      for (const peer of state.peers.values()) {
        if (!peer.avatar) continue;
        peer.x += (peer.targetX - peer.x) * 0.18;
        peer.y += ((peer.targetY ?? 0) - peer.y) * 0.25;
        peer.z += (peer.targetZ - peer.z) * 0.18;
        let diff = peer.targetYaw - peer.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        peer.yaw += diff * 0.18;
        peer.avatar.root.position.set(peer.x, peer.y, peer.z);
        peer.avatar.root.rotation.y = peer.yaw;
        if (peer.moving) peer.walkPhase = (peer.walkPhase || 0) + dt * 11;
        peer.avatar.updatePose(peer.walkPhase || 0, peer.moving, Boolean(peer.crouching), peer.y > 0.2);
      }

      const sinY = Math.sin(state.yaw); const cosY = Math.cos(state.yaw);
      const eyeOffset = state.crouching ? 1.24 : 1.66;
      if (state.viewMode === 'first') {
        const ey = state.pos.y + eyeOffset;
        camera.position.set(state.pos.x, ey, state.pos.z);
        camera.lookAt(
          state.pos.x - sinY * Math.cos(state.pitch) * 6,
          ey + Math.sin(state.pitch) * 6,
          state.pos.z - cosY * Math.cos(state.pitch) * 6
        );
      } else {
        const horiz = Math.cos(state.pitch) * state.camDist;
        const vert = -Math.sin(state.pitch) * state.camDist;
        const cx = state.pos.x + sinY * horiz;
        const cz = state.pos.z + cosY * horiz;
        const cy = Math.max(state.pos.y + 0.85, state.pos.y + 1.45 + vert);
        camera.position.set(cx, cy, cz);
        camera.lookAt(state.pos.x, state.pos.y + (state.crouching ? 1.0 : 1.32), state.pos.z);
      }

      if (diceAnimState) {
        const t = Math.min((now - diceAnimState.startTime) / diceAnimState.duration, 1);
        const easeOut = 1 - Math.pow(1 - t, 3);
        if (t > 0.25 && !diceAnimState.clack1) { diceAnimState.clack1 = true; SFX.play('bounce', diceAnimState.count); }
        if (t > 0.56 && !diceAnimState.clack2) { diceAnimState.clack2 = true; SFX.play('bounce', diceAnimState.count); }
        if (t > 0.82 && !diceAnimState.clack3) { diceAnimState.clack3 = true; SFX.play('settle', diceAnimState.count); }

        tableDice.forEach((d) => {
          const x = d.startX + (d.targetX - d.startX) * easeOut;
          const z = d.startZ + (d.targetZ - d.startZ) * easeOut;
          const arc = Math.abs(Math.sin((t + d.bouncePhase * (1 - t)) * Math.PI * 2.5));
          const height = arc * Math.pow(1 - t, 1.45) * 1.15;
          d.mesh.position.set(x, d.baseY + height, z);
          if (t < 0.45) d.mesh.rotateOnAxis(d.spinAxis, d.spinSpeed * 0.016);
          else {
            const alpha = Math.min((t - 0.45) / 0.5, 1);
            d.mesh.rotateOnAxis(d.spinAxis, d.spinSpeed * 0.016 * (1 - alpha));
            d.mesh.quaternion.slerp(d.targetQuat, 0.14 + alpha * 0.22);
          }
          if (t >= 1) { d.mesh.position.set(d.targetX, d.baseY, d.targetZ); d.mesh.quaternion.copy(d.targetQuat); }
        });
        if (t >= 1) {
          const cb = diceAnimState.onDone; diceAnimState = null; if (cb) cb();
        }
      }

      renderer.render(scene, camera);
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);

    return { applyTheme, localAvatar, createAvatar, scene, launchDiceOnTable, clearTableDice };
  })();

  // --- Dice Engine ---
  function rollSingleDie(sides) {
    if (window.crypto && window.crypto.getRandomValues) {
      const arr = new Uint32Array(1); const maxValid = Math.floor(0xffffffff / sides) * sides; let val;
      do { window.crypto.getRandomValues(arr); val = arr[0]; } while (val >= maxValid);
      return (val % sides) + 1;
    }
    return Math.floor(Math.random() * sides) + 1;
  }

  function executeFormula(rawFormula, modeOverride = null) {
    const clean = rawFormula.replace(/\s+/g, '').toLowerCase();
    if (!clean) return null;
    const tokens = clean.match(/[+-]?[^+-]+/g);
    if (!tokens) return null;
    const diceResults = []; let modSum = 0;

    for (const token of tokens) {
      const sign = token.startsWith('-') ? -1 : 1;
      const body = token.replace(/^[+-]/, '');
      const m = body.match(/^(\d*)d(\d+)(?:(kh|kl)(\d+))?$/);
      if (m) {
        const count = Math.min(Math.max(parseInt(m[1] || '1', 10), 1), 12);
        const sides = Math.min(Math.max(parseInt(m[2], 10), 2), 1000);
        const keepType = m[3] || null;
        const keepCount = m[4] ? Math.min(parseInt(m[4], 10), count) : null;

        if (!keepType && count === 1 && sides === 20 && (modeOverride === 'adv' || modeOverride === 'dis')) {
          const r1 = rollSingleDie(20); const r2 = rollSingleDie(20);
          const chosen = modeOverride === 'adv' ? Math.max(r1, r2) : Math.min(r1, r2);
          diceResults.push({ sides: 20, value: r1, dropped: r1 !== chosen, sign });
          diceResults.push({ sides: 20, value: r2, dropped: r2 !== chosen || r1 === r2, sign });
          continue;
        }
        if (!keepType && count === 1 && sides === 100 && (modeOverride === 'adv' || modeOverride === 'dis')) {
          const base = rollSingleDie(100); const u = base % 10; const bt = Math.floor(base / 10) % 10; const et = rollSingleDie(10) - 1;
          const c1 = (bt === 0 && u === 0) ? 100 : bt * 10 + u; const c2 = (et === 0 && u === 0) ? 100 : et * 10 + u;
          const chosen = modeOverride === 'adv' ? Math.min(c1, c2) : Math.max(c1, c2);
          diceResults.push({ sides: 100, value: c1, dropped: c1 !== chosen, sign });
          diceResults.push({ sides: 100, value: c2, dropped: c2 !== chosen || c1 === c2, sign });
          continue;
        }
        const rolled = [];
        for (let i = 0; i < count; i++) rolled.push({ sides, value: rollSingleDie(sides), dropped: false, sign });
        if (keepType && keepCount) {
          const idxList = rolled.map((r, i) => ({ i, v: r.value })).sort((a, b) => keepType === 'kh' ? b.v - a.v : a.v - b.v);
          const keep = new Set(idxList.slice(0, keepCount).map((x) => x.i));
          rolled.forEach((r, i) => { if (!keep.has(i)) r.dropped = true; });
        }
        diceResults.push(...rolled);
      } else if (/^\d+$/.test(body)) modSum += sign * parseInt(body, 10);
      else return null;
    }

    if (diceResults.length === 0 && modSum === 0) return null;
    const total = diceResults.reduce((acc, d) => acc + (d.dropped ? 0 : d.value * d.sign), 0) + modSum;
    let crit = null;
    const active = diceResults.filter((d) => !d.dropped);
    if (active.length === 1) {
      if (active[0].sides === 20) { if (active[0].value === 20) crit = 'success'; else if (active[0].value === 1) crit = 'fail'; }
      else if (active[0].sides === 100) { if (active[0].value <= 5) crit = 'success'; else if (active[0].value >= 96) crit = 'fail'; }
    }
    return { formula: rawFormula, dice: diceResults, modifier: modSum, total, crit };
  }

  function displayRoll(payload, isRemote = false) {
    el.resultBanner.classList.remove('hidden');
    el.critBadge.classList.add('hidden');
    el.critBadge.classList.remove('success', 'fail');
    el.resultWho.textContent = payload.playerName;
    el.resultFormula.textContent = payload.secret && isRemote ? '暗骰' : payload.formula;

    if (payload.secret && isRemote) {
      World3D.clearTableDice();
      el.resultDetail.textContent = '仅投掷者本人可见';
      el.resultTotal.textContent = '??';
      SFX.play('roll', 1);
      return;
    }

    el.resultDetail.textContent = '投掷中...';
    el.resultTotal.textContent = '...';
    SFX.play('roll', payload.dice.length || 1);

    World3D.launchDiceOnTable(
      payload.dice,
      payload.ox ?? state.pos.x,
      payload.oz ?? state.pos.z,
      payload.oyaw ?? state.yaw,
      () => {
        const parts = payload.dice.map((d) => (d.dropped ? `(${d.value})` : `${d.sign < 0 ? '-' : ''}${d.value}`));
        let txt = `[ ${parts.join(', ')} ]`;
        if (payload.modifier !== 0) txt += ` ${payload.modifier > 0 ? '+' : ''}${payload.modifier}`;
        el.resultDetail.textContent = txt;
        el.resultTotal.textContent = payload.total;
        if (payload.crit === 'success') {
          el.critBadge.textContent = '大成功'; el.critBadge.className = 'crit-tag success'; SFX.play('crit-success');
        } else if (payload.crit === 'fail') {
          el.critBadge.textContent = '大失败'; el.critBadge.className = 'crit-tag fail'; SFX.play('crit-fail');
        }
      }
    );
  }

  function appendLog(payload, isRemote = false) {
    const empty = el.rollLogList.querySelector('.log-empty');
    if (empty) empty.remove();
    const li = document.createElement('li');
    li.className = 'log-item';
    li.style.borderLeftColor = payload.playerColor || '#e0b86b';
    const time = new Date(payload.ts).toLocaleTimeString('zh-CN', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
    li.innerHTML = payload.secret && isRemote
      ? `<div class="log-item-top"><span>${escapeHtml(payload.playerName)}</span><span>${time}</span></div><div class="log-item-mid"><span class="log-item-formula">暗骰</span><span class="log-item-total">??</span></div>`
      : `<div class="log-item-top"><span>${escapeHtml(payload.playerName)}${payload.secret ? ' 🔒' : ''}</span><span>${time}</span></div><div class="log-item-mid"><span class="log-item-formula">${escapeHtml(payload.formula)}</span><span class="log-item-total">${payload.total}</span></div>`;
    el.rollLogList.prepend(li);
    while (el.rollLogList.children.length > 50) el.rollLogList.lastElementChild.remove();
  }

  function triggerRoll(formulaStr) {
    const res = executeFormula(formulaStr, state.mode);
    if (!res) { showToast('公式格式有误，如 1d20+5'); return; }
    const payload = {
      type: 'roll',
      senderId: clientId,
      playerName: state.playerName.trim() || '旅人',
      playerColor: state.playerColor,
      formula: res.formula,
      dice: res.dice,
      modifier: res.modifier,
      total: res.total,
      crit: res.crit,
      secret: state.secret,
      ox: Number(state.pos.x.toFixed(2)),
      oz: Number(state.pos.z.toFixed(2)),
      oyaw: Number(state.yaw.toFixed(2)),
      ts: Date.now()
    };
    displayRoll(payload, false);
    appendLog(payload, false);
    broadcastMessage(payload);
  }

  // --- Multiplayer Sync ---
  function setConnStatus(status, label) {
    el.connStatus.classList.remove('connected', 'offline');
    if (status === 'connected') el.connStatus.classList.add('connected');
    else if (status === 'offline') el.connStatus.classList.add('offline');
    el.connStatus.querySelector('.status-label').textContent = label;
  }

  function updateRoster() {
    const now = Date.now();
    for (const [id, peer] of state.peers.entries()) {
      if (now - peer.lastSeen > 25000) {
        if (peer.avatar) World3D.scene.remove(peer.avatar.root);
        state.peers.delete(id);
      }
    }
    const list = [{ name: state.playerName + ' (我)', color: state.playerColor }];
    for (const peer of state.peers.values()) list.push({ name: peer.name, color: peer.color });
    el.onlineCount.textContent = list.length;
    el.rosterChips.innerHTML = list.map((p) => `<span class="roster-chip"><span class="dot" style="background:${p.color}"></span>${escapeHtml(p.name)}</span>`).join('');
  }

  function broadcastState(type = 'move') {
    broadcastMessage({
      type,
      senderId: clientId,
      name: state.playerName,
      color: state.playerColor,
      x: Number(state.pos.x.toFixed(2)),
      y: Number(state.pos.y.toFixed(2)),
      z: Number(state.pos.z.toFixed(2)),
      yaw: Number(state.yaw.toFixed(2)),
      moving: state.isMoving,
      crouching: state.crouching,
      ts: Date.now()
    });
  }

  function broadcastMessage(msg) {
    const str = JSON.stringify(msg);
    if (state.bc) state.bc.postMessage(msg);
    if (state.mqttClient && state.mqttClient.connected) {
      state.mqttClient.publish(`trpg-3d-room/v2/${state.roomId}`, str, { qos: 0 });
    }
  }

  function handleIncoming(msg) {
    if (!msg || msg.senderId === clientId) return;
    if (msg.type === 'hello' || msg.type === 'move') {
      let peer = state.peers.get(msg.senderId);
      const isNew = !peer;
      if (!peer) {
        const avatar = World3D.createAvatar(msg.name || '旅人', msg.color || '#4cd495', true);
        avatar.root.position.set(msg.x || 0, msg.y || 0, msg.z || 5);
        World3D.scene.add(avatar.root);
        peer = {
          name: msg.name || '旅人', color: msg.color || '#4cd495',
          x: msg.x || 0, y: msg.y || 0, z: msg.z || 5, yaw: msg.yaw || 0,
          targetX: msg.x || 0, targetY: msg.y || 0, targetZ: msg.z || 5, targetYaw: msg.yaw || 0,
          moving: Boolean(msg.moving), crouching: Boolean(msg.crouching),
          avatar, lastSeen: Date.now()
        };
        state.peers.set(msg.senderId, peer);
        updateRoster();
      } else {
        if (peer.name !== msg.name || peer.color !== msg.color || peer.crouching !== Boolean(msg.crouching)) {
          peer.name = msg.name || peer.name;
          peer.color = msg.color || peer.color;
          peer.crouching = Boolean(msg.crouching);
          peer.avatar.updateAppearance(peer.name, peer.color, peer.crouching);
          updateRoster();
        }
        peer.targetX = msg.x ?? peer.targetX;
        peer.targetY = msg.y ?? peer.targetY;
        peer.targetZ = msg.z ?? peer.targetZ;
        peer.targetYaw = msg.yaw ?? peer.targetYaw;
        peer.moving = Boolean(msg.moving);
        peer.lastSeen = Date.now();
      }
      if (isNew || msg.type === 'hello') broadcastState('move');
    } else if (msg.type === 'roll') {
      displayRoll(msg, true);
      appendLog(msg, true);
    }
  }

  function connectRoom(roomId) {
    state.roomId = roomId.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16) || generateRoomCode();
    el.roomDisplay.textContent = state.roomId;
    const url = new URL(window.location.href);
    url.searchParams.set('room', state.roomId);
    window.history.replaceState({}, '', url);

    for (const peer of state.peers.values()) { if (peer.avatar) World3D.scene.remove(peer.avatar.root); }
    state.peers.clear();
    updateRoster();

    if (state.bc) state.bc.close();
    if ('BroadcastChannel' in window) {
      state.bc = new BroadcastChannel(`trpg3d_v2_${state.roomId}`);
      state.bc.onmessage = (e) => handleIncoming(e.data);
    }
    if (state.mqttClient) { try { state.mqttClient.end(true); } catch (_) {} }
    if (typeof mqtt === 'undefined') { setConnStatus('offline', '仅本地'); return; }

    setConnStatus('connecting', '连接中');
    const broker = BROKER_URLS[state.brokerIndex % BROKER_URLS.length];
    const client = mqtt.connect(broker, { clientId: 'r3d3_' + Math.random().toString(16).slice(2, 10), clean: true, connectTimeout: 8000, reconnectPeriod: 4000 });
    state.mqttClient = client;

    client.on('connect', () => {
      setConnStatus('connected', '已同步');
      client.subscribe(`trpg-3d-room/v2/${state.roomId}`, (err) => { if (!err) broadcastState('hello'); });
    });
    client.on('message', (_t, payload) => { try { handleIncoming(JSON.parse(payload.toString())); } catch (_) {} });
    client.on('reconnect', () => setConnStatus('connecting', '重连中'));
    client.on('error', () => { state.brokerIndex++; setConnStatus('offline', '网络波动'); });
  }

  function generateRoomCode() {
    const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    return Array.from({ length: 6 }, () => c[Math.floor(Math.random() * c.length)]).join('');
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }
  let toastTimer = null;
  function showToast(msg) {
    el.toast.textContent = msg; el.toast.classList.remove('hidden');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.toast.classList.add('hidden'), 2300);
  }
  function toggleViewMode() {
    state.viewMode = state.viewMode === 'third' ? 'first' : 'third';
    el.viewModeLabel.textContent = state.viewMode === 'third' ? '第三人称' : '第一人称';
    showToast(`已切换为${el.viewModeLabel.textContent}`);
  }
  function applyThemeUI() {
    document.body.classList.toggle('theme-mono', state.theme === 'mono');
    document.body.classList.toggle('theme-timber', state.theme !== 'mono');
    el.themeLabel.textContent = state.theme === 'mono' ? '黑白极简' : '海滨日光';
    World3D.applyTheme(state.theme);
  }
  function applyHandModeUI() {
    document.body.classList.remove('hand-split', 'hand-right', 'hand-left');
    document.body.classList.add(`hand-${state.handMode}`);
    const labels = { split: '双手', right: '全右手', left: '全左手' };
    el.handModeLabel.textContent = labels[state.handMode] || '双手';
  }

  // --- UI Bindings ---
  el.btnToggleHand.addEventListener('click', () => {
    const order = ['split', 'right', 'left'];
    state.handMode = order[(order.indexOf(state.handMode) + 1) % order.length];
    localStorage.setItem('trpg3d_hand', state.handMode);
    applyHandModeUI();
    const hints = { split: '双手模式：左摇杆 · 右跳蹲', right: '全右手模式：摇杆与跳蹲全在右', left: '全左手模式：摇杆与跳蹲全在左' };
    showToast(hints[state.handMode]);
  });

  el.btnTopDrawer.addEventListener('click', () => {
    const open = el.topDrawer.classList.toggle('hidden');
    el.topArrow.textContent = open ? '▼' : '▲';
    el.btnTopDrawer.setAttribute('aria-expanded', String(!open));
    if (!open) el.logDrawer.classList.add('hidden');
  });

  el.btnToggleLog.addEventListener('click', () => {
    const hidden = el.logDrawer.classList.toggle('hidden');
    if (!hidden) {
      el.topDrawer.classList.add('hidden');
      el.topArrow.textContent = '▼';
    }
  });

  el.btnCollapseDice.addEventListener('click', () => {
    el.dicePopup.classList.add('hidden');
    el.btnExpandDice.classList.remove('hidden');
  });
  el.btnExpandDice.addEventListener('click', () => {
    el.dicePopup.classList.remove('hidden');
    el.btnExpandDice.classList.add('hidden');
  });

  el.btnToggleView.addEventListener('click', toggleViewMode);
  el.btnToggleTheme.addEventListener('click', () => {
    state.theme = state.theme === 'timber' ? 'mono' : 'timber';
    localStorage.setItem('trpg3d_theme', state.theme);
    applyThemeUI();
  });
  el.btnClearLog.addEventListener('click', () => { el.rollLogList.innerHTML = '<li class="log-empty">记录已清空</li>'; });

  el.playerNameInput.value = state.playerName;
  el.btnCycleColor.style.background = state.playerColor;
  el.playerNameInput.addEventListener('input', () => {
    state.playerName = el.playerNameInput.value || '旅人';
    localStorage.setItem('trpg3d_name', state.playerName);
    World3D.localAvatar.updateAppearance(state.playerName, state.playerColor);
    updateRoster(); broadcastState('move');
  });
  el.btnCycleColor.addEventListener('click', () => {
    state.playerColor = AVATAR_COLORS[(AVATAR_COLORS.indexOf(state.playerColor) + 1) % AVATAR_COLORS.length];
    el.btnCycleColor.style.background = state.playerColor;
    localStorage.setItem('trpg3d_color', state.playerColor);
    World3D.localAvatar.updateAppearance(state.playerName, state.playerColor);
    updateRoster(); broadcastState('move');
  });

  el.diceGrid.querySelectorAll('.die-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      const f = `${state.qty}d${btn.getAttribute('data-sides')}`;
      el.formulaInput.value = f;
      triggerRoll(f);
    });
  });
  document.querySelectorAll('[data-qty]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.qty = Number(btn.getAttribute('data-qty'));
      document.querySelectorAll('[data-qty]').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });
  el.modeAdv.addEventListener('click', () => {
    state.mode = state.mode === 'adv' ? null : 'adv';
    el.modeAdv.classList.toggle('active', state.mode === 'adv'); el.modeDis.classList.remove('active');
  });
  el.modeDis.addEventListener('click', () => {
    state.mode = state.mode === 'dis' ? null : 'dis';
    el.modeDis.classList.toggle('active', state.mode === 'dis'); el.modeAdv.classList.remove('active');
  });
  el.modeSecret.addEventListener('click', () => {
    state.secret = !state.secret; el.modeSecret.classList.toggle('active', state.secret);
  });

  el.btnRollFormula.addEventListener('click', () => triggerRoll(el.formulaInput.value.trim() || `${state.qty}d20`));
  el.formulaInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') triggerRoll(el.formulaInput.value.trim() || `${state.qty}d20`);
  });

  el.soundLabel.textContent = state.soundEnabled ? '已开启' : '已静音';
  el.btnSoundToggle.addEventListener('click', () => {
    state.soundEnabled = !state.soundEnabled;
    localStorage.setItem('trpg3d_sound', String(state.soundEnabled));
    el.soundLabel.textContent = state.soundEnabled ? '已开启' : '已静音';
    if (state.soundEnabled) SFX.play('roll', 1);
  });

  el.btnCopyInvite.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(window.location.href); showToast('已复制海滨别墅邀请链接'); }
    catch (_) { showToast(`房间号：${state.roomId}`); }
  });

  el.btnSwitchRoom.addEventListener('click', () => {
    el.roomCodeInput.value = state.roomId; el.roomModal.classList.remove('hidden'); el.roomCodeInput.focus();
  });
  el.btnRandomRoom.addEventListener('click', () => { el.roomCodeInput.value = generateRoomCode(); });
  el.btnCancelRoom.addEventListener('click', () => el.roomModal.classList.add('hidden'));
  el.btnConfirmRoom.addEventListener('click', () => {
    const next = el.roomCodeInput.value.trim();
    if (next) { el.roomModal.classList.add('hidden'); connectRoom(next); showToast(`已进入房间 ${state.roomId}`); }
  });

  let lastSent = { x: state.pos.x, y: 0, z: state.pos.z, yaw: state.yaw, moving: false, crouching: false, ts: 0 };
  setInterval(() => {
    const now = Date.now();
    const moved =
      Math.abs(state.pos.x - lastSent.x) > 0.03 ||
      Math.abs(state.pos.y - lastSent.y) > 0.03 ||
      Math.abs(state.pos.z - lastSent.z) > 0.03 ||
      Math.abs(state.yaw - lastSent.yaw) > 0.04 ||
      state.isMoving !== lastSent.moving ||
      state.crouching !== lastSent.crouching;

    if (moved || now - lastSent.ts > 2500) {
      broadcastState('move');
      lastSent = { x: state.pos.x, y: state.pos.y, z: state.pos.z, yaw: state.yaw, moving: state.isMoving, crouching: state.crouching, ts: now };
    }
    updateRoster();
  }, 100);

  applyThemeUI();
  applyHandModeUI();
  const params = new URLSearchParams(window.location.search);
  connectRoom(params.get('room') || generateRoomCode());
})();
