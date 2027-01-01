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

  const clientId = 'u_' + Math.random().toString(36).slice(2, 10);
  const spawnAngle = Math.random() * Math.PI * 2;
  const spawnRadius = 5.4;

  const state = {
    roomId: '',
    playerName: localStorage.getItem('trpg3d_name') || `旅人${Math.floor(10 + Math.random() * 89)}`,
    playerColor: localStorage.getItem('trpg3d_color') || AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
    theme: localStorage.getItem('trpg3d_theme') || 'timber', // 'timber' | 'mono'
    viewMode: 'third', // 'third' | 'first'
    soundEnabled: localStorage.getItem('trpg3d_sound') !== 'false',
    qty: 1,
    mode: null,
    secret: false,
    // Local avatar transform
    pos: { x: Math.cos(spawnAngle) * spawnRadius, z: Math.sin(spawnAngle) * spawnRadius },
    yaw: spawnAngle + Math.PI, // face inward toward the central table
    pitch: -0.32,
    camDist: 5.4,
    walkPhase: 0,
    isMoving: false,
    // Peers: id -> { name, color, x, z, yaw, moving, targetX, targetZ, targetYaw, mesh, lastSeen }
    peers: new Map(),
    mqttClient: null,
    brokerIndex: 0,
    bc: null
  };

  const el = {
    canvas: document.getElementById('world-canvas'),
    connStatus: document.getElementById('connection-status'),
    onlineCount: document.getElementById('online-count'),
    playerNameInput: document.getElementById('player-name-input'),
    btnCycleColor: document.getElementById('btn-cycle-color'),
    btnToggleView: document.getElementById('btn-toggle-view'),
    viewModeLabel: document.getElementById('view-mode-label'),
    btnToggleTheme: document.getElementById('btn-toggle-theme'),
    themeLabel: document.getElementById('theme-label'),
    btnSwitchRoom: document.getElementById('btn-switch-room'),
    roomDisplay: document.getElementById('room-code-display'),
    btnCopyInvite: document.getElementById('btn-copy-invite'),
    btnToggleLog: document.getElementById('btn-toggle-log'),
    logDrawer: document.getElementById('log-drawer'),
    btnSoundToggle: document.getElementById('btn-sound-toggle'),
    iconSoundOn: document.getElementById('icon-sound-on'),
    iconSoundOff: document.getElementById('icon-sound-off'),
    resultBanner: document.getElementById('result-banner'),
    resultWho: document.getElementById('result-who'),
    resultFormula: document.getElementById('result-formula'),
    resultDetail: document.getElementById('result-detail'),
    critBadge: document.getElementById('crit-badge'),
    resultTotal: document.getElementById('result-total'),
    joystickBase: document.getElementById('joystick-base'),
    joystickKnob: document.getElementById('joystick-knob'),
    diceGrid: document.getElementById('dice-grid'),
    modeAdv: document.getElementById('mode-adv'),
    modeDis: document.getElementById('mode-dis'),
    modeSecret: document.getElementById('mode-secret'),
    formulaInput: document.getElementById('formula-input'),
    btnRollFormula: document.getElementById('btn-roll-formula'),
    rosterChips: document.getElementById('roster-chips'),
    rollLogList: document.getElementById('roll-log-list'),
    btnClearLog: document.getElementById('btn-clear-log'),
    roomModal: document.getElementById('room-modal'),
    roomCodeInput: document.getElementById('room-code-input'),
    btnRandomRoom: document.getElementById('btn-random-room'),
    btnCancelRoom: document.getElementById('btn-cancel-room'),
    btnConfirmRoom: document.getElementById('btn-confirm-room'),
    toast: document.getElementById('toast')
  };

  // --- SVG Icons for Dice Buttons ---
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

  // --- Web Audio Tactile Dice Sounds ---
  let audioCtx = null;
  let noiseBuffer = null;

  function ensureAudioContext() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!audioCtx) audioCtx = new AC();
    if (!noiseBuffer && audioCtx) {
      const len = Math.floor(audioCtx.sampleRate * 0.08);
      noiseBuffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.25));
      }
    }
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  }

  window.addEventListener('pointerdown', () => {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    try {
      const b = ctx.createBuffer(1, 1, 22050);
      const s = ctx.createBufferSource();
      s.buffer = b;
      s.connect(ctx.destination);
      s.start(0);
    } catch (_) {}
  }, { capture: true, passive: true, once: true });

  function scheduleClack(ctx, startAt, intensity = 1.0, pitch = 1.0) {
    if (noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime((1900 + Math.random() * 650) * pitch, startAt);
      filter.Q.setValueAtTime(2.3, startAt);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, startAt);
      g.gain.linearRampToValueAtTime(0.42 * intensity, startAt + 0.002);
      g.gain.exponentialRampToValueAtTime(0.001, startAt + 0.028);
      src.connect(filter);
      filter.connect(g);
      g.connect(ctx.destination);
      src.start(startAt);
      src.stop(startAt + 0.032);
    }
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime((310 + Math.random() * 140) * pitch, startAt);
    osc.frequency.exponentialRampToValueAtTime(95 * pitch, startAt + 0.044);
    og.gain.setValueAtTime(0.001, startAt);
    og.gain.linearRampToValueAtTime(0.28 * intensity, startAt + 0.002);
    og.gain.exponentialRampToValueAtTime(0.001, startAt + 0.048);
    osc.connect(og);
    og.connect(ctx.destination);
    osc.start(startAt);
    osc.stop(startAt + 0.052);
  }

  async function playDiceSound(type = 'roll', count = 1, intensityScale = 1.0) {
    if (!state.soundEnabled) return;
    try {
      const ctx = ensureAudioContext();
      if (!ctx) return;
      if (ctx.state === 'suspended') await ctx.resume();
      const now = ctx.currentTime + 0.005;

      if (type === 'roll') {
        const hits = Math.min(Math.max(count + 1, 2), 4);
        for (let i = 0; i < hits; i++) {
          scheduleClack(ctx, now + i * 0.042, (0.75 + Math.random() * 0.25) * intensityScale, 1.05);
        }
      } else if (type === 'bounce') {
        const hits = Math.min(count, 3);
        for (let i = 0; i < hits; i++) {
          scheduleClack(ctx, now + i * 0.032, (0.85 - i * 0.18) * intensityScale, 0.94);
        }
      } else if (type === 'settle') {
        scheduleClack(ctx, now, 0.35 * intensityScale, 0.85);
      } else if (type === 'crit-success') {
        [523.25, 659.25, 783.99, 987.77].forEach((freq, i) => {
          const t0 = now + i * 0.065;
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = 'sine';
          o.frequency.setValueAtTime(freq, t0);
          g.gain.setValueAtTime(0.001, t0);
          g.gain.linearRampToValueAtTime(0.11, t0 + 0.01);
          g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.45);
          o.connect(g);
          g.connect(ctx.destination);
          o.start(t0);
          o.stop(t0 + 0.5);
        });
      } else if (type === 'crit-fail') {
        [196.0, 146.83].forEach((freq, i) => {
          const t0 = now + i * 0.13;
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = 'triangle';
          o.frequency.setValueAtTime(freq, t0);
          g.gain.setValueAtTime(0.001, t0);
          g.gain.linearRampToValueAtTime(0.14, t0 + 0.008);
          g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.24);
          o.connect(g);
          g.connect(ctx.destination);
          o.start(t0);
          o.stop(t0 + 0.26);
        });
      }
    } catch (_) {}
  }

  // --- Three.js 3D Room, Avatars & Table Dice ---
  const TABLE_RADIUS = 3.1;
  const TABLE_TOP_Y = 0.96;
  const ROOM_BOUND = 10.6;
  const PLAYER_MIN_R = 3.85;

  const World3D = (() => {
    const renderer = new THREE.WebGLRenderer({ canvas: el.canvas, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x16120e);
    scene.fog = new THREE.Fog(0x16120e, 14, 30);

    const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 60);

    // Lighting
    const hemiLight = new THREE.HemisphereLight(0xfff1d6, 0x2c241b, 0.72);
    scene.add(hemiLight);

    const mainLight = new THREE.PointLight(0xffd79a, 1.35, 28, 1.2);
    mainLight.position.set(0, 5.4, 0);
    mainLight.castShadow = true;
    mainLight.shadow.mapSize.set(1024, 1024);
    scene.add(mainLight);

    const fillLight = new THREE.DirectionalLight(0xffffff, 0.35);
    fillLight.position.set(7, 9, 6);
    scene.add(fillLight);

    // --- Room Architecture ---
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x241e18, roughness: 0.9, metalness: 0.05 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const gridHelper = new THREE.GridHelper(24, 24, 0x45382b, 0x2e261e);
    gridHelper.position.y = 0.005;
    scene.add(gridHelper);

    // Walls
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x2b231c, roughness: 0.92 });
    const wallCoords = [
      [0, 3.0, -12, 0],
      [0, 3.0, 12, Math.PI],
      [-12, 3.0, 0, Math.PI / 2],
      [12, 3.0, 0, -Math.PI / 2]
    ];
    wallCoords.forEach(([x, y, z, ry]) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(24, 6.0, 0.4), wallMat);
      wall.position.set(x, y, z);
      wall.rotation.y = ry;
      wall.receiveShadow = true;
      scene.add(wall);
    });

    // Corner Pillars & Sconces
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x3b2f24, roughness: 0.85 });
    const sconceMat = new THREE.MeshBasicMaterial({ color: 0xffd28a });
    [[-11.2, -11.2], [11.2, -11.2], [-11.2, 11.2], [11.2, 11.2]].forEach(([px, pz]) => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 6.0, 1.1), pillarMat);
      pillar.position.set(px, 3.0, pz);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      scene.add(pillar);
    });

    // Sconce beacons on walls
    const sconcePositions = [[0, 2.7, -11.7], [0, 2.7, 11.7], [-11.7, 2.7, 0], [11.7, 2.7, 0]];
    sconcePositions.forEach(([sx, sy, sz]) => {
      const glow = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.45, 0.28), sconceMat);
      glow.position.set(sx, sy, sz);
      scene.add(glow);
    });

    // Central Gaming Table (Octagonal Wood Rim + Felt/Slate Dice Surface)
    const tableGroup = new THREE.Group();
    const tableRimMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.72 });
    const tableSurfaceMat = new THREE.MeshStandardMaterial({ color: 0x1e382b, roughness: 0.92 });
    const pedestalMat = new THREE.MeshStandardMaterial({ color: 0x3a2415, roughness: 0.85 });

    const tableBase = new THREE.Mesh(new THREE.CylinderGeometry(TABLE_RADIUS + 0.18, TABLE_RADIUS + 0.18, 0.16, 8), tableRimMat);
    tableBase.position.y = TABLE_TOP_Y - 0.08;
    tableBase.castShadow = true;
    tableBase.receiveShadow = true;
    tableGroup.add(tableBase);

    const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(TABLE_RADIUS - 0.15, TABLE_RADIUS - 0.15, 0.03, 8), tableSurfaceMat);
    tableTop.position.y = TABLE_TOP_Y - 0.005;
    tableTop.receiveShadow = true;
    tableGroup.add(tableTop);

    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.35, TABLE_TOP_Y - 0.12, 8), pedestalMat);
    pedestal.position.y = (TABLE_TOP_Y - 0.12) / 2;
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;
    tableGroup.add(pedestal);

    // Hanging Chandelier above the table
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.8, 6), pedestalMat);
    chain.position.set(0, 6.4, 0);
    tableGroup.add(chain);

    const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.85, 0.45, 8, 1, true), tableRimMat);
    lampShade.position.set(0, 5.15, 0);
    tableGroup.add(lampShade);

    const lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 12), sconceMat);
    lampBulb.position.set(0, 4.98, 0);
    tableGroup.add(lampBulb);

    scene.add(tableGroup);

    // Theme switching: Timber vs Monochrome
    function applyTheme(theme) {
      if (theme === 'mono') {
        scene.background.setHex(0xe9e9e9);
        scene.fog.color.setHex(0xe9e9e9);
        hemiLight.color.setHex(0xffffff);
        hemiLight.groundColor.setHex(0x888888);
        mainLight.color.setHex(0xffffff);
        floorMat.color.setHex(0xf3f3f3);
        wallMat.color.setHex(0xdcdcdc);
        pillarMat.color.setHex(0x222222);
        sconceMat.color.setHex(0x111111);
        tableRimMat.color.setHex(0x222222);
        tableSurfaceMat.color.setHex(0x121212);
        pedestalMat.color.setHex(0x333333);
      } else {
        scene.background.setHex(0x16120e);
        scene.fog.color.setHex(0x16120e);
        hemiLight.color.setHex(0xfff1d6);
        hemiLight.groundColor.setHex(0x2c241b);
        mainLight.color.setHex(0xffd79a);
        floorMat.color.setHex(0x241e18);
        wallMat.color.setHex(0x2b231c);
        pillarMat.color.setHex(0x3b2f24);
        sconceMat.color.setHex(0xffd28a);
        tableRimMat.color.setHex(0x5c3a21);
        tableSurfaceMat.color.setHex(0x1e382b);
        pedestalMat.color.setHex(0x3a2415);
      }
    }

    // --- 3D Avatar Factory ---
    function createNameTagSprite(name, color) {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 64;
      const ctx = c.getContext('2d');
      ctx.fillStyle = 'rgba(15, 15, 15, 0.78)';
      ctx.beginPath();
      ctx.roundRect(12, 10, 232, 44, 22);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 24px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(name.slice(0, 10), 128, 33);

      const tex = new THREE.CanvasTexture(c);
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
      const sprite = new THREE.Sprite(mat);
      sprite.scale.set(1.5, 0.375, 1);
      sprite.position.y = 2.25;
      return sprite;
    }

    function createAvatar(name, colorHex) {
      const root = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(colorHex), roughness: 0.55 });
      const darkMat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.7 });
      const skinMat = new THREE.MeshStandardMaterial({ color: 0xf0d5be, roughness: 0.65 });

      // Legs
      const legGeo = new THREE.BoxGeometry(0.18, 0.55, 0.18);
      const legL = new THREE.Mesh(legGeo, darkMat);
      legL.position.set(-0.12, 0.275, 0);
      legL.castShadow = true;
      const legR = new THREE.Mesh(legGeo, darkMat);
      legR.position.set(0.12, 0.275, 0);
      legR.castShadow = true;

      // Torso
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.62, 0.28), bodyMat);
      torso.position.y = 0.88;
      torso.castShadow = true;

      // Arms
      const armGeo = new THREE.BoxGeometry(0.15, 0.52, 0.16);
      const armL = new THREE.Mesh(armGeo, bodyMat);
      armL.position.set(-0.34, 0.88, 0);
      armL.castShadow = true;
      const armR = new THREE.Mesh(armGeo, bodyMat);
      armR.position.set(0.34, 0.88, 0);
      armR.castShadow = true;

      // Head + eyes facing -Z (forward direction when yaw=0)
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), skinMat);
      head.position.y = 1.46;
      head.castShadow = true;

      const eyeGeo = new THREE.BoxGeometry(0.06, 0.07, 0.04);
      const eyeL = new THREE.Mesh(eyeGeo, darkMat);
      eyeL.position.set(-0.1, 1.48, -0.21);
      const eyeR = new THREE.Mesh(eyeGeo, darkMat);
      eyeR.position.set(0.1, 1.48, -0.21);

      // Floor ring
      const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(colorHex), transparent: true, opacity: 0.65, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.44, 24), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.02;

      const nameSprite = createNameTagSprite(name, colorHex);
      root.add(legL, legR, torso, armL, armR, head, eyeL, eyeR, ring, nameSprite);

      return {
        root, legL, legR, armL, armR, bodyMat, ringMat, nameSprite,
        updateAppearance(newName, newColor) {
          bodyMat.color.set(newColor);
          ringMat.color.set(newColor);
          root.remove(this.nameSprite);
          this.nameSprite.material.map.dispose();
          this.nameSprite.material.dispose();
          this.nameSprite = createNameTagSprite(newName, newColor);
          root.add(this.nameSprite);
        },
        animateWalk(phase, moving) {
          const swing = moving ? Math.sin(phase) * 0.55 : 0;
          legL.rotation.x = swing;
          legR.rotation.x = -swing;
          armL.rotation.x = -swing * 0.8;
          armR.rotation.x = swing * 0.8;
        }
      };
    }

    const localAvatar = createAvatar(state.playerName, state.playerColor);
    localAvatar.nameSprite.visible = false; // Don't clutter own screen with own nametag
    scene.add(localAvatar.root);

    // --- 3D Polyhedral Dice Factory on Table ---
    const textureCache = new Map();
    function createFaceMaterial(label, darkDie) {
      const key = `${label}_${darkDie ? 'B' : 'W'}`;
      if (textureCache.has(key)) return textureCache.get(key);
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d');
      ctx.fillStyle = darkDie ? '#181818' : '#f7f7f7';
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = darkDie ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.16)';
      ctx.lineWidth = 6;
      ctx.strokeRect(8, 8, 240, 240);

      const text = String(label);
      ctx.fillStyle = darkDie ? '#ffffff' : '#111111';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const fontSize = text.length >= 3 ? 82 : text.length === 2 ? 104 : 124;
      ctx.font = `800 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.fillText(text, 128, 132);
      if (text === '6' || text === '9') ctx.fillRect(98, 186, 60, 8);

      const tex = new THREE.CanvasTexture(c);
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72, metalness: 0.0 });
      textureCache.set(key, mat);
      return mat;
    }

    function buildFacetedGeometry(polygons, radius, uvScale = 0.65, yBias = 0) {
      const positions = [];
      const normals = [];
      const uvs = [];
      const faceFrames = [];
      const geo = new THREE.BufferGeometry();
      let start = 0;

      polygons.forEach((poly, faceIdx) => {
        const pts = poly.map((p) => p.clone().normalize().multiplyScalar(radius));
        const normal = new THREE.Vector3().crossVectors(
          new THREE.Vector3().subVectors(pts[1], pts[0]),
          new THREE.Vector3().subVectors(pts[2], pts[0])
        ).normalize();
        const center = pts.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(pts.length);
        if (normal.dot(center) < 0) normal.negate();

        const vAxis = new THREE.Vector3().subVectors(pts[0], center).normalize();
        const uAxis = new THREE.Vector3().crossVectors(vAxis, normal).normalize();
        faceFrames.push({ normal: normal.clone(), up: vAxis.clone() });

        for (let i = 1; i < pts.length - 1; i++) {
          const tri = [pts[0], pts[i], pts[i + 1]];
          const te1 = new THREE.Vector3().subVectors(tri[1], tri[0]);
          const te2 = new THREE.Vector3().subVectors(tri[2], tri[0]);
          if (new THREE.Vector3().crossVectors(te1, te2).dot(normal) < 0) tri.reverse();
          tri.forEach((v) => {
            positions.push(v.x, v.y, v.z);
            normals.push(normal.x, normal.y, normal.z);
            const rel = new THREE.Vector3().subVectors(v, center);
            uvs.push(0.5 + (rel.dot(uAxis) / radius) * uvScale, 0.5 + yBias + (rel.dot(vAxis) / radius) * uvScale);
          });
        }
        const count = (pts.length - 2) * 3;
        geo.addGroup(start, count, faceIdx);
        start += count;
      });

      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      return { geo, faceFrames };
    }

    function extractPolys(threeGeo) {
      const pos = threeGeo.attributes.position;
      const groups = new Map();
      for (let i = 0; i < pos.count; i += 3) {
        const a = new THREE.Vector3().fromBufferAttribute(pos, i);
        const b = new THREE.Vector3().fromBufferAttribute(pos, i + 1);
        const c = new THREE.Vector3().fromBufferAttribute(pos, i + 2);
        const n = new THREE.Vector3().crossVectors(
          new THREE.Vector3().subVectors(b, a),
          new THREE.Vector3().subVectors(c, a)
        ).normalize();
        const k = `${n.x.toFixed(3)}_${n.y.toFixed(3)}_${n.z.toFixed(3)}`;
        if (!groups.has(k)) groups.set(k, { normal: n, verts: [] });
        groups.get(k).verts.push(a, b, c);
      }
      const polys = [];
      for (const { normal, verts } of groups.values()) {
        const uniq = [];
        verts.forEach((v) => { if (!uniq.some((u) => u.distanceToSquared(v) < 1e-4)) uniq.push(v); });
        const center = uniq.reduce((acc, v) => acc.add(v), new THREE.Vector3()).divideScalar(uniq.length);
        const ref = new THREE.Vector3().subVectors(uniq[0], center).normalize();
        const tan = new THREE.Vector3().crossVectors(normal, ref).normalize();
        uniq.sort((p, q) => {
          const dp = new THREE.Vector3().subVectors(p, center);
          const dq = new THREE.Vector3().subVectors(q, center);
          return Math.atan2(dp.dot(tan), dp.dot(ref)) - Math.atan2(dq.dot(tan), dq.dot(ref));
        });
        polys.push(uniq);
      }
      return polys;
    }

    const dieTemplates = {};
    function getDieTemplate(sides) {
      const s = Number(sides);
      if (dieTemplates[s]) return dieTemplates[s];
      const R = 0.28; // Tabletop scale!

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
        const built = buildFacetedGeometry([[v[0], v[2], v[1]], [v[0], v[1], v[3]], [v[0], v[3], v[2]], [v[1], v[2], v[3]]], R * 1.15, 0.45, -0.06);
        dieTemplates[4] = { ...built, labels: [1, 2, 3, 4], radius: 0.22 };
        return dieTemplates[4];
      }

      if (s === 8) {
        const built = buildFacetedGeometry(extractPolys(new THREE.OctahedronGeometry(R, 0)), R, 0.56);
        dieTemplates[8] = { ...built, labels: [1, 2, 3, 4, 5, 6, 7, 8], radius: 0.23 };
        return dieTemplates[8];
      }

      if (s === 10) {
        const H = 1.02;
        const h = H * 0.10557;
        const top = new THREE.Vector3(0, H, 0);
        const bot = new THREE.Vector3(0, -H, 0);
        const u = [];
        const l = [];
        for (let k = 0; k < 5; k++) {
          const a1 = (k * 2 * Math.PI) / 5;
          const a2 = ((k + 0.5) * 2 * Math.PI) / 5;
          u.push(new THREE.Vector3(Math.cos(a1), h, Math.sin(a1)));
          l.push(new THREE.Vector3(Math.cos(a2), -h, Math.sin(a2)));
        }
        const polys = [];
        for (let k = 0; k < 5; k++) {
          const n = (k + 1) % 5;
          polys.push([top, u[n], l[k], u[k]]);
          polys.push([bot, l[k], u[n], l[n]]);
        }
        const built = buildFacetedGeometry(polys, R, 0.65);
        dieTemplates[10] = { ...built, labels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], radius: 0.23 };
        return dieTemplates[10];
      }

      if (s === 12) {
        const built = buildFacetedGeometry(extractPolys(new THREE.DodecahedronGeometry(R, 0)), R, 0.68);
        dieTemplates[12] = { ...built, labels: Array.from({ length: 12 }, (_, i) => i + 1), radius: 0.24 };
        return dieTemplates[12];
      }

      const built = buildFacetedGeometry(extractPolys(new THREE.IcosahedronGeometry(R, 0)), R, 0.58);
      dieTemplates[20] = { ...built, labels: Array.from({ length: 20 }, (_, i) => i + 1), radius: 0.24 };
      return dieTemplates[20];
    }

    // Align winning face upward (+Y), oriented toward the thrower!
    function computeUpwardQuaternion(faceFrame, viewerYaw) {
      const worldNormal = new THREE.Vector3(0, 1, 0);
      const worldUp = new THREE.Vector3(-Math.sin(viewerYaw), 0, -Math.cos(viewerYaw)).normalize();
      const worldRight = new THREE.Vector3().crossVectors(worldUp, worldNormal).normalize();
      const worldBasis = new THREE.Matrix4().makeBasis(worldRight, worldUp, worldNormal);

      const n = faceFrame.normal.clone().normalize();
      const u = faceFrame.up.clone().normalize();
      const r = new THREE.Vector3().crossVectors(u, n).normalize();
      const localBasis = new THREE.Matrix4().makeBasis(r, u, n);

      return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().multiplyMatrices(worldBasis, localBasis.transpose()));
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

      // Basis oriented toward thrower so dice sit neatly in front of them on table center
      const fwdX = -Math.sin(originYaw);
      const fwdZ = -Math.cos(originYaw);
      const rightX = Math.cos(originYaw);
      const rightZ = -Math.sin(originYaw);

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
        const edges = new THREE.LineSegments(
          new THREE.EdgesGeometry(tmpl.geo, 12),
          new THREE.LineBasicMaterial({ color: vd.dark ? 0x666666 : 0x222222, transparent: true, opacity: 0.75 })
        );
        mesh.add(edges);

        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const localRight = (col - (cols - 1) / 2) * 0.65;
        const localFwd = (row - (rows - 1) / 2) * 0.65;

        const targetX = rightX * localRight - fwdX * localFwd + (Math.random() - 0.5) * 0.12;
        const targetZ = rightZ * localRight - fwdZ * localFwd + (Math.random() - 0.5) * 0.12;

        // Start slightly inward from the thrower avatar's hand
        const startX = originX * 0.62 + (Math.random() - 0.5) * 0.35;
        const startZ = originZ * 0.62 + (Math.random() - 0.5) * 0.35;

        mesh.position.set(startX, TABLE_TOP_Y + 0.75, startZ);
        mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        if (vd.dropped) mesh.scale.setScalar(0.82);

        scene.add(mesh);

        tableDice.push({
          mesh,
          startX,
          startZ,
          targetX,
          targetZ,
          baseY: TABLE_TOP_Y + tmpl.radius * 1.02,
          targetQuat: computeUpwardQuaternion(tmpl.faceFrames[0], originYaw),
          spinAxis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
          spinSpeed: 14 + Math.random() * 4,
          bouncePhase: Math.random() * 0.22
        });
      });

      diceAnimState = {
        startTime: performance.now(),
        duration: 1050,
        count,
        clack1: false,
        clack2: false,
        clack3: false,
        onDone
      };
    }

    function resize() {
      renderer.setSize(window.innerWidth, window.innerHeight);
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
    }
    window.addEventListener('resize', resize);
    resize();

    // --- Input Handling (Keyboard + Mouse Drag + Touch Joystick) ---
    const keys = new Set();
    const joyVec = { x: 0, y: 0 };

    window.addEventListener('keydown', (e) => {
      if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
      const k = e.key.toLowerCase();
      keys.add(k);
      if (k === 'v') toggleViewMode();
    });
    window.addEventListener('keyup', (e) => { keys.delete(e.key.toLowerCase()); });

    // Camera drag on canvas
    let draggingCam = false;
    let lastCamPtr = { x: 0, y: 0 };
    el.canvas.addEventListener('pointerdown', (e) => {
      draggingCam = true;
      lastCamPtr = { x: e.clientX, y: e.clientY };
    });
    window.addEventListener('pointermove', (e) => {
      if (!draggingCam) return;
      const dx = e.clientX - lastCamPtr.x;
      const dy = e.clientY - lastCamPtr.y;
      lastCamPtr = { x: e.clientX, y: e.clientY };
      state.yaw -= dx * 0.0055;
      state.pitch = Math.max(-1.1, Math.min(0.45, state.pitch - dy * 0.0045));
    });
    window.addEventListener('pointerup', () => { draggingCam = false; });

    el.canvas.addEventListener('wheel', (e) => {
      if (state.viewMode === 'third') {
        state.camDist = Math.max(3.0, Math.min(9.5, state.camDist + e.deltaY * 0.003));
      }
    }, { passive: true });

    // Virtual Joystick
    let joyPointerId = null;
    function updateJoystick(clientX, clientY) {
      const rect = el.joystickBase.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxR = rect.width * 0.36;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      el.joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
      joyVec.x = dx / maxR;
      joyVec.y = dy / maxR;
    }

    el.joystickBase.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      joyPointerId = e.pointerId;
      el.joystickBase.setPointerCapture(e.pointerId);
      updateJoystick(e.clientX, e.clientY);
    });
    el.joystickBase.addEventListener('pointermove', (e) => {
      if (e.pointerId === joyPointerId) updateJoystick(e.clientX, e.clientY);
    });
    const resetJoystick = (e) => {
      if (e.pointerId === joyPointerId) {
        joyPointerId = null;
        joyVec.x = 0;
        joyVec.y = 0;
        el.joystickKnob.style.transform = 'translate(0, 0)';
      }
    };
    el.joystickBase.addEventListener('pointerup', resetJoystick);
    el.joystickBase.addEventListener('pointercancel', resetJoystick);

    // --- Main Frame Loop ---
    let lastTime = performance.now();
    function tick(now) {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      // Movement input vector (forward = -Z in local yaw space)
      let moveFwd = -joyVec.y;
      let moveRight = joyVec.x;
      if (keys.has('w') || keys.has('arrowup')) moveFwd += 1;
      if (keys.has('s') || keys.has('arrowdown')) moveFwd -= 1;
      if (keys.has('d') || keys.has('arrowright')) moveRight += 1;
      if (keys.has('a') || keys.has('arrowleft')) moveRight -= 1;

      const mag = Math.hypot(moveFwd, moveRight);
      if (mag > 0.05) {
        const speed = keys.has('shift') ? 6.2 : 4.2;
        const nf = moveFwd / Math.max(1, mag);
        const nr = moveRight / Math.max(1, mag);

        const sinY = Math.sin(state.yaw);
        const cosY = Math.cos(state.yaw);
        const vx = (-sinY * nf + cosY * nr) * speed * dt;
        const vz = (-cosY * nf - sinY * nr) * speed * dt;

        let nx = Math.max(-ROOM_BOUND, Math.min(ROOM_BOUND, state.pos.x + vx));
        let nz = Math.max(-ROOM_BOUND, Math.min(ROOM_BOUND, state.pos.z + vz));

        // Central table circular collision
        const r = Math.hypot(nx, nz);
        if (r < PLAYER_MIN_R && r > 0.001) {
          nx = (nx / r) * PLAYER_MIN_R;
          nz = (nz / r) * PLAYER_MIN_R;
        }

        state.pos.x = nx;
        state.pos.z = nz;
        state.walkPhase += dt * 11;
        state.isMoving = true;
      } else {
        state.isMoving = false;
      }

      // Update local avatar mesh
      localAvatar.root.position.set(state.pos.x, 0, state.pos.z);
      localAvatar.root.rotation.y = state.yaw;
      localAvatar.root.visible = state.viewMode === 'third';
      localAvatar.animateWalk(state.walkPhase, state.isMoving);

      // Smoothly interpolate remote peers
      for (const peer of state.peers.values()) {
        if (!peer.avatar) continue;
        peer.x += (peer.targetX - peer.x) * 0.18;
        peer.z += (peer.targetZ - peer.z) * 0.18;
        // Shortest-angle lerp
        let diff = peer.targetYaw - peer.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        peer.yaw += diff * 0.18;

        peer.avatar.root.position.set(peer.x, 0, peer.z);
        peer.avatar.root.rotation.y = peer.yaw;
        if (peer.moving) peer.walkPhase = (peer.walkPhase || 0) + dt * 11;
        peer.avatar.animateWalk(peer.walkPhase || 0, peer.moving);
      }

      // Camera positioning
      const sinY = Math.sin(state.yaw);
      const cosY = Math.cos(state.yaw);
      if (state.viewMode === 'first') {
        camera.position.set(state.pos.x, 1.66, state.pos.z);
        const lookDist = 6;
        camera.lookAt(
          state.pos.x - sinY * Math.cos(state.pitch) * lookDist,
          1.66 + Math.sin(state.pitch) * lookDist,
          state.pos.z - cosY * Math.cos(state.pitch) * lookDist
        );
      } else {
        const horiz = Math.cos(state.pitch) * state.camDist;
        const vert = -Math.sin(state.pitch) * state.camDist;
        let cx = state.pos.x + sinY * horiz;
        let cz = state.pos.z + cosY * horiz;
        const cy = Math.max(1.1, 1.5 + vert);
        cx = Math.max(-11.4, Math.min(11.4, cx));
        cz = Math.max(-11.4, Math.min(11.4, cz));
        camera.position.set(cx, cy, cz);
        camera.lookAt(state.pos.x, 1.32, state.pos.z);
      }

      // Update 3D dice animation on table
      if (diceAnimState) {
        const t = Math.min((now - diceAnimState.startTime) / diceAnimState.duration, 1);
        const easeOut = 1 - Math.pow(1 - t, 3);

        if (t > 0.25 && !diceAnimState.clack1) { diceAnimState.clack1 = true; playDiceSound('bounce', diceAnimState.count, 0.85); }
        if (t > 0.56 && !diceAnimState.clack2) { diceAnimState.clack2 = true; playDiceSound('bounce', diceAnimState.count, 0.58); }
        if (t > 0.82 && !diceAnimState.clack3) { diceAnimState.clack3 = true; playDiceSound('settle', diceAnimState.count, 0.36); }

        tableDice.forEach((d) => {
          const x = d.startX + (d.targetX - d.startX) * easeOut;
          const z = d.startZ + (d.targetZ - d.startZ) * easeOut;
          const arc = Math.abs(Math.sin((t + d.bouncePhase * (1 - t)) * Math.PI * 2.5));
          const height = arc * Math.pow(1 - t, 1.45) * 1.15;
          d.mesh.position.set(x, d.baseY + height, z);

          if (t < 0.45) {
            d.mesh.rotateOnAxis(d.spinAxis, d.spinSpeed * 0.016);
          } else {
            const alpha = Math.min((t - 0.45) / 0.5, 1);
            d.mesh.rotateOnAxis(d.spinAxis, d.spinSpeed * 0.016 * (1 - alpha));
            d.mesh.quaternion.slerp(d.targetQuat, 0.14 + alpha * 0.22);
          }

          if (t >= 1) {
            d.mesh.position.set(d.targetX, d.baseY, d.targetZ);
            d.mesh.quaternion.copy(d.targetQuat);
          }
        });

        if (t >= 1) {
          const cb = diceAnimState.onDone;
          diceAnimState = null;
          if (cb) cb();
        }
      }

      renderer.render(scene, camera);
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);

    return {
      applyTheme,
      localAvatar,
      createAvatar,
      scene,
      launchDiceOnTable,
      clearTableDice
    };
  })();

  // --- Dice Logic ---
  function rollSingleDie(sides) {
    if (window.crypto && window.crypto.getRandomValues) {
      const arr = new Uint32Array(1);
      const maxValid = Math.floor(0xffffffff / sides) * sides;
      let val;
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

    const diceResults = [];
    let modSum = 0;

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
          const r1 = rollSingleDie(20);
          const r2 = rollSingleDie(20);
          const chosen = modeOverride === 'adv' ? Math.max(r1, r2) : Math.min(r1, r2);
          diceResults.push({ sides: 20, value: r1, dropped: r1 !== chosen, sign });
          diceResults.push({ sides: 20, value: r2, dropped: r2 !== chosen || r1 === r2, sign });
          continue;
        }
        if (!keepType && count === 1 && sides === 100 && (modeOverride === 'adv' || modeOverride === 'dis')) {
          const base = rollSingleDie(100);
          const u = base % 10;
          const bt = Math.floor(base / 10) % 10;
          const et = rollSingleDie(10) - 1;
          const c1 = (bt === 0 && u === 0) ? 100 : bt * 10 + u;
          const c2 = (et === 0 && u === 0) ? 100 : et * 10 + u;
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
      } else if (/^\d+$/.test(body)) {
        modSum += sign * parseInt(body, 10);
      } else {
        return null;
      }
    }

    if (diceResults.length === 0 && modSum === 0) return null;
    const total = diceResults.reduce((acc, d) => acc + (d.dropped ? 0 : d.value * d.sign), 0) + modSum;

    let crit = null;
    const active = diceResults.filter((d) => !d.dropped);
    if (active.length === 1) {
      if (active[0].sides === 20) {
        if (active[0].value === 20) crit = 'success';
        else if (active[0].value === 1) crit = 'fail';
      } else if (active[0].sides === 100) {
        if (active[0].value <= 5) crit = 'success';
        else if (active[0].value >= 96) crit = 'fail';
      }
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
      playDiceSound('roll', 1);
      return;
    }

    el.resultDetail.textContent = '投掷中...';
    el.resultTotal.textContent = '...';
    playDiceSound('roll', payload.dice.length || 1);

    const originX = payload.ox !== undefined ? payload.ox : state.pos.x;
    const originZ = payload.oz !== undefined ? payload.oz : state.pos.z;
    const originYaw = payload.oyaw !== undefined ? payload.oyaw : state.yaw;

    World3D.launchDiceOnTable(payload.dice, originX, originZ, originYaw, () => {
      const parts = payload.dice.map((d) => (d.dropped ? `(${d.value})` : `${d.sign < 0 ? '-' : ''}${d.value}`));
      let txt = `[ ${parts.join(', ')} ]`;
      if (payload.modifier !== 0) txt += ` ${payload.modifier > 0 ? '+' : ''}${payload.modifier}`;
      el.resultDetail.textContent = txt;
      el.resultTotal.textContent = payload.total;

      if (payload.crit === 'success') {
        el.critBadge.textContent = '大成功';
        el.critBadge.className = 'crit-tag success';
        playDiceSound('crit-success');
      } else if (payload.crit === 'fail') {
        el.critBadge.textContent = '大失败';
        el.critBadge.className = 'crit-tag fail';
        playDiceSound('crit-fail');
      }
    });
  }

  function appendLog(payload, isRemote = false) {
    const empty = el.rollLogList.querySelector('.log-empty');
    if (empty) empty.remove();

    const li = document.createElement('li');
    li.className = 'log-item';
    li.style.borderLeftColor = payload.playerColor || '#e0b86b';

    const time = new Date(payload.ts).toLocaleTimeString('zh-CN', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
    if (payload.secret && isRemote) {
      li.innerHTML = `<div class="log-item-top"><span>${escapeHtml(payload.playerName)}</span><span>${time}</span></div><div class="log-item-mid"><span class="log-item-formula">暗骰</span><span class="log-item-total">??</span></div>`;
    } else {
      li.innerHTML = `<div class="log-item-top"><span>${escapeHtml(payload.playerName)}${payload.secret ? ' 🔒' : ''}</span><span>${time}</span></div><div class="log-item-mid"><span class="log-item-formula">${escapeHtml(payload.formula)}</span><span class="log-item-total">${payload.total}</span></div>`;
    }
    el.rollLogList.prepend(li);
    while (el.rollLogList.children.length > 50) el.rollLogList.lastElementChild.remove();
  }

  function triggerRoll(formulaStr) {
    const res = executeFormula(formulaStr, state.mode);
    if (!res) {
      showToast('公式格式有误，如 1d20+5');
      return;
    }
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

  // --- Multiplayer Sync (MQTT + BroadcastChannel) ---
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
      z: Number(state.pos.z.toFixed(2)),
      yaw: Number(state.yaw.toFixed(2)),
      moving: state.isMoving,
      ts: Date.now()
    });
  }

  function broadcastMessage(msg) {
    const str = JSON.stringify(msg);
    if (state.bc) state.bc.postMessage(msg);
    if (state.mqttClient && state.mqttClient.connected) {
      state.mqttClient.publish(`trpg-3d-room/v1/${state.roomId}`, str, { qos: 0 });
    }
  }

  function handleIncoming(msg) {
    if (!msg || msg.senderId === clientId) return;

    if (msg.type === 'hello' || msg.type === 'move') {
      let peer = state.peers.get(msg.senderId);
      const isNew = !peer;
      if (!peer) {
        const avatar = World3D.createAvatar(msg.name || '旅人', msg.color || '#4cd495');
        avatar.root.position.set(msg.x || 0, 0, msg.z || 5);
        World3D.scene.add(avatar.root);
        peer = {
          name: msg.name || '旅人',
          color: msg.color || '#4cd495',
          x: msg.x || 0,
          z: msg.z || 5,
          yaw: msg.yaw || 0,
          targetX: msg.x || 0,
          targetZ: msg.z || 5,
          targetYaw: msg.yaw || 0,
          moving: Boolean(msg.moving),
          avatar,
          lastSeen: Date.now()
        };
        state.peers.set(msg.senderId, peer);
        updateRoster();
      } else {
        if (peer.name !== msg.name || peer.color !== msg.color) {
          peer.name = msg.name || peer.name;
          peer.color = msg.color || peer.color;
          peer.avatar.updateAppearance(peer.name, peer.color);
          updateRoster();
        }
        peer.targetX = msg.x ?? peer.targetX;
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

    for (const peer of state.peers.values()) {
      if (peer.avatar) World3D.scene.remove(peer.avatar.root);
    }
    state.peers.clear();
    updateRoster();

    if (state.bc) state.bc.close();
    if ('BroadcastChannel' in window) {
      state.bc = new BroadcastChannel(`trpg3d_${state.roomId}`);
      state.bc.onmessage = (e) => handleIncoming(e.data);
    }

    if (state.mqttClient) { try { state.mqttClient.end(true); } catch (_) {} }
    if (typeof mqtt === 'undefined') { setConnStatus('offline', '仅本地'); return; }

    setConnStatus('connecting', '连接中');
    const broker = BROKER_URLS[state.brokerIndex % BROKER_URLS.length];
    const client = mqtt.connect(broker, {
      clientId: 'r3d_' + Math.random().toString(16).slice(2, 10),
      clean: true,
      connectTimeout: 8000,
      reconnectPeriod: 4000
    });
    state.mqttClient = client;

    client.on('connect', () => {
      setConnStatus('connected', '已同步');
      client.subscribe(`trpg-3d-room/v1/${state.roomId}`, (err) => {
        if (!err) broadcastState('hello');
      });
    });
    client.on('message', (_t, payload) => {
      try { handleIncoming(JSON.parse(payload.toString())); } catch (_) {}
    });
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
    el.toast.textContent = msg;
    el.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.add('hidden'), 2300);
  }

  function toggleViewMode() {
    state.viewMode = state.viewMode === 'third' ? 'first' : 'third';
    el.viewModeLabel.textContent = state.viewMode === 'third' ? '第三人称' : '第一人称';
    showToast(`已切换为${el.viewModeLabel.textContent}`);
  }

  function applyThemeUI() {
    document.body.classList.toggle('theme-mono', state.theme === 'mono');
    document.body.classList.toggle('theme-timber', state.theme !== 'mono');
    el.themeLabel.textContent = state.theme === 'mono' ? '黑白极简' : '木质大厅';
    World3D.applyTheme(state.theme);
  }

  function syncSoundIcons() {
    el.iconSoundOn.classList.toggle('hidden', !state.soundEnabled);
    el.iconSoundOff.classList.toggle('hidden', state.soundEnabled);
  }

  // --- UI Bindings ---
  el.btnToggleView.addEventListener('click', toggleViewMode);
  el.btnToggleTheme.addEventListener('click', () => {
    state.theme = state.theme === 'timber' ? 'mono' : 'timber';
    localStorage.setItem('trpg3d_theme', state.theme);
    applyThemeUI();
  });

  el.btnToggleLog.addEventListener('click', () => el.logDrawer.classList.toggle('hidden'));
  el.btnClearLog.addEventListener('click', () => { el.rollLogList.innerHTML = '<li class="log-empty">记录已清空</li>'; });

  el.playerNameInput.value = state.playerName;
  el.btnCycleColor.style.background = state.playerColor;

  el.playerNameInput.addEventListener('input', () => {
    state.playerName = el.playerNameInput.value || '旅人';
    localStorage.setItem('trpg3d_name', state.playerName);
    World3D.localAvatar.updateAppearance(state.playerName, state.playerColor);
    updateRoster();
    broadcastState('move');
  });

  el.btnCycleColor.addEventListener('click', () => {
    state.playerColor = AVATAR_COLORS[(AVATAR_COLORS.indexOf(state.playerColor) + 1) % AVATAR_COLORS.length];
    el.btnCycleColor.style.background = state.playerColor;
    localStorage.setItem('trpg3d_color', state.playerColor);
    World3D.localAvatar.updateAppearance(state.playerName, state.playerColor);
    updateRoster();
    broadcastState('move');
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
    el.modeAdv.classList.toggle('active', state.mode === 'adv');
    el.modeDis.classList.remove('active');
  });
  el.modeDis.addEventListener('click', () => {
    state.mode = state.mode === 'dis' ? null : 'dis';
    el.modeDis.classList.toggle('active', state.mode === 'dis');
    el.modeAdv.classList.remove('active');
  });
  el.modeSecret.addEventListener('click', () => {
    state.secret = !state.secret;
    el.modeSecret.classList.toggle('active', state.secret);
  });

  el.btnRollFormula.addEventListener('click', () => triggerRoll(el.formulaInput.value.trim() || `${state.qty}d20`));
  el.formulaInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') triggerRoll(el.formulaInput.value.trim() || `${state.qty}d20`);
  });

  syncSoundIcons();
  el.btnSoundToggle.addEventListener('click', () => {
    state.soundEnabled = !state.soundEnabled;
    localStorage.setItem('trpg3d_sound', String(state.soundEnabled));
    syncSoundIcons();
    if (state.soundEnabled) playDiceSound('roll', 1);
    showToast(state.soundEnabled ? '已开启音效' : '已静音');
  });

  el.btnCopyInvite.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      showToast('已复制 3D 房间邀请链接');
    } catch (_) {
      showToast(`房间号：${state.roomId}`);
    }
  });

  el.btnSwitchRoom.addEventListener('click', () => {
    el.roomCodeInput.value = state.roomId;
    el.roomModal.classList.remove('hidden');
    el.roomCodeInput.focus();
  });
  el.btnRandomRoom.addEventListener('click', () => { el.roomCodeInput.value = generateRoomCode(); });
  el.btnCancelRoom.addEventListener('click', () => el.roomModal.classList.add('hidden'));
  el.btnConfirmRoom.addEventListener('click', () => {
    const next = el.roomCodeInput.value.trim();
    if (next) {
      el.roomModal.classList.add('hidden');
      connectRoom(next);
      showToast(`已进入房间 ${state.roomId}`);
    }
  });

  // Throttled position broadcast (~10 Hz when moving, 2.5s heartbeat when idle)
  let lastSentPos = { x: state.pos.x, z: state.pos.z, yaw: state.yaw, moving: false, ts: 0 };
  setInterval(() => {
    const now = Date.now();
    const moved =
      Math.abs(state.pos.x - lastSentPos.x) > 0.03 ||
      Math.abs(state.pos.z - lastSentPos.z) > 0.03 ||
      Math.abs(state.yaw - lastSentPos.yaw) > 0.04 ||
      state.isMoving !== lastSentPos.moving;

    if (moved || now - lastSentPos.ts > 2500) {
      broadcastState('move');
      lastSentPos = { x: state.pos.x, z: state.pos.z, yaw: state.yaw, moving: state.isMoving, ts: now };
    }
    updateRoster();
  }, 100);

  applyThemeUI();
  const params = new URLSearchParams(window.location.search);
  connectRoom(params.get('room') || generateRoomCode());
})();
