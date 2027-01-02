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
  const HOST_SECRET = 'KP888';

  const DICE_STYLES = [
    { id: 'ivory', name: '象牙白' },
    { id: 'obsidian', name: '黑曜金' },
    { id: 'jade', name: '翡翠玉' },
    { id: 'bronze', name: '青铜铸' },
    { id: 'galaxy', name: '星河紫' },
    { id: 'walnut', name: '胡桃木' }
  ];

  const clientId = 'u_' + Math.random().toString(36).slice(2, 10);
  const spawnAngle = 0.65 + (Math.random() - 0.5) * 1.4;
  const spawnRadius = 5.1;

  const urlParams = new URLSearchParams(window.location.search);
  const initialHostUnlocked = urlParams.get('host')?.toUpperCase() === HOST_SECRET || localStorage.getItem('trpg3d_host') === HOST_SECRET;
  if (urlParams.get('host')?.toUpperCase() === HOST_SECRET) {
    localStorage.setItem('trpg3d_host', HOST_SECRET);
  }

  let savedUiPos = {};
  try { savedUiPos = JSON.parse(localStorage.getItem('trpg3d_ui_pos') || '{}') || {}; } catch (_) { savedUiPos = {}; }

  const state = {
    roomId: '',
    playerName: localStorage.getItem('trpg3d_name') || `旅人${Math.floor(10 + Math.random() * 89)}`,
    playerColor: localStorage.getItem('trpg3d_color') || AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
    currentMap: localStorage.getItem('trpg3d_map') || 'seaside', // 'seaside' | 'forest' | 'mono'
    diceStyle: localStorage.getItem('trpg3d_dice_style') || 'ivory',
    isHost: initialHostUnlocked,
    banAllDice: false,
    bannedPlayers: new Set(),
    uiHidden: false,
    layoutEditMode: false,
    uiPositions: savedUiPos,
    handMode: localStorage.getItem('trpg3d_hand') || 'split',
    viewMode: 'third',
    soundEnabled: localStorage.getItem('trpg3d_sound') !== 'false',
    localVolume: Number(localStorage.getItem('trpg3d_volume') ?? 70),
    ncmWorkerUrl: localStorage.getItem('trpg3d_ncm_worker') || 'https://trpg-3d-ncm-proxy-1054353031014.asia-east1.run.app',
    ncmCookie: localStorage.getItem('trpg3d_ncm_cookie') || '',
    ncmPlaylists: [],
    ncmCurrentPlaylistTitle: '',
    ncmCurrentTracks: [],
    roomPlaylist: [],
    favSongs: (() => { try { return JSON.parse(localStorage.getItem('trpg3d_fav_songs') || '[]'); } catch (_) { return []; } })(),
    musicSource: 'bili',
    musicTheme: localStorage.getItem('trpg3d_music_theme') || 'ocean',
    lyricColor: localStorage.getItem('trpg3d_lyric_color') || '#ffffff',
    barTheme: localStorage.getItem('trpg3d_bar_theme') || 'aqua',
    lyrics3dEnabled: true,
    biliParts: [],
    biliPartIdx: 0,
    biliCurrentBvid: '',
    biliCurrentBaseTitle: '',
    biliCurrentArtist: '',
    biliAutoNextP: true,
    lightsOn: localStorage.getItem('trpg3d_lights') !== 'false',
    dayTime: 0.90, // 0..1 (0.25=dawn, 0.50=noon, 0.76=dusk, 0.90=starry night)
    dayNightCycle: true, // 10-minute full cycle (600s)
    fishBag: (() => { try { return JSON.parse(localStorage.getItem('trpg3d_fish_bag') || '[]'); } catch (_) { return []; } })(),
    holdingFish: null,
    fishingMode: false,
    currentTrackIdx: -1,
    music: { playing: false, title: '', artist: '', url: '', lrc: '', tlrc: '', lines: [], tlines: [], offsetSec: 0, playAtMs: 0 },
    allowGuestScreen: false,
    allowGuestMedia: false,
    screen: { mode: 'empty', text: '', imageData: '', videoUrl: '', playing: false, offsetSec: 0, playAtMs: 0 },
    qty: 1,
    handDieSides: 20,
    holdingDie: false,
    mode: null,
    secret: false,
    // Avatar physics
    pos: { x: Math.sin(spawnAngle) * spawnRadius, y: 0, z: Math.cos(spawnAngle) * spawnRadius },
    vy: 0,
    onGround: true,
    crouching: false,
    sitting: false,
    seatBeforePos: null,
    yaw: spawnAngle,
    pitch: -0.22,
    camDist: 5.5,
    walkPhase: 0,
    isMoving: false,
    inWater: false,
    underwater: false,
    oxygen: 100,
    lowO2Warned: false,
    // Network
    peers: new Map(),
    mqttClient: null,
    brokerIndex: 0,
    bc: null
  };

  const el = {
    canvas: document.getElementById('world-canvas'),
    underwaterTint: document.getElementById('underwater-tint'),
    critFlash: document.getElementById('crit-flash'),
    oxygenPill: document.getElementById('oxygen-pill'),
    oxygenFill: document.getElementById('oxygen-fill'),
    oxygenText: document.getElementById('oxygen-text'),
    connStatus: document.getElementById('connection-status'),
    onlineCount: document.getElementById('online-count'),
    btnToggleHand: document.getElementById('btn-toggle-hand'),
    handModeLabel: document.getElementById('hand-mode-label'),
    btnToggleView: document.getElementById('btn-toggle-view'),
    viewModeLabel: document.getElementById('view-mode-label'),
    btnToggleMedia: document.getElementById('btn-toggle-media'),
    btnToggleLog: document.getElementById('btn-toggle-log'),
    btnRefreshScene: document.getElementById('btn-refresh-scene'),
    btnHideUi: document.getElementById('btn-hide-ui'),
    btnShowUi: document.getElementById('btn-show-ui'),
    layoutEditBar: document.getElementById('layout-edit-bar'),
    btnResetLayout: document.getElementById('btn-reset-layout'),
    btnDoneLayout: document.getElementById('btn-done-layout'),
    btnEditLayout: document.getElementById('btn-edit-layout'),
    btnDrawerResetLayout: document.getElementById('btn-drawer-reset-layout'),
    btnTopDrawer: document.getElementById('btn-top-drawer'),
    topArrow: document.getElementById('top-arrow'),
    topDrawer: document.getElementById('top-drawer'),
    mediaDrawer: document.getElementById('media-drawer'),
    btnCloseMedia: document.getElementById('btn-close-media'),
    btnViewScreen: document.getElementById('btn-view-screen'),
    btnToggleGuestMedia: document.getElementById('btn-toggle-guest-media'),
    btnHostAllowMedia: document.getElementById('btn-host-allow-media'),
    btnCycleHandDie: document.getElementById('btn-cycle-hand-die'),
    guestMusicUnlock: document.getElementById('guest-music-unlock'),
    tabBtnMusic: document.getElementById('tab-btn-music'),
    tabBtnScreen: document.getElementById('tab-btn-screen'),
    paneMusic: document.getElementById('pane-music'),
    paneScreen: document.getElementById('pane-screen'),
    localVolumeSlider: document.getElementById('local-volume-slider'),
    localVolumeLabel: document.getElementById('local-volume-label'),
    nowPlayingCard: document.querySelector('.now-playing-card'),
    musicThemeSwatches: document.getElementById('music-theme-swatches'),
    lyricColorSwatches: document.getElementById('lyric-color-swatches'),
    barColorSwatches: document.getElementById('bar-color-swatches'),
    npCover: document.getElementById('np-cover'),
    musicTitle: document.getElementById('music-title'),
    musicArtist: document.getElementById('music-artist'),
    mediaLyricCur: document.getElementById('media-lyric-cur'),
    mediaLyricSub: document.getElementById('media-lyric-sub'),
    musicTimeCur: document.getElementById('music-time-cur'),
    musicTimeDur: document.getElementById('music-time-dur'),
    musicSeekSlider: document.getElementById('music-seek-slider'),
    btnMusicPrev: document.getElementById('btn-music-prev'),
    btnMusicNext: document.getElementById('btn-music-next'),
    btnMusicUnlock: document.getElementById('btn-music-unlock'),
    btnMusicPlayPause: document.getElementById('btn-music-playpause'),
    btnToggle3dLyrics: document.getElementById('btn-toggle-3d-lyrics'),
    musicHostControls: document.getElementById('music-host-controls'),
    ncmWorkerUrl: document.getElementById('ncm-worker-url'),
    btnNcmQr: document.getElementById('btn-ncm-qr'),
    ncmQrBox: document.getElementById('ncm-qr-box'),
    ncmQrImg: document.getElementById('ncm-qr-img'),
    ncmQrStatus: document.getElementById('ncm-qr-status'),
    musicSourceBar: document.getElementById('music-source-bar'),
    ncmSearchInput: document.getElementById('ncm-search-input'),
    btnNcmSearch: document.getElementById('btn-ncm-search'),
    btnNcmPlaylists: document.getElementById('btn-ncm-playlists'),
    btnScreenPlaylist: document.getElementById('btn-screen-playlist'),
    ncmPlaylistBar: document.getElementById('ncm-playlist-bar'),
    ncmTrackList: document.getElementById('ncm-track-list'),
    directAudioTitle: document.getElementById('direct-audio-title'),
    directAudioUrl: document.getElementById('direct-audio-url'),
    directAudioLrc: document.getElementById('direct-audio-lrc'),
    btnPlayDirectAudio: document.getElementById('btn-play-direct-audio'),
    btnScreenZoom: document.getElementById('btn-screen-zoom'),
    btnCopyScreenText: document.getElementById('btn-copy-screen-text'),
    btnClearScreen: document.getElementById('btn-clear-screen'),
    btnToggleGuestScreen: document.getElementById('btn-toggle-guest-screen'),
    screenVideoBox: document.getElementById('screen-video-box'),
    screenVideoUrl: document.getElementById('screen-video-url'),
    btnScreenPlayVideo: document.getElementById('btn-screen-play-video'),
    btnScreenPauseVideo: document.getElementById('btn-screen-pause-video'),
    screenBoardBox: document.getElementById('screen-board-box'),
    screenImageInput: document.getElementById('screen-image-input'),
    screenTextInput: document.getElementById('screen-text-input'),
    btnScreenPostText: document.getElementById('btn-screen-post-text'),
    screenModal: document.getElementById('screen-modal'),
    btnCloseScreenModal: document.getElementById('btn-close-screen-modal'),
    screenModalVideo: document.getElementById('screen-modal-video'),
    screenModalImg: document.getElementById('screen-modal-img'),
    screenModalText: document.getElementById('screen-modal-text'),
    screenModalEmpty: document.getElementById('screen-modal-empty'),
    btnModalCopyText: document.getElementById('btn-modal-copy-text'),
    playerNameInput: document.getElementById('player-name-input'),
    btnCycleColor: document.getElementById('btn-cycle-color'),
    roomDisplay: document.getElementById('room-code-display'),
    btnSwitchRoom: document.getElementById('btn-switch-room'),
    btnCopyInvite: document.getElementById('btn-copy-invite'),
    btnSoundToggle: document.getElementById('btn-sound-toggle'),
    soundLabel: document.getElementById('sound-label'),
    diceStyleGrid: document.getElementById('dice-style-grid'),
    btnCycleDiceStyle: document.getElementById('btn-cycle-dice-style'),
    hostAuthRow: document.getElementById('host-auth-row'),
    hostSecretInput: document.getElementById('host-secret-input'),
    btnVerifyHost: document.getElementById('btn-verify-host'),
    hostMapsBox: document.getElementById('host-maps-box'),
    btnLockHost: document.getElementById('btn-lock-host'),
    btnBanAllDice: document.getElementById('btn-ban-all-dice'),
    hostBanList: document.getElementById('host-ban-list'),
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
    joystickDock: document.getElementById('joystick-dock'),
    actionDock: document.getElementById('action-dock'),
    diceDockWrap: document.getElementById('dice-dock-wrap'),
    joystickBase: document.getElementById('joystick-base'),
    joystickKnob: document.getElementById('joystick-knob'),
    btnSit: document.getElementById('btn-sit'),
    btnPool: document.getElementById('btn-pool'),
    poolUi: document.getElementById('pool-ui'),
    poolPowerWrap: document.getElementById('pool-power-wrap'),
    poolPowerTrack: document.getElementById('pool-power-track'),
    poolPowerFill: document.getElementById('pool-power-fill'),
    poolPowerCue: document.getElementById('pool-power-cue'),
    poolPowerPct: document.getElementById('pool-power-pct'),
    btnPoolPowerToggle: document.getElementById('btn-pool-power-toggle'),
    btnPoolMatch: document.getElementById('btn-pool-match'),
    poolTurnDot: document.getElementById('pool-turn-dot'),
    btnPoolSpinPop: document.getElementById('btn-pool-spin-pop'),
    poolSpinMiniDot: document.getElementById('pool-spin-mini-dot'),
    btnPoolCam: document.getElementById('btn-pool-cam'),
    btnPoolZoomIn: document.getElementById('btn-pool-zoom-in'),
    btnPoolZoomOut: document.getElementById('btn-pool-zoom-out'),
    btnPoolTools: document.getElementById('btn-pool-tools'),
    poolPopMatch: document.getElementById('pool-pop-match'),
    poolPopSpin: document.getElementById('pool-pop-spin'),
    poolPopTools: document.getElementById('pool-pop-tools'),
    btnPoolModeFree: document.getElementById('btn-pool-mode-free'),
    btnPoolMode8Ball: document.getElementById('btn-pool-mode-8ball'),
    pool8BallBox: document.getElementById('pool-8ball-box'),
    poolFreeBox: document.getElementById('pool-free-box'),
    poolFreeCount: document.getElementById('pool-free-count'),
    poolCardP1: document.getElementById('pool-card-p1'),
    poolCardP2: document.getElementById('pool-card-p2'),
    poolP1Name: document.getElementById('pool-p1-name'),
    poolP2Name: document.getElementById('pool-p2-name'),
    poolP1Group: document.getElementById('pool-p1-group'),
    poolP2Group: document.getElementById('pool-p2-group'),
    poolP1Balls: document.getElementById('pool-p1-balls'),
    poolP2Balls: document.getElementById('pool-p2-balls'),
    poolTurnText: document.getElementById('pool-turn-text'),
    poolScoreText: document.getElementById('pool-score-text'),
    poolFoulText: document.getElementById('pool-foul-text'),
    poolSpinPad: document.getElementById('pool-spin-pad'),
    poolSpinDot: document.getElementById('pool-spin-dot'),
    poolSpinLabel: document.getElementById('pool-spin-label'),
    btnPoolSpinReset: document.getElementById('btn-pool-spin-reset'),
    btnPoolBih: document.getElementById('btn-pool-bih'),
    btnPoolReset: document.getElementById('btn-pool-reset'),
    btnPoolZoomReset: document.getElementById('btn-pool-zoom-reset'),
    btnPoolSfxTest: document.getElementById('btn-pool-sfx-test'),
    worldQuickBar: document.getElementById('world-quick-bar'),
    btnRoomLights: document.getElementById('btn-room-lights'),
    btnOpenBag: document.getElementById('btn-open-bag'),
    bagCountBadge: document.getElementById('bag-count-badge'),
    btnFishToggle: document.getElementById('btn-fish-toggle'),
    btnTpPier: document.getElementById('btn-tp-pier'),
    btnDaynightPop: document.getElementById('btn-daynight-pop'),
    daynightPop: document.getElementById('daynight-pop'),
    btnCloseDaynight: document.getElementById('btn-close-daynight'),
    btnDnCycleToggle: document.getElementById('btn-dn-cycle-toggle'),
    btnHostDnCycle: document.getElementById('btn-host-dn-cycle'),
    bagDrawer: document.getElementById('bag-drawer'),
    bagTotalLabel: document.getElementById('bag-total-label'),
    btnBagClearSmall: document.getElementById('btn-bag-clear-small'),
    btnCloseBag: document.getElementById('btn-close-bag'),
    bagFishList: document.getElementById('bag-fish-list'),
    biliPartsBox: document.getElementById('bili-parts-box'),
    biliPartsTitle: document.getElementById('bili-parts-title'),
    btnBiliAutoNextP: document.getElementById('btn-bili-auto-nextp'),
    biliPartsList: document.getElementById('bili-parts-list'),
    btnThrowFish: document.getElementById('btn-throw-fish'),
    fishHud: document.getElementById('fish-hud'),
    fishStatus: document.getElementById('fish-status'),
    btnFishCast: document.getElementById('btn-fish-cast'),
    btnFishExit: document.getElementById('btn-fish-exit'),
    btnPoolExit: document.getElementById('btn-pool-exit'),
    poolBihBar: document.getElementById('pool-bih-bar'),
    btnPoolBihDone: document.getElementById('btn-pool-bih-done'),
    poolModal: document.getElementById('pool-modal'),
    poolModalTitle: document.getElementById('pool-modal-title'),
    poolModalDesc: document.getElementById('pool-modal-desc'),
    poolModalActions: document.getElementById('pool-modal-actions'),
    poolAwayPill: document.getElementById('pool-away-pill'),
    poolAwayText: document.getElementById('pool-away-text'),
    btnPoolResume: document.getElementById('btn-pool-resume'),
    btnGrabDie: document.getElementById('btn-grab-die'),
    btnJump: document.getElementById('btn-jump'),
    btnCrouch: document.getElementById('btn-crouch'),
    dicePopup: document.getElementById('dice-popup'),
    diceBanNotice: document.getElementById('dice-ban-notice'),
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

    let lastBallClackMs = 0;
    let lastRailThumpMs = 0;
    let poolBus = null;

    function getPoolBus(c) {
      if (poolBus && poolBus.ctx === c) return poolBus.input;
      const input = c.createGain();
      // Warm low-shelf body boost for weighty tactile billiards feel
      const bodyBoost = c.createBiquadFilter();
      bodyBoost.type = 'lowshelf';
      bodyBoost.frequency.value = 210;
      bodyBoost.gain.value = 5.5;

      const dry = c.createGain();
      dry.gain.value = 0.92;

      // Subtle wood-hall early reflections (11ms & 24ms)
      const d1 = c.createDelay(0.1); d1.delayTime.value = 0.011;
      const g1 = c.createGain(); g1.gain.value = 0.24;
      const d2 = c.createDelay(0.1); d2.delayTime.value = 0.024;
      const g2 = c.createGain(); g2.gain.value = 0.14;
      const lpf = c.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = 1850;

      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.ratio.value = 3.5;
      comp.attack.value = 0.002;
      comp.release.value = 0.09;

      input.connect(bodyBoost);
      bodyBoost.connect(dry); dry.connect(comp);
      bodyBoost.connect(d1); d1.connect(g1); g1.connect(lpf);
      bodyBoost.connect(d2); d2.connect(g2); g2.connect(lpf);
      lpf.connect(comp);
      comp.connect(c.destination);
      poolBus = { ctx: c, input };
      return input;
    }

    function playPool(kind, intensity = 0.85) {
      if (!state.soundEnabled) return;
      const c = getCtx();
      if (!c) return;
      const out = getPoolBus(c);
      const now = c.currentTime + 0.002;
      const amp = Math.max(0.14, Math.min(1.0, Number(intensity) || 0.78));

      if (kind === 'cue') {
        // Heavy maple cue shaft + chalked leather tip thump (deep, grounded, tactile)
        const sub = c.createOscillator();
        const subG = c.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(118 + amp * 36, now);
        sub.frequency.exponentialRampToValueAtTime(38, now + 0.075);
        subG.gain.setValueAtTime(0.55 * amp, now);
        subG.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
        sub.connect(subG); subG.connect(out);
        sub.start(now); sub.stop(now + 0.09);

        const wood = c.createOscillator();
        const woodG = c.createGain();
        wood.type = 'triangle';
        wood.frequency.setValueAtTime(295 + amp * 95, now);
        wood.frequency.exponentialRampToValueAtTime(88, now + 0.055);
        woodG.gain.setValueAtTime(0.36 * amp, now);
        woodG.gain.exponentialRampToValueAtTime(0.001, now + 0.062);
        wood.connect(woodG); woodG.connect(out);
        wood.start(now); wood.stop(now + 0.066);

        if (noiseBuf) {
          const ns = c.createBufferSource();
          ns.buffer = noiseBuf;
          const bp = c.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(980 + amp * 680, now);
          bp.Q.value = 1.6;
          const ng = c.createGain();
          ng.gain.setValueAtTime(0.42 * amp, now);
          ng.gain.exponentialRampToValueAtTime(0.001, now + 0.024);
          ns.connect(bp); bp.connect(ng); ng.connect(out);
          ns.start(now); ns.stop(now + 0.03);
        }
      } else if (kind === 'ball') {
        // Heavy phenolic resin ball-to-ball clack (solid weighty body + crisp dense ceramic-resin snap)
        const nowMs = performance.now();
        if (nowMs - lastBallClackMs < 18) return;
        lastBallClackMs = nowMs;
        const jitter = 0.95 + Math.random() * 0.1;

        const punch = c.createOscillator();
        const punchG = c.createGain();
        punch.type = 'sine';
        punch.frequency.setValueAtTime(240 * jitter, now);
        punch.frequency.exponentialRampToValueAtTime(76, now + 0.028);
        punchG.gain.setValueAtTime(0.42 * amp, now);
        punchG.gain.exponentialRampToValueAtTime(0.001, now + 0.034);
        punch.connect(punchG); punchG.connect(out);
        punch.start(now); punch.stop(now + 0.038);

        const mid = c.createOscillator();
        const midG = c.createGain();
        mid.type = 'triangle';
        mid.frequency.setValueAtTime(1180 * jitter, now);
        mid.frequency.exponentialRampToValueAtTime(640, now + 0.014);
        midG.gain.setValueAtTime(0.28 * amp, now);
        midG.gain.exponentialRampToValueAtTime(0.001, now + 0.018);
        mid.connect(midG); midG.connect(out);
        mid.start(now); mid.stop(now + 0.022);

        const modes = [2320, 3680, 4950];
        const mGains = [0.22, 0.14, 0.07];
        modes.forEach((f, idx) => {
          const o = c.createOscillator();
          const g = c.createGain();
          o.type = 'sine';
          o.frequency.setValueAtTime(f * jitter, now);
          g.gain.setValueAtTime(mGains[idx] * amp, now);
          g.gain.exponentialRampToValueAtTime(0.0008, now + 0.021 - idx * 0.003);
          o.connect(g); g.connect(out);
          o.start(now); o.stop(now + 0.024);
        });

        if (noiseBuf) {
          const ns = c.createBufferSource();
          ns.buffer = noiseBuf;
          const bp = c.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(2150 * jitter, now);
          bp.Q.value = 1.2;
          const ng = c.createGain();
          ng.gain.setValueAtTime(0.36 * amp, now);
          ng.gain.exponentialRampToValueAtTime(0.001, now + 0.011);
          ns.connect(bp); bp.connect(ng); ng.connect(out);
          ns.start(now); ns.stop(now + 0.014);
        }
      } else if (kind === 'rail') {
        const nowMs = performance.now();
        if (nowMs - lastRailThumpMs < 35) return;
        lastRailThumpMs = nowMs;
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(112 + amp * 28, now);
        o.frequency.exponentialRampToValueAtTime(34, now + 0.095);
        g.gain.setValueAtTime(0.52 * amp, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        o.connect(g); g.connect(out);
        o.start(now); o.stop(now + 0.115);

        if (noiseBuf) {
          const ns = c.createBufferSource();
          ns.buffer = noiseBuf;
          const lp = c.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(340, now);
          const ng = c.createGain();
          ng.gain.setValueAtTime(0.34 * amp, now);
          ng.gain.exponentialRampToValueAtTime(0.001, now + 0.048);
          ns.connect(lp); lp.connect(ng); ng.connect(out);
          ns.start(now); ns.stop(now + 0.055);
        }
      } else if (kind === 'pocket') {
        const hits = [
          { t: 0.00, f0: 215, f1: 68, g: 0.34, d: 0.055 },
          { t: 0.07, f0: 132, f1: 38, g: 0.46, d: 0.105 },
          { t: 0.18, f0: 105, f1: 34, g: 0.28, d: 0.090 }
        ];
        hits.forEach((h) => {
          const t = now + h.t;
          const o = c.createOscillator();
          const g = c.createGain();
          o.type = 'triangle';
          o.frequency.setValueAtTime(h.f0, t);
          o.frequency.exponentialRampToValueAtTime(h.f1, t + h.d);
          g.gain.setValueAtTime(h.g * amp, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + h.d + 0.015);
          o.connect(g); g.connect(out);
          o.start(t); o.stop(t + h.d + 0.02);
        });
      } else if (kind === 'rack') {
        [0, 0.028, 0.062, 0.095, 0.135].forEach((delay, i) => {
          setTimeout(() => playPool('ball', Math.max(0.28, 0.72 - i * 0.1)), delay * 1000);
        });
      } else if (kind === 'foul') {
        [195, 145].forEach((freq, idx) => {
          const t = now + idx * 0.13;
          const o = c.createOscillator();
          const g = c.createGain();
          o.type = 'triangle';
          o.frequency.setValueAtTime(freq, t);
          g.gain.setValueAtTime(0.22, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
          o.connect(g); g.connect(out);
          o.start(t); o.stop(t + 0.16);
        });
      } else if (kind === 'win') {
        [392.0, 523.25, 659.25, 783.99].forEach((freq, idx) => {
          const t = now + idx * 0.1;
          const o = c.createOscillator();
          const g = c.createGain();
          o.type = 'triangle';
          o.frequency.setValueAtTime(freq, t);
          g.gain.setValueAtTime(0.18, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
          o.connect(g); g.connect(out);
          o.start(t); o.stop(t + 0.38);
        });
      }
    }

    function playWorld(kind) {
      if (!state.soundEnabled) return;
      const c = getCtx();
      if (!c) return;
      const now = c.currentTime + 0.003;
      if (kind === 'cast') {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(360, now);
        o.frequency.exponentialRampToValueAtTime(140, now + 0.16);
        g.gain.setValueAtTime(0.14, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        o.connect(g); g.connect(c.destination);
        o.start(now); o.stop(now + 0.19);
      } else if (kind === 'splash') {
        if (noiseBuf) {
          const ns = c.createBufferSource();
          ns.buffer = noiseBuf;
          const bp = c.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(920, now);
          bp.frequency.exponentialRampToValueAtTime(320, now + 0.16);
          const g = c.createGain();
          g.gain.setValueAtTime(0.32, now);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
          ns.connect(bp); bp.connect(g); g.connect(c.destination);
          ns.start(now); ns.stop(now + 0.2);
        }
      } else if (kind === 'bite') {
        [620, 880].forEach((f, idx) => {
          const t = now + idx * 0.07;
          const o = c.createOscillator();
          const g = c.createGain();
          o.type = 'sine';
          o.frequency.setValueAtTime(f, t);
          g.gain.setValueAtTime(0.22, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
          o.connect(g); g.connect(c.destination);
          o.start(t); o.stop(t + 0.12);
        });
      } else if (kind === 'catch') {
        [523.25, 659.25, 1046.5].forEach((f, idx) => {
          const t = now + idx * 0.075;
          const o = c.createOscillator();
          const g = c.createGain();
          o.type = 'triangle';
          o.frequency.setValueAtTime(f, t);
          g.gain.setValueAtTime(0.18, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
          o.connect(g); g.connect(c.destination);
          o.start(t); o.stop(t + 0.26);
        });
      } else if (kind === 'trash' || kind === 'switch') {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(kind === 'trash' ? 190 : 520, now);
        o.frequency.exponentialRampToValueAtTime(kind === 'trash' ? 68 : 340, now + 0.06);
        g.gain.setValueAtTime(0.2, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
        o.connect(g); g.connect(c.destination);
        o.start(now); o.stop(now + 0.08);
      }
    }

    return { play, playPool, playWorld };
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
    scene.background = new THREE.Color(0x6ec3f4);
    scene.fog = null;

    const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 380);

    // --- Crystal Clear Sunny Sky Dome (Zero Fog!) ---
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 8; skyCanvas.height = 256;
    const sctx = skyCanvas.getContext('2d');
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    let lastSkyPaletteKey = '';
    function lerpHexColor(c1, c2, t) {
      const a = new THREE.Color(c1);
      const b = new THREE.Color(c2);
      return '#' + a.lerp(b, Math.max(0, Math.min(1, t))).getHexString();
    }
    function drawSkyGradient(force = false) {
      const phase = ((state.dayTime % 1) + 1) % 1;
      const bucket = Math.round(phase * 180);
      const key = `${state.currentMap}_${bucket}`;
      if (!force && key === lastSkyPaletteKey) return;
      lastSkyPaletteKey = key;

      let topCol, midCol, horCol, botCol;
      if (phase < 0.22) {
        topCol = '#030817'; midCol = '#091532'; horCol = '#14264f'; botCol = '#071426';
      } else if (phase < 0.34) {
        const t = (phase - 0.22) / 0.12;
        topCol = lerpHexColor('#030817', '#1e76d6', t);
        midCol = lerpHexColor('#091532', '#59b5f2', t);
        horCol = lerpHexColor('#14264f', '#ffb88c', Math.sin(t * Math.PI) * 0.7 + t * 0.3);
        botCol = lerpHexColor('#071426', '#2a779e', t);
      } else if (phase < 0.68) {
        topCol = '#1e76d6'; midCol = '#59b5f2'; horCol = '#d8f1ff'; botCol = '#2a779e';
      } else if (phase < 0.82) {
        const t = (phase - 0.68) / 0.14;
        const glow = Math.sin(t * Math.PI);
        topCol = lerpHexColor('#1e76d6', '#050b1f', t);
        midCol = lerpHexColor('#59b5f2', glow > 0.3 ? '#8c3b6b' : '#0b1838', t);
        horCol = lerpHexColor('#d8f1ff', glow > 0.25 ? '#ff7b54' : '#152752', t);
        botCol = lerpHexColor('#2a779e', '#081529', t);
      } else {
        topCol = '#030817'; midCol = '#091532'; horCol = '#14264f'; botCol = '#071426';
      }
      const skyGrad = sctx.createLinearGradient(0, 0, 0, 256);
      skyGrad.addColorStop(0.0, topCol);
      skyGrad.addColorStop(0.36, midCol);
      skyGrad.addColorStop(0.51, horCol);
      skyGrad.addColorStop(0.66, horCol);
      skyGrad.addColorStop(1.0, botCol);
      sctx.fillStyle = skyGrad;
      sctx.fillRect(0, 0, 8, 256);
      skyTex.needsUpdate = true;
    }
    drawSkyGradient(true);
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(220, 24, 16),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false })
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
    sunLight.shadow.normalBias = 0.03;
    scene.add(sunLight);

    const interiorFill = new THREE.PointLight(0xffdfb0, 0.6, 22, 1.4);
    interiorFill.position.set(0, 4.9, 0);
    scene.add(interiorFill);

    // Bright Sun Disc + Warm Golden Glow Halos + Beat Corona (high upper-right sky, NEVER blocking 3D lyrics)
    const sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(5.0, 24, 24),
      new THREE.MeshBasicMaterial({ color: 0xfff3b0, fog: false, depthWrite: false })
    );
    sunDisc.position.set(78, 56, -162);
    sunDisc.renderOrder = 0;
    const sunHalo = new THREE.Mesh(
      new THREE.SphereGeometry(7.8, 24, 24),
      new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.34, depthWrite: false, fog: false })
    );
    sunHalo.position.copy(sunDisc.position);
    sunHalo.renderOrder = 0;
    const sunOuterHalo = new THREE.Mesh(
      new THREE.SphereGeometry(11.4, 24, 24),
      new THREE.MeshBasicMaterial({ color: 0xffa630, transparent: true, opacity: 0.16, depthWrite: false, fog: false })
    );
    sunOuterHalo.position.copy(sunDisc.position);
    sunOuterHalo.renderOrder = 0;
    const sunCorona = new THREE.Mesh(
      new THREE.RingGeometry(6.8, 9.2, 48),
      new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false, fog: false })
    );
    sunCorona.position.copy(sunDisc.position);
    sunCorona.lookAt(0, 12, 0);
    sunCorona.renderOrder = 0;
    scene.add(sunDisc, sunHalo, sunOuterHalo, sunCorona);

    // Drifting Layered Clouds
    const clouds = [];
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.80, fog: false, depthWrite: false });
    for (let i = 0; i < 10; i++) {
      const cg = new THREE.Group();
      for (let b = 0; b < 3; b++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(2.6 + b * 0.5, 10, 10), cloudMat);
        puff.position.set((b - 1) * 2.7, (b % 2) * 0.55, 0);
        puff.scale.set(1.6, 0.6, 1.0);
        puff.renderOrder = 0;
        cg.add(puff);
      }
      cg.position.set(-55 + i * 13, 38 + (i % 3) * 5.0, -58 - (i % 4) * 10);
      scene.add(cg);
      clouds.push(cg);
    }

    // --- Ultra-HD Starry Sky (2048px Milky Way + 4200 Twinkling Stars + 1024px Moon + Aurora + Meteors + 85 Fireflies) ---
    const nightGroup = new THREE.Group();
    scene.add(nightGroup);

    function createMilkyWayTexture() {
      const c = document.createElement('canvas');
      c.width = 2048; c.height = 1024;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, 2048, 1024);

      ctx.save();
      ctx.translate(1024, 340);
      ctx.rotate(-0.34);
      const bandGrad = ctx.createLinearGradient(0, -190, 0, 190);
      bandGrad.addColorStop(0.0, 'rgba(30, 58, 138, 0)');
      bandGrad.addColorStop(0.28, 'rgba(56, 102, 200, 0.22)');
      bandGrad.addColorStop(0.50, 'rgba(196, 181, 253, 0.34)');
      bandGrad.addColorStop(0.72, 'rgba(56, 130, 210, 0.20)');
      bandGrad.addColorStop(1.0, 'rgba(30, 58, 138, 0)');
      ctx.fillStyle = bandGrad;
      ctx.fillRect(-1300, -190, 2600, 380);

      const corePuffs = [
        [-420, 12, 240, 'rgba(125,211,252,0.18)'],
        [-120, -18, 290, 'rgba(192,132,252,0.22)'],
        [180, 14, 260, 'rgba(253,224,171,0.20)'],
        [480, -10, 230, 'rgba(147,197,253,0.18)'],
        [-740, -14, 210, 'rgba(167,139,250,0.14)'],
        [760, 18, 210, 'rgba(96,165,250,0.14)']
      ];
      corePuffs.forEach(([px, py, r, col]) => {
        const g = ctx.createRadialGradient(px, py, 12, px, py, r);
        g.addColorStop(0, col);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
      });

      ctx.strokeStyle = 'rgba(4, 8, 22, 0.32)';
      ctx.lineWidth = 34;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-980, 8);
      ctx.bezierCurveTo(-320, -32, 280, 42, 980, -10);
      ctx.stroke();

      let seed = 1337;
      const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
      for (let i = 0; i < 4200; i++) {
        const x = (rand() - 0.5) * 2300;
        const y = (rand() - 0.5) * (rand() < 0.72 ? 210 : 540);
        const sz = rand() < 0.88 ? 1.1 : 2.1;
        const tint = rand();
        ctx.fillStyle = tint < 0.55 ? 'rgba(255,255,255,0.85)' : (tint < 0.80 ? 'rgba(186,230,253,0.82)' : 'rgba(254,240,138,0.80)');
        ctx.beginPath(); ctx.arc(x, y, sz, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();

      for (let i = 0; i < 26; i++) {
        const sx = 80 + ((i * 317) % 1880);
        const sy = 50 + ((i * 151) % 420);
        const r = 6 + (i % 4) * 3;
        const g = ctx.createRadialGradient(sx, sy, 1, sx, sy, r * 1.9);
        g.addColorStop(0, 'rgba(255,255,255,0.95)');
        g.addColorStop(0.4, i % 2 === 0 ? 'rgba(186,230,253,0.45)' : 'rgba(254,240,138,0.45)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(sx, sy, r * 1.9, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(sx - r * 1.6, sy); ctx.lineTo(sx + r * 1.6, sy);
        ctx.moveTo(sx, sy - r * 1.6); ctx.lineTo(sx, sy + r * 1.6);
        ctx.stroke();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      return tex;
    }

    const starDomeTex = createMilkyWayTexture();
    const starDomeMat = new THREE.MeshBasicMaterial({
      map: starDomeTex,
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false
    });
    const starDome = new THREE.Mesh(new THREE.SphereGeometry(208, 32, 20), starDomeMat);
    nightGroup.add(starDome);

    function createStarPoints(count, size, seedOffset) {
      const pos = new Float32Array(count * 3);
      const col = new Float32Array(count * 3);
      const palette = [
        new THREE.Color('#ffffff'),
        new THREE.Color('#dbeafe'),
        new THREE.Color('#fef3c7'),
        new THREE.Color('#c7d2fe'),
        new THREE.Color('#fbcfe8')
      ];
      let s = 4921 + seedOffset * 97;
      const rnd = () => { s = (s * 48271) % 2147483647; return (s - 1) / 2147483646; };
      for (let i = 0; i < count; i++) {
        const theta = rnd() * Math.PI * 2;
        const phi = Math.acos(0.05 + rnd() * 0.95);
        const r = 192 + rnd() * 10;
        pos[i * 3]     = r * Math.sin(phi) * Math.cos(theta);
        pos[i * 3 + 1] = r * Math.cos(phi);
        pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
        const c = palette[Math.floor(rnd() * palette.length)];
        col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const mat = new THREE.PointsMaterial({
        size,
        vertexColors: true,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        fog: false,
        sizeAttenuation: true
      });
      return { points: new THREE.Points(geo, mat), mat };
    }
    const starLayerA = createStarPoints(2600, 1.15, 1);
    const starLayerB = createStarPoints(1600, 1.75, 2);
    nightGroup.add(starLayerA.points, starLayerB.points);

    function createHDMoonTexture() {
      const c = document.createElement('canvas');
      c.width = 1024; c.height = 1024;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, 1024, 1024);

      ctx.save();
      ctx.beginPath();
      ctx.arc(512, 512, 468, 0, Math.PI * 2);
      ctx.clip();

      const baseG = ctx.createRadialGradient(430, 410, 40, 512, 512, 475);
      baseG.addColorStop(0.0, '#fffdf5');
      baseG.addColorStop(0.55, '#ede9db');
      baseG.addColorStop(0.86, '#cfc9b8');
      baseG.addColorStop(1.0, '#9e9788');
      ctx.fillStyle = baseG;
      ctx.fillRect(0, 0, 1024, 1024);

      const maria = [
        [370, 380, 155, 120, -0.3, 0.24],
        [540, 340, 130, 105, 0.2, 0.22],
        [635, 455, 118, 92, 0.5, 0.24],
        [435, 535, 145, 95, -0.2, 0.18],
        [605, 610, 110, 82, 0.3, 0.19],
        [315, 520, 95, 78, -0.5, 0.16]
      ];
      maria.forEach(([mx, my, rx, ry, rot, al]) => {
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(rot);
        const mg = ctx.createRadialGradient(0, 0, 10, 0, 0, rx);
        mg.addColorStop(0, `rgba(76, 82, 98, ${al})`);
        mg.addColorStop(0.68, `rgba(92, 98, 112, ${al * 0.6})`);
        mg.addColorStop(1, 'rgba(92, 98, 112, 0)');
        ctx.fillStyle = mg;
        ctx.scale(1, ry / rx);
        ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      });

      let ms = 777;
      const mr = () => { ms = (ms * 16807) % 2147483647; return (ms - 1) / 2147483646; };
      for (let i = 0; i < 160; i++) {
        const ang = mr() * Math.PI * 2;
        const dist = Math.sqrt(mr()) * 435;
        const cx = 512 + Math.cos(ang) * dist;
        const cy = 512 + Math.sin(ang) * dist;
        const cr = 4 + Math.pow(mr(), 2.4) * 34;
        ctx.fillStyle = 'rgba(72, 76, 88, 0.18)';
        ctx.beginPath(); ctx.arc(cx + cr * 0.12, cy + cr * 0.12, cr, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255, 254, 245, 0.34)';
        ctx.lineWidth = Math.max(1, cr * 0.1);
        ctx.beginPath(); ctx.arc(cx - cr * 0.08, cy - cr * 0.08, cr * 0.94, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      return tex;
    }

    const moonTex = createHDMoonTexture();
    const moonMat = new THREE.SpriteMaterial({ map: moonTex, transparent: true, fog: false, depthWrite: false });
    const moonSprite = new THREE.Sprite(moonMat);
    moonSprite.scale.set(22, 22, 1);
    moonSprite.position.set(-46, 54, -158);
    nightGroup.add(moonSprite);

    const moonHaloCanvas = document.createElement('canvas');
    moonHaloCanvas.width = 256; moonHaloCanvas.height = 256;
    const mhCtx = moonHaloCanvas.getContext('2d');
    const mhG = mhCtx.createRadialGradient(128, 128, 18, 128, 128, 126);
    mhG.addColorStop(0, 'rgba(224, 242, 254, 0.45)');
    mhG.addColorStop(0.45, 'rgba(147, 197, 253, 0.16)');
    mhG.addColorStop(1, 'rgba(147, 197, 253, 0)');
    mhCtx.fillStyle = mhG;
    mhCtx.fillRect(0, 0, 256, 256);
    const moonHaloTex = new THREE.CanvasTexture(moonHaloCanvas);
    const moonHaloMat = new THREE.SpriteMaterial({ map: moonHaloTex, transparent: true, blending: THREE.AdditiveBlending, fog: false, depthWrite: false });
    const moonHalo = new THREE.Sprite(moonHaloMat);
    moonHalo.scale.set(58, 58, 1);
    moonHalo.position.copy(moonSprite.position);
    nightGroup.add(moonHalo);

    const moonShimmerMat = new THREE.MeshBasicMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const moonShimmer = new THREE.Mesh(new THREE.PlaneGeometry(14, 96), moonShimmerMat);
    moonShimmer.rotation.x = -Math.PI / 2;
    moonShimmer.position.set(-22, -0.22, -78);
    nightGroup.add(moonShimmer);

    const auroraCanvas = document.createElement('canvas');
    auroraCanvas.width = 512; auroraCanvas.height = 256;
    const auCtx = auroraCanvas.getContext('2d');
    const auG = auCtx.createLinearGradient(0, 256, 0, 0);
    auG.addColorStop(0.0, 'rgba(16, 185, 129, 0)');
    auG.addColorStop(0.25, 'rgba(52, 211, 153, 0.42)');
    auG.addColorStop(0.55, 'rgba(56, 189, 248, 0.30)');
    auG.addColorStop(0.82, 'rgba(167, 139, 250, 0.20)');
    auG.addColorStop(1.0, 'rgba(167, 139, 250, 0)');
    auCtx.fillStyle = auG;
    auCtx.fillRect(0, 0, 512, 256);
    const auroraTex = new THREE.CanvasTexture(auroraCanvas);
    const auroraGeo = new THREE.PlaneGeometry(140, 28, 36, 4);
    const auroraBaseZ = new Float32Array(auroraGeo.attributes.position.count);
    for (let i = 0; i < auroraBaseZ.length; i++) auroraBaseZ[i] = auroraGeo.attributes.position.getZ(i);
    const auroraMat = new THREE.MeshBasicMaterial({
      map: auroraTex,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false
    });
    const auroraMesh = new THREE.Mesh(auroraGeo, auroraMat);
    auroraMesh.position.set(14, 34, -148);
    nightGroup.add(auroraMesh);

    const meteors = [];
    const meteorGeo = new THREE.CylinderGeometry(0.05, 0.28, 9.5, 6);
    meteorGeo.rotateZ(Math.PI / 2);
    let nextMeteorSec = 2.5;
    function spawnMeteor() {
      const mMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      const mesh = new THREE.Mesh(meteorGeo, mMat);
      const sx = -85 + Math.random() * 170;
      const sy = 45 + Math.random() * 35;
      const sz = -135 - Math.random() * 35;
      mesh.position.set(sx, sy, sz);
      mesh.rotation.z = -0.35 - Math.random() * 0.25;
      nightGroup.add(mesh);
      meteors.push({ mesh, vx: (Math.random() > 0.5 ? 1 : -1) * (65 + Math.random() * 35), vy: -28 - Math.random() * 14, age: 0, life: 1.15 });
    }

    const fireflyCanvas = document.createElement('canvas');
    fireflyCanvas.width = 64; fireflyCanvas.height = 64;
    const ffCtx = fireflyCanvas.getContext('2d');
    const ffG = ffCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
    ffG.addColorStop(0, 'rgba(254, 249, 195, 1)');
    ffG.addColorStop(0.35, 'rgba(190, 242, 100, 0.72)');
    ffG.addColorStop(1, 'rgba(190, 242, 100, 0)');
    ffCtx.fillStyle = ffG;
    ffCtx.fillRect(0, 0, 64, 64);
    const fireflyTex = new THREE.CanvasTexture(fireflyCanvas);
    const fireflyMat = new THREE.SpriteMaterial({ map: fireflyTex, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    const fireflies = [];
    const fireflyGroup = new THREE.Group();
    scene.add(fireflyGroup);
    for (let i = 0; i < 85; i++) {
      const sp = new THREE.Sprite(fireflyMat.clone());
      const bx = -18 + Math.random() * 36;
      const bz = -32 + Math.random() * 44;
      const by = 0.6 + Math.random() * 2.8;
      sp.position.set(bx, by, bz);
      const sc = 0.18 + Math.random() * 0.16;
      sp.scale.set(sc, sc, 1);
      fireflyGroup.add(sp);
      fireflies.push({ sp, bx, by, bz, phase: Math.random() * Math.PI * 2, speed: 0.6 + Math.random() * 0.9, baseScale: sc });
    }

    const moonLight = new THREE.DirectionalLight(0x93c5fd, 0.42);
    moonLight.position.set(-16, 26, -32);
    scene.add(moonLight);

    // Controllable Interior Villa Lamps + Pier Lanterns
    const roomLightsGroup = new THREE.Group();
    scene.add(roomLightsGroup);
    const lampBulbMats = [];
    const lampPointLights = [];

    function addCeilingPendant(px, pz) {
      const pg = new THREE.Group();
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.95, 6), new THREE.MeshStandardMaterial({ color: 0x222222 }));
      cord.position.y = 5.32;
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.24, 14, 1, true), new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.35, metalness: 0.65, side: THREE.DoubleSide }));
      shade.position.y = 4.82;
      const bMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
      lampBulbMats.push(bMat);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), bMat);
      bulb.position.y = 4.74;
      const pt = new THREE.PointLight(0xffd79a, 1.15, 16, 1.5);
      pt.position.set(0, 4.45, 0);
      lampPointLights.push({ light: pt, baseIntensity: 1.15 });
      pg.add(cord, shade, bulb, pt);
      pg.position.set(px, 0, pz);
      roomLightsGroup.add(pg);
    }
    addCeilingPendant(0, 0);
    addCeilingPendant(-6.6, -4.5);
    addCeilingPendant(-6.6, 5.2);
    addCeilingPendant(2.8, 6.2);

    (function addSofaFloorLamp() {
      const fg = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.05, 14), new THREE.MeshStandardMaterial({ color: 0x2b2520, roughness: 0.4, metalness: 0.5 }));
      base.position.y = 0.025;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.95, 8), new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.3, metalness: 0.7 }));
      pole.position.y = 1.0;
      const bMat = new THREE.MeshBasicMaterial({ color: 0xffe8b6 });
      lampBulbMats.push(bMat);
      const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 0.34, 14), bMat);
      shade.position.y = 1.98;
      const pt = new THREE.PointLight(0xffcf87, 0.85, 10, 1.6);
      pt.position.set(0, 1.92, 0);
      lampPointLights.push({ light: pt, baseIntensity: 0.85 });
      fg.add(base, pole, shade, pt);
      fg.position.set(-8.6, 0, -0.5);
      roomLightsGroup.add(fg);
    })();

    function applyLightsState(on, broadcast = false) {
      state.lightsOn = Boolean(on);
      localStorage.setItem('trpg3d_lights', String(state.lightsOn));
      lampPointLights.forEach((it) => { it.light.intensity = state.lightsOn ? it.baseIntensity : 0; });
      lampBulbMats.forEach((m) => { m.color.setHex(state.lightsOn ? 0xfff3c4 : 0x4b5563); });
      interiorFill.intensity = state.lightsOn ? 0.72 : 0.14;
      if (el.btnRoomLights) {
        el.btnRoomLights.classList.toggle('active', state.lightsOn);
        el.btnRoomLights.textContent = state.lightsOn ? '💡 灯光' : '🔌 关灯';
      }
      if (broadcast) {
        broadcastMessage({ type: 'lights_sync', senderId: clientId, on: state.lightsOn, ts: Date.now() });
      }
    }

    function updateDayNightVisuals(sec) {
      if (state.currentMap === 'mono') {
        nightGroup.visible = false;
        fireflyGroup.visible = false;
        moonLight.intensity = 0;
        return;
      }
      const p = ((state.dayTime % 1) + 1) % 1;
      const sunAngle = (p - 0.25) * Math.PI * 2;
      const elev = Math.sin(sunAngle);
      const dayFactor = Math.max(0, Math.min(1, (elev + 0.16) / 0.65));
      const nightFactor = Math.max(0, Math.min(1, (-elev + 0.18) / 0.55));
      const duskFactor = Math.max(0, 1 - Math.abs(elev) * 3.8);

      drawSkyGradient(false);
      const bgDay = new THREE.Color(state.currentMap === 'forest' ? 0x7bc6f2 : 0x6ec3f4);
      const bgNight = new THREE.Color(0x050c1f);
      scene.background.copy(bgNight).lerp(bgDay, dayFactor);

      const sunVis = dayFactor > 0.04;
      sunDisc.visible = sunVis;
      sunHalo.visible = sunVis;
      sunOuterHalo.visible = sunVis;
      sunCorona.visible = sunVis;
      const sx = Math.cos(sunAngle) * 110;
      const sy = Math.max(-18, Math.sin(sunAngle) * 76);
      sunDisc.position.set(sx, sy, -162);
      sunHalo.position.copy(sunDisc.position);
      sunOuterHalo.position.copy(sunDisc.position);
      sunCorona.position.copy(sunDisc.position);

      const baseSun = state.currentMap === 'forest' ? 1.55 : 1.75;
      sunLight.intensity = Math.max(0.05, baseSun * dayFactor + audioBeat * 0.45 * dayFactor);
      sunLight.color.setHex(duskFactor > 0.35 ? 0xffb37a : 0xffe9bf);
      hemiLight.intensity = 0.24 + 0.68 * dayFactor;
      hemiLight.color.setHex(nightFactor > 0.5 ? 0x4c6b9e : 0xfff7e2);
      hemiLight.groundColor.setHex(nightFactor > 0.5 ? 0x162238 : 0x8ea6a8);
      moonLight.intensity = 0.48 * nightFactor;

      cloudMat.opacity = 0.14 + 0.66 * dayFactor;
      cloudMat.color.setHex(duskFactor > 0.35 ? 0xffcfb3 : (nightFactor > 0.5 ? 0x3b4d70 : 0xffffff));

      oceanMat.color.copy(new THREE.Color(0x0a2942)).lerp(new THREE.Color(0x1e8eb0), dayFactor);

      nightGroup.visible = nightFactor > 0.02;
      if (nightGroup.visible) {
        starDomeMat.opacity = 0.96 * nightFactor;
        starLayerA.mat.opacity = (0.72 + Math.sin(sec * 2.1) * 0.24) * nightFactor;
        starLayerB.mat.opacity = (0.68 + Math.cos(sec * 1.6 + 1.1) * 0.28) * nightFactor;
        moonMat.opacity = nightFactor;
        moonHaloMat.opacity = 0.72 * nightFactor;
        moonShimmerMat.opacity = (0.18 + Math.sin(sec * 1.8) * 0.05) * nightFactor;
        auroraMat.opacity = (0.34 + Math.sin(sec * 0.7) * 0.10) * nightFactor;

        const aPos = auroraGeo.attributes.position;
        for (let i = 0; i < aPos.count; i++) {
          const ax = aPos.getX(i);
          aPos.setZ(i, auroraBaseZ[i] + Math.sin(ax * 0.055 + sec * 0.65) * 6.5);
        }
        aPos.needsUpdate = true;

        if (sec >= nextMeteorSec && nightFactor > 0.55) {
          spawnMeteor();
          nextMeteorSec = sec + 4.5 + Math.random() * 6.5;
        }
        for (let i = meteors.length - 1; i >= 0; i--) {
          const m = meteors[i];
          m.age += 0.016;
          m.mesh.position.x += m.vx * 0.016;
          m.mesh.position.y += m.vy * 0.016;
          m.mesh.material.opacity = Math.max(0, (1 - m.age / m.life) * nightFactor);
          if (m.age >= m.life) {
            nightGroup.remove(m.mesh);
            m.mesh.material.dispose();
            meteors.splice(i, 1);
          }
        }
      }

      const ffAlpha = Math.max(nightFactor, duskFactor * 0.75);
      fireflyGroup.visible = ffAlpha > 0.05 && state.currentMap !== 'mono';
      if (fireflyGroup.visible) {
        fireflies.forEach((f) => {
          const pulse = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(sec * f.speed * 2.4 + f.phase), 2);
          f.sp.position.set(
            f.bx + Math.sin(sec * f.speed * 0.7 + f.phase) * 0.85,
            f.by + Math.cos(sec * f.speed * 0.9 + f.phase) * 0.42,
            f.bz + Math.cos(sec * f.speed * 0.6 + f.phase) * 0.85
          );
          f.sp.material.opacity = pulse * ffAlpha;
          const sc = f.baseScale * (0.75 + pulse * 0.45);
          f.sp.scale.set(sc, sc, 1);
        });
      }
    }

    // --- Map Groups: 1) Seaside Scenery  2) Forest Meadow Scenery ---
    const seasideGroup = new THREE.Group();
    const forestGroup = new THREE.Group();
    scene.add(seasideGroup, forestGroup);

    // --- 1. SEASIDE SCENERY (Ocean, Beach, Palms, Sailboats, Loungers) ---
    const sandMat = new THREE.MeshStandardMaterial({ color: 0xe6cfa2, roughness: 0.96 });
    const sandBeach = new THREE.Mesh(new THREE.PlaneGeometry(180, 90), sandMat);
    sandBeach.rotation.x = -Math.PI / 2;
    sandBeach.position.set(0, -0.04, 14);
    sandBeach.receiveShadow = true;
    seasideGroup.add(sandBeach);

    const shoreSlope = new THREE.Mesh(new THREE.PlaneGeometry(180, 26), sandMat);
    shoreSlope.rotation.x = -Math.PI / 2 + 0.165;
    shoreSlope.position.set(0, -2.05, -29.5);
    shoreSlope.receiveShadow = true;
    seasideGroup.add(shoreSlope);

    const seabed = new THREE.Mesh(new THREE.PlaneGeometry(240, 130), new THREE.MeshStandardMaterial({ color: 0x9b8c6c, roughness: 0.98 }));
    seabed.rotation.x = -Math.PI / 2;
    seabed.position.set(0, -4.25, -94);
    seabed.receiveShadow = true;
    seasideGroup.add(seabed);

    const oceanGeo = new THREE.PlaneGeometry(240, 130, 56, 30);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanBaseY = new Float32Array(oceanGeo.attributes.position.count);
    for (let i = 0; i < oceanBaseY.length; i++) oceanBaseY[i] = oceanGeo.attributes.position.getY(i);
    const oceanMat = new THREE.MeshStandardMaterial({
      color: 0x1e8eb0, roughness: 0.16, metalness: 0.25, transparent: true, opacity: 0.84, side: THREE.DoubleSide
    });
    const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    oceanMesh.position.set(0, -0.34, -89);
    oceanMesh.receiveShadow = true;
    seasideGroup.add(oceanMesh);

    const foamMat = new THREE.MeshBasicMaterial({ color: 0xf4fcff, transparent: true, opacity: 0.65 });
    const foamStrip = new THREE.Mesh(new THREE.PlaneGeometry(180, 1.3), foamMat);
    foamStrip.rotation.x = -Math.PI / 2;
    foamStrip.position.set(0, -0.26, -24.8);
    seasideGroup.add(foamStrip);

    const islandMat = new THREE.MeshStandardMaterial({ color: 0x5c7c66, roughness: 0.95 });
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x867e75, roughness: 0.92 });
    [[-46, -85, 16, 11], [38, -94, 22, 14], [72, -72, 14, 9]].forEach(([ix, iz, ir, ih]) => {
      const isl = new THREE.Mesh(new THREE.ConeGeometry(ir, ih, 10), islandMat);
      isl.position.set(ix, ih * 0.35 - 0.5, iz);
      seasideGroup.add(isl);
    });
    [[-16, -21, 1.8], [-19, -23, 2.5], [16, -20, 2.1], [21, -24, 2.7]].forEach(([rx, rz, rs]) => {
      const b = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 0), rockMat);
      b.position.set(rx, rs * 0.35 - 0.2, rz);
      b.scale.set(1.3, 0.75, 1.1);
      b.castShadow = true; b.receiveShadow = true;
      seasideGroup.add(b);
    });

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
      seasideGroup.add(sb);
      sailboats.push({ mesh: sb, speed, baseZ: bz });
    }
    addSailboat(-28, -56, 1.1);
    addSailboat(22, -72, -0.8);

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
      seasideGroup.add(pg);
      palms.push({ crown, phase: Math.random() * 6 });
    }
    [
      [-14, -17, 1.1, 0.16], [14, -16.5, 1.2, -0.14], [-18, -8, 1.0, 0.12],
      [17, -7, 1.15, -0.15], [-16, 10, 1.05, 0.1], [16, 12, 1.15, -0.12]
    ].forEach(([x, z, s, l]) => addPalmTree(x, z, s, l));

    // --- 2. FOREST MEADOW SCENERY (Lawn, Hills, Pond, Pine Trees, Stone Path) ---
    const forestLawn = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), new THREE.MeshStandardMaterial({ color: 0x6ca354, roughness: 0.95 }));
    forestLawn.rotation.x = -Math.PI / 2;
    forestLawn.position.y = -0.04;
    forestLawn.receiveShadow = true;
    forestGroup.add(forestLawn);

    const hillMat = new THREE.MeshStandardMaterial({ color: 0x568d4a, roughness: 0.95 });
    [[-34, -46, 18, 9], [20, -52, 22, 11], [46, -24, 16, 7], [-46, 14, 19, 8], [34, 42, 20, 9]].forEach(([hx, hz, hr, hh]) => {
      const hill = new THREE.Mesh(new THREE.ConeGeometry(hr, hh, 12), hillMat);
      hill.position.set(hx, hh * 0.42, hz);
      forestGroup.add(hill);
    });

    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xbcb6aa, roughness: 0.9 });
    for (let i = 0; i < 6; i++) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.7, 0.05, 7), stoneMat);
      st.position.set((i % 2 === 0 ? -0.35 : 0.35), 0.0, -19.8 - i * 1.5);
      st.receiveShadow = true;
      forestGroup.add(st);
    }
    const pondWater = new THREE.Mesh(
      new THREE.CylinderGeometry(3.8, 3.8, 0.04, 22),
      new THREE.MeshStandardMaterial({ color: 0x5ab2cf, roughness: 0.15, metalness: 0.2 })
    );
    pondWater.position.set(11.5, -0.01, -22);
    forestGroup.add(pondWater);

    const fLeaf1 = new THREE.MeshStandardMaterial({ color: 0x4e8c42, roughness: 0.85 });
    const fLeaf2 = new THREE.MeshStandardMaterial({ color: 0x67a84f, roughness: 0.85 });
    function addPineTree(tx, tz, s = 1) {
      const tg = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * s, 0.34 * s, 2.2 * s, 7), palmTrunkMat);
      trunk.position.y = 1.1 * s; trunk.castShadow = true;
      const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.7 * s, 2.6 * s, 7), fLeaf1);
      c1.position.y = 2.9 * s; c1.castShadow = true;
      const c2 = new THREE.Mesh(new THREE.ConeGeometry(1.25 * s, 2.1 * s, 7), fLeaf2);
      c2.position.y = 4.2 * s; c2.castShadow = true;
      tg.add(trunk, c1, c2);
      tg.position.set(tx, -0.04, tz);
      forestGroup.add(tg);
    }
    [
      [-15, -14, 1.1], [15, -15, 1.2], [-18, -3, 1.3], [17, 2, 1.15],
      [-16, 12, 1.0], [16, 14, 1.25], [-8, 18, 1.1], [9, 17, 1.3],
      [-13, -25, 1.4], [5, -28, 1.2], [20, -24, 1.1], [-23, -19, 1.3]
    ].forEach(([x, z, s]) => addPineTree(x, z, s));

    // --- Shared Wooden Terrace & Balustrade (Used in Seaside & Forest, hidden or monochrome in Mono) ---
    const deckMat = new THREE.MeshStandardMaterial({ color: 0xb98d61, roughness: 0.78 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(17.2, 0.2, 7.2), deckMat);
    deck.position.set(0, 0.04, -14.8);
    deck.receiveShadow = true; deck.castShadow = true;
    scene.add(deck);

    const step1 = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.1, 0.9), deckMat);
    step1.position.set(0, -0.01, -18.7);
    step1.receiveShadow = true;
    scene.add(step1);

    // --- Seamless Deep-Sea Fishing Pier (extends directly from terrace steps to deep ocean z=-33.6) ---
    const pierGroup = new THREE.Group();
    const pierWoodMat = new THREE.MeshStandardMaterial({ color: 0xa67c52, roughness: 0.82 });
    const pierPostMat = new THREE.MeshStandardMaterial({ color: 0x5c3e24, roughness: 0.88 });
    const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.18, 13.4), pierWoodMat);
    pierDeck.position.set(0, 0.15, -25.1);
    pierDeck.castShadow = true; pierDeck.receiveShadow = true;
    pierGroup.add(pierDeck);

    const pierTip = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.18, 2.2), pierWoodMat);
    pierTip.position.set(0, 0.15, -32.7);
    pierTip.castShadow = true; pierTip.receiveShadow = true;
    pierGroup.add(pierTip);

    [-20.0, -23.5, -27.0, -30.5, -33.3].forEach((pz, idx) => {
      const xOff = idx === 4 ? 2.45 : 1.52;
      [-xOff, xOff].forEach((px) => {
        const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 5.2, 8), pierPostMat);
        piling.position.set(px, -1.75, pz);
        piling.castShadow = true;
        pierGroup.add(piling);
      });
    });

    [-2.45, 2.45].forEach((lx) => {
      const lPost = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.45, 8), pierPostMat);
      lPost.position.set(lx, 0.96, -33.3);
      const bMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
      lampBulbMats.push(bMat);
      const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.22), bMat);
      lantern.position.set(lx, 1.72, -33.3);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.14, 4), new THREE.MeshStandardMaterial({ color: 0x222222 }));
      cap.position.set(lx, 1.92, -33.3); cap.rotation.y = Math.PI / 4;
      const pt = new THREE.PointLight(0xffcf87, 0.95, 13, 1.5);
      pt.position.set(lx, 1.72, -33.3);
      lampPointLights.push({ light: pt, baseIntensity: 0.95 });
      pierGroup.add(lPost, lantern, cap, pt);
    });
    seasideGroup.add(pierGroup);

    // --- Two 3D Flip-Lid Trash Bins (Indoor Villa + Fishing Pier) ---
    const trashBins = [];
    function createTrashBin(tx, ty, tz, parentGroup) {
      const g = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.35 });
      const rimMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.6 });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.21, 0.62, 14), bodyMat);
      body.position.y = 0.31; body.castShadow = true;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.025, 8, 18), rimMat);
      rim.rotation.x = Math.PI / 2; rim.position.y = 0.62;
      const lidPivot = new THREE.Group();
      lidPivot.position.set(0, 0.63, -0.24);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.04, 14), rimMat);
      lid.position.set(0, 0.02, 0.24);
      lidPivot.add(lid);
      g.add(body, rim, lidPivot);
      g.position.set(tx, ty, tz);
      parentGroup.add(g);
      trashBins.push({ x: tx, y: ty, z: tz, lidPivot, openAnim: 0 });
    }
    createTrashBin(9.8, 0, 2.2, scene);
    createTrashBin(-2.0, 0.24, -32.2, seasideGroup);

    const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x2b2520, roughness: 0.45, metalness: 0.45 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xdff5ff, transparent: true, opacity: 0.16, roughness: 0.06, metalness: 0.1, depthWrite: false });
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

    // Two Outdoor Beach Loungers + Parasol Umbrella (Seaside Deck)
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
      seasideGroup.add(lg);
    }
    addLounger(-5.6, -15.2);
    addLounger(-4.1, -15.2);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.6, 8), bronzeMat);
    pole.position.set(-4.85, 1.44, -14.5); pole.castShadow = true;
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.75, 0.55, 8), whiteCushionMat);
    canopy.position.set(-4.85, 2.68, -14.5); canopy.castShadow = true;
    seasideGroup.add(pole, canopy);

    // Monochrome Map Floor (used when currentMap === 'mono')
    const monoPlane = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), new THREE.MeshStandardMaterial({ color: 0xe6e6e6, roughness: 0.95 }));
    monoPlane.rotation.x = -Math.PI / 2;
    monoPlane.position.y = -0.04;
    monoPlane.receiveShadow = true;
    monoPlane.visible = false;
    scene.add(monoPlane);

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

    // Architectural Ceiling with Rhythmic Timber Pergola Skylight (grouped for clean top-down pool view)
    const ceilingGroup = new THREE.Group();
    scene.add(ceilingGroup);
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xf4ede2, roughness: 0.9 });
    [
      [0, 5.82, -8.0, 22.8, 0.26, 6.8],
      [0, 5.82, 8.0, 22.8, 0.26, 6.8],
      [-8.0, 5.82, 0, 6.8, 0.26, 9.4],
      [8.0, 5.82, 0, 6.8, 0.26, 9.4]
    ].forEach(([rx, ry, rz, rw, rh, rd]) => {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(rw, rh, rd), roofMat);
      slab.position.set(rx, ry, rz); slab.castShadow = true; slab.receiveShadow = true;
      ceilingGroup.add(slab);
    });

    // Skylight glass + warm cedar louver beams overhead casting rhythmic shadows!
    const skyGlass = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 9.4), glassMat);
    skyGlass.rotation.x = Math.PI / 2; skyGlass.position.y = 5.88;
    ceilingGroup.add(skyGlass);
    const cedarMat = new THREE.MeshStandardMaterial({ color: 0x7a4e2c, roughness: 0.7 });
    for (let bx = -3.6; bx <= 3.6; bx += 1.8) {
      const louver = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.26, 9.4), cedarMat);
      louver.position.set(bx, 5.74, 0); louver.castShadow = true;
      ceilingGroup.add(louver);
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

    // --- Sittable Spots (6 Chairs + Sofa) ---
    const sittableSpots = [];

    // 2. Six Sculpted Designer Dining Chairs (Sittable!)
    function addDesignerChair(angle) {
      const ch = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 14), whiteCushionMat);
      seat.position.y = 0.48; seat.castShadow = true;
      const seatRim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.04, 14), walnutMat);
      seatRim.position.y = 0.43;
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
      [[-0.2, -0.18], [0.2, -0.18], [-0.22, 0.2], [0.22, 0.2]].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.02, 0.44, 6), walnutMat);
        leg.position.set(lx, 0.22, lz); leg.castShadow = true;
        ch.add(leg);
      });
      ch.add(seat, seatRim);
      const r = 3.75;
      const cx = Math.cos(angle) * r;
      const cz = Math.sin(angle) * r;
      ch.position.set(cx, 0, cz);
      ch.lookAt(0, 0, 0);
      ch.rotateY(Math.PI);
      scene.add(ch);
      sittableSpots.push({ x: cx, y: 0.22, z: cz, faceYaw: Math.atan2(cx, cz), label: '椅子' });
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
    [[-1.0, 0.58, 0.16, 0x2f8f9d], [-0.45, 0.58, 0.16, 0xe0b86b], [1.1, 0.58, 0.16, 0x2f8f9d]].forEach(([px, py, pz, col]) => {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.36, 0.14), new THREE.MeshStandardMaterial({ color: col, roughness: 0.85 }));
      pil.position.set(px, py, pz); pil.rotation.x = -0.25; pil.castShadow = true;
      sofaGroup.add(pil);
    });
    sofaGroup.add(sBase1, sBase2, sBack1, sArm);
    sofaGroup.position.set(-7.6, 0, 1.8);
    sofaGroup.rotation.y = Math.PI / 2;
    scene.add(sofaGroup);
    sittableSpots.push({ x: -7.5, y: 0.18, z: 1.3, faceYaw: -Math.PI / 2, label: '沙发' });
    sittableSpots.push({ x: -7.5, y: 0.18, z: 2.4, faceYaw: -Math.PI / 2, label: '沙发' });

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

    // 4. Designer Walnut Credenza + Warm Dome Lamp + Bookshelves
    function addDesignerCredenza(cx, cz) {
      const cg = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.72, 0.65), walnutMat);
      body.position.y = 0.56; body.castShadow = true; body.receiveShadow = true;
      [[-1.4, -0.22], [1.4, -0.22], [-1.4, 0.22], [1.4, 0.22]].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.02, 0.22, 6), brassMat);
        leg.position.set(lx, 0.11, lz);
        cg.add(leg);
      });
      const lStem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.4, 8), brassMat);
      lStem.position.set(-1.1, 1.12, 0);
      const lShade = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), brassMat);
      lShade.position.set(-1.1, 1.32, 0);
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

    // --- 5. 3D 比赛级九尺联机台球桌（完全封闭箱体 + 零闪烁库边 + 高亮3D光束 + 接触阴影 + 完整8球裁判 + 独立双视角缩放） ---
    const POOL = {
      x: 7.4,
      z: -1.6,
      topY: 0.86,
      halfW: 0.96,
      halfL: 1.92,
      ballR: 0.048,
      pocketR: 0.112
    };
    const poolGroup = new THREE.Group();
    poolGroup.position.set(POOL.x, 0, POOL.z);
    scene.add(poolGroup);

    // High-res baked championship baize texture (includes baulk line & spots, zero extra overlapping decals!)
    function createBaizeTexture() {
      const c = document.createElement('canvas');
      c.width = 1024; c.height = 2048;
      const ctx = c.getContext('2d');
      const grad = ctx.createRadialGradient(512, 1024, 120, 512, 1024, 1180);
      grad.addColorStop(0, '#137b4b');
      grad.addColorStop(0.72, '#0e633b');
      grad.addColorStop(1, '#0a4e2e');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1024, 2048);

      // Fine matte cloth micro-grain
      ctx.fillStyle = 'rgba(255,255,255,0.028)';
      for (let i = 0; i < 6000; i++) {
        ctx.fillRect((i * 197) % 1024, (i * 431) % 2048, 2, 2);
      }

      // Baulk line (open break line at +halfL * 0.5 => y = 1536)
      ctx.strokeStyle = 'rgba(240, 253, 244, 0.36)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(28, 1536);
      ctx.lineTo(996, 1536);
      ctx.stroke();

      // Head spot (baulk center), Center spot, Foot spot (rack apex at -halfL * 0.5 => y = 512)
      ctx.fillStyle = 'rgba(240, 253, 244, 0.55)';
      [512, 1024, 1536].forEach((sy) => {
        ctx.beginPath();
        ctx.arc(512, sy, 8, 0, Math.PI * 2);
        ctx.fill();
      });

      const tex = new THREE.CanvasTexture(c);
      tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);
      return tex;
    }

    const poolFeltMat = new THREE.MeshStandardMaterial({
      map: createBaizeTexture(),
      roughness: 0.94,
      metalness: 0.0
    });
    const poolCushionMat = new THREE.MeshStandardMaterial({
      color: 0x0e633b,
      roughness: 0.92,
      metalness: 0.0
    });
    const poolCabinetMat = new THREE.MeshStandardMaterial({
      color: 0x3b2213,
      roughness: 0.48,
      metalness: 0.08
    });
    const poolWoodRailMat = new THREE.MeshStandardMaterial({
      color: 0x4f2e1a,
      roughness: 0.42,
      metalness: 0.08
    });
    const poolBrassMat = new THREE.MeshStandardMaterial({
      color: 0xc9a14a,
      roughness: 0.28,
      metalness: 0.72
    });
    const poolPocketInnerMat = new THREE.MeshStandardMaterial({
      color: 0x0c0d10,
      roughness: 0.95
    });
    const poolDiamondMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.25,
      metalness: 0.1
    });

    // 1) Completely enclosed walnut cabinet & apron (top strictly at POOL.topY - 0.032, zero coplanar overlap!)
    const cabW = POOL.halfW * 2 + 0.32;
    const cabL = POOL.halfL * 2 + 0.32;
    const cabH = 0.25;
    const cabinetMesh = new THREE.Mesh(new THREE.BoxGeometry(cabW, cabH, cabL), poolCabinetMat);
    cabinetMesh.position.y = POOL.topY - 0.032 - cabH / 2;
    cabinetMesh.castShadow = true;
    cabinetMesh.receiveShadow = true;
    poolGroup.add(cabinetMesh);

    // Lower solid beveled sub-plinth (completely closes underside)
    const subPlinth = new THREE.Mesh(new THREE.BoxGeometry(cabW - 0.10, 0.07, cabL - 0.10), poolCabinetMat);
    subPlinth.position.y = POOL.topY - 0.032 - cabH - 0.035;
    subPlinth.castShadow = true;
    poolGroup.add(subPlinth);

    // Brass decorative skirt trim around all 4 enclosed cabinet sides
    const trimY = POOL.topY - 0.032 - cabH + 0.025;
    [
      [0, cabL / 2 + 0.008, cabW + 0.016, 0.016],
      [0, -(cabL / 2 + 0.008), cabW + 0.016, 0.016],
      [cabW / 2 + 0.008, 0, 0.016, cabL],
      [-(cabW / 2 + 0.008), 0, 0.016, cabL]
    ].forEach(([tx, tz, tw, td]) => {
      const tr = new THREE.Mesh(new THREE.BoxGeometry(tw, 0.024, td), poolBrassMat);
      tr.position.set(tx, trimY, tz);
      poolGroup.add(tr);
    });

    // 4 heavy tapered walnut legs + brass feet
    const legTopY = POOL.topY - 0.032 - cabH - 0.06;
    [
      [-POOL.halfW + 0.04, -POOL.halfL + 0.16],
      [ POOL.halfW - 0.04, -POOL.halfL + 0.16],
      [-POOL.halfW + 0.04,  POOL.halfL - 0.16],
      [ POOL.halfW - 0.04,  POOL.halfL - 0.16]
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.068, legTopY, 12), poolCabinetMat);
      leg.position.set(lx, legTopY / 2, lz);
      leg.castShadow = true;
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.082, 0.055, 12), poolBrassMat);
      foot.position.set(lx, 0.0275, lz);
      poolGroup.add(leg, foot);
    });

    // 2) Slate bed with tournament baize (top surface strictly at POOL.topY, castShadow=false to prevent acne)
    const bedThick = 0.03;
    const poolBed = new THREE.Mesh(
      new THREE.BoxGeometry(POOL.halfW * 2 + 0.09, bedThick, POOL.halfL * 2 + 0.09),
      poolFeltMat
    );
    poolBed.position.y = POOL.topY - bedThick / 2;
    poolBed.castShadow = false;
    poolBed.receiveShadow = true;
    poolGroup.add(poolBed);

    // 3) 6 Independent Segmented Cushion Rails + 6 Outer Walnut Rail Caps (strictly separated with clean gaps, ZERO edge flicker!)
    const railH = 0.068;
    const cushT = 0.056;
    const woodT = 0.115;
    const cornerGap = 0.145;
    const sideGap = 0.132;
    const endSegLen = POOL.halfW * 2 - cornerGap * 2;
    const sideSegLen = POOL.halfL - cornerGap - sideGap;
    const sCenterZ = (POOL.halfL - cornerGap + sideGap) / 2;

    function addSegmentedRail(cx, cz, lenX, lenZ, isHorizontal) {
      const yMid = POOL.topY + railH / 2 + 0.001;
      // Inner baize cushion nose
      const cush = new THREE.Mesh(
        new THREE.BoxGeometry(isHorizontal ? lenX : cushT, railH * 0.88, isHorizontal ? cushT : lenZ),
        poolCushionMat
      );
      cush.position.set(cx, POOL.topY + (railH * 0.88) / 2 + 0.001, cz);
      cush.castShadow = true;
      cush.receiveShadow = true;
      poolGroup.add(cush);

      // Outer walnut wood cap (strictly outside cushion, separated by 0.003m to prevent coplanar z-fighting)
      const offsetSign = isHorizontal ? (cz > 0 ? 1 : -1) : (cx > 0 ? 1 : -1);
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(isHorizontal ? lenX + 0.02 : woodT, railH + 0.008, isHorizontal ? woodT : lenZ + 0.02),
        poolWoodRailMat
      );
      const off = cushT / 2 + woodT / 2 + 0.002;
      cap.position.set(
        isHorizontal ? cx : cx + offsetSign * off,
        yMid + 0.002,
        isHorizontal ? cz + offsetSign * off : cz
      );
      cap.castShadow = true;
      cap.receiveShadow = true;
      poolGroup.add(cap);

      // Pearl white rail sighting diamonds (3 per segment)
      for (let d = -1; d <= 1; d++) {
        const dia = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.004, 0.022), poolDiamondMat);
        dia.rotation.y = Math.PI / 4;
        const step = (isHorizontal ? lenX : lenZ) * 0.28;
        dia.position.set(
          isHorizontal ? cx + d * step : cap.position.x,
          POOL.topY + railH + 0.008,
          isHorizontal ? cap.position.z : cz + d * step
        );
        poolGroup.add(dia);
      }
    }

    // Top & bottom short rails
    addSegmentedRail(0, -(POOL.halfL + cushT / 2), endSegLen, cushT, true);
    addSegmentedRail(0,  (POOL.halfL + cushT / 2), endSegLen, cushT, true);
    // Left & right split long rails (4 segments)
    addSegmentedRail(-(POOL.halfW + cushT / 2), -sCenterZ, cushT, sideSegLen, false);
    addSegmentedRail(-(POOL.halfW + cushT / 2),  sCenterZ, cushT, sideSegLen, false);
    addSegmentedRail( (POOL.halfW + cushT / 2), -sCenterZ, cushT, sideSegLen, false);
    addSegmentedRail( (POOL.halfW + cushT / 2),  sCenterZ, cushT, sideSegLen, false);

    // 4) 6 Enclosed Pockets + Brass Corner & Side Castings (seamlessly closing corners & sides)
    const POOL_POCKETS = [
      { x: -POOL.halfW + 0.012, z: -POOL.halfL + 0.012, corner: true },
      { x:  POOL.halfW - 0.012, z: -POOL.halfL + 0.012, corner: true },
      { x: -POOL.halfW + 0.012, z:  POOL.halfL - 0.012, corner: true },
      { x:  POOL.halfW - 0.012, z:  POOL.halfL - 0.012, corner: true },
      { x: -POOL.halfW - 0.022, z: 0, corner: false },
      { x:  POOL.halfW + 0.022, z: 0, corner: false }
    ];
    POOL_POCKETS.forEach((pk) => {
      // Enclosed dark drop cup inside table
      const cup = new THREE.Mesh(
        new THREE.CylinderGeometry(POOL.pocketR * 0.90, POOL.pocketR * 0.80, 0.14, 20),
        poolPocketInnerMat
      );
      cup.position.set(pk.x, POOL.topY - 0.068, pk.z);
      poolGroup.add(cup);

      // Flush dark pocket mouth (polygonOffset prevents any flicker with baize)
      const mouthMat = new THREE.MeshBasicMaterial({
        color: 0x050608,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2
      });
      const mouth = new THREE.Mesh(new THREE.CircleGeometry(POOL.pocketR * 0.88, 20), mouthMat);
      mouth.rotation.x = -Math.PI / 2;
      mouth.position.set(pk.x, POOL.topY + 0.002, pk.z);
      poolGroup.add(mouth);

      // Brass metal corner / side pocket collar wrapping outer perimeter
      const sx = Math.sign(pk.x) || 1;
      const sz = Math.sign(pk.z) || 0;
      if (pk.corner) {
        const cornerBlock = new THREE.Mesh(
          new THREE.CylinderGeometry(0.155, 0.16, railH + 0.014, 16),
          poolBrassMat
        );
        cornerBlock.position.set(sx * (POOL.halfW + 0.055), POOL.topY + (railH + 0.014) / 2 - 0.002, sz * (POOL.halfL + 0.055));
        cornerBlock.castShadow = true;
        poolGroup.add(cornerBlock);
      } else {
        const sideCap = new THREE.Mesh(
          new THREE.BoxGeometry(woodT + 0.025, railH + 0.014, sideGap * 2 + 0.03),
          poolBrassMat
        );
        sideCap.position.set(sx * (POOL.halfW + cushT + woodT * 0.52), POOL.topY + (railH + 0.014) / 2 - 0.002, 0);
        sideCap.castShadow = true;
        poolGroup.add(sideCap);
      }
    });

    // 5) 16 Numbered Pool Balls + Soft Contact AO Shadows underneath each ball
    const POOL_BALL_COLORS = [
      '#ffffff', '#facc15', '#2563eb', '#dc2626', '#7c3aed', '#f97316', '#16a34a', '#7f1d1d', '#141518',
      '#facc15', '#2563eb', '#dc2626', '#7c3aed', '#f97316', '#16a34a', '#7f1d1d'
    ];
    function createPoolBallMat(num) {
      const c = document.createElement('canvas');
      c.width = 256; c.height = 128;
      const ctx = c.getContext('2d');
      const col = POOL_BALL_COLORS[num] || '#ffffff';
      const isStripe = num >= 9;
      ctx.fillStyle = isStripe ? '#faf8f5' : col;
      ctx.fillRect(0, 0, 256, 128);
      if (isStripe) {
        ctx.fillStyle = col;
        ctx.fillRect(0, 32, 256, 64);
      }
      if (num > 0) {
        [64, 192].forEach((cx) => {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.arc(cx, 64, 21, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#111111';
          ctx.font = '800 24px -apple-system, sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(String(num), cx, 66);
        });
      } else {
        // Subtle red training dots on cue ball so spin is visible!
        ctx.fillStyle = '#dc2626';
        [[64, 64], [192, 64], [128, 26], [128, 102]].forEach(([dx, dy]) => {
          ctx.beginPath(); ctx.arc(dx, dy, 6, 0, Math.PI * 2); ctx.fill();
        });
      }
      const tex = new THREE.CanvasTexture(c);
      return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.12, metalness: 0.08 });
    }

    // Radial Contact Shadow Texture for crisp grounded balls
    function createBallShadowTex() {
      const c = document.createElement('canvas');
      c.width = 128; c.height = 128;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
      g.addColorStop(0, 'rgba(0, 0, 0, 0.56)');
      g.addColorStop(0.45, 'rgba(0, 0, 0, 0.30)');
      g.addColorStop(0.8, 'rgba(0, 0, 0, 0.08)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      return new THREE.CanvasTexture(c);
    }
    const ballShadowMat = new THREE.MeshBasicMaterial({
      map: createBallShadowTex(),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });
    const ballShadowGeo = new THREE.PlaneGeometry(POOL.ballR * 3.1, POOL.ballR * 3.1);
    ballShadowGeo.rotateX(-Math.PI / 2);

    const poolBalls = [];
    const poolBallGeo = new THREE.SphereGeometry(POOL.ballR, 24, 18);
    for (let i = 0; i < 16; i++) {
      const mesh = new THREE.Mesh(poolBallGeo, createPoolBallMat(i));
      mesh.castShadow = true;
      mesh.receiveShadow = false;
      const shadowDisc = new THREE.Mesh(ballShadowGeo, ballShadowMat);
      shadowDisc.renderOrder = 2;
      poolGroup.add(mesh, shadowDisc);
      poolBalls.push({ num: i, mesh, shadowDisc, x: 0, z: 0, vx: 0, vz: 0, potted: false });
    }

    // 6) Realistic Multi-Piece 3D Cue Stick (with spin tip offset & strike animation)
    const cueGroup = new THREE.Group();
    const cueInner = new THREE.Group();
    cueGroup.add(cueInner);

    const cueTip = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.0085, 0.016, 10), new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.7 }));
    cueTip.rotation.x = Math.PI / 2; cueTip.position.z = 0.008;
    const cueFerrule = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0092, 0.025, 10), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 }));
    cueFerrule.rotation.x = Math.PI / 2; cueFerrule.position.z = 0.028;
    const cueShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0092, 0.0145, 0.78, 12), new THREE.MeshStandardMaterial({ color: 0xe6be8a, roughness: 0.36 }));
    cueShaft.rotation.x = Math.PI / 2; cueShaft.position.z = 0.43;
    const cueButt = new THREE.Mesh(new THREE.CylinderGeometry(0.0145, 0.021, 0.68, 12), new THREE.MeshStandardMaterial({ color: 0x2a180f, roughness: 0.32 }));
    cueButt.rotation.x = Math.PI / 2; cueButt.position.z = 1.16;
    const cueCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.0152, 0.0152, 0.024, 12), poolBrassMat);
    cueCollar.rotation.x = Math.PI / 2; cueCollar.position.z = 0.82;
    [cueTip, cueFerrule, cueShaft, cueButt, cueCollar].forEach((m) => { m.castShadow = true; cueInner.add(m); });
    cueInner.rotation.x = 0.045; // Subtle realistic cue elevation
    cueGroup.visible = false;
    poolGroup.add(cueGroup);

    // 7) High-Contrast 3D Solid Aiming Beams + Ghost Contact Ring + Target & Deflection Predictors
    const aimVisualGroup = new THREE.Group();
    const beamGeo = new THREE.BoxGeometry(1, 1, 1);
    const aimCoreMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.96, depthWrite: false });
    const aimGlowMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.38, depthWrite: false });
    const targetBeamMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.94, depthWrite: false });
    const deflectBeamMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78, depthWrite: false });

    const aimCoreMesh = new THREE.Mesh(beamGeo, aimCoreMat);
    const aimGlowMesh = new THREE.Mesh(beamGeo, aimGlowMat);
    const targetBeamMesh = new THREE.Mesh(beamGeo, targetBeamMat);
    const deflectBeamMesh = new THREE.Mesh(beamGeo, deflectBeamMat);
    [aimCoreMesh, aimGlowMesh, targetBeamMesh, deflectBeamMesh].forEach((m) => { m.renderOrder = 5; aimVisualGroup.add(m); });

    const ghostRingMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    const ghostRingMesh = new THREE.Mesh(new THREE.RingGeometry(POOL.ballR * 0.78, POOL.ballR * 1.06, 28), ghostRingMat);
    ghostRingMesh.rotation.x = -Math.PI / 2;
    ghostRingMesh.renderOrder = 6;
    aimVisualGroup.add(ghostRingMesh);

    // Ball-in-Hand placement halo ring
    const bihHaloMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false
    });
    const bihHaloMesh = new THREE.Mesh(new THREE.RingGeometry(POOL.ballR * 1.25, POOL.ballR * 1.75, 28), bihHaloMat);
    bihHaloMesh.rotation.x = -Math.PI / 2;
    bihHaloMesh.visible = false;
    bihHaloMesh.renderOrder = 6;
    const poolLockRing = new THREE.Mesh(
      new THREE.RingGeometry(POOL.ballR * 1.25, POOL.ballR * 1.72, 28),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.92, depthWrite: false })
    );
    poolLockRing.rotation.x = -Math.PI / 2;
    poolLockRing.visible = false;
    poolLockRing.renderOrder = 6;
    let poolLockTimer = 0;
    poolGroup.add(aimVisualGroup, bihHaloMesh, poolLockRing);

    // --- Pool State, Adjustable Zoom (Cue + Top-Down), Spin, & Complete 8-Ball Match Engine ---
    let poolAimAngle = 0; // 0 => pointing towards -Z (rack direction!)
    let poolCuePitch = 0.34;
    let poolCamMode = 'cue'; // 'cue' | 'top'
    let poolCueZoom = 1.0;   // 0.55 .. 2.15 (adjustable via wheel, pinch, +/-)
    let poolTopZoom = 1.0;   // 0.55 .. 1.90 (adjustable via wheel, pinch, +/-)
    let poolPowerPct = 0;    // live drag pullback 0..100
    let poolSpinX = 0;       // -1..1 (left/right english)
    let poolSpinY = 0;       // -1..1 (top/bottom follow/draw)
    let poolBallsMoving = false;
    let cueStrikeAnim = 0;   // >0 while cue shoots forward
    let cueSpinPending = { x: 0, y: 0, hit: false };

    const poolMatch = {
      mode: 'free', // 'free' | '8ball'
      turn: 1,      // 1 | 2
      groups: { 1: null, 2: null }, // 'solid' (1-7) | 'stripe' (9-15)
      scores: { 1: 0, 2: 0 },
      fouls: { 1: 0, 2: 0 },
      isBreak: true,
      ballInHand: false,
      bihActive: false,
      kitchenOnly: false,
      turnStartMs: 0,
      turnLimitSec: 45,
      awayPaused: false,
      awayEndMs: 0,
      winner: null,
      p1Name: '玩家 1',
      p2Name: '玩家 2'
    };

    let shotCtx = null;

    function syncPoolSafeTop() {
      const bar = document.querySelector('.hud-topbar');
      const h = bar ? Math.ceil(bar.getBoundingClientRect().height) : 54;
      document.documentElement.style.setProperty('--pool-safe-top', `${Math.max(48, h + 6)}px`);
    }
    syncPoolSafeTop();
    window.addEventListener('resize', syncPoolSafeTop);
    if (typeof ResizeObserver !== 'undefined') {
      const topbarEl = document.querySelector('.hud-topbar');
      if (topbarEl) new ResizeObserver(syncPoolSafeTop).observe(topbarEl);
    }

    function closeAllPoolPops() {
      [el.poolPopMatch, el.poolPopSpin, el.poolPopTools].forEach((p) => { if (p) p.classList.add('hidden'); });
      [el.btnPoolMatch, el.btnPoolSpinPop, el.btnPoolTools].forEach((b) => { if (b) b.classList.remove('active'); });
    }

    function togglePoolPop(popEl, btnEl) {
      if (!popEl) return;
      const wasHidden = popEl.classList.contains('hidden');
      closeAllPoolPops();
      if (wasHidden) {
        syncPoolSafeTop();
        popEl.classList.remove('hidden');
        if (btnEl) btnEl.classList.add('active');
      }
    }

    function adjustPoolZoom(deltaFactor, showHint = true) {
      if (poolCamMode === 'top' || poolMatch.bihActive) {
        poolTopZoom = Math.max(0.55, Math.min(1.90, poolTopZoom * deltaFactor));
        if (showHint) showToast(`俯瞰视角 ${Math.round((1 / poolTopZoom) * 100)}%`);
      } else {
        poolCueZoom = Math.max(0.55, Math.min(2.15, poolCueZoom * deltaFactor));
        if (showHint) showToast(`击球视角 ${Math.round((1 / poolCueZoom) * 100)}%`);
      }
    }

    function resetPoolZoom() {
      poolCueZoom = 1.0;
      poolTopZoom = 1.0;
      poolCuePitch = 0.34;
      showToast('已重置视角大小');
    }

    function updateCeilingVisibility() {
      const hideRoof = state.viewMode === 'pool' && (poolCamMode === 'top' || poolMatch.bihActive);
      ceilingGroup.visible = !hideRoof;
    }

    function getBallGroup(num) {
      if (num >= 1 && num <= 7) return 'solid';
      if (num >= 9 && num <= 15) return 'stripe';
      if (num === 8) return 'eight';
      return 'cue';
    }

    function remainingGroupBalls(groupName) {
      return poolBalls.filter((b) => !b.potted && getBallGroup(b.num) === groupName);
    }

    function isTargetBallLegal(ballNum) {
      if (poolMatch.mode !== '8ball' || poolMatch.isBreak) return ballNum > 0;
      const grp = poolMatch.groups[poolMatch.turn];
      if (!grp) return ballNum !== 8 && ballNum > 0;
      const rem = remainingGroupBalls(grp);
      if (rem.length === 0) return ballNum === 8;
      return getBallGroup(ballNum) === grp;
    }

    function updatePoolSpinUI() {
      if (el.poolSpinDot) {
        el.poolSpinDot.style.left = `${50 + poolSpinX * 36}%`;
        el.poolSpinDot.style.top = `${50 - poolSpinY * 36}%`;
      }
      if (el.poolSpinMiniDot) {
        el.poolSpinMiniDot.style.left = `${50 + poolSpinX * 34}%`;
        el.poolSpinMiniDot.style.top = `${50 - poolSpinY * 34}%`;
      }
      if (el.poolSpinLabel) {
        const vTxt = poolSpinY > 0.22 ? '高杆(跟进)' : (poolSpinY < -0.22 ? '低杆(拉回)' : '中杆');
        const hTxt = poolSpinX > 0.22 ? '右塞' : (poolSpinX < -0.22 ? '左塞' : '无塞');
        el.poolSpinLabel.textContent = `${vTxt} · ${hTxt}`;
      }
    }

    function renderGroupBallsHtml(groupName) {
      const nums = groupName === 'solid' ? [1,2,3,4,5,6,7] : (groupName === 'stripe' ? [9,10,11,12,13,14,15] : []);
      if (!nums.length) return '<span style="font-size:11px;color:#94a3b8;">开放球台（进任意球分色）</span>';
      return nums.map((n) => {
        const b = poolBalls[n];
        const col = POOL_BALL_COLORS[n];
        const bg = n >= 9 ? `linear-gradient(180deg,#fff 22%,${col} 22% 78%,#fff 78%)` : col;
        const txtCol = (n === 1 || n === 9) ? '#111' : '#fff';
        return `<span class="pui-bdot${b && b.potted ? ' potted' : ''}" style="background:${bg};color:${txtCol};">${n}</span>`;
      }).join('');
    }

    function updatePoolMatchUI() {
      const is8 = poolMatch.mode === '8ball';
      if (el.btnPoolModeFree) el.btnPoolModeFree.classList.toggle('active', !is8);
      if (el.btnPoolMode8Ball) el.btnPoolMode8Ball.classList.toggle('active', is8);
      if (el.pool8BallBox) el.pool8BallBox.classList.toggle('hidden', !is8);
      if (el.poolFreeBox) el.poolFreeBox.classList.toggle('hidden', is8);

      const pottedTotal = poolBalls.slice(1).filter((b) => b.potted).length;
      if (el.poolFreeCount) el.poolFreeCount.textContent = `已进袋：${pottedTotal} / 15`;

      if (el.poolTurnDot) {
        el.poolTurnDot.style.display = is8 ? 'block' : 'none';
        el.poolTurnDot.classList.toggle('p2', poolMatch.turn === 2);
      }

      if (is8) {
        poolMatch.p1Name = (state.playerName || '玩家 1').slice(0, 8);
        const firstPeer = Array.from(state.peers.values())[0];
        poolMatch.p2Name = firstPeer ? firstPeer.name.slice(0, 8) : '玩家 2';
        if (el.poolP1Name) el.poolP1Name.textContent = poolMatch.p1Name;
        if (el.poolP2Name) el.poolP2Name.textContent = poolMatch.p2Name;
        const gLabel = (g) => {
          if (!g) return '待分色';
          const rem = remainingGroupBalls(g).length;
          return rem === 0 ? '🎯 听牌打8' : (g === 'solid' ? `全色(余${rem})` : `花色(余${rem})`);
        };
        if (el.poolP1Group) el.poolP1Group.textContent = gLabel(poolMatch.groups[1]);
        if (el.poolP2Group) el.poolP2Group.textContent = gLabel(poolMatch.groups[2]);
        if (el.poolP1Balls) el.poolP1Balls.innerHTML = renderGroupBallsHtml(poolMatch.groups[1]);
        if (el.poolP2Balls) el.poolP2Balls.innerHTML = renderGroupBallsHtml(poolMatch.groups[2]);
        if (el.poolCardP1) el.poolCardP1.classList.toggle('active', poolMatch.turn === 1);
        if (el.poolCardP2) {
          el.poolCardP2.classList.toggle('active', poolMatch.turn === 2);
          el.poolCardP2.classList.add('p2');
        }
        if (el.poolTurnText) {
          const who = poolMatch.turn === 1 ? poolMatch.p1Name : poolMatch.p2Name;
          el.poolTurnText.textContent = `回合：${who}${poolMatch.ballInHand ? ' (自由球)' : ''}`;
        }
        if (el.poolScoreText) el.poolScoreText.textContent = `局分 ${poolMatch.scores[1]} : ${poolMatch.scores[2]}`;
        if (el.poolFoulText) el.poolFoulText.textContent = `连犯 ${poolMatch.fouls[1]} / ${poolMatch.fouls[2]}`;
      }

      if (el.btnPoolCam) {
        el.btnPoolCam.classList.toggle('active', poolCamMode === 'top');
        el.btnPoolCam.title = poolCamMode === 'top' ? '切回白球中心击球视角' : '切换无遮挡俯瞰视角';
      }
      if (el.poolBihBar) el.poolBihBar.classList.toggle('hidden', !poolMatch.bihActive);
      updateCeilingVisibility();
    }

    function showPoolModal(title, desc, buttons) {
      if (!el.poolModal) return;
      el.poolModalTitle.textContent = title;
      el.poolModalDesc.textContent = desc;
      el.poolModalActions.innerHTML = '';
      buttons.forEach((cfg) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `pui-btn ${cfg.cls || ''}`;
        b.textContent = cfg.label;
        b.addEventListener('click', () => {
          el.poolModal.classList.add('hidden');
          if (cfg.onClick) cfg.onClick();
        });
        el.poolModalActions.appendChild(b);
      });
      el.poolModal.classList.remove('hidden');
    }

    function syncPoolBallMeshes() {
      poolBalls.forEach((b) => {
        b.mesh.visible = !b.potted;
        b.shadowDisc.visible = !b.potted;
        b.mesh.position.set(b.x, POOL.topY + POOL.ballR, b.z);
        b.shadowDisc.position.set(b.x, POOL.topY + 0.002, b.z);
      });
    }

    function isCuePosValid(cx, cz, kitchenOnly = false) {
      const limX = POOL.halfW - POOL.ballR - 0.015;
      const limZ = POOL.halfL - POOL.ballR - 0.015;
      if (Math.abs(cx) > limX || Math.abs(cz) > limZ) return false;
      if (kitchenOnly && cz < POOL.halfL * 0.5) return false;
      for (let i = 1; i < poolBalls.length; i++) {
        const b = poolBalls[i];
        if (b.potted) continue;
        if (Math.hypot(cx - b.x, cz - b.z) < POOL.ballR * 2.08) return false;
      }
      return true;
    }

    function findSafeCueSpot(kitchenOnly = false) {
      const startZ = POOL.halfL * 0.52;
      if (isCuePosValid(0, startZ, kitchenOnly)) return { x: 0, z: startZ };
      for (let r = 0.08; r < 0.85; r += 0.08) {
        for (let a = 0; a < 16; a++) {
          const ang = (a / 16) * Math.PI * 2;
          const tx = Math.cos(ang) * r;
          const tz = startZ + Math.sin(ang) * r * 0.6;
          if (isCuePosValid(tx, tz, kitchenOnly)) return { x: tx, z: tz };
        }
      }
      return { x: 0, z: startZ };
    }

    function startBallInHand(kitchenOnly = false) {
      poolMatch.ballInHand = true;
      poolMatch.bihActive = true;
      poolMatch.kitchenOnly = Boolean(kitchenOnly);
      const cue = poolBalls[0];
      if (cue.potted || !isCuePosValid(cue.x, cue.z, poolMatch.kitchenOnly)) {
        const sp = findSafeCueSpot(poolMatch.kitchenOnly);
        cue.x = sp.x; cue.z = sp.z; cue.vx = 0; cue.vz = 0; cue.potted = false;
        syncPoolBallMeshes();
      }
      closeAllPoolPops();
      updatePoolMatchUI();
      showToast(kitchenOnly ? '开球区自由球：拖动白球摆放后点「确认摆放」' : '自由球：拖动白球摆放到任意空位后点「确认摆放」');
    }

    function finishBallInHand(broadcast = true) {
      if (!poolMatch.bihActive) return;
      poolMatch.bihActive = false;
      poolMatch.ballInHand = false;
      poolMatch.kitchenOnly = false;
      poolCamMode = 'cue'; // Return cleanly to cue-ball centered aiming view!
      if (poolMatch.mode === '8ball') poolMatch.turnStartMs = Date.now();
      updatePoolMatchUI();
      if (broadcast) {
        const cue = poolBalls[0];
        broadcastMessage({
          type: 'pool_cue_place',
          senderId: clientId,
          cx: Number(cue.x.toFixed(3)),
          cz: Number(cue.z.toFixed(3)),
          ts: Date.now()
        });
      }
    }

    function resetPoolRack(broadcast = false, keepScores = false) {
      const cue = poolBalls[0];
      cue.x = 0; cue.z = POOL.halfL * 0.5; cue.vx = 0; cue.vz = 0; cue.potted = false;
      const order = [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 13, 6, 14, 7, 15];
      let idx = 0;
      const sp = POOL.ballR * 2.04;
      const apexZ = -POOL.halfL * 0.5;
      for (let row = 0; row < 5; row++) {
        for (let col = 0; col <= row; col++) {
          const b = poolBalls[order[idx++]];
          b.x = (col - row / 2) * sp;
          b.z = apexZ - row * sp * 0.875;
          b.vx = 0; b.vz = 0; b.potted = false;
          b.mesh.rotation.set(0, 0, 0);
        }
      }
      poolAimAngle = 0; // Aim directly towards -Z rack!
      poolBallsMoving = false;
      poolSpinX = 0; poolSpinY = 0;
      shotCtx = null;
      poolMatch.groups = { 1: null, 2: null };
      poolMatch.fouls = { 1: 0, 2: 0 };
      poolMatch.isBreak = true;
      poolMatch.ballInHand = false;
      poolMatch.bihActive = false;
      poolMatch.kitchenOnly = false;
      poolMatch.winner = null;
      poolMatch.turnStartMs = Date.now();
      if (!keepScores) {
        poolMatch.scores = { 1: 0, 2: 0 };
        poolMatch.turn = 1;
      }
      syncPoolBallMeshes();
      updatePoolSpinUI();
      updatePoolMatchUI();
      SFX.playPool('rack', 0.7);
      if (broadcast) {
        broadcastMessage({
          type: 'pool_reset',
          senderId: clientId,
          mode: poolMatch.mode,
          scores: poolMatch.scores,
          turn: poolMatch.turn,
          ts: Date.now()
        });
      }
    }
    resetPoolRack(false, false);

    function setPoolMode(mode, broadcast = true) {
      poolMatch.mode = mode === '8ball' ? '8ball' : 'free';
      resetPoolRack(broadcast, false);
      showToast(poolMatch.mode === '8ball' ? '已开启标准双人 8 球对局' : '已切换为自由练习模式');
    }

    function getPoolSnapshot() {
      return {
        balls: poolBalls.map((b) => ({ n: b.num, x: Number(b.x.toFixed(3)), z: Number(b.z.toFixed(3)), p: b.potted ? 1 : 0 })),
        match: {
          mode: poolMatch.mode,
          turn: poolMatch.turn,
          groups: poolMatch.groups,
          scores: poolMatch.scores,
          fouls: poolMatch.fouls,
          isBreak: poolMatch.isBreak
        }
      };
    }

    function applyPoolSnapshot(snap) {
      if (!snap) return;
      const arr = Array.isArray(snap) ? snap : snap.balls;
      if (Array.isArray(arr) && arr.length === 16) {
        arr.forEach((it) => {
          const b = poolBalls[it.n];
          if (!b) return;
          b.x = Number(it.x) || 0; b.z = Number(it.z) || 0;
          b.vx = 0; b.vz = 0; b.potted = Boolean(it.p);
        });
      }
      if (snap.match) {
        poolMatch.mode = snap.match.mode === '8ball' ? '8ball' : 'free';
        poolMatch.turn = snap.match.turn === 2 ? 2 : 1;
        if (snap.match.groups) poolMatch.groups = snap.match.groups;
        if (snap.match.scores) poolMatch.scores = snap.match.scores;
        if (snap.match.fouls) poolMatch.fouls = snap.match.fouls;
        poolMatch.isBreak = Boolean(snap.match.isBreak);
        poolMatch.turnStartMs = Date.now();
      }
      poolBallsMoving = false;
      syncPoolBallMeshes();
      updatePoolMatchUI();
    }

    function declarePoolWinner(winnerId, reason) {
      poolMatch.winner = winnerId;
      poolMatch.scores[winnerId] = (poolMatch.scores[winnerId] || 0) + 1;
      poolMatch.awayPaused = false;
      if (el.poolAwayPill) el.poolAwayPill.classList.add('hidden');
      updatePoolMatchUI();
      SFX.playPool('win', 0.9);
      const wName = winnerId === 1 ? poolMatch.p1Name : poolMatch.p2Name;
      showPoolModal(
        `🏆 ${wName} 获胜！`,
        `${reason}
当前局分：${poolMatch.p1Name} ${poolMatch.scores[1]} : ${poolMatch.scores[2]} ${poolMatch.p2Name}`,
        [
          { label: '再来一局（保留比分）', cls: 'pui-btn-gold', onClick: () => { poolMatch.turn = winnerId; resetPoolRack(true, true); } },
          { label: '退出台球', onClick: () => exitPoolMode(true) }
        ]
      );
    }

    function evaluate8BallShot() {
      if (poolMatch.mode !== '8ball' || !shotCtx || poolMatch.winner) return;
      const cur = poolMatch.turn;
      const opp = cur === 1 ? 2 : 1;
      const curName = cur === 1 ? poolMatch.p1Name : poolMatch.p2Name;
      const oppName = opp === 1 ? poolMatch.p1Name : poolMatch.p2Name;
      const ctx = shotCtx;
      shotCtx = null;

      const potted8 = ctx.pottedBalls.includes(8);
      const pottedObj = ctx.pottedBalls.filter((n) => n !== 8);
      let foulReason = '';

      if (ctx.cuePotted) foulReason = '母球摔袋';
      else if (ctx.firstHit === null) foulReason = '空杆未击中目标球';
      else if (ctx.wasBreak) {
        if (ctx.pottedBalls.length === 0 && ctx.breakRails.size < 4) {
          foulReason = '开球不合法（未进球且少于4球碰库）';
        }
      } else {
        // Check first hit legality
        const myGroup = poolMatch.groups[cur];
        if (!myGroup) {
          if (ctx.firstHit === 8) foulReason = '开放台不得先击中8号球';
        } else {
          const remBefore = remainingGroupBalls(myGroup).length + pottedObj.filter((n) => getBallGroup(n) === myGroup).length;
          if (remBefore === 0) {
            if (ctx.firstHit !== 8) foulReason = '已听牌，必须先击中8号球';
          } else if (getBallGroup(ctx.firstHit) !== myGroup) {
            foulReason = '首碰非本方花色球';
          }
        }
        if (!foulReason && ctx.pottedBalls.length === 0 && ctx.railHitCount === 0) {
          foulReason = '击球后无进球且无球碰库';
        }
      }

      // 8-ball potted resolution
      if (potted8) {
        const myGroup = poolMatch.groups[cur];
        const clearedOwn = Boolean(myGroup) && remainingGroupBalls(myGroup).length === 0;
        if (ctx.wasBreak && !ctx.cuePotted) {
          // Spot 8-ball back or win on clean break -> standard amateur rule: re-spot 8-ball cleanly
          const b8 = poolBalls[8];
          b8.potted = false; b8.x = 0; b8.z = -POOL.halfL * 0.5; b8.vx = 0; b8.vz = 0;
          syncPoolBallMeshes();
          showToast('开球进8号球！已重置8号球到置球点');
        } else if (clearedOwn && !foulReason) {
          declarePoolWinner(cur, `${curName} 合法打进 8 号球绝杀获胜！`);
          return;
        } else {
          declarePoolWinner(opp, `${curName} ${foulReason ? foulReason + '且' : ''}提前/犯规打进 8 号球，直接判负！`);
          return;
        }
      }

      poolMatch.isBreak = false;

      if (foulReason) {
        SFX.playPool('foul', 0.9);
        poolMatch.fouls[cur] = (poolMatch.fouls[cur] || 0) + 1;
        if (poolMatch.fouls[cur] >= 3) {
          declarePoolWinner(opp, `${curName} 连续 3 次犯规（${foulReason}），按规则直接判负！`);
          return;
        }
        poolMatch.turn = opp;
        poolMatch.turnStartMs = Date.now();
        showToast(`⚠️ 犯规：${foulReason}！换 ${oppName} 获自由球（${curName}连犯${poolMatch.fouls[cur]}/3）`);
        startBallInHand(false);
        return;
      }

      // Legal shot resets player's consecutive foul count
      poolMatch.fouls[cur] = 0;

      // Open table group assignment (first legal pot after break)
      let keepTurn = false;
      if (!poolMatch.groups[cur] && !ctx.wasBreak && pottedObj.length > 0) {
        const firstG = getBallGroup(pottedObj[0]);
        if (firstG === 'solid' || firstG === 'stripe') {
          poolMatch.groups[cur] = firstG;
          poolMatch.groups[opp] = firstG === 'solid' ? 'stripe' : 'solid';
          keepTurn = true;
          showToast(`${curName} 锁定${firstG === 'solid' ? '全色球(1-7)' : '花色球(9-15)'}，继续击球！`);
        }
      } else if (poolMatch.groups[cur]) {
        const myGroup = poolMatch.groups[cur];
        if (pottedObj.some((n) => getBallGroup(n) === myGroup)) {
          keepTurn = true;
          const rem = remainingGroupBalls(myGroup).length;
          if (rem === 0) showToast(`🔥 ${curName} 已听牌！下一杆直接击打 8 号黑球`);
        }
      } else if (ctx.wasBreak && pottedObj.length > 0) {
        keepTurn = true;
        showToast(`${curName} 开球进球！继续击球（球台仍开放）`);
      }

      if (!keepTurn) {
        poolMatch.turn = opp;
      }
      poolMatch.turnStartMs = Date.now();
      updatePoolMatchUI();
    }

    function shootPoolBall(angle, powerPct, broadcast = false, cuePos = null, spin = null) {
      if (poolBallsMoving || poolMatch.bihActive || poolMatch.winner) return;
      const cue = poolBalls[0];
      if (cue.potted) {
        const sp = findSafeCueSpot(false);
        cue.potted = false; cue.x = sp.x; cue.z = sp.z;
      }
      if (cuePos) { cue.x = cuePos.x; cue.z = cuePos.z; }
      const pwr = Math.max(8, Math.min(100, Number(powerPct) || 55));
      const sx = spin ? Number(spin.x) || 0 : poolSpinX;
      const sy = spin ? Number(spin.y) || 0 : poolSpinY;

      const speed = 1.15 + (pwr / 100) * 7.65;
      cue.vx = -Math.sin(angle) * speed;
      cue.vz = -Math.cos(angle) * speed;
      cueSpinPending = { x: sx, y: sy, hit: false };
      cueStrikeAnim = 1.0;
      poolBallsMoving = true;

      shotCtx = {
        wasBreak: poolMatch.isBreak,
        firstHit: null,
        pottedBalls: [],
        railHitCount: 0,
        breakRails: new Set(),
        cuePotted: false
      };

      SFX.playPool('cue', 0.3 + (pwr / 100) * 0.7);
      closeAllPoolPops();
      updatePoolMatchUI();

      if (broadcast) {
        broadcastMessage({
          type: 'pool_shot',
          senderId: clientId,
          angle: Number(angle.toFixed(4)),
          power: Math.round(pwr),
          cx: Number(cue.x.toFixed(3)),
          cz: Number(cue.z.toFixed(3)),
          sx: Number(sx.toFixed(2)),
          sy: Number(sy.toFixed(2)),
          ts: Date.now()
        });
      }
    }

    function place3DBeam(mesh, x1, z1, x2, z2, y, width, height = 0.004) {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 0.01) { mesh.visible = false; return; }
      mesh.visible = true;
      mesh.scale.set(width, height, len);
      mesh.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
      mesh.rotation.set(0, Math.atan2(dx, dz), 0);
    }

    function updateAimVisualization() {
      const cue = poolBalls[0];
      const show = state.viewMode === 'pool' && !poolBallsMoving && !poolMatch.bihActive && !cue.potted && !poolMatch.winner;
      cueGroup.visible = show || cueStrikeAnim > 0;
      aimVisualGroup.visible = show;
      bihHaloMesh.visible = state.viewMode === 'pool' && poolMatch.bihActive && !cue.potted;
      if (bihHaloMesh.visible) {
        bihHaloMesh.position.set(cue.x, POOL.topY + 0.006, cue.z);
      }

      if (cueGroup.visible) {
        cueGroup.position.set(cue.x, POOL.topY + POOL.ballR, cue.z);
        cueGroup.rotation.y = poolAimAngle;
        const pullback = cueStrikeAnim > 0
          ? -0.02 * Math.sin(cueStrikeAnim * Math.PI)
          : (poolPowerPct / 100) * 0.44;
        cueInner.position.set(
          poolSpinX * POOL.ballR * 0.52,
          poolSpinY * POOL.ballR * 0.52,
          POOL.ballR + 0.02 + pullback
        );
      }
      if (!show) return;

      const dirX = -Math.sin(poolAimAngle);
      const dirZ = -Math.cos(poolAimAngle);
      const limX = POOL.halfW - POOL.ballR;
      const limZ = POOL.halfL - POOL.ballR;

      // Raycast against rails
      let minT = 6.0;
      if (Math.abs(dirX) > 1e-5) {
        const tx = ((dirX > 0 ? limX : -limX) - cue.x) / dirX;
        if (tx > 0 && tx < minT) minT = tx;
      }
      if (Math.abs(dirZ) > 1e-5) {
        const tz = ((dirZ > 0 ? limZ : -limZ) - cue.z) / dirZ;
        if (tz > 0 && tz < minT) minT = tz;
      }

      // Raycast against all object balls (sphere-sweep radius = 2 * ballR)
      let hitBall = null;
      const R2 = POOL.ballR * 2;
      const R2Sq = R2 * R2;
      for (let i = 1; i < poolBalls.length; i++) {
        const b = poolBalls[i];
        if (b.potted) continue;
        const ox = b.x - cue.x;
        const oz = b.z - cue.z;
        const proj = ox * dirX + oz * dirZ;
        if (proj <= 0) continue;
        const perpSq = (ox * ox + oz * oz) - proj * proj;
        if (perpSq < R2Sq) {
          const hitT = proj - Math.sqrt(Math.max(0, R2Sq - perpSq));
          if (hitT > 0 && hitT < minT) {
            minT = hitT;
            hitBall = b;
          }
        }
      }

      const endX = cue.x + dirX * minT;
      const endZ = cue.z + dirZ * minT;
      const illegal = hitBall ? !isTargetBallLegal(hitBall.num) : false;
      const beamY = POOL.topY + POOL.ballR * 0.45;

      aimCoreMat.color.setHex(illegal ? 0xff4d6d : 0xffffff);
      aimGlowMat.color.setHex(illegal ? 0xfb7185 : 0x7dd3fc);
      ghostRingMat.color.setHex(illegal ? 0xff4d6d : 0xffffff);

      place3DBeam(aimCoreMesh, cue.x + dirX * POOL.ballR, cue.z + dirZ * POOL.ballR, endX, endZ, beamY, 0.0085, 0.004);
      place3DBeam(aimGlowMesh, cue.x + dirX * POOL.ballR, cue.z + dirZ * POOL.ballR, endX, endZ, beamY - 0.001, 0.022, 0.002);

      ghostRingMesh.visible = true;
      ghostRingMesh.position.set(endX, POOL.topY + 0.005, endZ);

      if (hitBall) {
        const nx = (hitBall.x - endX) / R2;
        const nz = (hitBall.z - endZ) / R2;
        const tLen = illegal ? 0.35 : 0.72;
        targetBeamMat.color.setHex(illegal ? 0xff4d6d : 0xfacc15);
        place3DBeam(targetBeamMesh, hitBall.x, hitBall.z, hitBall.x + nx * tLen, hitBall.z + nz * tLen, beamY, 0.0075, 0.004);

        // 90-degree tangent deflection line for cue ball
        const dot = dirX * nx + dirZ * nz;
        let tx = dirX - dot * nx;
        let tz = dirZ - dot * nz;
        const tMag = Math.hypot(tx, tz);
        if (tMag > 0.08) {
          tx /= tMag; tz /= tMag;
          place3DBeam(deflectBeamMesh, endX, endZ, endX + tx * 0.42, endZ + tz * 0.42, beamY, 0.006, 0.003);
        } else {
          deflectBeamMesh.visible = false;
        }
      } else {
        targetBeamMesh.visible = false;
        deflectBeamMesh.visible = false;
      }
    }

    function stepPoolPhysics(dt) {
      if (cueStrikeAnim > 0) cueStrikeAnim = Math.max(0, cueStrikeAnim - dt * 6.5);

      // Update 2P 8-Ball shot timer & Away pause timer
      const nowMs = Date.now();
      if (poolMatch.awayPaused) {
        const remAway = Math.max(0, Math.ceil((poolMatch.awayEndMs - nowMs) / 1000));
        if (el.poolAwayText) el.poolAwayText.textContent = `🎱 台球暂离中 ${remAway}s`;
        if (remAway <= 0 && !poolMatch.winner) {
          poolMatch.awayPaused = false;
          if (el.poolAwayPill) el.poolAwayPill.classList.add('hidden');
          const opp = poolMatch.turn === 1 ? 2 : 1;
          declarePoolWinner(opp, '暂离超过 60 秒未返回，系统判对手获胜');
        }
      }
      if (poolLockTimer > 0) {
        poolLockTimer = Math.max(0, poolLockTimer - dt);
        poolLockRing.visible = state.viewMode === 'pool' && poolLockTimer > 0;
        poolLockRing.scale.setScalar(1 + Math.sin(performance.now() * 0.012) * 0.08);
      } else {
        poolLockRing.visible = false;
      }

      if (poolBallsMoving) {
        const substeps = 5;
        const sdt = dt / substeps;
        let anyMoving = false;
        const limX = POOL.halfW - POOL.ballR;
        const limZ = POOL.halfL - POOL.ballR;
        const rollAxis = new THREE.Vector3();
        const rollQ = new THREE.Quaternion();

        for (let s = 0; s < substeps; s++) {
          for (let i = 0; i < poolBalls.length; i++) {
            const b = poolBalls[i];
            if (b.potted) continue;
            b.x += b.vx * sdt;
            b.z += b.vz * sdt;

            // Pocket detection
            let pocketed = false;
            for (let k = 0; k < POOL_POCKETS.length; k++) {
              const pk = POOL_POCKETS[k];
              if (Math.hypot(b.x - pk.x, b.z - pk.z) < POOL.pocketR) {
                b.potted = true; b.vx = 0; b.vz = 0;
                b.mesh.visible = false;
                b.shadowDisc.visible = false;
                SFX.playPool('pocket', 0.85);
                if (shotCtx) {
                  if (b.num === 0) shotCtx.cuePotted = true;
                  else shotCtx.pottedBalls.push(b.num);
                }
                pocketed = true;
                break;
              }
            }
            if (pocketed) continue;

            // Cushion bounce + Side English throw on cue ball
            let hitRail = false;
            let railSpeed = 0;
            if (b.x > limX) {
              b.x = limX; railSpeed = Math.abs(b.vx); b.vx = -railSpeed * 0.84; hitRail = true;
              if (b.num === 0 && Math.abs(cueSpinPending.x) > 0.05) { b.vz -= cueSpinPending.x * railSpeed * 0.28; cueSpinPending.x *= 0.45; }
            } else if (b.x < -limX) {
              b.x = -limX; railSpeed = Math.abs(b.vx); b.vx = railSpeed * 0.84; hitRail = true;
              if (b.num === 0 && Math.abs(cueSpinPending.x) > 0.05) { b.vz += cueSpinPending.x * railSpeed * 0.28; cueSpinPending.x *= 0.45; }
            }
            if (b.z > limZ) {
              b.z = limZ; railSpeed = Math.max(railSpeed, Math.abs(b.vz)); b.vz = -Math.abs(b.vz) * 0.84; hitRail = true;
              if (b.num === 0 && Math.abs(cueSpinPending.x) > 0.05) { b.vx += cueSpinPending.x * railSpeed * 0.28; cueSpinPending.x *= 0.45; }
            } else if (b.z < -limZ) {
              b.z = -limZ; railSpeed = Math.max(railSpeed, Math.abs(b.vz)); b.vz = Math.abs(b.vz) * 0.84; hitRail = true;
              if (b.num === 0 && Math.abs(cueSpinPending.x) > 0.05) { b.vx -= cueSpinPending.x * railSpeed * 0.28; cueSpinPending.x *= 0.45; }
            }
            if (hitRail) {
              if (railSpeed > 0.3) SFX.playPool('rail', Math.min(1, railSpeed / 4.2));
              if (shotCtx) {
                if (shotCtx.firstHit !== null) shotCtx.railHitCount++;
                if (b.num > 0) shotCtx.breakRails.add(b.num);
              }
            }

            // Cloth friction (smooth rolling deceleration)
            const spd = Math.hypot(b.vx, b.vz);
            if (spd > 0.001) {
              const decel = (spd > 1.2 ? 0.56 : 0.72) * sdt;
              const nextSpd = Math.max(0, spd - decel) * Math.pow(0.84, sdt);
              if (nextSpd < 0.022) {
                b.vx = 0; b.vz = 0;
              } else {
                const ratio = nextSpd / spd;
                b.vx *= ratio; b.vz *= ratio;
                anyMoving = true;
                rollAxis.set(b.vz / spd, 0, -b.vx / spd);
                rollQ.setFromAxisAngle(rollAxis, (nextSpd * sdt) / POOL.ballR);
                b.mesh.quaternion.premultiply(rollQ);
              }
            }
          }

          // Ball-to-Ball elastic collision + Topspin/Backspin follow/draw impulse on first cue hit
          const minD = POOL.ballR * 2;
          const minDSq = minD * minD;
          for (let i = 0; i < poolBalls.length; i++) {
            const a = poolBalls[i];
            if (a.potted) continue;
            for (let j = i + 1; j < poolBalls.length; j++) {
              const b = poolBalls[j];
              if (b.potted) continue;
              const dx = b.x - a.x; const dz = b.z - a.z;
              const distSq = dx * dx + dz * dz;
              if (distSq < minDSq && distSq > 1e-7) {
                const dist = Math.sqrt(distSq);
                const nx = dx / dist; const nz = dz / dist;
                const overlap = (minD - dist) * 0.5;
                a.x -= nx * overlap; a.z -= nz * overlap;
                b.x += nx * overlap; b.z += nz * overlap;
                const vn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
                if (vn < 0) {
                  const imp = -0.97 * vn;
                  a.vx -= imp * nx; a.vz -= imp * nz;
                  b.vx += imp * nx; b.vz += imp * nz;

                  if (Math.abs(vn) > 0.14) SFX.playPool('ball', Math.min(1, Math.abs(vn) / 4.6));

                  // Track first cue ball hit + apply follow/draw spin
                  if ((a.num === 0 || b.num === 0) && shotCtx) {
                    const obj = a.num === 0 ? b : a;
                    const cueB = a.num === 0 ? a : b;
                    if (shotCtx.firstHit === null) shotCtx.firstHit = obj.num;
                    if (!cueSpinPending.hit && Math.abs(cueSpinPending.y) > 0.08) {
                      cueSpinPending.hit = true;
                      const cDirX = a.num === 0 ? nx : -nx;
                      const cDirZ = a.num === 0 ? nz : -nz;
                      const spinBoost = cueSpinPending.y * Math.abs(vn) * 0.44;
                      cueB.vx += cDirX * spinBoost;
                      cueB.vz += cDirZ * spinBoost;
                    }
                  }
                }
              }
            }
          }
        }

        syncPoolBallMeshes();
        if (!anyMoving) {
          poolBallsMoving = false;
          // Auto reset cue ball in free mode if scratched
          if (poolMatch.mode === 'free') {
            const cue = poolBalls[0];
            if (cue.potted) {
              const sp = findSafeCueSpot(false);
              cue.potted = false; cue.x = sp.x; cue.z = sp.z; cue.vx = 0; cue.vz = 0;
              syncPoolBallMeshes();
              if (state.viewMode === 'pool') showToast('母球落袋，已自动复位');
            }
            shotCtx = null;
            updatePoolMatchUI();
          } else {
            evaluate8BallShot();
          }
        }
      }

      updateAimVisualization();
    }

    function enterPoolMode() {
      if (state.sitting) standUp();
      state.viewMode = 'pool';
      poolCamMode = 'cue'; // Always start centered strictly on the cue ball!
      poolMatch.awayPaused = false;
      if (el.poolAwayPill) el.poolAwayPill.classList.add('hidden');
      if (poolMatch.mode === '8ball' && !poolMatch.winner) {
        poolMatch.turnStartMs = Date.now();
      }
      el.viewModeLabel.textContent = '台球视角';
      syncPoolSafeTop();
      if (state.fishingMode) exitFishingMode();
      if (el.poolUi) el.poolUi.classList.remove('hidden');
      if (el.worldQuickBar) el.worldQuickBar.classList.add('hidden');
      if (el.bagDrawer) el.bagDrawer.classList.add('hidden');
      if (el.daynightPop) el.daynightPop.classList.add('hidden');
      if (el.diceDockWrap) el.diceDockWrap.classList.add('hidden');
      if (el.joystickDock) el.joystickDock.classList.add('hidden');
      if (el.actionDock) el.actionDock.classList.add('hidden');
      closeAllPoolPops();
      updatePoolSpinUI();
      updatePoolMatchUI();
      showToast('已进入台球：拖动绕白球瞄准 · 左侧下拉球杆击球 · 双指/±缩放视角');
    }

    function exitPoolMode(force = false) {
      if (state.viewMode !== 'pool') return;
      if (!force && poolMatch.mode === '8ball' && !poolMatch.winner) {
        showPoolModal(
          '双人 8 球对局进行中',
          '直接退出可能影响对局进度，请选择处理方式：',
          [
            {
              label: '暂离 60 秒（保留桌面与比分）',
              cls: 'pui-btn-gold',
              onClick: () => {
                poolMatch.awayPaused = true;
                poolMatch.awayEndMs = Date.now() + 60000;
                if (el.poolAwayPill) el.poolAwayPill.classList.remove('hidden');
                broadcastMessage({ type: 'pool_away', senderId: clientId, playerName: state.playerName, away: true, ts: Date.now() });
                exitPoolMode(true);
                showToast('已暂离台球桌，60秒内可点底部浮标回到对局');
              }
            },
            {
              label: '认输并结束本局',
              cls: 'pui-btn-danger',
              onClick: () => {
                const opp = poolMatch.turn === 1 ? 2 : 1;
                poolMatch.scores[opp] = (poolMatch.scores[opp] || 0) + 1;
                broadcastMessage({ type: 'pool_away', senderId: clientId, playerName: state.playerName, forfeit: true, ts: Date.now() });
                resetPoolRack(true, true);
                exitPoolMode(true);
                showToast('已认输离场，对手加 1 局分');
              }
            },
            { label: '继续打球', onClick: () => {} }
          ]
        );
        return;
      }
      state.viewMode = 'third';
      poolMatch.bihActive = false;
      el.viewModeLabel.textContent = '第三人称';
      closeAllPoolPops();
      if (el.poolUi) el.poolUi.classList.add('hidden');
      if (el.poolModal) el.poolModal.classList.add('hidden');
      if (el.worldQuickBar) el.worldQuickBar.classList.remove('hidden');
      if (el.diceDockWrap) el.diceDockWrap.classList.remove('hidden');
      if (el.joystickDock) el.joystickDock.classList.remove('hidden');
      if (el.actionDock) el.actionDock.classList.remove('hidden');
      ceilingGroup.visible = true;
    }

    // Raycast pointer onto table plane for Ball-in-Hand dragging
    const poolRaycaster = new THREE.Raycaster();
    const poolTablePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(POOL.topY + POOL.ballR));
    const poolRayHit = new THREE.Vector3();
    function dragCueBallByScreen(clientX, clientY) {
      if (!poolMatch.bihActive) return;
      const rect = el.canvas.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
      poolRaycaster.setFromCamera(ndc, camera);
      if (poolRaycaster.ray.intersectPlane(poolTablePlane, poolRayHit)) {
        const lx = Math.max(-(POOL.halfW - POOL.ballR - 0.02), Math.min(POOL.halfW - POOL.ballR - 0.02, poolRayHit.x - POOL.x));
        const minZ = poolMatch.kitchenOnly ? POOL.halfL * 0.5 : -(POOL.halfL - POOL.ballR - 0.02);
        const lz = Math.max(minZ, Math.min(POOL.halfL - POOL.ballR - 0.02, poolRayHit.z - POOL.z));
        if (isCuePosValid(lx, lz, poolMatch.kitchenOnly)) {
          poolBalls[0].x = lx;
          poolBalls[0].z = lz;
          syncPoolBallMeshes();
        }
      }
    }

    // Bind Left Power Rail (High-sensitivity 56px full-box zero-deadzone drag!)
    const powerTouchSurface = document.getElementById('pool-power-box') || el.poolPowerTrack;
    if (powerTouchSurface) {
      let powerPtrId = null;
      let powerStartY = 0;
      const setPowerVisual = (pct) => {
        poolPowerPct = Math.max(0, Math.min(100, pct));
        if (el.poolPowerPct) el.poolPowerPct.textContent = `${Math.round(poolPowerPct)}%`;
        if (el.poolPowerFill) el.poolPowerFill.style.height = `${poolPowerPct}%`;
        if (el.poolPowerCue) el.poolPowerCue.style.top = `${4 + (poolPowerPct / 100) * 152}px`;
      };
      powerTouchSurface.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (poolBallsMoving || poolMatch.bihActive || poolMatch.winner) return;
        powerPtrId = e.pointerId;
        powerStartY = e.clientY;
        try { powerTouchSurface.setPointerCapture(e.pointerId); } catch (_) {}
        setPowerVisual(4);
      });
      powerTouchSurface.addEventListener('pointermove', (e) => {
        if (e.pointerId !== powerPtrId) return;
        e.preventDefault();
        e.stopPropagation();
        const dy = Math.max(0, e.clientY - powerStartY);
        const trackH = Math.max(125, (el.poolPowerTrack?.clientHeight || 190) - 24);
        setPowerVisual((dy / trackH) * 100);
      });
      const finishPowerDrag = (e) => {
        if (e.pointerId !== powerPtrId) return;
        powerPtrId = null;
        const firedPct = poolPowerPct;
        setPowerVisual(0);
        if (firedPct >= 6) {
          shootPoolBall(poolAimAngle, firedPct, true);
        }
      };
      powerTouchSurface.addEventListener('pointerup', finishPowerDrag);
      powerTouchSurface.addEventListener('pointercancel', finishPowerDrag);
    }

    if (el.btnPoolSfxTest) {
      el.btnPoolSfxTest.addEventListener('click', (e) => {
        e.stopPropagation();
        SFX.playPool('cue', 0.92);
        setTimeout(() => SFX.playPool('ball', 0.95), 140);
        setTimeout(() => SFX.playPool('ball', 0.72), 205);
        setTimeout(() => SFX.playPool('ball', 0.55), 255);
        setTimeout(() => SFX.playPool('rail', 0.78), 440);
        setTimeout(() => SFX.playPool('pocket', 0.88), 670);
        showToast('🔊 正在试听：击球 → 撞球 → 碰库 → 落袋');
      });
    }

    if (el.btnPoolPowerToggle && el.poolPowerWrap) {
      el.btnPoolPowerToggle.addEventListener('click', (e) => {
        e.stopPropagation();
        const col = el.poolPowerWrap.classList.toggle('collapsed');
        el.btnPoolPowerToggle.textContent = col ? '▶' : '◀';
      });
    }

    // Bind Spin Pad Drag
    if (el.poolSpinPad) {
      let spinPtrId = null;
      const updateSpinFromEvent = (e) => {
        const r = el.poolSpinPad.getBoundingClientRect();
        let nx = (e.clientX - (r.left + r.width / 2)) / (r.width * 0.38);
        let ny = -((e.clientY - (r.top + r.height / 2)) / (r.height * 0.38));
        const m = Math.hypot(nx, ny);
        if (m > 1) { nx /= m; ny /= m; }
        poolSpinX = nx;
        poolSpinY = ny;
        updatePoolSpinUI();
      };
      el.poolSpinPad.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        spinPtrId = e.pointerId;
        try { el.poolSpinPad.setPointerCapture(e.pointerId); } catch (_) {}
        updateSpinFromEvent(e);
      });
      el.poolSpinPad.addEventListener('pointermove', (e) => {
        if (e.pointerId !== spinPtrId) return;
        e.stopPropagation();
        updateSpinFromEvent(e);
      });
      const endSpin = (e) => { if (e.pointerId === spinPtrId) spinPtrId = null; };
      el.poolSpinPad.addEventListener('pointerup', endSpin);
      el.poolSpinPad.addEventListener('pointercancel', endSpin);
    }

    // Right Rail Buttons & Popover Controls
    if (el.btnPoolMatch) el.btnPoolMatch.addEventListener('click', (e) => { e.stopPropagation(); updatePoolMatchUI(); togglePoolPop(el.poolPopMatch, el.btnPoolMatch); });
    if (el.btnPoolSpinPop) el.btnPoolSpinPop.addEventListener('click', (e) => { e.stopPropagation(); togglePoolPop(el.poolPopSpin, el.btnPoolSpinPop); });
    if (el.btnPoolTools) el.btnPoolTools.addEventListener('click', (e) => { e.stopPropagation(); togglePoolPop(el.poolPopTools, el.btnPoolTools); });
    document.querySelectorAll('[data-pool-close]').forEach((btn) => btn.addEventListener('click', (e) => { e.stopPropagation(); closeAllPoolPops(); }));

    if (el.btnPoolCam) {
      el.btnPoolCam.addEventListener('click', (e) => {
        e.stopPropagation();
        if (poolMatch.bihActive) { showToast('请先确认白球摆放位置'); return; }
        poolCamMode = poolCamMode === 'cue' ? 'top' : 'cue';
        updatePoolMatchUI();
        showToast(poolCamMode === 'top' ? '已切至无遮挡俯瞰视角（可双指或±缩放）' : '已切回白球中心击球视角');
      });
    }
    if (el.btnPoolZoomIn) el.btnPoolZoomIn.addEventListener('click', (e) => { e.stopPropagation(); adjustPoolZoom(0.86, true); });
    if (el.btnPoolZoomOut) el.btnPoolZoomOut.addEventListener('click', (e) => { e.stopPropagation(); adjustPoolZoom(1.16, true); });
    if (el.btnPoolZoomReset) el.btnPoolZoomReset.addEventListener('click', (e) => { e.stopPropagation(); resetPoolZoom(); closeAllPoolPops(); });
    if (el.btnPoolSpinReset) el.btnPoolSpinReset.addEventListener('click', (e) => { e.stopPropagation(); poolSpinX = 0; poolSpinY = 0; updatePoolSpinUI(); });
    if (el.btnPoolModeFree) el.btnPoolModeFree.addEventListener('click', (e) => { e.stopPropagation(); setPoolMode('free', true); });
    if (el.btnPoolMode8Ball) el.btnPoolMode8Ball.addEventListener('click', (e) => { e.stopPropagation(); setPoolMode('8ball', true); });
    if (el.btnPoolBih) el.btnPoolBih.addEventListener('click', (e) => { e.stopPropagation(); if (!poolBallsMoving) startBallInHand(false); });
    if (el.btnPoolBihDone) el.btnPoolBihDone.addEventListener('click', (e) => { e.stopPropagation(); finishBallInHand(true); });
    if (el.btnPoolResume) el.btnPoolResume.addEventListener('click', (e) => { e.stopPropagation(); enterPoolMode(); });

    // --- 6. MC 玩法 3D 钓鱼系统 + 13种多体型3D鱼 + 手持/抛掷物理 + 垃圾桶销毁/入海放生 ---
    const FISH_SPECIES = [
      { id: 'sardine',    name: '银鳞沙丁鱼', rarity: 'common', color: '#cbd5e1', belly: '#f8fafc', fin: '#64748b', baseW: 0.35, len: 0.42, fat: 0.45, weight: 22 },
      { id: 'clownfish',  name: '珊瑚小丑鱼', rarity: 'common', color: '#f97316', belly: '#ffffff', fin: '#1e293b', baseW: 0.42, len: 0.38, fat: 0.62, stripe: true, weight: 18 },
      { id: 'seabass',    name: '深海花鲈鱼', rarity: 'common', color: '#64748b', belly: '#e2e8f0', fin: '#475569', baseW: 2.2,  len: 0.62, fat: 0.56, weight: 20 },
      { id: 'snapper',    name: '赤红海鲷',   rarity: 'common', color: '#ef4444', belly: '#fecaca', fin: '#f87171', baseW: 2.8,  len: 0.58, fat: 0.68, weight: 16 },
      { id: 'puffer',     name: '圆鼓鼓河豚', rarity: 'rare',   color: '#eab308', belly: '#fef9c3', fin: '#ca8a04', baseW: 1.5,  len: 0.44, fat: 1.05, weight: 12 },
      { id: 'goldkoi',    name: '御赐黄金鲤', rarity: 'rare',   color: '#f59e0b', belly: '#fef08a', fin: '#fbbf24', baseW: 3.4,  len: 0.66, fat: 0.62, weight: 10 },
      { id: 'rainbow',    name: '霓虹彩虹鱼', rarity: 'rare',   color: '#38bdf8', belly: '#f472b6', fin: '#a78bfa', baseW: 1.1,  len: 0.48, fat: 0.58, stripe: true, weight: 10 },
      { id: 'lantern',    name: '星海荧光灯笼鱼', rarity: 'epic', color: '#3b82f6', belly: '#67e8f9', fin: '#22d3ee', baseW: 1.8, len: 0.52, fat: 0.68, glow: true, weight: 8 },
      { id: 'tuna',       name: '蓝鳍金枪鱼', rarity: 'epic',   color: '#1d4ed8', belly: '#e2e8f0', fin: '#facc15', baseW: 18.5, len: 0.96, fat: 0.72, weight: 7 },
      { id: 'marlin',     name: '疾风剑旗鱼', rarity: 'epic',   color: '#0284c7', belly: '#bae6fd', fin: '#38bdf8', baseW: 24.0, len: 1.18, fat: 0.46, sword: true, weight: 6 },
      { id: 'oarfish',    name: '深海皇带鱼', rarity: 'legend', color: '#e2e8f0', belly: '#ffffff', fin: '#ef4444', baseW: 36.0, len: 1.48, fat: 0.34, weight: 4 },
      { id: 'shark',      name: '深海大白鲨', rarity: 'legend', color: '#475569', belly: '#f8fafc', fin: '#334155', baseW: 68.0, len: 1.38, fat: 0.78, weight: 3 },
      { id: 'coelacanth', name: '远古腔棘鱼', rarity: 'legend', color: '#312e81', belly: '#818cf8', fin: '#38bdf8', baseW: 42.0, len: 1.12, fat: 0.75, glow: true, weight: 2 }
    ];
    const FISH_SIZES = [
      { id: 'small',  label: '小型', scale: 0.62, wMul: 0.55, prob: 0.34 },
      { id: 'medium', label: '中型', scale: 0.92, wMul: 1.00, prob: 0.38 },
      { id: 'large',  label: '大型', scale: 1.28, wMul: 1.75, prob: 0.20 },
      { id: 'giant',  label: '巨型', scale: 1.65, wMul: 2.90, prob: 0.08 }
    ];
    const RARITY_LABELS = { common: '普通', rare: '稀有', epic: '史诗', legend: '传说' };

    function createFishMesh(speciesId, sizeScale = 1.0) {
      const sp = FISH_SPECIES.find((f) => f.id === speciesId) || FISH_SPECIES[0];
      const g = new THREE.Group();
      const bodyMat = sp.glow
        ? new THREE.MeshStandardMaterial({ color: sp.color, emissive: sp.belly, emissiveIntensity: 0.65, roughness: 0.25 })
        : new THREE.MeshStandardMaterial({ color: sp.color, roughness: 0.32, metalness: 0.14 });
      const bellyMat = new THREE.MeshStandardMaterial({ color: sp.belly, roughness: 0.38 });
      const finMat = new THREE.MeshStandardMaterial({ color: sp.fin, roughness: 0.45, side: THREE.DoubleSide });
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111111 });

      const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), bodyMat);
      body.scale.set(sp.fat * 0.75, sp.fat * 0.95, sp.len * 2.1);
      body.castShadow = true;
      g.add(body);

      const belly = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), bellyMat);
      belly.position.set(0, -0.045 * sp.fat, 0);
      belly.scale.set(sp.fat * 0.62, sp.fat * 0.52, sp.len * 1.75);
      g.add(belly);

      if (sp.stripe) {
        [-0.08, 0.08].forEach((sz) => {
          const st = new THREE.Mesh(new THREE.TorusGeometry(0.11 * sp.fat, 0.022, 8, 14), bellyMat);
          st.position.z = sz * sp.len;
          g.add(st);
        });
      }

      const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.09 * sp.fat, 0.18 * sp.fat, 4), finMat);
      dorsal.position.set(0, 0.15 * sp.fat, 0.02);
      dorsal.rotation.x = -0.45;
      dorsal.scale.set(0.22, 1, 1.45);
      g.add(dorsal);

      [-1, 1].forEach((side) => {
        const pf = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 3), finMat);
        pf.position.set(side * 0.11 * sp.fat, -0.02, -0.06 * sp.len);
        pf.rotation.z = side * 1.15;
        pf.scale.set(0.3, 1, 0.7);
        g.add(pf);
      });

      if (sp.sword) {
        const beak = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.34, 8), finMat);
        beak.rotation.x = -Math.PI / 2;
        beak.position.set(0, 0, -sp.len * 0.42);
        g.add(beak);
      }

      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, 0, sp.len * 0.30);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.12 * sp.fat, 0.22, 4), finMat);
      tail.rotation.x = -Math.PI / 2;
      tail.position.z = 0.09;
      tail.scale.set(0.18, 1, 1.15);
      tailPivot.add(tail);
      g.add(tailPivot);

      [-1, 1].forEach((side) => {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), eyeMat);
        eye.position.set(side * 0.075 * sp.fat, 0.04 * sp.fat, -sp.len * 0.22);
        g.add(eye);
      });

      const finalS = Math.max(0.45, Math.min(2.0, Number(sizeScale) || 1.0));
      g.scale.setScalar(finalS);
      return { group: g, tailPivot, radius: 0.16 * finalS };
    }

    function rollRandomFish() {
      const totalW = FISH_SPECIES.reduce((acc, f) => acc + f.weight, 0);
      let r = Math.random() * totalW;
      let sp = FISH_SPECIES[0];
      for (const f of FISH_SPECIES) {
        r -= f.weight;
        if (r <= 0) { sp = f; break; }
      }
      let sr = Math.random();
      let sz = FISH_SIZES[1];
      for (const s of FISH_SIZES) {
        sr -= s.prob;
        if (sr <= 0) { sz = s; break; }
      }
      const kg = Number((sp.baseW * sz.wMul * (0.85 + Math.random() * 0.32)).toFixed(2));
      return {
        uid: 'f_' + Math.random().toString(36).slice(2, 9),
        speciesId: sp.id,
        name: sp.name,
        rarity: sp.rarity,
        sizeId: sz.id,
        sizeLabel: sz.label,
        scale: sz.scale,
        kg
      };
    }

    function saveFishBag() {
      try { localStorage.setItem('trpg3d_fish_bag', JSON.stringify(state.fishBag.slice(0, 80))); } catch (_) {}
      if (el.bagCountBadge) el.bagCountBadge.textContent = String(state.fishBag.length);
      if (el.bagTotalLabel) el.bagTotalLabel.textContent = String(state.fishBag.length);
    }

    function renderFishBagUI() {
      saveFishBag();
      if (!el.bagFishList) return;
      if (!state.fishBag.length) {
        el.bagFishList.innerHTML = '<div style="text-align:center;color:#94a3b8;padding:18px 0;">背包空空的，去深海码头钓几条鱼吧！</div>';
        return;
      }
      el.bagFishList.innerHTML = state.fishBag.map((f) => {
        const rCls = `bag-tag-${f.rarity || 'common'}`;
        const rTxt = RARITY_LABELS[f.rarity] || '普通';
        return `<div class="bag-item" data-fish-uid="${escapeHtml(f.uid)}">
          <div class="bag-item-meta">
            <strong><span class="bag-tag ${rCls}">${rTxt}</span>${escapeHtml(f.name)}</strong>
            <span>体型：${escapeHtml(f.sizeLabel)} · 重量：${f.kg} kg</span>
          </div>
          <div class="bag-item-actions">
            <button type="button" class="pui-btn pui-btn-gold" data-fish-hold="${escapeHtml(f.uid)}" style="padding:4px 8px;">拿出</button>
            <button type="button" class="pui-btn pui-btn-danger" data-fish-drop="${escapeHtml(f.uid)}" style="padding:4px 7px;">丢弃</button>
          </div>
        </div>`;
      }).join('');
    }

    const fishRodGroup = new THREE.Group();
    const rodShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011, 0.024, 2.35, 8),
      new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.65 })
    );
    rodShaft.rotation.x = -Math.PI / 2.6;
    rodShaft.position.set(0, 0.42, -1.0);
    const rodReel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.07, 10), new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.3 }));
    rodReel.rotation.z = Math.PI / 2;
    rodReel.position.set(0.04, 0.05, -0.22);
    fishRodGroup.add(rodShaft, rodReel);
    fishRodGroup.visible = false;
    scene.add(fishRodGroup);

    const bobberGroup = new THREE.Group();
    const bobTop = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.3 }));
    bobTop.position.y = 0.04;
    const bobBot = new THREE.Mesh(new THREE.SphereGeometry(0.082, 12, 10), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 }));
    bobBot.position.y = -0.02;
    bobberGroup.add(bobTop, bobBot);
    bobberGroup.visible = false;
    scene.add(bobberGroup);

    const fishLineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const fishLineMesh = new THREE.Line(fishLineGeo, new THREE.LineBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.75 }));
    fishLineMesh.visible = false;
    scene.add(fishLineMesh);

    const bubbleParticles = [];
    const bubbleGeo = new THREE.SphereGeometry(0.07, 8, 6);
    const bubbleMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.85 });

    const fishState = {
      phase: 'idle',
      bobPos: new THREE.Vector3(),
      timer: 0,
      trailStart: new THREE.Vector3(),
      trailProgress: 0,
      biteWindow: 0,
      leapingFish: null
    };

    let heldFishObj = null;
    const thrownFishes = [];

    function clearHeldFish() {
      if (heldFishObj) {
        scene.remove(heldFishObj.group);
        heldFishObj = null;
      }
      state.holdingFish = null;
      if (el.btnThrowFish) el.btnThrowFish.classList.add('hidden');
    }

    function holdFishFromBag(uid) {
      const idx = state.fishBag.findIndex((f) => f.uid === uid);
      if (idx < 0) return;
      if (state.holdingDie) clearHeldDie();
      if (state.fishingMode) exitFishingMode();
      clearHeldFish();
      const fish = state.fishBag[idx];
      const built = createFishMesh(fish.speciesId, fish.scale);
      scene.add(built.group);
      heldFishObj = { ...built, data: fish };
      state.holdingFish = fish;
      if (el.btnThrowFish) {
        el.btnThrowFish.classList.remove('hidden');
        el.btnThrowFish.textContent = `🐟 扔${fish.name.slice(0, 3)}`;
      }
      if (el.bagDrawer) el.bagDrawer.classList.add('hidden');
      showToast(`已拿出【${fish.sizeLabel}】${fish.name}，点「扔鱼」或按 F 扔出`);
    }

    function spawnThrownFish(params) {
      const built = createFishMesh(params.speciesId, params.scale);
      built.group.position.set(params.ox, params.oy, params.oz);
      built.group.rotation.y = Math.atan2(-params.vx, -params.vz);
      scene.add(built.group);
      thrownFishes.push({
        ...built,
        name: params.name || '鱼',
        vel: new THREE.Vector3(params.vx, params.vy, params.vz),
        age: 0,
        swimming: false,
        swimDir: new THREE.Vector3(0, 0, -1),
        isLocal: Boolean(params.isLocal)
      });
    }

    function throwHeldFish() {
      if (!heldFishObj) return;
      const fish = heldFishObj.data;
      const startPos = heldFishObj.group.position.clone();
      const idx = state.fishBag.findIndex((f) => f.uid === fish.uid);
      if (idx >= 0) state.fishBag.splice(idx, 1);
      clearHeldFish();
      renderFishBagUI();

      const cosP = Math.cos(Math.max(-0.35, Math.min(0.65, state.pitch + 0.14)));
      const sinP = Math.sin(Math.max(-0.35, Math.min(0.65, state.pitch + 0.14)));
      const spd = 7.2;
      const vx = -Math.sin(state.yaw) * cosP * spd;
      const vy = sinP * spd + 3.0;
      const vz = -Math.cos(state.yaw) * cosP * spd;
      SFX.playWorld('cast');
      spawnThrownFish({
        speciesId: fish.speciesId,
        scale: fish.scale,
        name: fish.name,
        ox: startPos.x, oy: startPos.y, oz: startPos.z,
        vx, vy, vz,
        isLocal: true
      });
      broadcastMessage({
        type: 'fish_throw',
        senderId: clientId,
        speciesId: fish.speciesId,
        scale: fish.scale,
        name: fish.name,
        ox: Number(startPos.x.toFixed(2)),
        oy: Number(startPos.y.toFixed(2)),
        oz: Number(startPos.z.toFixed(2)),
        vx: Number(vx.toFixed(2)),
        vy: Number(vy.toFixed(2)),
        vz: Number(vz.toFixed(2)),
        ts: Date.now()
      });
    }

    function resetFishingCast() {
      fishState.phase = 'idle';
      bobberGroup.visible = false;
      fishLineMesh.visible = false;
      if (el.btnFishCast) {
        el.btnFishCast.textContent = '抛竿';
        el.btnFishCast.classList.remove('biting');
      }
      if (el.fishStatus) el.fishStatus.textContent = '🎣 面向海面点击抛竿';
    }

    function enterFishingMode() {
      if (state.viewMode === 'pool') exitPoolMode(true);
      if (state.holdingDie) clearHeldDie();
      clearHeldFish();
      state.fishingMode = true;
      fishRodGroup.visible = true;
      resetFishingCast();
      if (el.fishHud) el.fishHud.classList.remove('hidden');
      if (el.btnFishToggle) el.btnFishToggle.classList.add('active');
      showToast('已拿起钓鱼竿！走到海边或码头面向大海点击「抛竿」');
    }

    function exitFishingMode() {
      state.fishingMode = false;
      fishRodGroup.visible = false;
      resetFishingCast();
      if (el.fishHud) el.fishHud.classList.add('hidden');
      if (el.btnFishToggle) el.btnFishToggle.classList.remove('active');
    }

    function handleFishCastOrReel() {
      if (!state.fishingMode) return;
      if (fishState.phase === 'idle') {
        if (state.currentMap !== 'seaside') {
          showToast('请先切换至「海滨别墅」地图再海钓');
          return;
        }
        const fwdX = -Math.sin(state.yaw);
        const fwdZ = -Math.cos(state.yaw);
        const tx = state.pos.x + fwdX * 6.5;
        const tz = state.pos.z + fwdZ * 6.5;
        if (tz > -22.2) {
          showToast('请走到深海码头或沙滩边，面朝大海再抛竿！');
          return;
        }
        fishState.bobPos.set(tx, -0.34, tz);
        bobberGroup.position.copy(fishState.bobPos);
        bobberGroup.visible = true;
        fishLineMesh.visible = true;
        fishState.phase = 'waiting';
        fishState.timer = 2.6 + Math.random() * 4.2;
        SFX.playWorld('cast');
        setTimeout(() => SFX.playWorld('splash'), 260);
        if (el.btnFishCast) el.btnFishCast.textContent = '收竿';
        if (el.fishStatus) el.fishStatus.textContent = '🌊 等待鱼儿靠近（留意气泡轨迹）...';
      } else if (fishState.phase === 'biting') {
        const caught = rollRandomFish();
        state.fishBag.unshift(caught);
        renderFishBagUI();
        SFX.playWorld('catch');
        if (fishState.leapingFish) scene.remove(fishState.leapingFish.group);
        const leap = createFishMesh(caught.speciesId, caught.scale);
        leap.group.position.copy(fishState.bobPos);
        scene.add(leap.group);
        fishState.leapingFish = { ...leap, start: fishState.bobPos.clone(), age: 0, dur: 0.72 };
        const rTxt = RARITY_LABELS[caught.rarity] || '普通';
        showToast(`🎣 钓到【${rTxt}·${caught.sizeLabel}】${caught.name} (${caught.kg}kg)！已存入背包`);
        resetFishingCast();
      } else {
        SFX.playWorld('cast');
        showToast('已收竿（还没咬钩）');
        resetFishingCast();
      }
    }

    function stepFishingAndTrash(dt, sec) {
      trashBins.forEach((bin) => {
        if (bin.openAnim > 0) bin.openAnim = Math.max(0, bin.openAnim - dt * 1.4);
        const targetRot = bin.openAnim > 0 ? -1.35 : 0;
        bin.lidPivot.rotation.x += (targetRot - bin.lidPivot.rotation.x) * Math.min(1, dt * 12);
      });

      if (heldFishObj) {
        const sinY = Math.sin(state.yaw); const cosY = Math.cos(state.yaw);
        const fwdX = -sinY; const fwdZ = -cosY;
        const rightX = cosY; const rightZ = -sinY;
        const eyeY = state.pos.y + (state.crouching ? 1.12 : 1.56);
        if (state.viewMode === 'first') {
          heldFishObj.group.position.set(state.pos.x + fwdX * 0.78 + rightX * 0.34, eyeY - 0.22, state.pos.z + fwdZ * 0.78 + rightZ * 0.34);
        } else {
          heldFishObj.group.position.set(state.pos.x + fwdX * 0.48 + rightX * 0.42, state.pos.y + 1.05, state.pos.z + fwdZ * 0.48 + rightZ * 0.42);
        }
        heldFishObj.group.rotation.y = state.yaw + 0.35;
        heldFishObj.tailPivot.rotation.y = Math.sin(sec * 14) * 0.48;
      }

      if (state.fishingMode && state.viewMode !== 'pool') {
        const sinY = Math.sin(state.yaw); const cosY = Math.cos(state.yaw);
        const fwdX = -sinY; const fwdZ = -cosY;
        const rightX = cosY; const rightZ = -sinY;
        const eyeY = state.pos.y + (state.crouching ? 1.12 : 1.56);
        if (state.viewMode === 'first') {
          fishRodGroup.position.set(state.pos.x + fwdX * 0.35 + rightX * 0.32, eyeY - 0.28, state.pos.z + fwdZ * 0.35 + rightZ * 0.32);
        } else {
          fishRodGroup.position.set(state.pos.x + rightX * 0.34, state.pos.y + 0.96, state.pos.z + rightZ * 0.34);
        }
        fishRodGroup.rotation.y = state.yaw;
        fishRodGroup.rotation.x = fishState.phase === 'biting' ? Math.sin(sec * 26) * 0.09 : 0;

        if (fishState.phase !== 'idle') {
          const tipLocal = new THREE.Vector3(0, 1.48, -1.92).applyEuler(fishRodGroup.rotation).add(fishRodGroup.position);
          const bobY = fishState.phase === 'biting'
            ? -0.58 + Math.sin(sec * 28) * 0.06
            : -0.32 + Math.sin(sec * 2.8) * 0.04;
          bobberGroup.position.set(fishState.bobPos.x, bobY, fishState.bobPos.z);
          const lp = fishLineGeo.attributes.position;
          lp.setXYZ(0, tipLocal.x, tipLocal.y, tipLocal.z);
          lp.setXYZ(1, bobberGroup.position.x, bobberGroup.position.y + 0.06, bobberGroup.position.z);
          lp.needsUpdate = true;
        }
      }

      if (fishState.phase === 'waiting') {
        fishState.timer -= dt;
        if (fishState.timer <= 0) {
          fishState.phase = 'approaching';
          fishState.trailProgress = 0;
          const ang = Math.random() * Math.PI * 2;
          fishState.trailStart.set(fishState.bobPos.x + Math.cos(ang) * 3.8, -0.30, fishState.bobPos.z + Math.sin(ang) * 3.8);
          if (el.fishStatus) el.fishStatus.textContent = '🫧 有鱼游过来了，准备收竿！';
        }
      } else if (fishState.phase === 'approaching') {
        fishState.trailProgress += dt * 0.65;
        if (Math.random() < 0.45) {
          const bx = fishState.trailStart.x + (fishState.bobPos.x - fishState.trailStart.x) * fishState.trailProgress + (Math.random() - 0.5) * 0.14;
          const bz = fishState.trailStart.z + (fishState.bobPos.z - fishState.trailStart.z) * fishState.trailProgress + (Math.random() - 0.5) * 0.14;
          const bm = new THREE.Mesh(bubbleGeo, bubbleMat.clone());
          bm.position.set(bx, -0.28, bz);
          scene.add(bm);
          bubbleParticles.push({ mesh: bm, age: 0, life: 0.75 });
        }
        if (fishState.trailProgress >= 1.0) {
          fishState.phase = 'biting';
          fishState.biteWindow = 1.9;
          SFX.playWorld('splash');
          SFX.playWorld('bite');
          if (el.btnFishCast) {
            el.btnFishCast.textContent = '⚡ 快收竿!';
            el.btnFishCast.classList.add('biting');
          }
          if (el.fishStatus) el.fishStatus.textContent = '⚡ 咬钩了！立刻点「快收竿!」';
        }
      } else if (fishState.phase === 'biting') {
        fishState.biteWindow -= dt;
        if (fishState.biteWindow <= 0) {
          fishState.phase = 'waiting';
          fishState.timer = 2.8 + Math.random() * 3.5;
          if (el.btnFishCast) {
            el.btnFishCast.textContent = '收竿';
            el.btnFishCast.classList.remove('biting');
          }
          if (el.fishStatus) el.fishStatus.textContent = '💨 鱼溜走了，继续等待下一条...';
        }
      }

      for (let i = bubbleParticles.length - 1; i >= 0; i--) {
        const bp = bubbleParticles[i];
        bp.age += dt;
        bp.mesh.position.y += dt * 0.35;
        bp.mesh.scale.setScalar(1 + bp.age * 1.4);
        bp.mesh.material.opacity = Math.max(0, 1 - bp.age / bp.life);
        if (bp.age >= bp.life) {
          scene.remove(bp.mesh);
          bp.mesh.material.dispose();
          bubbleParticles.splice(i, 1);
        }
      }

      if (fishState.leapingFish) {
        const lf = fishState.leapingFish;
        lf.age += dt;
        const t = Math.min(1, lf.age / lf.dur);
        lf.group.position.set(
          lf.start.x + (state.pos.x - lf.start.x) * t,
          lf.start.y + (state.pos.y + 1.3 - lf.start.y) * t + Math.sin(t * Math.PI) * 2.4,
          lf.start.z + (state.pos.z - lf.start.z) * t
        );
        lf.group.rotation.x = t * Math.PI * 2;
        lf.tailPivot.rotation.y = Math.sin(sec * 24) * 0.6;
        if (t >= 1) {
          scene.remove(lf.group);
          fishState.leapingFish = null;
        }
      }

      for (let i = thrownFishes.length - 1; i >= 0; i--) {
        const f = thrownFishes[i];
        f.age += dt;
        f.tailPivot.rotation.y = Math.sin(sec * (f.swimming ? 10 : 18)) * 0.55;

        if (f.swimming) {
          f.group.position.addScaledVector(f.swimDir, dt * 2.8);
          f.group.position.y = Math.max(-2.6, f.group.position.y - dt * 0.45);
          if (f.age > 6.0) {
            scene.remove(f.group);
            thrownFishes.splice(i, 1);
          }
          continue;
        }

        f.vel.y -= 18.0 * dt;
        f.group.position.addScaledVector(f.vel, dt);
        const p = f.group.position;

        let trashed = false;
        for (const bin of trashBins) {
          if (Math.hypot(p.x - bin.x, p.z - bin.z) < 1.15 && Math.abs(p.y - (bin.y + 0.5)) < 1.2) {
            bin.openAnim = 1.0;
            SFX.playWorld('trash');
            if (f.isLocal) showToast(`🗑 已将 ${f.name} 扔进垃圾桶销毁`);
            scene.remove(f.group);
            thrownFishes.splice(i, 1);
            trashed = true;
            break;
          }
        }
        if (trashed) continue;

        if (state.currentMap === 'seaside' && p.z < -23.6 && p.y <= -0.34 && !(Math.abs(p.x) <= 2.8 && p.z >= -33.8 && p.y >= 0.1)) {
          f.swimming = true;
          f.age = 0;
          f.swimDir.set((Math.random() - 0.5) * 0.5, 0, -1).normalize();
          f.group.rotation.set(0, Math.atan2(-f.swimDir.x, -f.swimDir.z), 0);
          SFX.playWorld('splash');
          if (f.isLocal) showToast(`🌊 ${f.name} 溅起水花游回深海了`);
          continue;
        }

        const gY = getGroundHeight(p.x, p.z, p.y - f.radius);
        if (p.y - f.radius <= gY) {
          p.y = gY + f.radius;
          f.vel.y = Math.abs(f.vel.y) > 0.8 ? -f.vel.y * 0.35 : 0;
          f.vel.x *= 0.78;
          f.vel.z *= 0.78;
          f.group.rotation.z = Math.PI / 2 * 0.85;
        }
        if (f.age > 20) {
          scene.remove(f.group);
          thrownFishes.splice(i, 1);
        }
      }
    }

    // --- 3-Map Switcher (Seaside Villa / Forest Meadow / Monochrome Pavilion) ---
    function applyMap(mapId) {
      seasideGroup.visible = mapId === 'seaside';
      forestGroup.visible = mapId === 'forest';
      monoPlane.visible = mapId === 'mono';

      if (mapId === 'mono') {
        skyDome.visible = false;
        sunDisc.visible = false;
        sunHalo.visible = false;
        sunOuterHalo.visible = false;
        sunCorona.visible = false;
        clouds.forEach((c) => { c.visible = false; });
        scene.background.setHex(0xf0f0f0);
        deckMat.color.setHex(0xe2e2e2);
        indoorFloorMat.color.setHex(0xf5f5f5);
        rugOuterMat.color.setHex(0xdcdcdc);
        rugInnerMat.color.setHex(0x222222);
        wallMat.color.setHex(0xffffff);
        bronzeMat.color.setHex(0x141414);
        roofMat.color.setHex(0xf2f2f2);
        cedarMat.color.setHex(0x222222);
        walnutMat.color.setHex(0x1d1d1d);
        tableSurfaceMat.color.setHex(0x111111);
      } else if (mapId === 'forest') {
        skyDome.visible = true;
        sunDisc.visible = true;
        sunHalo.visible = true;
        sunOuterHalo.visible = true;
        sunCorona.visible = true;
        clouds.forEach((c) => { c.visible = true; });
        scene.background.setHex(0x7bc6f2);
        deckMat.color.setHex(0x9c6e44);
        indoorFloorMat.color.setHex(0x8f6642);
        rugOuterMat.color.setHex(0xdccbb4);
        rugInnerMat.color.setHex(0x7d362d);
        wallMat.color.setHex(0xe8dcc9);
        bronzeMat.color.setHex(0x4b3321);
        roofMat.color.setHex(0xe8dcc9);
        cedarMat.color.setHex(0x5c3c22);
        walnutMat.color.setHex(0x4f311c);
        tableSurfaceMat.color.setHex(0x1e382b);
      } else {
        skyDome.visible = true;
        sunDisc.visible = true;
        sunHalo.visible = true;
        sunOuterHalo.visible = true;
        sunCorona.visible = true;
        clouds.forEach((c) => { c.visible = true; });
        scene.background.setHex(0x6ec3f4);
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

    // --- Stylized Voxel/Geometric Character Model (With Jump, MC Crouch & Chair Sitting) ---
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
        updatePose(walkPhase, moving, crouching, inAir, sitting = false) {
          if (sitting) {
            bodyGroup.position.y += (-0.12 - bodyGroup.position.y) * 0.25;
            bodyGroup.rotation.x += (0 - bodyGroup.rotation.x) * 0.25;
            bodyGroup.scale.y += (1.0 - bodyGroup.scale.y) * 0.25;
            ring.visible = false;
            if (this.nameSprite) this.nameSprite.position.y = 2.05;
            legL.rotation.x = -Math.PI / 2.2;
            legR.rotation.x = -Math.PI / 2.2;
            legL.position.set(-0.12, 0.48, -0.18);
            legR.position.set(0.12, 0.48, -0.18);
            armL.rotation.x = -0.35;
            armR.rotation.x = -0.35;
            return;
          }
          ring.visible = true;
          legL.position.set(-0.12, 0.275, 0);
          legR.position.set(0.12, 0.275, 0);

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

    // --- 3D Tabletop Polyhedral Dice (6 Ornate Skins with Unique Patterns, Colored Edges & Matching Dual-Color D100 Pairs) ---
    const textureCache = new Map();
    const DICE_STYLE_SPECS = {
      ivory:         { base: 'ivory',    bg: '#f2eadc', bg2: '#ffffff', ink: '#1e1b18', rim: '#d4a442', rim2: 'rgba(212,164,66,0.52)',  pat: 'marble_gold',    edge: 0xd4a442, rough: 0.25, metal: 0.12 },
      ivory_tens:    { base: 'ivory',    bg: '#f2eadc', bg2: '#fffdf7', ink: '#1f1c18', rim: '#d4a442', rim2: 'rgba(212,164,66,0.65)',  pat: 'marble_gold',    edge: 0xeab308, rough: 0.22, metal: 0.16 },
      ivory_ones:    { base: 'ivory',    bg: '#dceaf7', bg2: '#f8fcff', ink: '#0f294a', rim: '#38bdf8', rim2: 'rgba(56,189,248,0.62)',  pat: 'marble_blue',    edge: 0x38bdf8, rough: 0.22, metal: 0.16 },

      obsidian:      { base: 'obsidian', bg: '#0f121a', bg2: '#262b3d', ink: '#ffe08a', rim: '#f5b942', rim2: 'rgba(245,185,66,0.62)',  pat: 'rune_gold',      edge: 0xf5b942, rough: 0.16, metal: 0.46 },
      obsidian_tens: { base: 'obsidian', bg: '#0f121a', bg2: '#2a2230', ink: '#ffe08a', rim: '#f5b942', rim2: 'rgba(245,185,66,0.72)',  pat: 'rune_gold',      edge: 0xfbbf24, rough: 0.15, metal: 0.50 },
      obsidian_ones: { base: 'obsidian', bg: '#0b1c24', bg2: '#1b3a47', ink: '#a5f3fc', rim: '#22d3ee', rim2: 'rgba(34,211,238,0.72)',  pat: 'rune_cyan',      edge: 0x22d3ee, rough: 0.15, metal: 0.48 },

      jade:          { base: 'jade',     bg: '#0c5743', bg2: '#3cc096', ink: '#fffbe6', rim: '#fbbf24', rim2: 'rgba(251,191,36,0.62)',  pat: 'cloud_jade',     edge: 0x34d399, rough: 0.14, metal: 0.20 },
      jade_tens:     { base: 'jade',     bg: '#0b4f3d', bg2: '#2ea982', ink: '#fef08a', rim: '#fbbf24', rim2: 'rgba(251,191,36,0.70)',  pat: 'cloud_jade',     edge: 0x10b981, rough: 0.14, metal: 0.22 },
      jade_ones:     { base: 'jade',     bg: '#16606b', bg2: '#56c2c9', ink: '#ffffff', rim: '#67e8f9', rim2: 'rgba(103,232,249,0.70)', pat: 'cloud_aqua',     edge: 0x2dd4bf, rough: 0.14, metal: 0.22 },

      bronze:        { base: 'bronze',   bg: '#1f4a4f', bg2: '#4d8f85', ink: '#ffdfa0', rim: '#f59e0b', rim2: 'rgba(245,158,11,0.65)',  pat: 'compass_brass',  edge: 0xf59e0b, rough: 0.24, metal: 0.78 },
      bronze_tens:   { base: 'bronze',   bg: '#1c464a', bg2: '#407c75', ink: '#ffe29a', rim: '#f59e0b', rim2: 'rgba(245,158,11,0.75)',  pat: 'compass_brass',  edge: 0xf59e0b, rough: 0.24, metal: 0.80 },
      bronze_ones:   { base: 'bronze',   bg: '#5c2d1d', bg2: '#a85a3a', ink: '#fff2d8', rim: '#2dd4bf', rim2: 'rgba(45,212,191,0.72)',  pat: 'compass_copper', edge: 0x14b8a6, rough: 0.24, metal: 0.78 },

      galaxy:        { base: 'galaxy',   bg: '#160d35', bg2: '#5b2ba0', ink: '#e0f7ff', rim: '#c084fc', rim2: 'rgba(192,132,252,0.68)', pat: 'nebula_violet',  edge: 0xc084fc, rough: 0.17, metal: 0.38 },
      galaxy_tens:   { base: 'galaxy',   bg: '#180d3a', bg2: '#6b2bb5', ink: '#fde68a', rim: '#c084fc', rim2: 'rgba(192,132,252,0.78)', pat: 'nebula_violet',  edge: 0xc084fc, rough: 0.16, metal: 0.40 },
      galaxy_ones:   { base: 'galaxy',   bg: '#0c2345', bg2: '#2563a8', ink: '#fbcfe8', rim: '#38bdf8', rim2: 'rgba(56,189,248,0.78)',  pat: 'nebula_cyan',    edge: 0x38bdf8, rough: 0.16, metal: 0.40 },

      walnut:        { base: 'walnut',   bg: '#4a2915', bg2: '#8c5833', ink: '#fff2d4', rim: '#f59e0b', rim2: 'rgba(245,158,11,0.62)',  pat: 'wood_gold',      edge: 0xeab308, rough: 0.40, metal: 0.12 },
      walnut_tens:   { base: 'walnut',   bg: '#452412', bg2: '#7a4726', ink: '#fef08a', rim: '#eab308', rim2: 'rgba(234,179,8,0.72)',   pat: 'wood_gold',      edge: 0xeab308, rough: 0.38, metal: 0.15 },
      walnut_ones:   { base: 'walnut',   bg: '#7d3a1f', bg2: '#c26b3e', ink: '#fff9ed', rim: '#fb923c', rim2: 'rgba(251,146,60,0.74)',  pat: 'wood_amber',     edge: 0xf97316, rough: 0.38, metal: 0.15 }
    };

    function resolveD100StyleId(baseStyle, part) {
      const sid = DICE_STYLE_SPECS[baseStyle] ? DICE_STYLE_SPECS[baseStyle].base : 'ivory';
      const candidate = `${sid}_${part}`;
      return DICE_STYLE_SPECS[candidate] ? candidate : sid;
    }

    function createFaceMaterial(label, darkDie, styleId = 'ivory') {
      const sid = DICE_STYLE_SPECS[styleId] ? styleId : 'ivory';
      const key = `${label}_${sid}_${darkDie ? 'D' : 'N'}_v17`;
      if (textureCache.has(key)) return textureCache.get(key);

      const spec = DICE_STYLE_SPECS[sid];
      const c = document.createElement('canvas');
      c.width = 256; c.height = 256;
      const ctx = c.getContext('2d');

      const grad = ctx.createRadialGradient(96, 86, 14, 128, 128, 185);
      grad.addColorStop(0, darkDie ? '#2b2d36' : spec.bg2);
      grad.addColorStop(1, darkDie ? '#121318' : spec.bg);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);

      // Unique intricate patterns per skin
      if (!darkDie) {
        const pat = spec.pat;
        ctx.save();
        if (pat === 'marble_gold' || pat === 'marble_blue') {
          ctx.strokeStyle = pat === 'marble_gold' ? 'rgba(184, 134, 11, 0.32)' : 'rgba(14, 116, 180, 0.30)';
          ctx.lineWidth = 3.2;
          for (let i = 0; i < 4; i++) {
            ctx.beginPath();
            ctx.moveTo(0, 38 + i * 52);
            ctx.bezierCurveTo(75, 10 + i * 62, 165, 90 + i * 32, 256, 26 + i * 56);
            ctx.stroke();
          }
          // Subtle inner medallion ring + diamonds
          ctx.strokeStyle = spec.rim2;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(128, 128, 96, 0, Math.PI * 2);
          ctx.stroke();
          for (let a = 0; a < 4; a++) {
            const ang = (a * Math.PI) / 2;
            const dx = 128 + Math.cos(ang) * 96;
            const dy = 128 + Math.sin(ang) * 96;
            ctx.fillStyle = spec.rim;
            ctx.beginPath();
            ctx.arc(dx, dy, 5, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (pat === 'rune_gold' || pat === 'rune_cyan') {
          const lineCol = pat === 'rune_gold' ? 'rgba(255, 204, 77, 0.42)' : 'rgba(56, 217, 240, 0.42)';
          ctx.strokeStyle = lineCol;
          ctx.lineWidth = 3;
          // Geometric octagonal rune lattice
          ctx.beginPath();
          for (let i = 0; i < 8; i++) {
            const ang = (i * Math.PI) / 4 + Math.PI / 8;
            const px = 128 + Math.cos(ang) * 102;
            const py = 128 + Math.sin(ang) * 102;
            if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(28, 128); ctx.lineTo(52, 128);
          ctx.moveTo(204, 128); ctx.lineTo(228, 128);
          ctx.moveTo(128, 28); ctx.lineTo(128, 52);
          ctx.moveTo(128, 204); ctx.lineTo(128, 228);
          ctx.stroke();
          // Corner chevron accents
          ctx.lineWidth = 3.5;
          [[24,24,1,1],[232,24,-1,1],[24,232,1,-1],[232,232,-1,-1]].forEach(([x,y,sx,sy]) => {
            ctx.beginPath();
            ctx.moveTo(x, y + sy * 28); ctx.lineTo(x, y); ctx.lineTo(x + sx * 28, y);
            ctx.stroke();
          });
        } else if (pat === 'cloud_jade' || pat === 'cloud_aqua') {
          // Swirled ink-cloud veins
          ctx.strokeStyle = pat === 'cloud_jade' ? 'rgba(255, 245, 200, 0.36)' : 'rgba(207, 250, 254, 0.42)';
          ctx.lineWidth = 4;
          for (let i = 0; i < 3; i++) {
            ctx.beginPath();
            ctx.moveTo(0, 56 + i * 68);
            ctx.bezierCurveTo(64, 16 + i * 74, 192, 118 + i * 48, 256, 62 + i * 64);
            ctx.stroke();
          }
          ctx.strokeStyle = spec.rim2;
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.arc(128, 128, 92, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([8, 8]);
          ctx.beginPath();
          ctx.arc(128, 128, 102, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (pat === 'compass_brass' || pat === 'compass_copper') {
          // Antique compass rose + riveted outer plate
          ctx.strokeStyle = spec.rim2;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.arc(128, 128, 98, 0, Math.PI * 2);
          ctx.stroke();
          for (let i = 0; i < 12; i++) {
            const ang = (i * Math.PI) / 6;
            const r1 = i % 3 === 0 ? 78 : 88;
            ctx.beginPath();
            ctx.moveTo(128 + Math.cos(ang) * r1, 128 + Math.sin(ang) * r1);
            ctx.lineTo(128 + Math.cos(ang) * 102, 128 + Math.sin(ang) * 102);
            ctx.stroke();
          }
          [[30,30],[226,30],[30,226],[226,226]].forEach(([rx,ry]) => {
            ctx.fillStyle = spec.rim;
            ctx.beginPath();
            ctx.arc(rx, ry, 6.5, 0, Math.PI * 2);
            ctx.fill();
          });
        } else if (pat === 'nebula_violet' || pat === 'nebula_cyan') {
          // Nebula glow clouds + constellation lines + stars
          const neb = ctx.createRadialGradient(78, 92, 10, 128, 128, 120);
          neb.addColorStop(0, pat === 'nebula_violet' ? 'rgba(232,121,249,0.34)' : 'rgba(56,189,248,0.38)');
          neb.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = neb;
          ctx.fillRect(0, 0, 256, 256);
          const stars = [[42,48],[86,36],[184,52],[214,96],[44,188],[96,214],[198,196],[172,158],[68,128]];
          ctx.strokeStyle = 'rgba(224,242,254,0.28)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(42,48); ctx.lineTo(86,36); ctx.lineTo(68,128);
          ctx.moveTo(184,52); ctx.lineTo(214,96); ctx.lineTo(172,158);
          ctx.moveTo(44,188); ctx.lineTo(96,214);
          ctx.stroke();
          for (let i = 0; i < 36; i++) {
            const sx = (i * 67 + 23) % 232 + 12;
            const sy = (i * 113 + 41) % 232 + 12;
            ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.92)' : (i % 3 === 1 ? 'rgba(125,211,252,0.72)' : 'rgba(249,168,212,0.62)');
            ctx.beginPath();
            ctx.arc(sx, sy, (i % 3) * 0.8 + 1.1, 0, Math.PI * 2);
            ctx.fill();
          }
          stars.forEach(([sx, sy]) => {
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(sx, sy, 2.8, 0, Math.PI * 2);
            ctx.fill();
          });
        } else if (pat === 'wood_gold' || pat === 'wood_amber') {
          // Carved woodgrain waves + inlaid diamond corners
          ctx.strokeStyle = 'rgba(38, 18, 8, 0.34)';
          ctx.lineWidth = 5;
          for (let y = 14; y < 256; y += 20) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.quadraticCurveTo(128, y + (y % 40 === 14 ? 10 : -10), 256, y);
            ctx.stroke();
          }
          ctx.fillStyle = spec.rim;
          [[32,32],[224,32],[32,224],[224,224]].forEach(([dx,dy]) => {
            ctx.beginPath();
            ctx.moveTo(dx, dy - 10); ctx.lineTo(dx + 10, dy); ctx.lineTo(dx, dy + 10); ctx.lineTo(dx - 10, dy);
            ctx.closePath();
            ctx.fill();
          });
        }
        ctx.restore();

        // Crisp glossy bevel sheen
        const sheen = ctx.createLinearGradient(0, 0, 170, 170);
        sheen.addColorStop(0, 'rgba(255,255,255,0.22)');
        sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
        ctx.fillStyle = sheen;
        ctx.fillRect(0, 0, 256, 256);
      }

      // Bold colorful double border (彩边)
      ctx.strokeStyle = darkDie ? 'rgba(255,255,255,0.22)' : spec.rim;
      ctx.lineWidth = 12;
      ctx.strokeRect(6, 6, 244, 244);
      ctx.strokeStyle = darkDie ? 'rgba(255,255,255,0.12)' : spec.rim2;
      ctx.lineWidth = 3;
      ctx.strokeRect(18, 18, 220, 220);

      // Restored larger, bolder v15-sized numerals!
      const text = String(label);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `900 ${text.length >= 3 ? 84 : text.length === 2 ? 106 : 126}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.lineWidth = 7;
      ctx.strokeStyle = darkDie ? 'rgba(0,0,0,0.6)' : (spec.base === 'ivory' ? 'rgba(255,255,255,0.72)' : 'rgba(0,0,0,0.58)');
      ctx.strokeText(text, 128, 132);
      ctx.fillStyle = darkDie ? '#d4d4d8' : spec.ink;
      ctx.fillText(text, 128, 132);
      if (text === '6' || text === '9') {
        ctx.fillRect(100, 184, 56, 8);
      }

      const tex = new THREE.CanvasTexture(c);
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: darkDie ? 0.45 : spec.rough,
        metalness: darkDie ? 0.1 : spec.metal
      });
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
      const R = 0.34;
      if (s === 6) {
        const geo = new THREE.BoxGeometry(0.50, 0.50, 0.50);
        const faceFrames = [
          { normal: new THREE.Vector3(1, 0, 0), up: new THREE.Vector3(0, 1, 0) },
          { normal: new THREE.Vector3(-1, 0, 0), up: new THREE.Vector3(0, 1, 0) },
          { normal: new THREE.Vector3(0, 1, 0), up: new THREE.Vector3(0, 0, -1) },
          { normal: new THREE.Vector3(0, -1, 0), up: new THREE.Vector3(0, 0, 1) },
          { normal: new THREE.Vector3(0, 0, 1), up: new THREE.Vector3(0, 1, 0) },
          { normal: new THREE.Vector3(0, 0, -1), up: new THREE.Vector3(0, 1, 0) }
        ];
        dieTemplates[6] = { geo, faceFrames, labels: [1, 6, 2, 5, 3, 4], radius: 0.265 };
        return dieTemplates[6];
      }
      if (s === 4) {
        const v = [new THREE.Vector3(1, 1, 1), new THREE.Vector3(1, -1, -1), new THREE.Vector3(-1, 1, -1), new THREE.Vector3(-1, -1, 1)];
        dieTemplates[4] = { ...buildFacetedGeometry([[v[0], v[2], v[1]], [v[0], v[1], v[3]], [v[0], v[3], v[2]], [v[1], v[2], v[3]]], R * 1.16, 0.45, -0.06), labels: [1, 2, 3, 4], radius: 0.265 };
        return dieTemplates[4];
      }
      if (s === 8) {
        dieTemplates[8] = { ...buildFacetedGeometry(extractPolys(new THREE.OctahedronGeometry(R, 0)), R, 0.56), labels: [1, 2, 3, 4, 5, 6, 7, 8], radius: 0.28 };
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
        dieTemplates[10] = { ...buildFacetedGeometry(polys, R, 0.65), labels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], radius: 0.28 };
        return dieTemplates[10];
      }
      if (s === 12) {
        dieTemplates[12] = { ...buildFacetedGeometry(extractPolys(new THREE.DodecahedronGeometry(R, 0)), R, 0.68), labels: Array.from({ length: 12 }, (_, i) => i + 1), radius: 0.29 };
        return dieTemplates[12];
      }
      dieTemplates[20] = { ...buildFacetedGeometry(extractPolys(new THREE.IcosahedronGeometry(R, 0)), R, 0.58), labels: Array.from({ length: 20 }, (_, i) => i + 1), radius: 0.29 };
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
    const diceAnims = new Map();
    let heldDie = null;
    const critEffects = [];

    function triggerCritVFX(ownerId = clientId, kind = 'success') {
      const targetDie = tableDice.find((d) => d.ownerId === ownerId) || tableDice[tableDice.length - 1];
      const origin = targetDie
        ? targetDie.mesh.position.clone()
        : new THREE.Vector3(0, TABLE_TOP_Y + 0.32, 0);
      origin.y = Math.max(origin.y, 0.25);

      const isSuccess = kind === 'success';
      const primaryColor = isSuccess ? 0xffd700 : 0xff3b5c;
      const secondaryColor = isSuccess ? 0xfff8c4 : 0xff8fa3;

      const group = new THREE.Group();
      group.position.copy(origin);

      // Dynamic flash PointLight illuminating the die, table, and room walls
      const flashLight = new THREE.PointLight(primaryColor, isSuccess ? 16 : 9, 20, 1.4);
      flashLight.position.set(0, 0.75, 0);
      group.add(flashLight);

      // Additive glowing starburst core sphere right on the die
      const coreGeo = new THREE.SphereGeometry(isSuccess ? 0.55 : 0.36, 18, 18);
      const coreMat = new THREE.MeshBasicMaterial({
        color: isSuccess ? 0xfff5b0 : 0xff6b81,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const core = new THREE.Mesh(coreGeo, coreMat);
      core.position.y = 0.24;
      group.add(core);

      // Outer golden shockwave ring
      const ringGeo = new THREE.RingGeometry(0.30, 0.52, 40);
      const ringMat = new THREE.MeshBasicMaterial({
        color: primaryColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.08;
      group.add(ring);

      // Secondary inner crisp white-gold ring
      const ring2Geo = new THREE.RingGeometry(0.18, 0.32, 32);
      const ring2Mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const ring2 = new THREE.Mesh(ring2Geo, ring2Mat);
      ring2.rotation.x = -Math.PI / 2;
      ring2.position.y = 0.14;
      group.add(ring2);

      // Dual-layer radiant upward light pillar on critical success
      let pillar = null;
      let pillarCore = null;
      if (isSuccess) {
        const pilGeo = new THREE.CylinderGeometry(0.55, 0.92, 6.2, 24, 1, true);
        const pilMat = new THREE.MeshBasicMaterial({
          color: 0xffd23f,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.62,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        pillar = new THREE.Mesh(pilGeo, pilMat);
        pillar.position.y = 3.1;
        group.add(pillar);

        const pcGeo = new THREE.CylinderGeometry(0.22, 0.42, 6.6, 16, 1, true);
        const pcMat = new THREE.MeshBasicMaterial({
          color: 0xffffff,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        pillarCore = new THREE.Mesh(pcGeo, pcMat);
        pillarCore.position.y = 3.3;
        group.add(pillarCore);
      }

      // 3D Sparkle / Star Diamond Burst
      const particles = [];
      const count = isSuccess ? 52 : 24;
      const pGeo = new THREE.OctahedronGeometry(isSuccess ? 0.105 : 0.075, 0);
      for (let i = 0; i < count; i++) {
        const pMat = new THREE.MeshBasicMaterial({
          color: i % 3 === 0 ? 0xffffff : (i % 2 === 0 ? primaryColor : secondaryColor),
          transparent: true,
          opacity: 1,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        const mesh = new THREE.Mesh(pGeo, pMat);
        const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
        const spd = (isSuccess ? 2.4 : 1.5) + Math.random() * 2.8;
        const vel = new THREE.Vector3(
          Math.cos(ang) * spd,
          (isSuccess ? 3.8 : 2.1) + Math.random() * 3.4,
          Math.sin(ang) * spd
        );
        mesh.position.set(0, 0.18, 0);
        group.add(mesh);
        particles.push({ mesh, vel });
      }

      scene.add(group);
      critEffects.push({
        group, flashLight, core, ring, ring2, pillar, pillarCore, particles,
        age: 0, life: isSuccess ? 2.6 : 1.45,
        lightPeak: isSuccess ? 16 : 9
      });
    }

    function clearTableDice(ownerId = clientId) {
      for (let i = tableDice.length - 1; i >= 0; i--) {
        if (ownerId === 'ALL' || tableDice[i].ownerId === ownerId) {
          scene.remove(tableDice[i].mesh);
          tableDice.splice(i, 1);
        }
      }
      if (ownerId === 'ALL') diceAnims.clear();
      else diceAnims.delete(ownerId);
    }

    function createDieMesh(sides, labelsOverride, styleId, darkDie = false, scale = 1) {
      const sid = DICE_STYLE_SPECS[styleId] ? styleId : 'ivory';
      const spec = DICE_STYLE_SPECS[sid];
      const tmpl = getDieTemplate(sides);
      const mats = tmpl.labels.map((lbl, fIdx) => {
        const text = labelsOverride && labelsOverride[fIdx] !== undefined ? labelsOverride[fIdx] : lbl;
        return createFaceMaterial(text, darkDie, sid);
      });
      const mesh = new THREE.Mesh(tmpl.geo, mats);
      mesh.castShadow = true;
      mesh.add(new THREE.LineSegments(
        new THREE.EdgesGeometry(tmpl.geo, 12),
        new THREE.LineBasicMaterial({ color: darkDie ? 0x666666 : spec.edge, transparent: true, opacity: 0.95 })
      ));
      if (scale !== 1) mesh.scale.setScalar(scale);
      return { mesh, tmpl, radius: tmpl.radius * scale };
    }

    function readTopFaceLabel(dieObj) {
      const upVec = new THREE.Vector3(0, 1, 0);
      const nVec = new THREE.Vector3();
      let bestIdx = 0;
      let bestDot = -Infinity;
      for (let i = 0; i < dieObj.faceFrames.length; i++) {
        nVec.copy(dieObj.faceFrames[i].normal).applyQuaternion(dieObj.mesh.quaternion);
        const dot = nVec.dot(upVec);
        if (dot > bestDot) {
          bestDot = dot;
          bestIdx = i;
        }
      }
      return { idx: bestIdx, label: dieObj.labels[bestIdx] };
    }

    function launchDiceOnTable(diceList, originX, originZ, originYaw, onDone, diceStyle = state.diceStyle, ownerId = clientId) {
      clearTableDice(ownerId);
      const styleId = DICE_STYLE_SPECS[diceStyle] ? diceStyle : 'ivory';
      const visualDice = [];
      diceList.forEach((d) => {
        if (d.sides === 100) {
          const tens = d.value === 100 ? 0 : Math.floor(d.value / 10) * 10;
          const units = d.value === 100 ? 0 : d.value % 10;
          visualDice.push({ sides: 10, label: tens === 0 ? '00' : String(tens), dark: Boolean(d.dropped), styleOverride: resolveD100StyleId(styleId, 'tens'), isTens: true, dropped: d.dropped });
          visualDice.push({ sides: 10, label: String(units), dark: Boolean(d.dropped), styleOverride: resolveD100StyleId(styleId, 'ones'), dropped: d.dropped });
        } else {
          visualDice.push({ sides: d.sides, label: String(d.value), dark: Boolean(d.dropped), dropped: d.dropped });
        }
      });

      const count = visualDice.length;
      const cols = count <= 4 ? count : Math.ceil(count / 2);
      const rows = Math.ceil(count / cols);
      const fwdX = -Math.sin(originYaw); const fwdZ = -Math.cos(originYaw);
      const rightX = Math.cos(originYaw); const rightZ = -Math.sin(originYaw);
      const spawned = [];

      visualDice.forEach((vd, idx) => {
        const tmpl = getDieTemplate(vd.sides);
        const faceLabels = tmpl.labels.map((lbl, fIdx) => {
          let text = lbl;
          if (vd.isTens) text = fIdx === 0 ? vd.label : String((fIdx * 10) % 100).padStart(2, '0');
          else if (vd.sides === 10) text = fIdx === 0 ? vd.label : String((fIdx + 1) % 10);
          else if (fIdx === 0) text = vd.label;
          else if (String(lbl) === vd.label) text = String(tmpl.labels[0]);
          return text;
        });

        const scale = vd.dropped ? 0.82 : 1;
        const { mesh, radius } = createDieMesh(vd.sides, faceLabels, vd.styleOverride || styleId, vd.dark, scale);

        const col = idx % cols; const row = Math.floor(idx / cols);
        const targetX = rightX * ((col - (cols - 1) / 2) * 0.65) - fwdX * ((row - (rows - 1) / 2) * 0.65) + (Math.random() - 0.5) * 0.1;
        const targetZ = rightZ * ((col - (cols - 1) / 2) * 0.65) - fwdZ * ((row - (rows - 1) / 2) * 0.65) + (Math.random() - 0.5) * 0.1;

        const clampR = Math.min(Math.hypot(originX, originZ), 2.5);
        const ang = Math.atan2(originZ, originX);
        const startX = Math.cos(ang) * clampR + (Math.random() - 0.5) * 0.3;
        const startZ = Math.sin(ang) * clampR + (Math.random() - 0.5) * 0.3;

        mesh.position.set(startX, TABLE_TOP_Y + 0.85, startZ);
        mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        scene.add(mesh);

        const dieObj = {
          ownerId,
          mesh,
          sides: vd.sides,
          labels: faceLabels,
          faceFrames: tmpl.faceFrames,
          radius,
          mode: 'table_roll',
          startX, startZ, targetX, targetZ,
          baseY: TABLE_TOP_Y + radius * 1.02,
          targetQuat: computeUpwardQuaternion(tmpl.faceFrames[0], originYaw),
          spinAxis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
          spinSpeed: 14 + Math.random() * 4,
          bouncePhase: Math.random() * 0.22,
          vel: new THREE.Vector3(),
          angVel: new THREE.Vector3(),
          settled: false,
          settleTimer: 0,
          onSettle: null
        };
        tableDice.push(dieObj);
        spawned.push(dieObj);
      });

      diceAnims.set(ownerId, {
        startTime: performance.now(),
        duration: 1050,
        count,
        dice: spawned,
        clack1: false, clack2: false, clack3: false,
        onDone
      });
    }

    function clearHeldDie() {
      if (heldDie) {
        scene.remove(heldDie.mesh);
        heldDie = null;
      }
      state.holdingDie = false;
      el.btnGrabDie.textContent = `拿D${state.handDieSides || 20}`;
      el.btnGrabDie.classList.remove('active');
    }

    function grabDieForHand(forcedSides = null) {
      if (isLocalDiceBanned()) {
        showToast(state.banAllDice ? '房主已开启全体禁骰' : '房主已禁止你投骰子');
        return;
      }
      let sides = forcedSides || state.handDieSides || 20;
      if (!forcedSides) {
        // Check if standing near a physics die on table/floor to pick it up
        let pickedIdx = -1;
        let bestDist = 2.2;
        for (let i = 0; i < tableDice.length; i++) {
          const d = tableDice[i];
          if (d.mode === 'table_roll') continue;
          const dist = Math.hypot(d.mesh.position.x - state.pos.x, d.mesh.position.z - state.pos.z);
          if (dist < bestDist) {
            if (d.ownerId === clientId || pickedIdx === -1) {
              bestDist = dist;
              pickedIdx = i;
            }
          }
        }
        if (pickedIdx >= 0 && tableDice[pickedIdx].ownerId === clientId) {
          sides = tableDice[pickedIdx].isD100Part ? 100 : tableDice[pickedIdx].sides;
          clearTableDice(clientId);
        } else if (pickedIdx >= 0) {
          sides = tableDice[pickedIdx].isD100Part ? 100 : tableDice[pickedIdx].sides;
        }
      }
      state.handDieSides = sides;

      clearHeldDie();
      if (sides === 100) {
        const grp = new THREE.Group();
        const tmpl10 = getDieTemplate(10);
        const tensLabels = tmpl10.labels.map((_, i) => String((i * 10) % 100).padStart(2, '0'));
        const onesLabels = tmpl10.labels.map((_, i) => String(i % 10));
        const dTens = createDieMesh(10, tensLabels, resolveD100StyleId(state.diceStyle, 'tens'), false, 0.94);
        const dOnes = createDieMesh(10, onesLabels, resolveD100StyleId(state.diceStyle, 'ones'), false, 0.94);
        dTens.mesh.position.set(-0.28, 0, 0);
        dOnes.mesh.position.set(0.28, 0, 0);
        grp.add(dTens.mesh, dOnes.mesh);
        scene.add(grp);
        heldDie = { mesh: grp, sides: 100, radius: tmpl10.radius * 0.92 };
      } else {
        const tmpl = getDieTemplate(sides);
        const { mesh, radius } = createDieMesh(sides, tmpl.labels, state.diceStyle, false, 1);
        scene.add(mesh);
        heldDie = { mesh, sides, labels: tmpl.labels, faceFrames: tmpl.faceFrames, radius };
      }
      state.holdingDie = true;
      el.btnGrabDie.textContent = '扔出';
      el.btnGrabDie.classList.add('active');
      showToast(`已拿起 D${sides}，对准方向点击「扔出」或按 F`);
    }

    function spawnPhysicsDie(params) {
      const {
        ownerId, sides, styleId, ox, oy, oz, vx, vy, vz, ax, ay, az,
        onSettle, clearPrev = true, labelsOverride = null, isD100Part = false
      } = params;
      if (clearPrev) clearTableDice(ownerId);
      const tmpl = getDieTemplate(sides);
      const faceLabels = labelsOverride || tmpl.labels;
      const { mesh, radius } = createDieMesh(sides, faceLabels, styleId, false, isD100Part ? 0.95 : 1);
      mesh.position.set(ox, oy, oz);
      mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      scene.add(mesh);

      const dieObj = {
        ownerId,
        mesh,
        sides,
        labels: faceLabels,
        faceFrames: tmpl.faceFrames,
        radius,
        mode: 'physics',
        isD100Part,
        vel: new THREE.Vector3(vx, vy, vz),
        angVel: new THREE.Vector3(ax, ay, az),
        settled: false,
        settleTimer: 0,
        lastClackTime: 0,
        onSettle: onSettle || null
      };
      tableDice.push(dieObj);
      return dieObj;
    }

    function throwHeldDie() {
      if (!heldDie) return;
      if (isLocalDiceBanned()) {
        clearHeldDie();
        showToast(state.banAllDice ? '房主已开启全体禁骰' : '房主已禁止你投骰子');
        return;
      }
      const sides = heldDie.sides;
      const startPos = heldDie.mesh.position.clone();
      clearHeldDie();

      const cosP = Math.cos(Math.max(-0.4, Math.min(0.65, state.pitch + 0.12)));
      const sinP = Math.sin(Math.max(-0.4, Math.min(0.65, state.pitch + 0.12)));
      const fwdX = -Math.sin(state.yaw) * cosP;
      const fwdY = sinP;
      const fwdZ = -Math.cos(state.yaw) * cosP;
      const rightX = Math.cos(state.yaw);
      const rightZ = -Math.sin(state.yaw);

      const speed = 7.6;
      const vx = fwdX * speed;
      const vy = fwdY * speed + 2.8;
      const vz = fwdZ * speed;
      const ax = (Math.random() - 0.5) * 20;
      const ay = (Math.random() - 0.5) * 20;
      const az = (Math.random() - 0.5) * 20;

      SFX.play('roll', sides === 100 ? 2 : 1);

      if (sides === 100) {
        const tmpl10 = getDieTemplate(10);
        const tensLabels = tmpl10.labels.map((_, i) => String((i * 10) % 100).padStart(2, '0'));
        const onesLabels = tmpl10.labels.map((_, i) => String(i % 10));
        let tensRes = null;
        let onesRes = null;
        const finishD100 = () => {
          if (tensRes === null || onesRes === null) return;
          const tVal = Number(tensRes) || 0;
          const oVal = Number(onesRes) || 0;
          const total = tVal === 0 && oVal === 0 ? 100 : tVal + oVal;
          let crit = null;
          if (total <= 5) crit = 'success';
          else if (total >= 96) crit = 'fail';
          const payload = {
            type: 'hand_result',
            senderId: clientId,
            playerName: state.playerName.trim() || '旅人',
            playerColor: state.playerColor,
            formula: '手抛1d100',
            dice: [{ sides: 100, value: total, sign: 1, dropped: false }],
            modifier: 0,
            total,
            crit,
            secret: false,
            diceStyle: state.diceStyle,
            ts: Date.now()
          };
          showHandThrowResult(payload, false);
          appendLog(payload, false);
          broadcastMessage(payload);
        };
        spawnPhysicsDie({
          ownerId: clientId, sides: 10, styleId: resolveD100StyleId(state.diceStyle, 'tens'),
          ox: startPos.x - rightX * 0.30, oy: startPos.y, oz: startPos.z - rightZ * 0.30,
          vx: vx - rightX * 0.50, vy, vz: vz - rightZ * 0.50, ax, ay, az,
          clearPrev: true, labelsOverride: tensLabels, isD100Part: true,
          onSettle: (val) => { tensRes = val; finishD100(); }
        });
        spawnPhysicsDie({
          ownerId: clientId, sides: 10, styleId: resolveD100StyleId(state.diceStyle, 'ones'),
          ox: startPos.x + rightX * 0.30, oy: startPos.y, oz: startPos.z + rightZ * 0.30,
          vx: vx + rightX * 0.50, vy: vy + 0.32, vz: vz + rightZ * 0.50,
          ax: -ax, ay: -ay, az: -az,
          clearPrev: false, labelsOverride: onesLabels, isD100Part: true,
          onSettle: (val) => { onesRes = val; finishD100(); }
        });
      } else {
        spawnPhysicsDie({
          ownerId: clientId,
          sides,
          styleId: state.diceStyle,
          ox: startPos.x, oy: startPos.y, oz: startPos.z,
          vx, vy, vz, ax, ay, az,
          onSettle: (val) => {
            const numVal = Number(val);
            let crit = null;
            if (sides === 20) { if (numVal === 20) crit = 'success'; else if (numVal === 1) crit = 'fail'; }
            const payload = {
              type: 'hand_result',
              senderId: clientId,
              playerName: state.playerName.trim() || '旅人',
              playerColor: state.playerColor,
              formula: `手抛1d${sides}`,
              dice: [{ sides, value: numVal, sign: 1, dropped: false }],
              modifier: 0,
              total: numVal,
              crit,
              secret: false,
              diceStyle: state.diceStyle,
              ts: Date.now()
            };
            showHandThrowResult(payload, false);
            appendLog(payload, false);
            broadcastMessage(payload);
          }
        });
      }

      broadcastMessage({
        type: 'hand_throw',
        senderId: clientId,
        sides,
        diceStyle: state.diceStyle,
        ox: Number(startPos.x.toFixed(2)),
        oy: Number(startPos.y.toFixed(2)),
        oz: Number(startPos.z.toFixed(2)),
        vx: Number(vx.toFixed(2)),
        vy: Number(vy.toFixed(2)),
        vz: Number(vz.toFixed(2)),
        ax: Number(ax.toFixed(2)),
        ay: Number(ay.toFixed(2)),
        az: Number(az.toFixed(2))
      });
    }

    function stepDicePhysics(dt, nowMs) {
      const substeps = 2;
      const sdt = dt / substeps;
      const tmpQ = new THREE.Quaternion();
      const tmpAxis = new THREE.Vector3();

      // Build player colliders (local + remote)
      const playerColliders = [
        { x: state.pos.x, y: state.pos.y, z: state.pos.z, vx: state.isMoving ? -Math.sin(state.yaw) * 4.2 : 0, vz: state.isMoving ? -Math.cos(state.yaw) * 4.2 : 0, moving: state.isMoving }
      ];
      for (const peer of state.peers.values()) {
        playerColliders.push({ x: peer.x, y: peer.y, z: peer.z, vx: 0, vz: 0, moving: Boolean(peer.moving) });
      }

      for (let step = 0; step < substeps; step++) {
        for (let i = 0; i < tableDice.length; i++) {
          const d = tableDice[i];
          if (d.mode === 'table_roll') continue;
          const p = d.mesh.position;

          if (!d.settled) {
            const inSea = state.currentMap === 'seaside' && p.z < -23.6 && p.y < -0.22;
            d.vel.y += (inSea ? -4.5 : -19.5) * sdt;
            if (inSea) {
              d.vel.multiplyScalar(Math.pow(0.28, sdt));
              d.angVel.multiplyScalar(Math.pow(0.28, sdt));
            }
            p.addScaledVector(d.vel, sdt);

            const angSpeed = d.angVel.length();
            if (angSpeed > 0.001) {
              tmpAxis.copy(d.angVel).divideScalar(angSpeed);
              tmpQ.setFromAxisAngle(tmpAxis, angSpeed * sdt);
              d.mesh.quaternion.premultiply(tmpQ).normalize();
            }

            // Table top & rim collision
            const rTable = Math.hypot(p.x, p.z);
            if (rTable <= TABLE_RADIUS && p.y - d.radius <= TABLE_TOP_Y && p.y >= TABLE_TOP_Y - 0.35 && d.vel.y <= 0.15) {
              p.y = TABLE_TOP_Y + d.radius;
              if (Math.abs(d.vel.y) > 0.65 && nowMs - (d.lastClackTime || 0) > 90) {
                d.lastClackTime = nowMs;
                SFX.play('bounce', 1);
              }
              d.vel.y = Math.abs(d.vel.y) > 0.4 ? -d.vel.y * 0.42 : 0;
              d.vel.x *= 0.86;
              d.vel.z *= 0.86;
              d.angVel.x = (d.vel.z / d.radius) * 0.45 + d.angVel.x * 0.6;
              d.angVel.z = (-d.vel.x / d.radius) * 0.45 + d.angVel.z * 0.6;
              d.angVel.y *= 0.82;
            } else if (p.y - d.radius < TABLE_TOP_Y - 0.06 && rTable < TABLE_RADIUS + d.radius && rTable > 0.001) {
              const nx = p.x / rTable;
              const nz = p.z / rTable;
              p.x = nx * (TABLE_RADIUS + d.radius);
              p.z = nz * (TABLE_RADIUS + d.radius);
              const vn = d.vel.x * nx + d.vel.z * nz;
              if (vn < 0) {
                d.vel.x -= 1.45 * vn * nx;
                d.vel.z -= 1.45 * vn * nz;
              }
            }

            // Ground / Sand / Floor collision
            const gY = getGroundHeight(p.x, p.z, p.y - d.radius);
            if (p.y - d.radius <= gY) {
              p.y = gY + d.radius;
              if (Math.abs(d.vel.y) > 0.65 && nowMs - (d.lastClackTime || 0) > 90) {
                d.lastClackTime = nowMs;
                SFX.play('bounce', 1);
              }
              d.vel.y = Math.abs(d.vel.y) > 0.45 ? -d.vel.y * 0.4 : 0;
              d.vel.x *= 0.85;
              d.vel.z *= 0.85;
              d.angVel.x = (d.vel.z / d.radius) * 0.45 + d.angVel.x * 0.6;
              d.angVel.z = (-d.vel.x / d.radius) * 0.45 + d.angVel.z * 0.6;
              d.angVel.y *= 0.82;
            }

            // House walls & doorway collision
            const wallLimit = HOUSE_HALF - d.radius;
            const insideZ = Math.abs(p.z) < HOUSE_HALF;
            const insideX = Math.abs(p.x) < HOUSE_HALF;
            if (insideX && insideZ) {
              if (p.x > wallLimit) { p.x = wallLimit; d.vel.x = -Math.abs(d.vel.x) * 0.5; }
              if (p.x < -wallLimit) { p.x = -wallLimit; d.vel.x = Math.abs(d.vel.x) * 0.5; }
              if (p.z > wallLimit) { p.z = wallLimit; d.vel.z = -Math.abs(d.vel.z) * 0.5; }
              if (p.z < -wallLimit && Math.abs(p.x) > DOOR_HALF_W - d.radius) {
                p.z = -wallLimit;
                d.vel.z = Math.abs(d.vel.z) * 0.5;
              }
            }
            p.x = Math.max(-42, Math.min(42, p.x));
            p.z = Math.max(state.currentMap === 'seaside' ? -76 : -40, Math.min(38, p.z));
          }

          // Player-to-Die Collision (walking into dice or throwing dice at players!)
          for (let k = 0; k < playerColliders.length; k++) {
            const pl = playerColliders[k];
            if (p.y + d.radius < pl.y || p.y - d.radius > pl.y + 1.75) continue;
            const dx = p.x - pl.x;
            const dz = p.z - pl.z;
            const dist = Math.hypot(dx, dz);
            const minD = 0.44 + d.radius;
            if (dist < minD && dist > 0.0001) {
              const nx = dx / dist;
              const nz = dz / dist;
              p.x = pl.x + nx * minD;
              p.z = pl.z + nz * minD;
              const kick = pl.moving ? 4.4 : 1.8;
              d.vel.x = nx * kick + pl.vx * 0.35;
              d.vel.z = nz * kick + pl.vz * 0.35;
              d.vel.y = Math.max(d.vel.y, pl.moving ? 1.8 : 0.7);
              d.angVel.set((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10);
              d.settled = false;
              d.settleTimer = 0;
            }
          }
        }

        // Dice-to-Dice Elastic Collisions
        for (let i = 0; i < tableDice.length; i++) {
          const a = tableDice[i];
          if (a.mode === 'table_roll') continue;
          for (let j = i + 1; j < tableDice.length; j++) {
            const b = tableDice[j];
            if (b.mode === 'table_roll') continue;
            const dx = b.mesh.position.x - a.mesh.position.x;
            const dy = b.mesh.position.y - a.mesh.position.y;
            const dz = b.mesh.position.z - a.mesh.position.z;
            const distSq = dx * dx + dy * dy + dz * dz;
            const minD = a.radius + b.radius;
            if (distSq < minD * minD && distSq > 1e-6) {
              const dist = Math.sqrt(distSq);
              const nx = dx / dist; const ny = dy / dist; const nz = dz / dist;
              const overlap = (minD - dist) * 0.5;
              a.mesh.position.x -= nx * overlap; a.mesh.position.y -= ny * overlap; a.mesh.position.z -= nz * overlap;
              b.mesh.position.x += nx * overlap; b.mesh.position.y += ny * overlap; b.mesh.position.z += nz * overlap;

              const rvx = b.vel.x - a.vel.x;
              const rvy = b.vel.y - a.vel.y;
              const rvz = b.vel.z - a.vel.z;
              const velAlongN = rvx * nx + rvy * ny + rvz * nz;
              if (velAlongN < 0) {
                const imp = -(1 + 0.55) * velAlongN * 0.5;
                a.vel.x -= imp * nx; a.vel.y -= imp * ny; a.vel.z -= imp * nz;
                b.vel.x += imp * nx; b.vel.y += imp * ny; b.vel.z += imp * nz;
                a.angVel.add(new THREE.Vector3((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4));
                b.angVel.add(new THREE.Vector3((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4));
                a.settled = false; a.settleTimer = 0;
                b.settled = false; b.settleTimer = 0;
                if (Math.abs(velAlongN) > 0.8 && nowMs - (a.lastClackTime || 0) > 100) {
                  a.lastClackTime = nowMs;
                  SFX.play('bounce', 1);
                }
              }
            }
          }
        }
      }

      // Check Settle & Auto-Read Top Face
      for (let i = 0; i < tableDice.length; i++) {
        const d = tableDice[i];
        if (d.mode === 'table_roll' || d.settled) continue;
        const speedSq = d.vel.lengthSq();
        const angSq = d.angVel.lengthSq();
        if (speedSq < 0.045 && angSq < 0.35) {
          d.vel.multiplyScalar(0.75);
          d.angVel.multiplyScalar(0.72);
          d.settleTimer += dt;
          if (d.settleTimer > 0.24) {
            d.vel.set(0, 0, 0);
            d.angVel.set(0, 0, 0);
            d.settled = true;
            const top = readTopFaceLabel(d);
            const targetQ = computeUpwardQuaternion(d.faceFrames[top.idx], state.yaw);
            d.mesh.quaternion.slerp(targetQ, 0.85);
            if (d.onSettle) {
              const cb = d.onSettle;
              d.onSettle = null;
              SFX.play('settle', 1);
              cb(top.label);
            }
          }
        } else {
          d.settleTimer = 0;
        }
      }
    }

    function resize() {
      renderer.setSize(window.innerWidth, window.innerHeight);
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
    }
    window.addEventListener('resize', resize);
    resize();

    // --- Collision & Ground Height ---
    function getGroundHeight(x, z, currentY) {
      if (Math.hypot(x, z) <= TABLE_RADIUS && currentY >= TABLE_TOP_Y - 0.22) {
        return TABLE_TOP_Y;
      }
      if (state.currentMap === 'seaside') {
        if ((Math.abs(x) <= 1.72 && z <= -18.2 && z >= -31.8) || (Math.abs(x) <= 2.75 && z < -31.8 && z >= -33.85)) {
          if (currentY >= -0.05) return 0.24;
        }
        if (Math.abs(x) <= 8.55 && z <= -HOUSE_HALF && z >= -18.3) {
          return 0.14;
        }
        if (z < -18.3) {
          return Math.max(-4.2, -0.04 - Math.max(0, -18.3 - z) * 0.165);
        }
      } else if (Math.abs(x) <= 8.55 && z <= -HOUSE_HALF && z >= -18.3) {
        return 0.08;
      }
      return 0;
    }

    function resolveHorizontalCollisions(nx, nz, prevX, prevZ, y) {
      nx = Math.max(-44, Math.min(44, nx));
      const minZ = state.currentMap === 'seaside' ? -78 : -42;
      nz = Math.max(minZ, Math.min(40, nz));

      if (y < TABLE_TOP_Y - 0.22) {
        const r = Math.hypot(nx, nz);
        if (r < 3.65 && r > 0.001) {
          nx = (nx / r) * 3.65;
          nz = (nz / r) * 3.65;
        }
      }

      if (y < POOL.topY - 0.15) {
        const px = POOL.x, pz = POOL.z, bx = POOL.halfW + 0.48, bz = POOL.halfL + 0.48;
        if (Math.abs(nx - px) < bx && Math.abs(nz - pz) < bz) {
          const ox = bx - Math.abs(nx - px);
          const oz = bz - Math.abs(nz - pz);
          if (ox < oz) nx = px + (nx >= px ? bx : -bx);
          else nz = pz + (nz >= pz ? bz : -bz);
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

    // --- Chair Sitting & Input Handling ---
    const keys = new Set();
    const joyVec = { x: 0, y: 0 };

    function findNearestSeat() {
      let best = null;
      let bestDist = 2.65;
      for (const s of sittableSpots) {
        const d = Math.hypot(state.pos.x - s.x, state.pos.z - s.z);
        if (d < bestDist) {
          bestDist = d;
          best = s;
        }
      }
      return best;
    }

    function standUp() {
      if (!state.sitting) return;
      state.sitting = false;
      if (state.seatBeforePos) {
        state.pos.x = state.seatBeforePos.x;
        state.pos.y = state.seatBeforePos.y;
        state.pos.z = state.seatBeforePos.z;
      } else {
        const r = Math.hypot(state.pos.x, state.pos.z);
        if (r < 3.85 && r > 0.01) {
          state.pos.x = (state.pos.x / r) * 3.95;
          state.pos.z = (state.pos.z / r) * 3.95;
        }
        state.pos.y = 0;
      }
      state.seatBeforePos = null;
      state.vy = 0;
      state.onGround = true;
      el.btnSit.textContent = '坐下';
      el.btnSit.classList.remove('active');
      broadcastState('move');
    }

    function sitAtNearest() {
      if (state.sitting) {
        standUp();
        return;
      }
      const seat = findNearestSeat();
      if (!seat) {
        showToast('走近餐椅或沙发后即可坐下');
        return;
      }
      state.seatBeforePos = { x: state.pos.x, y: state.pos.y, z: state.pos.z };
      state.sitting = true;
      state.crouching = false;
      el.btnCrouch.classList.remove('active');
      state.vy = 0;
      state.onGround = true;
      state.pos.x = seat.x;
      state.pos.y = seat.y;
      state.pos.z = seat.z;
      state.yaw = seat.faceYaw;
      el.btnSit.textContent = '起身';
      el.btnSit.classList.add('active');
      el.btnSit.classList.remove('hidden');
      showToast(`已坐在${seat.label || '椅子'}上`);
      broadcastState('move');
    }

    function triggerJump() {
      if (state.sitting) standUp();
      if (state.inWater) {
        state.vy = 4.2;
        state.crouching = false;
        el.btnCrouch.classList.remove('active');
        return;
      }
      if (state.onGround) {
        state.vy = 7.4;
        state.onGround = false;
        SFX.play('jump');
      }
    }
    function setCrouch(next) {
      if (state.sitting && next) return;
      state.crouching = Boolean(next);
      el.btnCrouch.classList.toggle('active', state.crouching);
    }

    window.addEventListener('keydown', (e) => {
      if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
      const k = e.key.toLowerCase();
      keys.add(k);
      if (k === 'v') toggleViewMode();
      if (k === 'e') sitAtNearest();
      if (k === 'f') {
        if (heldFishObj) throwHeldFish();
        else if (heldDie) throwHeldDie();
        else grabDieForHand();
      }
      if (k === 'l') applyLightsState(!state.lightsOn, true);
      if (k === 'b' && el.bagDrawer) {
        const hidden = el.bagDrawer.classList.toggle('hidden');
        if (!hidden) renderFishBagUI();
      }
      if (k === 'h') toggleUiHidden();
      if (k === ' ') { e.preventDefault(); triggerJump(); }
      if (k === 'c') setCrouch(!state.crouching);
      if (e.key === 'Shift') setCrouch(true);
    });
    window.addEventListener('keyup', (e) => {
      keys.delete(e.key.toLowerCase());
      if (e.key === 'Shift') setCrouch(false);
    });

    el.btnJump.addEventListener('pointerdown', (e) => { e.stopPropagation(); triggerJump(); });
    el.btnCrouch.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.btnCrouch.addEventListener('click', () => setCrouch(!state.crouching));
    el.btnSit.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.btnSit.addEventListener('click', (e) => { e.stopPropagation(); sitAtNearest(); });
    el.btnGrabDie.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.btnGrabDie.addEventListener('click', (e) => {
      e.stopPropagation();
      if (heldDie) throwHeldDie();
      else grabDieForHand();
    });

    let camPointerId = null;
    let lastCamPtr = { x: 0, y: 0 };
    let poolDownPtr = { x: 0, y: 0, moved: false };
    let poolLastPolar = null;
    const activePoolPointers = new Map();
    let lastPinchDist = 0;

    function getCueBallScreenPos() {
      const rect = el.canvas.getBoundingClientRect();
      const cue = poolBalls[0];
      const v = new THREE.Vector3(POOL.x + cue.x, POOL.topY + POOL.ballR, POOL.z + cue.z).project(camera);
      return {
        x: rect.left + (v.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-v.y * 0.5 + 0.5) * rect.height
      };
    }

    function tryTopDownTapAim(clientX, clientY) {
      if (poolCamMode !== 'top' || poolBallsMoving || poolMatch.bihActive || poolMatch.winner) return false;
      const rect = el.canvas.getBoundingClientRect();
      let bestBall = null;
      let bestPx = 34;
      for (let i = 1; i < poolBalls.length; i++) {
        const b = poolBalls[i];
        if (b.potted) continue;
        const p = new THREE.Vector3(POOL.x + b.x, POOL.topY + POOL.ballR, POOL.z + b.z).project(camera);
        const sx = rect.left + (p.x * 0.5 + 0.5) * rect.width;
        const sy = rect.top + (-p.y * 0.5 + 0.5) * rect.height;
        const d = Math.hypot(clientX - sx, clientY - sy);
        if (d < bestPx) {
          bestPx = d;
          bestBall = b;
        }
      }
      if (!bestBall) return false;
      const cue = poolBalls[0];
      poolAimAngle = Math.atan2(-(bestBall.x - cue.x), -(bestBall.z - cue.z));
      poolLockRing.position.set(bestBall.x, POOL.topY + 0.007, bestBall.z);
      poolLockRing.visible = true;
      poolLockTimer = 1.6;
      showToast(`🎯 已锁定瞄准 ${bestBall.num} 号球`);
      return true;
    }

    el.canvas.addEventListener('pointerdown', (e) => {
      if (state.layoutEditMode) return;
      if (state.viewMode === 'pool') {
        activePoolPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (activePoolPointers.size === 2) {
          const pts = Array.from(activePoolPointers.values());
          lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          camPointerId = null;
          poolLastPolar = null;
          return;
        }
        if (poolMatch.bihActive && activePoolPointers.size === 1) {
          camPointerId = e.pointerId;
          dragCueBallByScreen(e.clientX, e.clientY);
          return;
        }
        poolDownPtr = { x: e.clientX, y: e.clientY, moved: false };
        if (poolCamMode === 'top') {
          const cs = getCueBallScreenPos();
          poolLastPolar = Math.atan2(e.clientY - cs.y, e.clientX - cs.x);
        } else {
          poolLastPolar = null;
        }
      }
      if (camPointerId !== null) return;
      camPointerId = e.pointerId;
      lastCamPtr = { x: e.clientX, y: e.clientY };
    });

    window.addEventListener('pointermove', (e) => {
      if (state.viewMode === 'pool' && activePoolPointers.has(e.pointerId)) {
        activePoolPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (activePoolPointers.size === 2) {
          const pts = Array.from(activePoolPointers.values());
          const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          if (lastPinchDist > 10 && d > 10) {
            const ratio = lastPinchDist / d;
            if (Math.abs(ratio - 1) > 0.004) adjustPoolZoom(ratio, false);
          }
          lastPinchDist = d;
          return;
        }
      }
      if (e.pointerId !== camPointerId) return;
      if (state.viewMode === 'pool' && poolMatch.bihActive) {
        dragCueBallByScreen(e.clientX, e.clientY);
        return;
      }
      if (state.viewMode === 'pool' && Math.hypot(e.clientX - poolDownPtr.x, e.clientY - poolDownPtr.y) > 8) {
        poolDownPtr.moved = true;
      }
      const dx = Math.max(-70, Math.min(70, e.clientX - lastCamPtr.x));
      const dy = Math.max(-70, Math.min(70, e.clientY - lastCamPtr.y));
      lastCamPtr = { x: e.clientX, y: e.clientY };
      if (state.viewMode === 'pool') {
        if (poolCamMode === 'top') {
          const cs = getCueBallScreenPos();
          const distFromCue = Math.hypot(e.clientX - cs.x, e.clientY - cs.y);
          if (distFromCue > 22 && poolLastPolar !== null) {
            const curPolar = Math.atan2(e.clientY - cs.y, e.clientX - cs.x);
            let dAng = curPolar - poolLastPolar;
            while (dAng > Math.PI) dAng -= Math.PI * 2;
            while (dAng < -Math.PI) dAng += Math.PI * 2;
            const stepPx = Math.hypot(dx, dy);
            const precisionScale = stepPx < 2.5 ? 0.55 : 0.95;
            poolAimAngle -= dAng * precisionScale;
            poolLastPolar = curPolar;
          } else {
            poolAimAngle -= dx * 0.0055;
            poolLastPolar = Math.atan2(e.clientY - cs.y, e.clientX - cs.x);
          }
        } else {
          poolAimAngle -= dx * 0.0052;
          poolCuePitch = Math.max(0.16, Math.min(0.78, poolCuePitch + dy * 0.0035));
        }
      } else {
        state.yaw -= dx * 0.0055;
        state.pitch = Math.max(-1.1, Math.min(0.65, state.pitch - dy * 0.0045));
      }
    });

    const endCamDrag = (e) => {
      if (state.viewMode === 'pool' && e.pointerId === camPointerId && !poolDownPtr.moved) {
        tryTopDownTapAim(e.clientX, e.clientY);
      }
      activePoolPointers.delete(e.pointerId);
      if (activePoolPointers.size < 2) lastPinchDist = 0;
      if (e.pointerId === camPointerId) {
        camPointerId = null;
        poolLastPolar = null;
      }
    };
    window.addEventListener('pointerup', endCamDrag);
    window.addEventListener('pointercancel', endCamDrag);

    el.canvas.addEventListener('wheel', (e) => {
      if (state.viewMode === 'pool') {
        const factor = e.deltaY > 0 ? 1.08 : 0.92;
        adjustPoolZoom(factor, false);
      } else if (state.viewMode === 'third') {
        state.camDist = Math.max(2.8, Math.min(10.5, state.camDist + e.deltaY * 0.003));
      }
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

      if (state.currentMap === 'seaside') {
        // Animate Ocean Waves & Foam
        const posAttr = oceanGeo.attributes.position;
        for (let i = 0; i < posAttr.count; i++) {
          const vx = posAttr.getX(i);
          const vz = posAttr.getZ(i);
          const beatAmp = 1 + audioBeat * 1.4;
          const wave = (Math.sin(vx * 0.16 + sec * 1.4) * 0.14 + Math.cos(vz * 0.22 + sec * 1.1) * 0.12) * beatAmp;
          posAttr.setY(i, oceanBaseY[i] + wave);
        }
        posAttr.needsUpdate = true;
        oceanGeo.computeVertexNormals();
        foamStrip.position.z = -24.7 + Math.sin(sec * 1.2) * (0.45 + audioBeat * 0.38);
        foamMat.opacity = Math.min(0.92, 0.48 + Math.sin(sec * 1.2) * 0.22 + audioBeat * 0.18);

        // Swaying Palms & Sailboats
        palms.forEach((p) => { p.crown.rotation.z = Math.sin(sec * 1.3 + p.phase) * 0.045; });
        sailboats.forEach((sb) => {
          sb.mesh.position.x += sb.speed * dt;
          sb.mesh.position.y = -0.22 + Math.sin(sec * 1.5 + sb.baseZ) * 0.06;
          if (sb.mesh.position.x > 65) sb.mesh.position.x = -65;
          if (sb.mesh.position.x < -65) sb.mesh.position.x = 65;
        });
      }
      if (state.currentMap !== 'mono') {
        const beat = audioBeat;
        const mid = audioMid;
        sunDisc.scale.setScalar(1 + Math.sin(sec * 1.6) * 0.03 + beat * 0.34 + mid * 0.08);
        sunDisc.material.color.setRGB(1.0, Math.max(0.80, 0.97 - beat * 0.14), Math.max(0.45, 0.84 - beat * 0.34));
        sunHalo.scale.setScalar(1 + Math.sin(sec * 1.4) * 0.06 + beat * 0.65 + mid * 0.18);
        sunHalo.material.opacity = Math.min(0.88, 0.34 + beat * 0.48);
        sunOuterHalo.scale.setScalar(1 + Math.cos(sec * 1.1) * 0.08 + beat * 0.95 + mid * 0.28);
        sunOuterHalo.material.opacity = Math.min(0.62, 0.14 + beat * 0.40);
        sunCorona.scale.setScalar(1 + beat * 1.35 + mid * 0.25);
        sunCorona.material.opacity = Math.min(0.82, 0.10 + beat * 0.58);
        sunCorona.lookAt(camera.position);
        const baseSunInt = state.currentMap === 'forest' ? 1.55 : 1.75;
        sunLight.intensity = baseSunInt + beat * 0.75;
        clouds.forEach((c) => {
          c.position.x += dt * 0.35;
          if (c.position.x > 65) c.position.x = -65;
        });
      }
      if (state.music.playing && (state.screen.mode === 'empty' || state.screen.mode === 'lyrics' || state.screen.mode === 'playlist')) {
        drawBigScreenMusicOverlay(sec);
      }

      // Horizontal Movement
      let moveFwd = -joyVec.y; let moveRight = joyVec.x;
      if (keys.has('w') || keys.has('arrowup')) moveFwd += 1;
      if (keys.has('s') || keys.has('arrowdown')) moveFwd -= 1;
      if (keys.has('d') || keys.has('arrowright')) moveRight += 1;
      if (keys.has('a') || keys.has('arrowleft')) moveRight -= 1;

      const mag = Math.hypot(moveFwd, moveRight);
      if (mag > 0.05) {
        if (state.sitting) standUp();
        const speed = state.inWater ? 3.5 : (state.crouching ? 2.4 : 4.6);
        const nf = moveFwd / Math.max(1, mag);
        const nr = moveRight / Math.max(1, mag);
        const sinY = Math.sin(state.yaw); const cosY = Math.cos(state.yaw);
        const vx = (-sinY * nf + cosY * nr) * speed * dt;
        const vz = (-cosY * nf - sinY * nr) * speed * dt;

        const next = resolveHorizontalCollisions(state.pos.x + vx, state.pos.z + vz, state.pos.x, state.pos.z, state.pos.y);
        state.pos.x = next.x;
        state.pos.z = next.z;
        state.walkPhase += dt * (state.inWater ? 8.5 : (state.crouching ? 7.5 : 11));
        state.isMoving = true;

        stepTimer += dt;
        if (!state.inWater && state.onGround && stepTimer > (state.crouching ? 0.52 : 0.36)) {
          stepTimer = 0;
          SFX.play('step');
        }
      } else {
        state.isMoving = false;
      }

      // Vertical Physics: Ocean Buoyancy / Diving vs Land Gravity
      const groundY = getGroundHeight(state.pos.x, state.pos.z, state.pos.y);
      const inWater = state.currentMap === 'seaside' && !state.sitting && state.pos.z < -23.6 && state.pos.y < -0.18;
      state.inWater = inWater;

      if (!state.sitting) {
        if (inWater) {
          const surfaceFloatY = Math.max(groundY, -1.46);
          if (state.crouching) {
            state.vy = Math.max(-2.6, state.vy - 9.5 * dt);
          } else if (keys.has(' ')) {
            state.vy = Math.min(3.8, state.vy + 14.0 * dt);
          } else {
            state.vy += ((surfaceFloatY - state.pos.y) * 4.2 - state.vy * 4.5) * dt;
          }
          state.pos.y += state.vy * dt;
          if (state.pos.y <= groundY) {
            state.pos.y = groundY;
            state.vy = Math.max(0, state.vy);
          }
          if (state.pos.y > -0.22) state.pos.y = -0.22;
          state.onGround = true;
        } else {
          state.vy += -20.0 * dt;
          state.pos.y += state.vy * dt;
          if (state.pos.y <= groundY) {
            state.pos.y = groundY;
            state.vy = 0;
            state.onGround = true;
          } else {
            state.onGround = false;
          }
        }
      }

      // Oxygen Meter & Underwater State
      const eyeOffset = state.sitting ? 1.22 : (state.crouching ? 1.12 : 1.56);
      const underwater = inWater && (state.pos.y + eyeOffset < -0.3);
      state.underwater = underwater;
      if (underwater) {
        state.oxygen = Math.max(0, state.oxygen - 10 * dt);
        if (state.oxygen <= 0) {
          state.crouching = false;
          el.btnCrouch.classList.remove('active');
          state.vy = Math.max(state.vy, 2.8);
          if (!state.lowO2Warned) {
            state.lowO2Warned = true;
            showToast('氧气耗尽！正在浮出水面换气');
          }
        }
      } else {
        state.oxygen = Math.min(100, state.oxygen + 32 * dt);
        if (state.oxygen > 20) state.lowO2Warned = false;
      }

      const showO2 = inWater || state.oxygen < 99.5;
      el.oxygenPill.classList.toggle('hidden', !showO2);
      if (showO2) {
        const pct = Math.round(state.oxygen);
        el.oxygenFill.style.width = `${pct}%`;
        el.oxygenText.textContent = `${pct}%`;
        el.oxygenPill.classList.toggle('low', pct <= 28);
      }

      // Proximity check for Sit button
      if (state.sitting) {
        el.btnSit.classList.remove('hidden');
        el.btnSit.classList.add('active');
        if (el.btnSit.textContent !== '起身') el.btnSit.textContent = '起身';
      } else {
        const nearSeat = findNearestSeat();
        el.btnSit.classList.toggle('hidden', !nearSeat);
        el.btnSit.classList.remove('active');
        if (el.btnSit.textContent !== '坐下') el.btnSit.textContent = '坐下';
      }

      localAvatar.root.position.set(state.pos.x, state.pos.y, state.pos.z);
      localAvatar.root.rotation.y = state.yaw;
      localAvatar.root.visible = state.viewMode === 'third';
      localAvatar.updatePose(state.walkPhase, state.isMoving, state.crouching, !state.inWater && !state.onGround, state.sitting);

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
        peer.avatar.updatePose(peer.walkPhase || 0, peer.moving, Boolean(peer.crouching), !peer.sitting && peer.y > 0.2, Boolean(peer.sitting));
      }

      const sinY = Math.sin(state.yaw); const cosY = Math.cos(state.yaw);
      if (el.btnPool) {
        const nearPool = Math.hypot(state.pos.x - POOL.x, state.pos.z - POOL.z) < 3.65;
        el.btnPool.classList.toggle('hidden', !nearPool || state.viewMode === 'pool');
      }
      if (state.viewMode === 'pool') {
        const cue = poolBalls[0];
        if (poolCamMode === 'top' || poolMatch.bihActive) {
          const isLandscape = camera.aspect >= 1.05;
          camera.up.set(isLandscape ? -1 : 0, 0, isLandscape ? 0 : -1);
          const baseH = isLandscape ? 4.35 : 5.55;
          const topTarget = new THREE.Vector3(POOL.x, POOL.topY + baseH * poolTopZoom, POOL.z);
          camera.position.lerp(topTarget, Math.min(1, dt * 9));
          camera.lookAt(POOL.x, POOL.topY, POOL.z);
        } else {
          camera.up.set(0, 1, 0);
          const cueWX = POOL.x + cue.x;
          const cueWY = POOL.topY + POOL.ballR;
          const cueWZ = POOL.z + cue.z;
          const dist = 2.15 * poolCueZoom;
          const horiz = Math.cos(poolCuePitch) * dist;
          const vert = Math.sin(poolCuePitch) * dist;
          const camTarget = new THREE.Vector3(
            cueWX + Math.sin(poolAimAngle) * horiz,
            cueWY + Math.max(0.28, vert),
            cueWZ + Math.cos(poolAimAngle) * horiz
          );
          camera.position.lerp(camTarget, Math.min(1, dt * 10));
          camera.lookAt(cueWX, cueWY, cueWZ);
        }
      } else if (state.viewMode === 'screen') {
        camera.up.set(0, 1, 0);
        // Dedicated Cinema Big Screen Camera (centered in living room looking directly at South Wall screen)
        const targetPos = new THREE.Vector3(0, 3.05, 1.35);
        camera.position.lerp(targetPos, Math.min(1, dt * 6));
        camera.lookAt(0, 3.25, 10.75);
      } else if (state.viewMode === 'first') {
        camera.up.set(0, 1, 0);
        const ey = state.pos.y + eyeOffset;
        camera.position.set(state.pos.x, ey, state.pos.z);
        camera.lookAt(
          state.pos.x - sinY * Math.cos(state.pitch) * 6,
          ey + Math.sin(state.pitch) * 6,
          state.pos.z - cosY * Math.cos(state.pitch) * 6
        );
      } else {
        camera.up.set(0, 1, 0);
        const horiz = Math.cos(state.pitch) * state.camDist;
        const vert = -Math.sin(state.pitch) * state.camDist;
        const cx = state.pos.x + sinY * horiz;
        const cz = state.pos.z + cosY * horiz;
        const cy = Math.max(state.pos.y + 0.55, state.pos.y + 1.45 + vert);
        camera.position.set(cx, cy, cz);
        camera.lookAt(state.pos.x, state.pos.y + (state.sitting ? 0.96 : (state.crouching ? 1.0 : 1.32)), state.pos.z);
      }

      // Update Critical Success / Fail Flash Lights, Starburst, Twin Rings, Pillars & Sparkles
      for (let i = critEffects.length - 1; i >= 0; i--) {
        const fx = critEffects[i];
        fx.age += dt;
        const p = fx.age / fx.life;
        if (p >= 1) {
          scene.remove(fx.group);
          critEffects.splice(i, 1);
          continue;
        }
        if (fx.flashLight) {
          const pulse = Math.max(0, Math.pow(1 - p, 1.8));
          fx.flashLight.intensity = fx.lightPeak * pulse * (1 + Math.sin(fx.age * 28) * 0.25);
        }
        if (fx.core) {
          fx.core.scale.setScalar(1 + p * 4.2);
          fx.core.material.opacity = Math.max(0, Math.pow(1 - p * 1.5, 2));
        }
        fx.ring.scale.setScalar(1 + p * 5.2);
        fx.ring.material.opacity = Math.max(0, (1 - p));
        if (fx.ring2) {
          fx.ring2.scale.setScalar(1 + p * 3.4);
          fx.ring2.material.opacity = Math.max(0, 1 - p * 1.25);
        }
        if (fx.pillar) {
          fx.pillar.scale.set(1 + p * 0.55, 1 + p * 1.35, 1 + p * 0.55);
          fx.pillar.material.opacity = Math.max(0, (1 - p) * 0.62);
        }
        if (fx.pillarCore) {
          fx.pillarCore.scale.set(1 + p * 0.25, 1 + p * 1.35, 1 + p * 0.25);
          fx.pillarCore.material.opacity = Math.max(0, (1 - p * 1.15) * 0.72);
        }
        fx.particles.forEach((pt) => {
          pt.mesh.position.addScaledVector(pt.vel, dt);
          pt.vel.y -= 5.4 * dt;
          pt.mesh.rotation.x += dt * 5;
          pt.mesh.rotation.y += dt * 6;
          pt.mesh.scale.setScalar(Math.max(0.15, (1 - p * 0.75) * (0.85 + Math.sin(fx.age * 24) * 0.22)));
          pt.mesh.material.opacity = Math.max(0, 1 - p * 1.05);
        });
      }

      const camUnderwater = state.currentMap === 'seaside' && (underwater || camera.position.y < -0.35);
      el.underwaterTint.classList.toggle('hidden', !camUnderwater);

      if (heldDie) {
        const fwdX = -sinY;
        const fwdZ = -cosY;
        const rightX = cosY;
        const rightZ = -sinY;
        if (state.viewMode === 'first') {
          const ey = state.pos.y + eyeOffset;
          heldDie.mesh.position.set(
            state.pos.x + fwdX * 0.72 + rightX * 0.34,
            ey - 0.16 + Math.sin(sec * 3.2) * 0.025,
            state.pos.z + fwdZ * 0.72 + rightZ * 0.34
          );
        } else {
          heldDie.mesh.position.set(
            state.pos.x + fwdX * 0.38 + rightX * 0.42,
            state.pos.y + (state.crouching ? 0.78 : 1.02) + Math.sin(sec * 3.2) * 0.025,
            state.pos.z + fwdZ * 0.38 + rightZ * 0.42
          );
        }
        heldDie.mesh.rotation.y += dt * 1.4;
        heldDie.mesh.rotation.x += dt * 0.9;
      }

      for (const [ownerId, anim] of diceAnims.entries()) {
        const t = Math.min((now - anim.startTime) / anim.duration, 1);
        const easeOut = 1 - Math.pow(1 - t, 3);
        if (t > 0.25 && !anim.clack1) { anim.clack1 = true; SFX.play('bounce', anim.count); }
        if (t > 0.56 && !anim.clack2) { anim.clack2 = true; SFX.play('bounce', anim.count); }
        if (t > 0.82 && !anim.clack3) { anim.clack3 = true; SFX.play('settle', anim.count); }

        anim.dice.forEach((d) => {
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
          if (t >= 1) {
            d.mesh.position.set(d.targetX, d.baseY, d.targetZ);
            d.mesh.quaternion.copy(d.targetQuat);
            d.mode = 'physics';
            d.settled = true;
            d.vel.set(0, 0, 0);
            d.angVel.set(0, 0, 0);
          }
        });
        if (t >= 1) {
          diceAnims.delete(ownerId);
          if (anim.onDone) anim.onDone();
        }
      }

      stepDicePhysics(dt, now);
      stepPoolPhysics(dt);
      if (state.dayNightCycle && state.currentMap !== 'mono') {
        state.dayTime = (state.dayTime + dt / 600) % 1;
      }
      updateDayNightVisuals(sec);
      stepFishingAndTrash(dt, sec);
      if (typeof stepSkyCloudLyrics === 'function') stepSkyCloudLyrics(dt, sec);

      renderer.render(scene, camera);
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);

    let audioBeat = 0;
    let audioMid = 0;
    let audioBins = new Array(16).fill(0);
    let bsCurLine = '';
    let bsNextLine = '';
    let lastBigScreenMusicDrawMs = 0;

    function setAudioBeat(bass, mid, bins) {
      audioBeat = bass;
      audioMid = mid;
      if (Array.isArray(bins) && bins.length === 16) audioBins = bins;
    }

    // --- 3D Coastal Floating Lyrics (Holographic Horizon Display) ---
    const lyricCanvas = document.createElement('canvas');
    lyricCanvas.width = 1024;
    lyricCanvas.height = 256;
    const lctx = lyricCanvas.getContext('2d');
    const lyricTex = new THREE.CanvasTexture(lyricCanvas);
    const lyricMat = new THREE.MeshBasicMaterial({ map: lyricTex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const lyricMesh = new THREE.Mesh(new THREE.PlaneGeometry(14.5, 3.6), lyricMat);
    lyricMesh.position.set(0, 6.2, -23.5);
    lyricMesh.visible = false;
    scene.add(lyricMesh);

    // --- Curated Music Player & Big Screen Themes (Free User Selection) ---
    const MUSIC_THEMES = {
      ocean:  { bg1: '#0b2545', bg2: '#134074', accent: '#2dd4bf', accentInk: '#042f2e', text: '#f8fafc', sub: 'rgba(226,232,240,0.80)', panel: 'rgba(255,255,255,0.09)', border: 'rgba(94,234,212,0.42)', glow: 'rgba(45,212,191,0.55)', isLight: false },
      sunset: { bg1: '#3b1530', bg2: '#7a2e42', accent: '#fbbf24', accentInk: '#3b1506', text: '#fff7ed', sub: 'rgba(255,237,213,0.80)', panel: 'rgba(255,255,255,0.09)', border: 'rgba(251,191,36,0.45)', glow: 'rgba(251,113,133,0.58)', isLight: false },
      forest: { bg1: '#0d2920', bg2: '#1d523f', accent: '#6ee7b7', accentInk: '#052e16', text: '#f0fdf4', sub: 'rgba(209,250,229,0.80)', panel: 'rgba(255,255,255,0.09)', border: 'rgba(110,231,183,0.42)', glow: 'rgba(52,211,153,0.55)', isLight: false },
      sakura: { bg1: '#351c36', bg2: '#5f3159', accent: '#f9a8d4', accentInk: '#4a044e', text: '#fdf2f8', sub: 'rgba(252,231,243,0.80)', panel: 'rgba(255,255,255,0.09)', border: 'rgba(249,168,212,0.44)', glow: 'rgba(244,114,182,0.56)', isLight: false },
      aurora: { bg1: '#141e42', bg2: '#25356e', accent: '#a78bfa', accentInk: '#1e1b4b', text: '#f8fafc', sub: 'rgba(224,231,255,0.80)', panel: 'rgba(255,255,255,0.09)', border: 'rgba(167,139,250,0.46)', glow: 'rgba(139,92,246,0.56)', isLight: false },
      ivory:  { bg1: '#f4f7fa', bg2: '#dde6f0', accent: '#0284c7', accentInk: '#ffffff', text: '#0f172a', sub: 'rgba(30,41,59,0.72)',    panel: 'rgba(15,23,42,0.06)',    border: 'rgba(2,132,199,0.34)',   glow: 'rgba(14,165,233,0.32)',  isLight: true }
    };
    const BAR_THEMES = {
      aqua:    ['#38bdf8', '#2dd4bf'],
      coral:   ['#fb7185', '#fbbf24'],
      emerald: ['#34d399', '#a3e635'],
      rose:    ['#f472b6', '#c084fc'],
      neon:    ['#22d3ee', '#a78bfa'],
      pearl:   ['#ffffff', '#94a3b8'],
      slate:   ['#0284c7', '#334155']
    };

    // --- True 3D Volumetric Extruded Sky Lyrics (Word-by-Word In-Place Sentence Formation at Far Sea Horizon z=-124!) ---
    const skySentenceChars = [];
    let skyLineKey = '';
    let skyLineSchedule = [];
    let skyLastSpawnIdx = -1;
    let skyLastCurTime = 0;
    const sky3DTexCache = new Map();
    const skyQuadGeo = new THREE.PlaneGeometry(1, 1);

    function get3DSkyCharTextures(ch, mapMode) {
      const key = `${ch}_${mapMode}_3d_v18`;
      if (sky3DTexCache.has(key)) return sky3DTexCache.get(key);

      const isMono = mapMode === 'mono';
      const isForest = mapMode === 'forest';
      const fontSpec = '900 320px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';

      // Front Glossy Beveled Face Texture
      const fc = document.createElement('canvas');
      fc.width = 512; fc.height = 512;
      const fctx = fc.getContext('2d');
      fctx.clearRect(0, 0, 512, 512);
      fctx.textAlign = 'center';
      fctx.textBaseline = 'middle';
      fctx.font = fontSpec;
      const faceGrad = fctx.createLinearGradient(0, 100, 0, 420);
      if (isMono) {
        faceGrad.addColorStop(0, '#ffffff');
        faceGrad.addColorStop(0.55, '#e8ecf2');
        faceGrad.addColorStop(1, '#bcc6d4');
      } else if (isForest) {
        faceGrad.addColorStop(0, '#fffdf2');
        faceGrad.addColorStop(0.55, '#ffeab0');
        faceGrad.addColorStop(1, '#f5c45e');
      } else {
        faceGrad.addColorStop(0, '#ffffff');
        faceGrad.addColorStop(0.58, '#edf8ff');
        faceGrad.addColorStop(1, '#b8e2fa');
      }
      fctx.lineWidth = 14;
      fctx.strokeStyle = isMono ? 'rgba(30,34,42,0.7)' : (isForest ? 'rgba(110,65,12,0.55)' : 'rgba(14,88,136,0.52)');
      fctx.strokeText(ch, 256, 266);
      fctx.fillStyle = faceGrad;
      fctx.fillText(ch, 256, 266);

      // Solid Sculpted Extrusion Side Texture (Alpha silhouette tinted per depth layer!)
      const sc = document.createElement('canvas');
      sc.width = 512; sc.height = 512;
      const sctx = sc.getContext('2d');
      sctx.clearRect(0, 0, 512, 512);
      sctx.textAlign = 'center';
      sctx.textBaseline = 'middle';
      sctx.font = fontSpec;
      sctx.lineWidth = 18;
      sctx.strokeStyle = '#ffffff';
      sctx.strokeText(ch, 256, 266);
      sctx.fillStyle = '#ffffff';
      sctx.fillText(ch, 256, 266);

      // Soft Fluffy Sky Cloud Aura Backing Texture
      const hc = document.createElement('canvas');
      hc.width = 256; hc.height = 256;
      const hctx = hc.getContext('2d');
      const hg = hctx.createRadialGradient(128, 128, 16, 128, 128, 122);
      hg.addColorStop(0, isForest ? 'rgba(255,226,155,0.68)' : 'rgba(220,245,255,0.68)');
      hg.addColorStop(0.55, isForest ? 'rgba(255,205,115,0.24)' : 'rgba(147,215,255,0.26)');
      hg.addColorStop(1, 'rgba(255,255,255,0)');
      hctx.fillStyle = hg;
      hctx.fillRect(0, 0, 256, 256);

      const bundle = {
        frontTex: new THREE.CanvasTexture(fc),
        sideTex: new THREE.CanvasTexture(sc),
        haloTex: new THREE.CanvasTexture(hc)
      };
      sky3DTexCache.set(key, bundle);
      return bundle;
    }

    function create3DExtrudedCharGroup(ch, size, mapMode) {
      const tex = get3DSkyCharTextures(ch, mapMode);
      const isMono = mapMode === 'mono';
      const isForest = mapMode === 'forest';
      const group = new THREE.Group();
      const mats = [];

      // Soft sky halo glow behind the 3D character
      const haloMat = new THREE.MeshBasicMaterial({
        map: tex.haloTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        fog: false,
        side: THREE.DoubleSide
      });
      const haloMesh = new THREE.Mesh(skyQuadGeo, haloMat);
      haloMesh.scale.set(1.55, 1.55, 1);
      haloMesh.position.z = -0.26;
      haloMesh.renderOrder = 1;
      group.add(haloMesh);
      mats.push({ mat: haloMat, baseOpacity: 0.72 });

      // 14 physically stacked 3D extrusion depth layers (real 3D side walls & parallax!)
      const depthSlices = 14;
      const totalDepth = 0.24; // Relative to char size -> ~4.4m thick for an 18m tall letter!
      const backColor = new THREE.Color(isMono ? 0x1e222b : (isForest ? 0x5c3410 : 0x0c426e));
      const midColor  = new THREE.Color(isMono ? 0x6b7280 : (isForest ? 0xd49635 : 0x3898cf));

      for (let i = 0; i < depthSlices; i++) {
        const frac = i / (depthSlices - 1); // 0 = back, 1 = just behind front cap
        const sliceCol = backColor.clone().lerp(midColor, Math.pow(frac, 0.85));
        const sMat = new THREE.MeshBasicMaterial({
          map: tex.sideTex,
          color: sliceCol,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          fog: false,
          side: THREE.DoubleSide
        });
        const slice = new THREE.Mesh(skyQuadGeo, sMat);
        slice.position.z = -totalDepth + frac * totalDepth;
        slice.renderOrder = 2;
        group.add(slice);
        mats.push({ mat: sMat, baseOpacity: 0.94 });
      }

      // Glossy sculpted front bevel face cap
      const fMat = new THREE.MeshBasicMaterial({
        map: tex.frontTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        fog: false,
        side: THREE.DoubleSide
      });
      const frontMesh = new THREE.Mesh(skyQuadGeo, fMat);
      frontMesh.position.z = 0.015;
      frontMesh.renderOrder = 3;
      group.add(frontMesh);
      mats.push({ mat: fMat, baseOpacity: 1.0 });

      group.scale.setScalar(size);
      return { group, mats, baseSize: size };
    }

    function buildSchemeBSchedule(lineText, startTime, endTime) {
      const chars = Array.from(String(lineText || '').trim()).slice(0, 26);
      if (!chars.length) return [];
      const dur = Math.max(0.8, Math.min(14, (endTime > startTime ? endTime - startTime : 4.5)));
      const usableDur = dur * 0.88; // Leave 12% breath so full sentence lingers clearly before next line
      const weights = chars.map((ch) => {
        if (!ch.trim() || /[，。！？、；：,.!?;:·—~～…]/.test(ch)) return 0.55;
        if (/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(ch)) return 1.0;
        return 0.52;
      });
      const totalW = weights.reduce((a, b) => a + b, 0) || 1;
      let cursor = startTime;
      const out = [];
      for (let i = 0; i < chars.length; i++) {
        const ch = chars[i];
        const slice = (weights[i] / totalW) * usableDur;
        if (ch.trim() && !/[，。！？、；：,.!?;:·—~～…]/.test(ch)) {
          out.push({ ch, tStart: cursor, tEnd: cursor + slice });
        }
        cursor += slice;
      }

      // Compute fixed horizontal horizon arc slot for EVERY character so they form a FULL sentence in place!
      const N = out.length;
      const cellW = N <= 5 ? 20 : N <= 8 ? 17.5 : N <= 12 ? 14.2 : N <= 16 ? 11.2 : Math.max(8.2, 174 / N);
      const charSize = cellW * 1.18;
      for (let i = 0; i < N; i++) {
        const offsetIdx = i - (N - 1) / 2;
        const slotX = offsetIdx * cellW;
        const slotZ = -124 + Math.pow(offsetIdx * 0.14, 2) * 2.2;
        const rotY = -slotX / 155; // Slight inward arc so player sees crisp 3D extruded side depth!
        out[i].slotX = slotX;
        out[i].slotY = 23.5;
        out[i].slotZ = slotZ;
        out[i].rotY = rotY;
        out[i].size = charSize;
      }
      return out;
    }

    function fadeOutCurrentSentence() {
      skySentenceChars.forEach((it) => { it.fadingOut = true; });
    }

    function clearSkyCloudLyrics() {
      while (skySentenceChars.length > 0) {
        const it = skySentenceChars.pop();
        scene.remove(it.group);
        it.mats.forEach((m) => m.mat.dispose());
      }
      skyLineKey = '';
      skyLineSchedule = [];
      skyLastSpawnIdx = -1;
    }

    function spawnSentenceChar(entry) {
      const { group, mats, baseSize } = create3DExtrudedCharGroup(entry.ch, entry.size, state.currentMap);
      group.position.set(entry.slotX, entry.slotY - 3.8, entry.slotZ);
      group.rotation.set(0.06, entry.rotY, 0);
      group.scale.setScalar(baseSize * 0.25);
      scene.add(group);
      skySentenceChars.push({
        group,
        mats,
        baseX: entry.slotX,
        baseY: entry.slotY,
        baseZ: entry.slotZ,
        rotY: entry.rotY,
        baseSize,
        age: 0,
        fadingOut: false,
        alpha: 0
      });
    }

    function stepSkyCloudLyrics(dt, sec) {
      if (!state.lyrics3dEnabled || !state.music.url) {
        if (skySentenceChars.length > 0) clearSkyCloudLyrics();
        return;
      }

      for (let i = skySentenceChars.length - 1; i >= 0; i--) {
        const item = skySentenceChars[i];
        item.age += dt;

        // Crisp pop-in bloom, then STAY RIGHT IN PLACE with subtle living breath!
        const pop = Math.min(1, item.age / 0.34);
        const eased = 1 - Math.pow(1 - pop, 3);
        const bob = Math.sin(sec * 1.45 + item.baseX * 0.08) * 0.55;

        if (!item.fadingOut) {
          item.alpha = Math.min(1, item.age / 0.20);
          item.group.position.set(
            item.baseX,
            item.baseY - (1 - eased) * 3.8 + bob + audioBeat * 0.65,
            item.baseZ
          );
          const sc = item.baseSize * (0.35 + 0.65 * eased) * (1 + audioBeat * 0.05);
          item.group.scale.setScalar(sc);
          // Slight alive 3D tilt showing off extruded side walls!
          item.group.rotation.set(0.05 + Math.sin(sec * 0.9 + item.baseX * 0.04) * 0.04, item.rotY + Math.cos(sec * 0.7 + item.baseX * 0.05) * 0.06, 0);
        } else {
          // Whole sentence fades out & lifts cleanly upward/backward so it never overlaps the new sentence!
          item.alpha = Math.max(0, item.alpha - dt * 4.2);
          item.group.position.y += dt * 14;
          item.group.position.z -= dt * 8;
          item.group.scale.setScalar(item.group.scale.x * (1 + dt * 0.16));
        }

        item.mats.forEach((m) => {
          m.mat.opacity = item.alpha * m.baseOpacity;
        });

        if (item.fadingOut && item.alpha <= 0.01) {
          scene.remove(item.group);
          item.mats.forEach((m) => m.mat.dispose());
          skySentenceChars.splice(i, 1);
        }
      }
    }

    // --- Classic Centered-Lyrics + Bottom-Bars Big Screen (Custom Themes, Lyrics Color & Bar Colors) ---
    function drawBigScreenMusicOverlay(sec) {
      const nowMs = performance.now();
      if (nowMs - lastBigScreenMusicDrawMs < 40) return;
      lastBigScreenMusicDrawMs = nowMs;
      if (typeof scCtx === 'undefined') return;

      if (state.screen.mode === 'playlist') {
        setBigScreenPlaylist(state.screen.playlistTitle, state.screen.playlistTracks, state.music.title, true);
        return;
      }

      if (state.screen.mode === 'empty') state.screen.mode = 'lyrics';
      if (state.screen.mode !== 'lyrics') return;

      const theme = MUSIC_THEMES[state.musicTheme] || MUSIC_THEMES.ocean;
      const barColors = BAR_THEMES[state.barTheme] || BAR_THEMES.aqua;
      const lyricCol = state.lyricColor || '#ffffff';

      // Clean themed gradient background
      const grad = scCtx.createLinearGradient(0, 0, 1280, 720);
      grad.addColorStop(0, theme.bg1);
      grad.addColorStop(1, theme.bg2);
      scCtx.fillStyle = grad;
      scCtx.fillRect(0, 0, 1280, 720);

      // Subtle breathing ambient glow behind center lyrics
      const amb = scCtx.createRadialGradient(640, 315, 30, 640, 315, 420 + audioBeat * 110);
      amb.addColorStop(0, theme.glow.replace(/[\d.]+\)$/, `${0.18 + audioBeat * 0.16})`));
      amb.addColorStop(1, 'rgba(0,0,0,0)');
      scCtx.fillStyle = amb;
      scCtx.fillRect(0, 0, 1280, 720);

      // Beat-reactive crisp outer border glow
      scCtx.strokeStyle = theme.border;
      scCtx.lineWidth = 4 + audioBeat * 5;
      scCtx.strokeRect(22, 22, 1236, 676);

      // Top Header: Now Playing
      scCtx.textAlign = 'center';
      scCtx.textBaseline = 'top';
      scCtx.fillStyle = theme.accent;
      scCtx.font = '800 30px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      const titleLine = `♪ ${state.music.title || '正在播放'}${state.music.artist ? ` — ${state.music.artist}` : ''}`;
      scCtx.fillText(titleLine.slice(0, 42), 640, 62);

      // CENTER: Large Beat-Reactive Lyrics (Classic v15 Layout)
      scCtx.save();
      const pulseScale = 1 + audioBeat * 0.055;
      scCtx.translate(640, 318);
      scCtx.scale(pulseScale, pulseScale);
      scCtx.textAlign = 'center';
      scCtx.textBaseline = 'middle';
      scCtx.shadowColor = theme.isLight ? 'rgba(15,23,42,0.18)' : theme.glow;
      scCtx.shadowBlur = theme.isLight ? 8 : (16 + audioBeat * 22);
      scCtx.fillStyle = lyricCol;
      scCtx.font = '900 58px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      scCtx.fillText((bsCurLine || state.music.title || '♪ 音乐律动中').slice(0, 30), 0, -28);

      if (bsNextLine) {
        scCtx.shadowBlur = theme.isLight ? 0 : 6;
        scCtx.fillStyle = theme.sub;
        scCtx.font = '600 33px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
        scCtx.fillText(bsNextLine.slice(0, 40), 0, 56);
      }
      scCtx.restore();

      // BOTTOM: Sleek 18-bar Live Spectrum Equalizer in custom bar color theme
      const barCount = 18;
      const barW = 38;
      const gap = 18;
      const totalW = barCount * barW + (barCount - 1) * gap;
      const startX = (1280 - totalW) / 2;
      const baseY = 636;
      for (let i = 0; i < barCount; i++) {
        const binIdx = i < 9 ? i : (17 - i);
        const val = Math.max(0.08, audioBins[binIdx] || (0.1 + Math.abs(Math.sin(sec * 3 + i * 0.5)) * 0.16));
        const bh = Math.round(16 + val * 150);
        const bx = startX + i * (barW + gap);
        const by = baseY - bh;
        const barGrad = scCtx.createLinearGradient(0, by, 0, baseY);
        barGrad.addColorStop(0, barColors[0]);
        barGrad.addColorStop(1, barColors[1]);
        scCtx.fillStyle = barGrad;
        scCtx.beginPath();
        scCtx.roundRect(bx, by, barW, bh, 8);
        scCtx.fill();
      }

      // Slim minimal progress line at the very bottom
      const dur = musicAudio?.duration || 0;
      const cur = musicAudio?.currentTime || 0;
      const pct = dur > 0 ? Math.max(0, Math.min(1, cur / dur)) : 0;
      scCtx.fillStyle = theme.isLight ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.14)';
      scCtx.fillRect(120, 662, 1040, 6);
      if (pct > 0) {
        const pGrad = scCtx.createLinearGradient(120, 0, 1160, 0);
        pGrad.addColorStop(0, barColors[0]);
        pGrad.addColorStop(1, barColors[1]);
        scCtx.fillStyle = pGrad;
        scCtx.fillRect(120, 662, Math.max(8, 1040 * pct), 6);
      }

      screenDisplayMat.map = screenCanvasTex;
      screenCanvasTex.needsUpdate = true;
      screenDisplayMat.needsUpdate = true;
    }

    function update3DLyrics(currentLine, nextLine, visible = true, timing = null) {
      bsCurLine = currentLine || '';
      bsNextLine = nextLine || '';
      const show = Boolean(visible && state.lyrics3dEnabled && (currentLine || nextLine));
      lyricMesh.visible = false; // Replaced by single giant distant horizon cloud character!

      if (!show) {
        clearSkyCloudLyrics();
        if (state.screen.mode === 'lyrics') {
          state.screen.mode = 'empty';
          drawIdleBigScreen();
        }
        return;
      }

      // Scheme B word-by-word in-place sentence building synced to musicAudio.currentTime
      const lineKey = String(currentLine || '').trim();
      if (lineKey && timing) {
        const curT = Number(timing.curTime) || 0;
        const jumpedBack = curT < skyLastCurTime - 0.8;
        skyLastCurTime = curT;

        if (lineKey !== skyLineKey || jumpedBack) {
          // Immediately clear previous sentence so zero characters ever overlap the new sentence!
          clearSkyCloudLyrics();
          skyLineKey = lineKey;
          skyLineSchedule = buildSchemeBSchedule(lineKey, Number(timing.lineStart) || curT, Number(timing.lineEnd) || (curT + 4.5));
          skyLastSpawnIdx = -1;
        }

        // Start gentle whole-sentence fade-out during the tail breath right before the next sentence
        const lEnd = Number(timing.lineEnd) || 0;
        if (lEnd > 0 && curT >= lEnd - 0.32 && skySentenceChars.length > 0 && !skySentenceChars[0].fadingOut) {
          fadeOutCurrentSentence();
        }

        if ((state.music.playing || curT > 0) && skyLineSchedule.length > 0) {
          while (skyLastSpawnIdx + 1 < skyLineSchedule.length && curT >= skyLineSchedule[skyLastSpawnIdx + 1].tStart) {
            skyLastSpawnIdx++;
            spawnSentenceChar(skyLineSchedule[skyLastSpawnIdx]);
          }
        }
      }

      drawBigScreenMusicOverlay(performance.now() * 0.001);
    }

    // --- 3D Big Cinema Screen (South Wall z=10.75 facing North -Z) ---
    const screenGroup = new THREE.Group();
    const screenFrame = new THREE.Mesh(
      new THREE.BoxGeometry(7.9, 4.55, 0.16),
      new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.4, metalness: 0.35 })
    );
    screenGroup.add(screenFrame);

    const screenCanvas = document.createElement('canvas');
    screenCanvas.width = 1280;
    screenCanvas.height = 720;
    const scCtx = screenCanvas.getContext('2d');
    const screenCanvasTex = new THREE.CanvasTexture(screenCanvas);
    const screenDisplayMat = new THREE.MeshBasicMaterial({ map: screenCanvasTex });
    const screenDisplayMesh = new THREE.Mesh(new THREE.PlaneGeometry(7.55, 4.24), screenDisplayMat);
    screenDisplayMesh.position.z = -0.09;
    screenDisplayMesh.rotation.y = Math.PI;
    screenGroup.add(screenDisplayMesh);
    screenGroup.position.set(0, 3.25, 10.75);
    scene.add(screenGroup);

    function drawIdleBigScreen() {
      scCtx.fillStyle = '#111114';
      scCtx.fillRect(0, 0, 1280, 720);
      scCtx.strokeStyle = 'rgba(255,255,255,0.18)';
      scCtx.lineWidth = 4;
      scCtx.strokeRect(24, 24, 1232, 672);
      scCtx.fillStyle = '#ffffff';
      scCtx.textAlign = 'center';
      scCtx.textBaseline = 'middle';
      scCtx.font = '800 48px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      scCtx.fillText('3D 房间巨幕 · 影音与图文白板', 640, 330);
      scCtx.fillStyle = 'rgba(255,255,255,0.6)';
      scCtx.font = '500 28px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      scCtx.fillText('点顶部「影音」可放直链视频、上传图片或粘贴文字', 640, 400);
      screenDisplayMat.map = screenCanvasTex;
      screenCanvasTex.needsUpdate = true;
      screenDisplayMat.needsUpdate = true;
    }
    drawIdleBigScreen();

    function setBigScreenText(text) {
      if (!text || !text.trim()) { drawIdleBigScreen(); return; }
      scCtx.fillStyle = '#f8f8f8';
      scCtx.fillRect(0, 0, 1280, 720);
      scCtx.strokeStyle = '#111111';
      scCtx.lineWidth = 8;
      scCtx.strokeRect(18, 18, 1244, 684);

      scCtx.fillStyle = '#111111';
      scCtx.textAlign = 'left';
      scCtx.textBaseline = 'top';
      const lines = [];
      const rawLines = String(text).split(/\r?\n/);
      scCtx.font = '700 34px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      rawLines.forEach((raw) => {
        let cur = '';
        for (const ch of raw) {
          if (scCtx.measureText(cur + ch).width > 1140) {
            lines.push(cur);
            cur = ch;
          } else {
            cur += ch;
          }
        }
        lines.push(cur);
      });
      const maxLines = 12;
      const startY = 64;
      lines.slice(0, maxLines).forEach((ln, idx) => {
        scCtx.fillText(ln, 68, startY + idx * 50);
      });
      if (lines.length > maxLines) {
        scCtx.fillStyle = '#666666';
        scCtx.font = '600 24px -apple-system, sans-serif';
        scCtx.fillText('（内容较长，点击「影音 -> 大屏幕 -> 放大查看」可阅读与复制全部）', 68, 662);
      }
      screenDisplayMat.map = screenCanvasTex;
      screenCanvasTex.needsUpdate = true;
      screenDisplayMat.needsUpdate = true;
    }

    function setBigScreenImage(dataUrl) {
      const img = new Image();
      img.onload = () => {
        scCtx.fillStyle = '#111111';
        scCtx.fillRect(0, 0, 1280, 720);
        const scale = Math.min(1240 / img.width, 680 / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        scCtx.drawImage(img, (1280 - w) / 2, (720 - h) / 2, w, h);
        screenDisplayMat.map = screenCanvasTex;
        screenCanvasTex.needsUpdate = true;
        screenDisplayMat.needsUpdate = true;
      };
      img.src = dataUrl;
    }

    function setBigScreenPlaylist(title, tracks, activeTitle) {
      const grad = scCtx.createLinearGradient(0, 0, 1280, 720);
      grad.addColorStop(0, '#0f172a');
      grad.addColorStop(1, '#1e293b');
      scCtx.fillStyle = grad;
      scCtx.fillRect(0, 0, 1280, 720);

      scCtx.strokeStyle = 'rgba(255,255,255,0.18)';
      scCtx.lineWidth = 4;
      scCtx.strokeRect(22, 22, 1236, 676);

      // Header
      scCtx.fillStyle = '#fbbf24';
      scCtx.font = '700 32px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      scCtx.textAlign = 'left';
      scCtx.textBaseline = 'top';
      const headTitle = `♪ 房间歌单 · ${String(title || '网易云歌单').slice(0, 26)}`;
      scCtx.fillText(headTitle, 58, 48);

      if (activeTitle) {
        scCtx.fillStyle = '#38bdf8';
        scCtx.textAlign = 'right';
        scCtx.font = '700 24px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
        scCtx.fillText(`▶ 正在播放：${String(activeTitle).slice(0, 22)}`, 1222, 54);
        scCtx.textAlign = 'left';
      }

      // Divider
      scCtx.fillStyle = 'rgba(255,255,255,0.14)';
      scCtx.fillRect(58, 102, 1164, 2);

      const list = Array.isArray(tracks) ? tracks.slice(0, 12) : [];
      if (list.length === 0) {
        scCtx.fillStyle = 'rgba(255,255,255,0.65)';
        scCtx.font = '600 28px -apple-system, sans-serif';
        scCtx.fillText('歌单暂无歌曲', 58, 150);
      } else {
        const colW = 562;
        list.forEach((t, idx) => {
          const col = idx < 6 ? 0 : 1;
          const row = idx % 6;
          const x = 58 + col * (colW + 40);
          const y = 126 + row * 86;
          const isCurrent = activeTitle && t.name === activeTitle;

          scCtx.fillStyle = isCurrent ? 'rgba(56, 189, 248, 0.22)' : 'rgba(255, 255, 255, 0.06)';
          scCtx.fillRect(x, y, colW, 72);
          if (isCurrent) {
            scCtx.strokeStyle = '#38bdf8';
            scCtx.lineWidth = 2;
            scCtx.strokeRect(x, y, colW, 72);
          }

          scCtx.fillStyle = isCurrent ? '#38bdf8' : 'rgba(255,255,255,0.55)';
          scCtx.font = '700 22px -apple-system, sans-serif';
          scCtx.fillText(`${String(idx + 1).padStart(2, '0')}`, x + 16, y + 23);

          scCtx.fillStyle = isCurrent ? '#ffffff' : '#f1f5f9';
          scCtx.font = '700 24px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
          scCtx.fillText(String(t.name || '').slice(0, 18), x + 64, y + 12);

          scCtx.fillStyle = 'rgba(255,255,255,0.65)';
          scCtx.font = '500 18px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
          scCtx.fillText(String(t.artist || '').slice(0, 24), x + 64, y + 43);
        });
      }

      // Live Beat-Reactive Lyric + Spectrum Footer when music is playing
      if (state.music.playing && (bsCurLine || state.music.title)) {
        scCtx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        scCtx.fillRect(58, 622, 1164, 62);
        scCtx.strokeStyle = `rgba(56, 189, 248, ${0.35 + audioBeat * 0.5})`;
        scCtx.lineWidth = 2;
        scCtx.strokeRect(58, 622, 1164, 62);

        scCtx.fillStyle = '#ffffff';
        scCtx.font = `700 ${Math.round(24 + audioBeat * 3)}px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif`;
        scCtx.textAlign = 'left';
        scCtx.fillText(`♪ ${(bsCurLine || state.music.title).slice(0, 34)}`, 78, 639);

        for (let i = 0; i < 16; i++) {
          const val = Math.max(0.1, audioBins[i] || 0.12);
          const bh = Math.round(6 + val * 36);
          const bx = 940 + i * 16;
          scCtx.fillStyle = '#38bdf8';
          scCtx.fillRect(bx, 672 - bh, 10, bh);
        }
      } else {
        scCtx.fillStyle = 'rgba(255,255,255,0.5)';
        scCtx.font = '500 20px -apple-system, sans-serif';
        scCtx.fillText('打开「影音 -> 大屏幕 -> 放大查看」可高清浏览与复制歌单', 58, 654);
      }

      screenDisplayMat.map = screenCanvasTex;
      screenCanvasTex.needsUpdate = true;
      screenDisplayMat.needsUpdate = true;
    }

    let videoTex = null;
    function setBigScreenVideo(videoEl) {
      if (videoTex) { try { videoTex.dispose(); } catch (_) {} }
      videoTex = new THREE.VideoTexture(videoEl);
      videoTex.minFilter = THREE.LinearFilter;
      videoTex.magFilter = THREE.LinearFilter;
      screenDisplayMat.map = videoTex;
      screenDisplayMat.needsUpdate = true;
    }

    function clearBigScreen() {
      drawIdleBigScreen();
    }

    function refreshGraphics() {
      const gl = renderer.getContext();
      if (gl && typeof gl.isContextLost === 'function' && gl.isContextLost()) {
        window.location.reload();
        return;
      }
      lastTime = performance.now();
      drawSkyGradient(true);
      skyTex.needsUpdate = true;
      skyDome.material.needsUpdate = true;
      starDomeTex.needsUpdate = true;
      starDomeMat.needsUpdate = true;
      moonTex.needsUpdate = true;
      moonHaloTex.needsUpdate = true;
      auroraTex.needsUpdate = true;
      fireflyTex.needsUpdate = true;
      if (poolFeltMat.map) poolFeltMat.map.needsUpdate = true;
      poolFeltMat.needsUpdate = true;
      if (ballShadowMat.map) ballShadowMat.map.needsUpdate = true;
      poolBalls.forEach((b) => {
        if (b.mesh && b.mesh.material) {
          if (b.mesh.material.map) b.mesh.material.map.needsUpdate = true;
          b.mesh.material.needsUpdate = true;
        }
      });
      lyricTex.needsUpdate = true;
      screenCanvasTex.needsUpdate = true;
      screenDisplayMat.needsUpdate = true;
      textureCache.forEach((mat) => {
        if (mat.map) mat.map.needsUpdate = true;
        mat.needsUpdate = true;
      });
      tableDice.forEach((d) => {
        const mats = Array.isArray(d.mesh.material) ? d.mesh.material : [d.mesh.material];
        mats.forEach((m) => {
          if (m && m.map) m.map.needsUpdate = true;
          if (m) m.needsUpdate = true;
        });
      });
      for (const peer of state.peers.values()) {
        if (peer.avatar && peer.avatar.nameSprite && peer.avatar.nameSprite.material.map) {
          peer.avatar.nameSprite.material.map.needsUpdate = true;
          peer.avatar.nameSprite.material.needsUpdate = true;
        }
      }
      applyMap(state.currentMap);
      resize();
      renderer.render(scene, camera);
    }

    el.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    }, false);
    el.canvas.addEventListener('webglcontextrestored', () => {
      refreshGraphics();
      showToast('画面上下文已自动恢复');
    }, false);
    const scheduleGraphicsRecover = () => {
      requestAnimationFrame(() => {
        refreshGraphics();
        requestAnimationFrame(() => refreshGraphics());
      });
    };
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) scheduleGraphicsRecover();
    });
    window.addEventListener('pageshow', scheduleGraphicsRecover);
    window.addEventListener('focus', scheduleGraphicsRecover);

    return {
      applyMap, refreshGraphics, sittableSpots, localAvatar, createAvatar,
      scene, launchDiceOnTable, clearTableDice, grabDieForHand, throwHeldDie, clearHeldDie, spawnPhysicsDie,
      update3DLyrics, setAudioBeat, triggerCritVFX, setBigScreenText, setBigScreenImage, setBigScreenVideo, setBigScreenPlaylist, clearBigScreen,
      enterPoolMode, exitPoolMode, shootPoolBall, resetPoolRack, getPoolSnapshot, applyPoolSnapshot,
      applyLightsState, enterFishingMode, exitFishingMode, handleFishCastOrReel, holdFishFromBag, throwHeldFish, spawnThrownFish, renderFishBagUI, teleportToPier: () => { if (state.viewMode === 'pool') exitPoolMode(true); if (state.sitting) standUp(); if (state.currentMap !== 'seaside') applyMapUI('seaside', false); state.pos.x = 0; state.pos.y = 0.28; state.pos.z = -31.6; state.vy = 0; state.yaw = 0; state.pitch = -0.18; broadcastState('move'); showToast('📍 已来到深海钓鱼码头'); }, applyPoolCuePlace: (cx, cz) => { poolBalls[0].x = cx; poolBalls[0].z = cz; poolBalls[0].potted = false; syncPoolBallMeshes(); }, applyPoolRemoteReset: (msg) => { if (msg.mode === '8ball' || msg.mode === 'free') poolMatch.mode = msg.mode; if (msg.scores) poolMatch.scores = msg.scores; if (msg.turn === 1 || msg.turn === 2) poolMatch.turn = msg.turn; resetPoolRack(false, true); }, onPoolPeerLeave: (peerName) => { if (state.viewMode === 'pool' && poolMatch.mode === '8ball' && !poolMatch.winner) { showToast(`⚠️ ${peerName} 已离开/掉线，可继续当前球局或重新开局`); } }
    };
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

  let critFlashTimer = null;
  function triggerScreenFlash(kind) {
    if (!el.critFlash) return;
    if (critFlashTimer) { clearTimeout(critFlashTimer); critFlashTimer = null; }
    el.critFlash.className = 'crit-flash hidden';
    void el.critFlash.offsetWidth; // Restart CSS animation cleanly
    el.critFlash.className = `crit-flash ${kind === 'fail' ? 'fail' : 'success'}`;
    critFlashTimer = setTimeout(() => {
      if (el.critFlash) el.critFlash.className = 'crit-flash hidden';
    }, 1250);
  }

  function showHandThrowResult(payload, isRemote = false) {
    const ownerId = payload.senderId || clientId;
    el.resultBanner.classList.remove('hidden');
    el.critBadge.classList.add('hidden');
    el.critBadge.classList.remove('success', 'fail');
    el.resultWho.textContent = payload.playerName;
    el.resultFormula.textContent = payload.formula;
    el.resultDetail.textContent = `[ ${payload.total} ]`;
    el.resultTotal.textContent = payload.total;
    if (payload.crit === 'success') {
      el.critBadge.textContent = '大成功'; el.critBadge.className = 'crit-tag success'; SFX.play('crit-success');
      World3D.triggerCritVFX(ownerId, 'success');
      triggerScreenFlash('success');
      showToast(`✨ ${payload.playerName} 大成功！`);
    } else if (payload.crit === 'fail') {
      el.critBadge.textContent = '大失败'; el.critBadge.className = 'crit-tag fail'; SFX.play('crit-fail');
      World3D.triggerCritVFX(ownerId, 'fail');
      triggerScreenFlash('fail');
    }
  }

  function displayRoll(payload, isRemote = false) {
    const ownerId = payload.senderId || clientId;
    el.resultBanner.classList.remove('hidden');
    el.critBadge.classList.add('hidden');
    el.critBadge.classList.remove('success', 'fail');
    el.resultWho.textContent = payload.playerName;
    el.resultFormula.textContent = payload.secret && isRemote ? '暗骰' : payload.formula;

    if (payload.secret && isRemote) {
      World3D.clearTableDice(ownerId);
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
          World3D.triggerCritVFX(ownerId, 'success');
          triggerScreenFlash('success');
          showToast(`✨ ${payload.playerName} 大成功！`);
        } else if (payload.crit === 'fail') {
          el.critBadge.textContent = '大失败'; el.critBadge.className = 'crit-tag fail'; SFX.play('crit-fail');
          World3D.triggerCritVFX(ownerId, 'fail');
          triggerScreenFlash('fail');
        }
      },
      payload.diceStyle || state.diceStyle,
      ownerId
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

  function isLocalDiceBanned() {
    return !state.isHost && (state.banAllDice || state.bannedPlayers.has(clientId));
  }

  function applyDiceBanUI() {
    const banned = isLocalDiceBanned();
    document.body.classList.toggle('dice-banned', banned);
    el.diceBanNotice.classList.toggle('hidden', !banned);
    if (banned) {
      el.diceBanNotice.textContent = state.banAllDice ? '房主已开启全体禁骰' : '房主已禁止你投骰子';
    }
    el.btnBanAllDice.textContent = `全体禁骰：${state.banAllDice ? '开' : '关'}`;
    el.btnBanAllDice.classList.toggle('active', state.banAllDice);
    renderHostBanList();
  }

  function renderHostBanList() {
    if (!el.hostBanList) return;
    if (state.peers.size === 0) {
      el.hostBanList.innerHTML = '<span class="ban-empty">暂无其他玩家在线</span>';
      return;
    }
    const items = [];
    for (const [id, peer] of state.peers.entries()) {
      const isBanned = state.bannedPlayers.has(id);
      items.push(
        `<button type="button" class="ban-player-btn ${isBanned ? 'banned' : ''}" data-ban-id="${escapeHtml(id)}">${escapeHtml(peer.name)} · ${isBanned ? '已禁骰' : '可投骰'}</button>`
      );
    }
    el.hostBanList.innerHTML = items.join('');
  }

  function broadcastBanState() {
    if (!state.isHost) return;
    broadcastMessage({
      type: 'dice_ban',
      senderId: clientId,
      banAll: state.banAllDice,
      bannedIds: Array.from(state.bannedPlayers),
      ts: Date.now()
    });
  }

  function triggerRoll(formulaStr) {
    if (isLocalDiceBanned()) {
      showToast(state.banAllDice ? '房主已开启全体禁骰' : '房主已禁止你投骰子');
      return;
    }
    if (state.holdingDie) World3D.clearHeldDie();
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
      diceStyle: state.diceStyle,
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
    let changed = false;
    for (const [id, peer] of state.peers.entries()) {
      if (now - peer.lastSeen > 25000) {
        const droppedName = peer.name || '玩家';
        if (peer.avatar) World3D.scene.remove(peer.avatar.root);
        state.peers.delete(id);
        changed = true;
        if (typeof World3D.onPoolPeerLeave === 'function') World3D.onPoolPeerLeave(droppedName);
      }
    }
    const selfBanned = isLocalDiceBanned() ? ' [禁骰]' : '';
    const list = [{ name: state.playerName + ' (我)' + selfBanned, color: state.playerColor }];
    for (const [id, peer] of state.peers.entries()) {
      const b = state.banAllDice || state.bannedPlayers.has(id) ? ' [禁骰]' : '';
      list.push({ name: peer.name + b, color: peer.color });
    }
    el.onlineCount.textContent = list.length;
    el.rosterChips.innerHTML = list.map((p) => `<span class="roster-chip"><span class="dot" style="background:${p.color}"></span>${escapeHtml(p.name)}</span>`).join('');
    if (changed || state.isHost) renderHostBanList();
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
      sitting: state.sitting,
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
          moving: Boolean(msg.moving), crouching: Boolean(msg.crouching), sitting: Boolean(msg.sitting),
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
        peer.sitting = Boolean(msg.sitting);
        peer.lastSeen = Date.now();
      }
      if (isNew || msg.type === 'hello') {
        broadcastState('move');
        if (state.isHost) {
          broadcastMessage({ type: 'map', senderId: clientId, map: state.currentMap, ts: Date.now() });
          broadcastBanState();
          broadcastMessage({ type: 'pool_state', senderId: clientId, balls: World3D.getPoolSnapshot(), ts: Date.now() });
          broadcastMessage({ type: 'lights_sync', senderId: clientId, on: state.lightsOn, ts: Date.now() });
          broadcastMessage({ type: 'daynight_sync', senderId: clientId, dayTime: Number(state.dayTime.toFixed(4)), cycle: state.dayNightCycle, ts: Date.now() });
          broadcastMessage({ type: 'screen_perm', senderId: clientId, allow: state.allowGuestScreen, ts: Date.now() });
          if (state.music.url) broadcastMusicSync();
          if (state.roomPlaylist.length) broadcastMessage({ type: 'room_playlist_sync', senderId: clientId, list: state.roomPlaylist, ts: Date.now() });
          if (state.screen.mode === 'text') broadcastMessage({ type: 'screen_text', senderId: clientId, text: state.screen.text, ts: Date.now() });
          else if (state.screen.mode === 'playlist') broadcastMessage({ type: 'screen_playlist', senderId: clientId, title: state.screen.playlistTitle, tracks: state.screen.playlistTracks, activeTitle: state.music.title, ts: Date.now() });
          else if (state.screen.mode === 'video' && state.screen.videoUrl) broadcastVideoSync();
          else if (state.screen.mode === 'image' && state.screen.imageData) broadcastImageChunks(state.screen.imageData);
        }
      }
    } else if (msg.type === 'map' && msg.map) {
      if (['seaside', 'forest', 'mono'].includes(msg.map) && msg.map !== state.currentMap) {
        applyMapUI(msg.map, false);
        const names = { seaside: '海滨别墅', forest: '森林木屋', mono: '黑白极简' };
        showToast(`房主切换地图为：${names[msg.map] || msg.map}`);
      }
    } else if (msg.type === 'dice_ban') {
      const wasBanned = isLocalDiceBanned();
      state.banAllDice = Boolean(msg.banAll);
      state.bannedPlayers = new Set(Array.isArray(msg.bannedIds) ? msg.bannedIds : []);
      applyDiceBanUI();
      updateRoster();
      const nowBanned = isLocalDiceBanned();
      if (!wasBanned && nowBanned) {
        showToast(state.banAllDice ? '房主已开启全体禁骰' : '房主已禁止你投骰子');
      } else if (wasBanned && !nowBanned) {
        showToast('房主已解除你的投骰限制');
      }
    } else if (msg.type === 'music_sync') {
      applyIncomingMusic(msg);
      if (state.screen.mode === 'playlist' && state.screen.playlistTracks?.length) {
        World3D.setBigScreenPlaylist(state.screen.playlistTitle, state.screen.playlistTracks, state.music.title);
      }
    } else if (msg.type === 'room_playlist_sync') {
      state.roomPlaylist = Array.isArray(msg.list) ? msg.list : [];
      if (state.musicSource === 'roomlist') {
        renderNcmTracks(state.roomPlaylist, `同步歌单 (${state.roomPlaylist.length})`);
      }
    } else if (msg.type === 'screen_perm') {
      state.allowGuestScreen = Boolean(msg.allow);
      applyScreenPermUI();
    } else if (msg.type === 'screen_text') {
      applyScreenText(msg.text || '', false);
    } else if (msg.type === 'screen_playlist') {
      applyScreenPlaylist(msg.title || '网易云歌单', msg.tracks || [], msg.activeTitle || state.music.title, false);
    } else if (msg.type === 'screen_clear') {
      applyScreenClear(false);
    } else if (msg.type === 'screen_img_chunk') {
      receiveImageChunk(msg);
    } else if (msg.type === 'screen_video') {
      applyIncomingVideo(msg);
    } else if (msg.type === 'hand_throw') {
      if (state.banAllDice || state.bannedPlayers.has(msg.senderId)) return;
      const rSides = Number(msg.sides) || 20;
      const rStyle = msg.diceStyle || 'ivory';
      SFX.play('roll', rSides === 100 ? 2 : 1);
      if (rSides === 100) {
        const base = ['ivory', 'obsidian', 'jade', 'bronze', 'galaxy', 'walnut'].includes(rStyle) ? rStyle : 'ivory';
        World3D.spawnPhysicsDie({
          ownerId: msg.senderId, sides: 10, styleId: `${base}_tens`, isD100Part: true, clearPrev: true,
          ox: (Number(msg.ox) || 0) - 0.25, oy: Number(msg.oy) || 1.2, oz: Number(msg.oz) || 4,
          vx: (Number(msg.vx) || 0) - 0.35, vy: Number(msg.vy) || 2, vz: Number(msg.vz) || -5,
          ax: Number(msg.ax) || 8, ay: Number(msg.ay) || 8, az: Number(msg.az) || 8, onSettle: null
        });
        World3D.spawnPhysicsDie({
          ownerId: msg.senderId, sides: 10, styleId: `${base}_ones`, isD100Part: true, clearPrev: false,
          ox: (Number(msg.ox) || 0) + 0.25, oy: Number(msg.oy) || 1.2, oz: Number(msg.oz) || 4,
          vx: (Number(msg.vx) || 0) + 0.35, vy: (Number(msg.vy) || 2) + 0.3, vz: Number(msg.vz) || -5,
          ax: -(Number(msg.ax) || 8), ay: -(Number(msg.ay) || 8), az: -(Number(msg.az) || 8), onSettle: null
        });
      } else {
        World3D.spawnPhysicsDie({
          ownerId: msg.senderId,
          sides: rSides,
          styleId: rStyle,
          ox: Number(msg.ox) || 0,
          oy: Number(msg.oy) || 1.2,
          oz: Number(msg.oz) || 4,
          vx: Number(msg.vx) || 0,
          vy: Number(msg.vy) || 2,
          vz: Number(msg.vz) || -5,
          ax: Number(msg.ax) || 8,
          ay: Number(msg.ay) || 8,
          az: Number(msg.az) || 8,
          onSettle: null
        });
      }
    } else if (msg.type === 'hand_result') {
      if (state.banAllDice || state.bannedPlayers.has(msg.senderId)) return;
      showHandThrowResult(msg, true);
      appendLog(msg, true);
    } else if (msg.type === 'pool_shot') {
      World3D.shootPoolBall(
        Number(msg.angle) || 0,
        Number(msg.power) || 60,
        false,
        { x: Number(msg.cx) || 0, z: Number(msg.cz) || 0 },
        { x: Number(msg.sx) || 0, y: Number(msg.sy) || 0 }
      );
    } else if (msg.type === 'pool_cue_place') {
      World3D.applyPoolCuePlace(Number(msg.cx) || 0, Number(msg.cz) || 0);
    } else if (msg.type === 'pool_reset') {
      World3D.applyPoolRemoteReset(msg);
    } else if (msg.type === 'pool_state') {
      World3D.applyPoolSnapshot(msg.balls);
    } else if (msg.type === 'pool_away') {
      const who = msg.playerName || '对手';
      showToast(msg.forfeit ? `🎱 ${who} 已认输离场` : `🎱 ${who} 暂离台球桌（保留60秒）`);
    } else if (msg.type === 'lights_sync') {
      World3D.applyLightsState(Boolean(msg.on), false);
    } else if (msg.type === 'daynight_sync') {
      if (typeof msg.dayTime === 'number') state.dayTime = ((msg.dayTime % 1) + 1) % 1;
      if (typeof msg.cycle === 'boolean') {
        state.dayNightCycle = msg.cycle;
        syncDayNightCycleUI();
      }
    } else if (msg.type === 'fish_throw') {
      World3D.spawnThrownFish({
        speciesId: msg.speciesId || 'seabass',
        scale: Number(msg.scale) || 1,
        name: msg.name || '鱼',
        ox: Number(msg.ox) || 0, oy: Number(msg.oy) || 1.2, oz: Number(msg.oz) || 0,
        vx: Number(msg.vx) || 0, vy: Number(msg.vy) || 2, vz: Number(msg.vz) || -5,
        isLocal: false
      });
    } else if (msg.type === 'roll') {
      if (state.banAllDice || state.bannedPlayers.has(msg.senderId)) return;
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
    if (state.viewMode === 'pool') { World3D.exitPoolMode(); return; }
    if (state.viewMode === 'screen') {
      state.viewMode = 'third';
      if (el.btnViewScreen) {
        el.btnViewScreen.classList.remove('active');
        el.btnViewScreen.textContent = '看大屏';
      }
    } else {
      state.viewMode = state.viewMode === 'third' ? 'first' : 'third';
    }
    el.viewModeLabel.textContent = state.viewMode === 'third' ? '第三人称' : '第一人称';
    showToast(`已切换为${el.viewModeLabel.textContent}`);
  }
  function applyMapUI(mapId, broadcast = false) {
    const valid = ['seaside', 'forest', 'mono'].includes(mapId) ? mapId : 'seaside';
    state.currentMap = valid;
    localStorage.setItem('trpg3d_map', valid);
    World3D.applyMap(valid);
    document.querySelectorAll('[data-map]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-map') === valid);
    });
    if (broadcast && state.isHost) {
      broadcastMessage({ type: 'map', senderId: clientId, map: valid, ts: Date.now() });
    }
  }
  function canUseMedia() {
    return state.isHost || state.allowGuestMedia;
  }

  function applyHostUI() {
    const mediaAllowed = canUseMedia();
    el.hostAuthRow.classList.toggle('hidden', state.isHost);
    el.hostMapsBox.classList.toggle('hidden', !state.isHost);
    document.body.classList.toggle('is-host', state.isHost);
    if (el.btnToggleMedia) el.btnToggleMedia.classList.toggle('hidden', !mediaAllowed);
    if (!mediaAllowed && el.mediaDrawer && !el.mediaDrawer.classList.contains('hidden')) {
      el.mediaDrawer.classList.add('hidden');
    }
    if (el.musicHostControls) el.musicHostControls.classList.toggle('hidden', !mediaAllowed);
    if (el.btnMusicPlayPause) el.btnMusicPlayPause.classList.toggle('hidden', !mediaAllowed);
    if (el.btnMusicPrev) el.btnMusicPrev.classList.toggle('hidden', !mediaAllowed);
    if (el.btnMusicNext) el.btnMusicNext.classList.toggle('hidden', !mediaAllowed);
    if (el.btnToggleGuestMedia) {
      el.btnToggleGuestMedia.classList.toggle('hidden', !state.isHost);
      el.btnToggleGuestMedia.textContent = `全员影音：${state.allowGuestMedia ? '开' : '关'}`;
      el.btnToggleGuestMedia.classList.toggle('active', state.allowGuestMedia);
    }
    if (el.btnHostAllowMedia) {
      el.btnHostAllowMedia.textContent = `全员影音：${state.allowGuestMedia ? '开' : '关'}`;
      el.btnHostAllowMedia.classList.toggle('active', state.allowGuestMedia);
    }
    if (el.btnToggleGuestScreen) el.btnToggleGuestScreen.classList.toggle('hidden', !state.isHost);
    if (el.btnDaynightPop) el.btnDaynightPop.classList.toggle('hidden', !state.isHost);
    if (!state.isHost && el.daynightPop) el.daynightPop.classList.add('hidden');
    if (el.screenVideoBox) el.screenVideoBox.classList.toggle('hidden', !mediaAllowed);
    applyDiceBanUI();
    if (typeof applyScreenPermUI === 'function') applyScreenPermUI();
  }
  function applyHandModeUI() {
    document.body.classList.remove('hand-split', 'hand-right', 'hand-left');
    document.body.classList.add(`hand-${state.handMode}`);
    const labels = { split: '双手', right: '全右手', left: '全左手' };
    el.handModeLabel.textContent = labels[state.handMode] || '双手';
  }
  function toggleUiHidden(force) {
    state.uiHidden = typeof force === 'boolean' ? force : !state.uiHidden;
    if (state.uiHidden && state.layoutEditMode) setLayoutEditMode(false);
    document.body.classList.toggle('ui-hidden', state.uiHidden);
    el.btnShowUi.classList.toggle('hidden', !state.uiHidden);
    if (state.uiHidden) {
      el.topDrawer.classList.add('hidden');
      el.logDrawer.classList.add('hidden');
      el.mediaDrawer.classList.add('hidden');
      if (el.bagDrawer) el.bagDrawer.classList.add('hidden');
      if (el.daynightPop) el.daynightPop.classList.add('hidden');
      el.topArrow.textContent = '▼';
    }
  }

  // --- Custom Draggable UI Layout ---
  const DRAG_IDS = ['joystick-dock', 'action-dock', 'dice-dock-wrap', 'result-banner'];
  function applyCustomUiPositions() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    DRAG_IDS.forEach((id) => {
      const node = document.getElementById(id);
      if (!node) return;
      const saved = state.uiPositions && state.uiPositions[id];
      if (!saved || typeof saved.left !== 'number' || typeof saved.top !== 'number') {
        node.classList.remove('custom-pos');
        node.style.left = '';
        node.style.top = '';
        node.style.right = '';
        node.style.bottom = '';
        return;
      }
      node.classList.add('custom-pos');
      node.style.right = 'auto';
      node.style.bottom = 'auto';
      const rect = node.getBoundingClientRect();
      const maxX = Math.max(8, vw - (rect.width || 60) - 8);
      const maxY = Math.max(8, vh - (rect.height || 50) - 8);
      const left = Math.max(8, Math.min(maxX, saved.left));
      const top = Math.max(8, Math.min(maxY, saved.top));
      node.style.left = `${left}px`;
      node.style.top = `${top}px`;
    });
  }

  function resetCustomUiPositions(onlyIds = null) {
    if (onlyIds) {
      onlyIds.forEach((id) => { delete state.uiPositions[id]; });
    } else {
      state.uiPositions = {};
    }
    localStorage.setItem('trpg3d_ui_pos', JSON.stringify(state.uiPositions));
    applyCustomUiPositions();
  }

  function setLayoutEditMode(enabled) {
    state.layoutEditMode = Boolean(enabled);
    document.body.classList.toggle('layout-edit-mode', state.layoutEditMode);
    el.layoutEditBar.classList.toggle('hidden', !state.layoutEditMode);
    if (state.layoutEditMode) {
      el.topDrawer.classList.add('hidden');
      el.logDrawer.classList.add('hidden');
      el.topArrow.textContent = '▼';
      if (el.resultBanner.classList.contains('hidden')) {
        el.resultBanner.setAttribute('data-temp-shown', '1');
        el.resultBanner.classList.remove('hidden');
      }
    } else {
      if (el.resultBanner.getAttribute('data-temp-shown') === '1') {
        el.resultBanner.removeAttribute('data-temp-shown');
        el.resultBanner.classList.add('hidden');
      }
    }
  }

  DRAG_IDS.forEach((id) => {
    const node = document.getElementById(id);
    if (!node) return;
    let dragInfo = null;
    node.addEventListener('pointerdown', (e) => {
      if (!state.layoutEditMode) return;
      e.preventDefault();
      e.stopPropagation();
      const rect = node.getBoundingClientRect();
      node.classList.add('custom-pos');
      node.style.right = 'auto';
      node.style.bottom = 'auto';
      node.style.left = `${rect.left}px`;
      node.style.top = `${rect.top}px`;
      dragInfo = { pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, origLeft: rect.left, origTop: rect.top, width: rect.width, height: rect.height };
      try { node.setPointerCapture(e.pointerId); } catch (_) {}
    });
    node.addEventListener('pointermove', (e) => {
      if (!dragInfo || e.pointerId !== dragInfo.pointerId) return;
      e.preventDefault();
      const maxX = Math.max(8, window.innerWidth - dragInfo.width - 8);
      const maxY = Math.max(8, window.innerHeight - dragInfo.height - 8);
      const left = Math.round(Math.max(8, Math.min(maxX, dragInfo.origLeft + (e.clientX - dragInfo.startX))));
      const top = Math.round(Math.max(8, Math.min(maxY, dragInfo.origTop + (e.clientY - dragInfo.startY))));
      node.style.left = `${left}px`;
      node.style.top = `${top}px`;
      state.uiPositions[id] = { left, top };
    });
    const endDrag = (e) => {
      if (!dragInfo || e.pointerId !== dragInfo.pointerId) return;
      dragInfo = null;
      localStorage.setItem('trpg3d_ui_pos', JSON.stringify(state.uiPositions));
    };
    node.addEventListener('pointerup', endDrag);
    node.addEventListener('pointercancel', endDrag);
  });
  window.addEventListener('resize', applyCustomUiPositions);

  // --- UI Bindings ---
  el.btnToggleHand.addEventListener('click', () => {
    const order = ['split', 'right', 'left'];
    state.handMode = order[(order.indexOf(state.handMode) + 1) % order.length];
    localStorage.setItem('trpg3d_hand', state.handMode);
    resetCustomUiPositions(['joystick-dock', 'action-dock']);
    applyHandModeUI();
    const hints = { split: '双手模式：左摇杆 · 右跳蹲', right: '全右手模式：摇杆与跳蹲全在右', left: '全左手模式：摇杆与跳蹲全在左' };
    showToast(hints[state.handMode]);
  });

  el.btnHideUi.addEventListener('click', () => toggleUiHidden(true));
  el.btnShowUi.addEventListener('click', () => toggleUiHidden(false));
  el.btnEditLayout.addEventListener('click', () => setLayoutEditMode(true));
  el.btnDoneLayout.addEventListener('click', () => {
    setLayoutEditMode(false);
    showToast('已保存自定义 UI 位置');
  });
  el.btnResetLayout.addEventListener('click', () => {
    resetCustomUiPositions();
    showToast('已恢复默认 UI 位置');
  });
  el.btnDrawerResetLayout.addEventListener('click', () => {
    resetCustomUiPositions();
    showToast('已重置 UI 位置');
  });

  el.btnTopDrawer.addEventListener('click', () => {
    const open = el.topDrawer.classList.toggle('hidden');
    el.topArrow.textContent = open ? '▼' : '▲';
    el.btnTopDrawer.setAttribute('aria-expanded', String(!open));
    if (!open) {
      el.logDrawer.classList.add('hidden');
      el.mediaDrawer.classList.add('hidden');
    }
  });

  el.btnToggleLog.addEventListener('click', () => {
    const hidden = el.logDrawer.classList.toggle('hidden');
    if (!hidden) {
      el.topDrawer.classList.add('hidden');
      el.mediaDrawer.classList.add('hidden');
      el.topArrow.textContent = '▼';
    }
  });

  el.btnToggleMedia.addEventListener('click', () => {
    const hidden = el.mediaDrawer.classList.toggle('hidden');
    if (!hidden) {
      el.topDrawer.classList.add('hidden');
      el.logDrawer.classList.add('hidden');
      el.topArrow.textContent = '▼';
    }
  });

  el.btnCollapseDice.addEventListener('click', () => {
    el.dicePopup.classList.add('hidden');
    el.btnExpandDice.classList.remove('hidden');
    requestAnimationFrame(applyCustomUiPositions);
  });
  el.btnExpandDice.addEventListener('click', () => {
    el.dicePopup.classList.remove('hidden');
    el.btnExpandDice.classList.add('hidden');
    requestAnimationFrame(applyCustomUiPositions);
  });

  el.btnToggleView.addEventListener('click', toggleViewMode);
  el.btnClearLog.addEventListener('click', () => { el.rollLogList.innerHTML = '<li class="log-empty">记录已清空</li>'; });

  function verifyHostSecret() {
    const code = (el.hostSecretInput.value || '').trim().toUpperCase();
    if (code === HOST_SECRET) {
      state.isHost = true;
      localStorage.setItem('trpg3d_host', HOST_SECRET);
      el.hostSecretInput.value = '';
      applyHostUI();
      showToast('房主权限已解锁，可切图与禁骰');
    } else {
      showToast('秘令不正确');
    }
  }
  el.btnVerifyHost.addEventListener('click', verifyHostSecret);
  el.hostSecretInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') verifyHostSecret();
  });
  el.btnLockHost.addEventListener('click', () => {
    state.isHost = false;
    localStorage.removeItem('trpg3d_host');
    const url = new URL(window.location.href);
    if (url.searchParams.has('host')) {
      url.searchParams.delete('host');
      window.history.replaceState({}, '', url);
    }
    applyHostUI();
    showToast('已退出房主模式');
  });
  document.querySelectorAll('[data-map]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!state.isHost) { showToast('仅房主可切换地图'); return; }
      const mapId = btn.getAttribute('data-map');
      applyMapUI(mapId, true);
      const names = { seaside: '海滨别墅', forest: '森林木屋', mono: '黑白极简' };
      showToast(`已切换为${names[mapId] || mapId}`);
    });
  });

  el.btnBanAllDice.addEventListener('click', () => {
    if (!state.isHost) { showToast('仅房主可操作'); return; }
    state.banAllDice = !state.banAllDice;
    applyDiceBanUI();
    updateRoster();
    broadcastBanState();
    showToast(state.banAllDice ? '已开启全体禁骰（房主除外）' : '已取消全体禁骰');
  });
  el.hostBanList.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-ban-id]');
    if (!btn || !state.isHost) return;
    const targetId = btn.getAttribute('data-ban-id');
    if (state.bannedPlayers.has(targetId)) {
      state.bannedPlayers.delete(targetId);
    } else {
      state.bannedPlayers.add(targetId);
    }
    applyDiceBanUI();
    updateRoster();
    broadcastBanState();
  });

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
      const sides = Number(btn.getAttribute('data-sides')) || 20;
      state.handDieSides = sides;
      if (!state.holdingDie && el.btnGrabDie) el.btnGrabDie.textContent = `拿D${sides}`;
      const f = `${state.qty}d${sides}`;
      el.formulaInput.value = f;
      triggerRoll(f);
    });
  });

  if (el.btnCycleHandDie) {
    const HAND_DICE_ORDER = [4, 6, 8, 10, 12, 20, 100];
    el.btnCycleHandDie.addEventListener('click', () => {
      const curIdx = HAND_DICE_ORDER.indexOf(state.handDieSides);
      const nextSides = HAND_DICE_ORDER[(curIdx + 1) % HAND_DICE_ORDER.length];
      state.handDieSides = nextSides;
      if (state.holdingDie) {
        World3D.grabDieForHand(nextSides);
      } else {
        if (el.btnGrabDie) el.btnGrabDie.textContent = `拿D${nextSides}`;
        showToast(`手抛骰子已切换为 D${nextSides}`);
      }
    });
  }

  function toggleGuestMediaPerm() {
    if (!state.isHost) return;
    state.allowGuestMedia = !state.allowGuestMedia;
    applyHostUI();
    broadcastMessage({ type: 'media_perm', senderId: clientId, allow: state.allowGuestMedia, ts: Date.now() });
    showToast(state.allowGuestMedia ? '已允许全员查看并操控影音' : '已设为仅房主可操控影音');
  }
  if (el.btnHostAllowMedia) el.btnHostAllowMedia.addEventListener('click', toggleGuestMediaPerm);
  if (el.btnToggleGuestMedia) el.btnToggleGuestMedia.addEventListener('click', toggleGuestMediaPerm);

  if (el.btnViewScreen) {
    el.btnViewScreen.addEventListener('click', () => {
      if (state.viewMode === 'screen') {
        state.viewMode = 'third';
        el.viewModeLabel.textContent = '第三人称';
        el.btnViewScreen.textContent = '看大屏';
        el.btnViewScreen.classList.remove('active');
        showToast('已返回玩家视角');
      } else {
        state.viewMode = 'screen';
        el.viewModeLabel.textContent = '大屏视角';
        el.btnViewScreen.textContent = '回视角';
        el.btnViewScreen.classList.add('active');
        el.mediaDrawer.classList.add('hidden');
        showToast('已切换为大屏幕视角');
      }
    });
  }

  if (el.guestMusicUnlock) {
    el.guestMusicUnlock.addEventListener('click', () => {
      const targetTime = state.music.playing
        ? state.music.offsetSec + Math.max(0, (Date.now() - state.music.playAtMs) / 1000)
        : state.music.offsetSec;
      try { musicAudio.currentTime = targetTime; } catch (_) {}
      musicAudio.play().then(() => {
        el.guestMusicUnlock.classList.add('hidden');
        if (el.btnMusicUnlock) el.btnMusicUnlock.classList.add('hidden');
        showToast('已同步收听房间音乐');
      }).catch(() => showToast('音频加载中，请稍候再试'));
    });
  }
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
    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete('host');
    try { await navigator.clipboard.writeText(cleanUrl.toString()); showToast('已复制邀请链接（不含房主秘令）'); }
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

  let lastSent = { x: state.pos.x, y: 0, z: state.pos.z, yaw: state.yaw, moving: false, crouching: false, sitting: false, ts: 0 };
  setInterval(() => {
    const now = Date.now();
    const moved =
      Math.abs(state.pos.x - lastSent.x) > 0.03 ||
      Math.abs(state.pos.y - lastSent.y) > 0.03 ||
      Math.abs(state.pos.z - lastSent.z) > 0.03 ||
      Math.abs(state.yaw - lastSent.yaw) > 0.04 ||
      state.isMoving !== lastSent.moving ||
      state.crouching !== lastSent.crouching ||
      state.sitting !== lastSent.sitting;

    if (moved || now - lastSent.ts > 2500) {
      broadcastState('move');
      lastSent = { x: state.pos.x, y: state.pos.y, z: state.pos.z, yaw: state.yaw, moving: state.isMoving, crouching: state.crouching, sitting: state.sitting, ts: now };
    }
    updateRoster();
  }, 100);

  function applyDiceStyleUI(styleId) {
    const found = DICE_STYLES.find((s) => s.id === styleId) || DICE_STYLES[0];
    state.diceStyle = found.id;
    localStorage.setItem('trpg3d_dice_style', found.id);
    el.btnCycleDiceStyle.textContent = found.name;
    el.diceStyleGrid.querySelectorAll('[data-dice-style]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-dice-style') === found.id);
    });
  }

  el.diceStyleGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-dice-style]');
    if (!btn) return;
    applyDiceStyleUI(btn.getAttribute('data-dice-style'));
    showToast(`骰子材质已切换为：${DICE_STYLES.find((s) => s.id === state.diceStyle).name}`);
  });
  el.btnCycleDiceStyle.addEventListener('click', () => {
    const idx = DICE_STYLES.findIndex((s) => s.id === state.diceStyle);
    const next = DICE_STYLES[(idx + 1) % DICE_STYLES.length];
    applyDiceStyleUI(next.id);
    showToast(`骰子材质：${next.name}`);
  });
  el.btnRefreshScene.addEventListener('click', () => {
    World3D.refreshGraphics();
    showToast('画面与纹理已刷新');
  });

  // --- Music Player (Cloudflare Worker NetEase + Direct Audio + 3D Coastal Lyrics + Personal Volume) ---
  const musicAudio = new Audio();
  musicAudio.crossOrigin = 'anonymous';
  musicAudio.preload = 'auto';

  let musicAudioCtx = null;
  let musicAnalyser = null;
  let musicSourceNode = null;
  let musicFreqBuf = null;
  let smoothBass = 0;
  let smoothMid = 0;
  let proxyRetryUrl = '';

  function ensureMusicAnalyser() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!musicAudioCtx) {
      musicAudioCtx = new AudioCtx();
    }
    if (musicAudioCtx.state === 'suspended') {
      musicAudioCtx.resume().catch(() => {});
    }
    if (!musicSourceNode) {
      try {
        musicSourceNode = musicAudioCtx.createMediaElementSource(musicAudio);
        musicAnalyser = musicAudioCtx.createAnalyser();
        musicAnalyser.fftSize = 128;
        musicAnalyser.smoothingTimeConstant = 0.78;
        musicSourceNode.connect(musicAnalyser);
        musicAnalyser.connect(musicAudioCtx.destination);
        musicFreqBuf = new Uint8Array(musicAnalyser.frequencyBinCount);
      } catch (_) {}
    }
  }

  musicAudio.addEventListener('play', ensureMusicAnalyser);
  musicAudio.addEventListener('error', () => {
    const curSrc = musicAudio.src || '';
    const base = getProxyBase();
    if (curSrc && !curSrc.includes('/proxy?url=') && curSrc !== proxyRetryUrl && base) {
      proxyRetryUrl = curSrc;
      const proxied = `${base}/proxy?url=${encodeURIComponent(curSrc)}`;
      state.music.url = proxied;
      musicAudio.src = proxied;
      if (state.music.playing) musicAudio.play().catch(() => {});
    }
  });

  const smoothBins = new Array(16).fill(0);
  function updateAudioBeatLoop() {
    if (musicAnalyser && musicFreqBuf && !musicAudio.paused && !musicAudio.ended) {
      musicAnalyser.getByteFrequencyData(musicFreqBuf);
      let bassSum = 0;
      for (let i = 0; i < 6; i++) bassSum += musicFreqBuf[i] || 0;
      let midSum = 0;
      for (let i = 6; i < 20; i++) midSum += musicFreqBuf[i] || 0;
      const rawBass = Math.min(1, (bassSum / (6 * 255)) * 1.35);
      const rawMid = Math.min(1, (midSum / (14 * 255)) * 1.35);
      smoothBass = smoothBass * 0.72 + rawBass * 0.28;
      smoothMid = smoothMid * 0.76 + rawMid * 0.24;
      for (let b = 0; b < 16; b++) {
        const v = Math.min(1, ((musicFreqBuf[b * 2] || 0) + (musicFreqBuf[b * 2 + 1] || 0)) / (2 * 255) * 1.25);
        smoothBins[b] = smoothBins[b] * 0.65 + v * 0.35;
      }
    } else {
      smoothBass *= 0.88;
      smoothMid *= 0.88;
      for (let b = 0; b < 16; b++) smoothBins[b] *= 0.86;
    }
    World3D.setAudioBeat(smoothBass, smoothMid, smoothBins);
    requestAnimationFrame(updateAudioBeatLoop);
  }
  requestAnimationFrame(updateAudioBeatLoop);

  const screenVideoEl = document.createElement('video');
  screenVideoEl.crossOrigin = 'anonymous';
  screenVideoEl.playsInline = true;
  screenVideoEl.loop = false;

  function applyLocalVolume(volVal) {
    const v = Math.max(0, Math.min(100, Number(volVal) || 0));
    state.localVolume = v;
    localStorage.setItem('trpg3d_volume', String(v));
    el.localVolumeSlider.value = String(v);
    el.localVolumeLabel.textContent = `${v}%`;
    musicAudio.volume = v / 100;
    screenVideoEl.volume = v / 100;
    el.screenModalVideo.volume = v / 100;
  }
  el.localVolumeSlider.addEventListener('input', (e) => applyLocalVolume(e.target.value));
  applyLocalVolume(state.localVolume);

  function formatTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '00:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function parseLrc(lrcStr) {
    if (!lrcStr) return [];
    const lines = [];
    const re = /\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\](.*)/;
    String(lrcStr).split(/\r?\n/).forEach((raw) => {
      const m = raw.match(re);
      if (!m) return;
      const min = parseInt(m[1], 10);
      const sec = parseInt(m[2], 10);
      const ms = m[3] ? parseInt(m[3].padEnd(3, '0').slice(0, 3), 10) : 0;
      const text = m[4].trim();
      if (text) lines.push({ time: min * 60 + sec + ms / 1000, text });
    });
    lines.sort((a, b) => a.time - b.time);
    return lines;
  }

  let isSeeking = false;
  function updateProgressUI() {
    const cur = musicAudio.currentTime || 0;
    const dur = musicAudio.duration || 0;
    if (el.musicTimeCur) el.musicTimeCur.textContent = formatTime(cur);
    if (el.musicTimeDur) el.musicTimeDur.textContent = formatTime(dur);
    if (el.musicSeekSlider && !isSeeking) {
      el.musicSeekSlider.value = dur > 0 ? String(Math.round((cur / dur) * 1000)) : '0';
    }
  }

  if (el.musicSeekSlider) {
    el.musicSeekSlider.addEventListener('input', () => {
      isSeeking = true;
      const dur = musicAudio.duration || 0;
      if (dur > 0 && el.musicTimeCur) {
        el.musicTimeCur.textContent = formatTime((Number(el.musicSeekSlider.value) / 1000) * dur);
      }
    });
    const commitSeek = () => {
      if (!isSeeking) return;
      isSeeking = false;
      const dur = musicAudio.duration || 0;
      if (!canUseMedia()) {
        showToast('房主暂未开放全员影音控制');
        updateProgressUI();
        return;
      }
      if (dur > 0) {
        const target = (Number(el.musicSeekSlider.value) / 1000) * dur;
        try { musicAudio.currentTime = target; } catch (_) {}
        state.music.offsetSec = target;
        state.music.playAtMs = Date.now();
        broadcastMusicSync();
        updateLyricsTicker();
      }
    };
    el.musicSeekSlider.addEventListener('change', commitSeek);
    el.musicSeekSlider.addEventListener('pointerup', commitSeek);
  }

  function findZhTranslation(tlines, curTime, curText) {
    if (!tlines || tlines.length === 0) return '';
    let best = null;
    for (let i = 0; i < tlines.length; i++) {
      if (Math.abs(tlines[i].time - curTime) <= 0.85) {
        best = tlines[i].text;
        break;
      }
      if (tlines[i].time <= curTime + 0.15) best = tlines[i].text;
    }
    return best && best !== curText ? best : '';
  }

  function updateLyricsTicker() {
    updateProgressUI();
    if (!state.music.url) {
      if (el.mediaLyricCur) el.mediaLyricCur.textContent = '歌词将在这里与大屏幕同步滚动';
      if (el.mediaLyricSub) el.mediaLyricSub.textContent = '外语歌曲自动附带中文翻译（若曲库提供）';
      World3D.update3DLyrics('', '', false);
      return;
    }
    const lines = state.music.lines;
    const tlines = state.music.tlines;
    if (!lines || lines.length === 0) {
      const main = state.music.title || '正在播放';
      const sub = state.music.artist || '暂无同步歌词（纯音乐/Live）';
      if (el.mediaLyricCur) el.mediaLyricCur.textContent = main;
      if (el.mediaLyricSub) el.mediaLyricSub.textContent = sub;
      World3D.update3DLyrics(main, sub, state.lyrics3dEnabled && state.music.playing);
      return;
    }
    const t = musicAudio.currentTime || 0;
    let idx = -1;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].time <= t + 0.15) idx = i;
      else break;
    }
    const cur = idx >= 0 ? lines[idx].text : (state.music.title || '');
    const zh = idx >= 0 ? findZhTranslation(tlines, lines[idx].time, cur) : '';
    const nxt = idx + 1 < lines.length ? lines[idx + 1].text : '';
    const subLine = zh || nxt;

    if (el.mediaLyricCur) el.mediaLyricCur.textContent = cur;
    if (el.mediaLyricSub) el.mediaLyricSub.textContent = subLine || '♪';

    if (state.lyrics3dEnabled) {
      const lStart = idx >= 0 ? lines[idx].time : 0;
      const lEnd = (idx >= 0 && idx + 1 < lines.length)
        ? lines[idx + 1].time
        : (musicAudio.duration && musicAudio.duration > lStart ? Math.min(lStart + 8, musicAudio.duration) : lStart + 5);
      World3D.update3DLyrics(cur, subLine, state.music.playing || t > 0, idx >= 0 ? { lineStart: lStart, lineEnd: lEnd, curTime: t } : null);
    } else {
      World3D.update3DLyrics('', '', false, null);
    }
  }
  setInterval(updateLyricsTicker, 80);

  function broadcastMusicSync() {
    if (!canUseMedia()) return;
    broadcastMessage({
      type: 'music_sync',
      senderId: clientId,
      title: state.music.title,
      artist: state.music.artist,
      url: state.music.url,
      lrc: state.music.lrc,
      tlrc: state.music.tlrc || '',
      playing: state.music.playing,
      offsetSec: Number((musicAudio.currentTime || state.music.offsetSec || 0).toFixed(2)),
      playAtMs: Date.now(),
      ts: Date.now()
    });
  }

  function startMusicLocally(track, isRemote = false) {
    const urlChanged = state.music.url !== track.url;
    state.music.title = track.title || '未命名曲目';
    state.music.artist = track.artist || '';
    state.music.url = track.url || '';
    state.music.lrc = track.lrc || '';
    state.music.tlrc = track.tlrc || '';
    state.music.lines = parseLrc(state.music.lrc);
    state.music.tlines = parseLrc(state.music.tlrc);
    state.music.playing = Boolean(track.playing);
    state.music.offsetSec = Number(track.offsetSec) || 0;
    state.music.playAtMs = Number(track.playAtMs) || Date.now();

    el.musicTitle.textContent = state.music.title || '未播放音乐';
    el.musicArtist.textContent = state.music.artist || '房间同步音乐';
    el.btnMusicPlayPause.textContent = state.music.playing ? '⏸ 暂停' : '▶ 播放';
    if (el.npCover) el.npCover.classList.toggle('playing', state.music.playing && Boolean(state.music.url));

    if (!state.music.url) {
      musicAudio.pause();
      if (el.guestMusicUnlock) el.guestMusicUnlock.classList.add('hidden');
      World3D.update3DLyrics('', '', false);
      updateProgressUI();
      return;
    }
    if (urlChanged) {
      musicAudio.src = state.music.url;
    }
    const targetTime = state.music.playing
      ? state.music.offsetSec + Math.max(0, (Date.now() - state.music.playAtMs) / 1000)
      : state.music.offsetSec;
    if (Math.abs((musicAudio.currentTime || 0) - targetTime) > 0.85) {
      try { musicAudio.currentTime = targetTime; } catch (_) {}
    }
    if (state.music.playing) {
      musicAudio.play().then(() => {
        el.btnMusicUnlock.classList.add('hidden');
        if (el.guestMusicUnlock) el.guestMusicUnlock.classList.add('hidden');
      }).catch(() => {
        el.btnMusicUnlock.classList.remove('hidden');
        if (el.guestMusicUnlock && !canUseMedia()) el.guestMusicUnlock.classList.remove('hidden');
        if (isRemote) showToast('点击「收听房间音乐」解锁声音');
      });
    } else {
      musicAudio.pause();
      el.btnMusicUnlock.classList.add('hidden');
      if (el.guestMusicUnlock) el.guestMusicUnlock.classList.add('hidden');
    }
    updateLyricsTicker();
  }

  function applyIncomingMusic(msg) {
    startMusicLocally(msg, true);
  }

  if (el.btnCloseMedia) {
    el.btnCloseMedia.addEventListener('click', () => {
      el.mediaDrawer.classList.add('hidden');
    });
  }

  el.btnMusicUnlock.addEventListener('click', () => {
    const targetTime = state.music.playing
      ? state.music.offsetSec + Math.max(0, (Date.now() - state.music.playAtMs) / 1000)
      : state.music.offsetSec;
    try { musicAudio.currentTime = targetTime; } catch (_) {}
    musicAudio.play().then(() => {
      el.btnMusicUnlock.classList.add('hidden');
      showToast('已同步收听房间音乐');
    }).catch(() => showToast('音频加载中，请稍候再试'));
  });

  el.btnMusicPlayPause.addEventListener('click', () => {
    if (!canUseMedia()) { showToast('房主暂未开放全员影音控制'); return; }
    if (!state.music.url) { showToast('请先选择歌曲或填入音频直链'); return; }
    state.music.playing = !state.music.playing;
    state.music.offsetSec = musicAudio.currentTime || 0;
    state.music.playAtMs = Date.now();
    startMusicLocally(state.music, false);
    broadcastMusicSync();
  });

  function stepTrack(delta) {
    if (!canUseMedia()) { showToast('房主暂未开放全员影音控制'); return; }
    const rows = Array.from(el.ncmTrackList.querySelectorAll('[data-song-id]'));
    if (rows.length === 0) { showToast('当前列表没有可切换的歌曲'); return; }
    const nextIdx = (state.currentTrackIdx + delta + rows.length) % rows.length;
    state.currentTrackIdx = nextIdx;
    const playBtn = rows[nextIdx].querySelector('[data-play-song]');
    if (playBtn) playBtn.click();
  }
  if (el.btnMusicPrev) el.btnMusicPrev.addEventListener('click', () => stepTrack(-1));
  if (el.btnMusicNext) el.btnMusicNext.addEventListener('click', () => stepTrack(1));
  function renderBiliPartsUI() {
    if (!el.biliPartsBox || !el.biliPartsList) return;
    if (!state.biliParts || state.biliParts.length <= 1) {
      el.biliPartsBox.classList.add('hidden');
      el.biliPartsList.innerHTML = '';
      return;
    }
    el.biliPartsBox.classList.remove('hidden');
    if (el.biliPartsTitle) {
      el.biliPartsTitle.textContent = `分P选集 (P${state.biliPartIdx + 1}/${state.biliParts.length})`;
    }
    el.biliPartsList.innerHTML = state.biliParts.map((pt, idx) => {
      const pNum = pt.page || (idx + 1);
      const pTitle = pt.part || pt.title || `第${pNum}P`;
      const act = idx === state.biliPartIdx ? ' active' : '';
      return `<button type="button" class="bili-part-chip${act}" data-bili-pidx="${idx}" title="P${pNum} ${escapeHtml(pTitle)}">P${pNum} ${escapeHtml(pTitle)}</button>`;
    }).join('');
  }

  async function playBiliPartAt(partIdx) {
    if (!state.biliCurrentBvid || !state.biliParts.length) return;
    const idx = Math.max(0, Math.min(state.biliParts.length - 1, partIdx));
    const partObj = state.biliParts[idx];
    const pNum = partObj?.page || (idx + 1);
    const cidParam = partObj?.cid ? `&cid=${encodeURIComponent(partObj.cid)}` : '';
    const partLabel = partObj?.part || partObj?.title || `P${pNum}`;
    const displayTitle = state.biliParts.length > 1
      ? `${state.biliCurrentBaseTitle} [P${pNum} ${partLabel}]`
      : state.biliCurrentBaseTitle;

    try {
      showToast(`正在加载 P${pNum}：${String(partLabel).slice(0, 18)}...`);
      const [uRes, lyrObj] = await Promise.all([
        fetchJsonWithTimeout(`${getProxyBase()}/bili/url?bvid=${encodeURIComponent(state.biliCurrentBvid)}&p=${pNum}${cidParam}`, {}, 10000),
        fetchNcmLyricByQuery(partLabel || state.biliCurrentBaseTitle, state.biliCurrentArtist)
      ]);
      if (!uRes?.url) { showToast(`P${pNum} 暂无可用音频流`); return; }
      state.biliPartIdx = idx;
      renderBiliPartsUI();
      const base = getProxyBase();
      const playUrl = base ? `${base}/proxy?url=${encodeURIComponent(uRes.url)}` : uRes.url;
      startMusicLocally({
        title: displayTitle,
        artist: state.biliCurrentArtist,
        url: playUrl,
        lrc: lyrObj.lrc || '',
        tlrc: lyrObj.tlrc || '',
        playing: true,
        offsetSec: 0,
        playAtMs: Date.now()
      }, false);
      broadcastMusicSync();
      showToast(`全房播放（P${pNum}/${state.biliParts.length}）：${String(partLabel).slice(0, 18)}`);
    } catch (err) {
      showToast(`切换分P失败：${err.message}`);
    }
  }

  if (el.biliPartsList) {
    el.biliPartsList.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-bili-pidx]');
      if (!chip || !canUseMedia()) return;
      playBiliPartAt(Number(chip.getAttribute('data-bili-pidx')) || 0);
    });
  }
  if (el.btnBiliAutoNextP) {
    el.btnBiliAutoNextP.addEventListener('click', () => {
      state.biliAutoNextP = !state.biliAutoNextP;
      el.btnBiliAutoNextP.classList.toggle('active', state.biliAutoNextP);
      el.btnBiliAutoNextP.textContent = `自动连播下一P：${state.biliAutoNextP ? '开' : '关'}`;
    });
  }

  musicAudio.addEventListener('ended', () => {
    if (!canUseMedia()) return;
    if (state.biliAutoNextP && state.biliCurrentBvid && state.biliParts.length > 1 && state.biliPartIdx + 1 < state.biliParts.length) {
      playBiliPartAt(state.biliPartIdx + 1);
      return;
    }
    if (el.ncmTrackList.querySelectorAll('[data-song-id]').length > 0) {
      stepTrack(1);
    }
  });

  el.btnToggle3dLyrics.addEventListener('click', () => {
    state.lyrics3dEnabled = !state.lyrics3dEnabled;
    el.btnToggle3dLyrics.classList.toggle('active', state.lyrics3dEnabled);
    updateLyricsTicker();
  });

  // Apply custom music player + Big Screen palettes independently
  const MUSIC_CARD_THEMES = {
    ocean:  { bg1: '#0b2545', bg2: '#134074', accent: '#2dd4bf', accentInk: '#042f2e', text: '#f8fafc', sub: 'rgba(226,232,240,0.80)', panel: 'rgba(255,255,255,0.09)', border: 'rgba(94,234,212,0.34)' },
    sunset: { bg1: '#3b1530', bg2: '#7a2e42', accent: '#fbbf24', accentInk: '#3b1506', text: '#fff7ed', sub: 'rgba(255,237,213,0.80)', panel: 'rgba(255,255,255,0.09)', border: 'rgba(251,191,36,0.36)' },
    forest: { bg1: '#0d2920', bg2: '#1d523f', accent: '#6ee7b7', accentInk: '#052e16', text: '#f0fdf4', sub: 'rgba(209,250,229,0.80)', panel: 'rgba(255,255,255,0.09)', border: 'rgba(110,231,183,0.34)' },
    sakura: { bg1: '#351c36', bg2: '#5f3159', accent: '#f9a8d4', accentInk: '#4a044e', text: '#fdf2f8', sub: 'rgba(252,231,243,0.80)', panel: 'rgba(255,255,255,0.09)', border: 'rgba(249,168,212,0.36)' },
    aurora: { bg1: '#141e42', bg2: '#25356e', accent: '#a78bfa', accentInk: '#1e1b4b', text: '#f8fafc', sub: 'rgba(224,231,255,0.80)', panel: 'rgba(255,255,255,0.09)', border: 'rgba(167,139,250,0.36)' },
    ivory:  { bg1: '#f4f7fa', bg2: '#dde6f0', accent: '#0284c7', accentInk: '#ffffff', text: '#0f172a', sub: 'rgba(30,41,59,0.72)',    panel: 'rgba(15,23,42,0.06)',    border: 'rgba(2,132,199,0.28)' }
  };
  const MUSIC_CARD_BARS = {
    aqua:    ['#38bdf8', '#2dd4bf'],
    coral:   ['#fb7185', '#fbbf24'],
    emerald: ['#34d399', '#a3e635'],
    rose:    ['#f472b6', '#c084fc'],
    neon:    ['#22d3ee', '#a78bfa'],
    pearl:   ['#ffffff', '#94a3b8'],
    slate:   ['#0284c7', '#334155']
  };

  function applyMusicPaletteUI() {
    const t = MUSIC_CARD_THEMES[state.musicTheme] || MUSIC_CARD_THEMES.ocean;
    const b = MUSIC_CARD_BARS[state.barTheme] || MUSIC_CARD_BARS.aqua;
    if (el.nowPlayingCard) {
      el.nowPlayingCard.style.setProperty('--mp-bg1', t.bg1);
      el.nowPlayingCard.style.setProperty('--mp-bg2', t.bg2);
      el.nowPlayingCard.style.setProperty('--mp-accent', t.accent);
      el.nowPlayingCard.style.setProperty('--mp-accent-ink', t.accentInk);
      el.nowPlayingCard.style.setProperty('--mp-text', t.text);
      el.nowPlayingCard.style.setProperty('--mp-sub', t.sub);
      el.nowPlayingCard.style.setProperty('--mp-panel', t.panel);
      el.nowPlayingCard.style.setProperty('--mp-border', t.border);
      el.nowPlayingCard.style.setProperty('--mp-lyric', state.lyricColor || (state.musicTheme === 'ivory' ? '#0f172a' : '#ffffff'));
      el.nowPlayingCard.style.setProperty('--mp-bar1', b[0]);
      el.nowPlayingCard.style.setProperty('--mp-bar2', b[1]);
    }
    if (el.musicThemeSwatches) {
      el.musicThemeSwatches.querySelectorAll('[data-music-theme]').forEach((btn) => {
        btn.classList.toggle('active', btn.getAttribute('data-music-theme') === state.musicTheme);
      });
    }
    if (el.lyricColorSwatches) {
      el.lyricColorSwatches.querySelectorAll('[data-lyric-color]').forEach((btn) => {
        btn.classList.toggle('active', btn.getAttribute('data-lyric-color') === state.lyricColor);
      });
    }
    if (el.barColorSwatches) {
      el.barColorSwatches.querySelectorAll('[data-bar-theme]').forEach((btn) => {
        btn.classList.toggle('active', btn.getAttribute('data-bar-theme') === state.barTheme);
      });
    }
    if (state.music.url) updateLyricsTicker();
  }

  if (el.musicThemeSwatches) {
    el.musicThemeSwatches.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-music-theme]');
      if (!btn) return;
      state.musicTheme = btn.getAttribute('data-music-theme');
      localStorage.setItem('trpg3d_music_theme', state.musicTheme);
      // Auto-pick readable default lyric ink when toggling light ivory vs dark themes
      if (state.musicTheme === 'ivory' && state.lyricColor === '#ffffff') {
        state.lyricColor = '#0f172a';
        localStorage.setItem('trpg3d_lyric_color', state.lyricColor);
      } else if (state.musicTheme !== 'ivory' && state.lyricColor === '#0f172a') {
        state.lyricColor = '#ffffff';
        localStorage.setItem('trpg3d_lyric_color', state.lyricColor);
      }
      applyMusicPaletteUI();
    });
  }
  if (el.lyricColorSwatches) {
    el.lyricColorSwatches.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-lyric-color]');
      if (!btn) return;
      state.lyricColor = btn.getAttribute('data-lyric-color');
      localStorage.setItem('trpg3d_lyric_color', state.lyricColor);
      applyMusicPaletteUI();
    });
  }
  if (el.barColorSwatches) {
    el.barColorSwatches.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-bar-theme]');
      if (!btn) return;
      state.barTheme = btn.getAttribute('data-bar-theme');
      localStorage.setItem('trpg3d_bar_theme', state.barTheme);
      applyMusicPaletteUI();
    });
  }
  applyMusicPaletteUI();

  // --- Cloudflare Worker NetEase Cloud Music Integration ---
  el.ncmWorkerUrl.value = state.ncmWorkerUrl;
  el.ncmWorkerUrl.addEventListener('input', () => {
    state.ncmWorkerUrl = el.ncmWorkerUrl.value.trim().replace(/\/$/, '');
    localStorage.setItem('trpg3d_ncm_worker', state.ncmWorkerUrl);
  });

  function cleanNcmCookie(raw) {
    return String(raw || '')
      .split(/,(?=[^;]+=[^;]+)/)
      .map((part) => part.split(';')[0].trim())
      .filter((kv) => kv && !/^(Max-Age|Expires|Path|Domain|SameSite|HTTPOnly|Secure)=?/i.test(kv))
      .join('; ');
  }

  const NCM_DIRECT_FALLBACK = 'https://netease-cloud-music-api-beta-lyart.vercel.app';
  const FREE_NCM_CHARTS = [
    { id: '3778678', name: '热歌榜' },
    { id: '3779629', name: '新歌榜' },
    { id: '19723756', name: '飙升榜' }
  ];

  async function fetchJsonWithTimeout(url, opts = {}, timeoutMs = 8000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...opts, signal: ctrl.signal, cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  async function ncmFetch(path, opts = {}) {
    const proxyBase = state.ncmWorkerUrl.trim().replace(/\/$/, '');
    const endpoints = [];
    if (proxyBase) endpoints.push({ base: proxyBase, useHeader: true });
    if (!proxyBase || proxyBase !== NCM_DIRECT_FALLBACK) {
      endpoints.push({ base: NCM_DIRECT_FALLBACK, useHeader: false });
    }

    let lastErr = null;
    for (const ep of endpoints) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          if (ep.useHeader) {
            const headers = {};
            if (!opts.skipCookie && state.ncmCookie) headers['X-NCM-Cookie'] = state.ncmCookie;
            return await fetchJsonWithTimeout(ep.base + path, { headers }, 7500);
          }
          let directUrl = ep.base + path;
          if (!opts.skipCookie && state.ncmCookie) {
            const sep = directUrl.includes('?') ? '&' : '?';
            directUrl += `${sep}cookie=${encodeURIComponent(state.ncmCookie)}`;
          }
          return await fetchJsonWithTimeout(directUrl, {}, 7500);
        } catch (err) {
          lastErr = err;
          if (attempt === 0) await new Promise((r) => setTimeout(r, 250));
        }
      }
    }
    throw lastErr || new Error('网络请求失败');
  }

  function applyScreenPlaylist(title, tracks, activeTitle, broadcast = false) {
    screenVideoEl.pause();
    const compactTracks = (Array.isArray(tracks) ? tracks : []).slice(0, 14).map((t) => ({
      id: t.id,
      name: t.name || '未知歌曲',
      artist: t.artist || (t.ar || t.artists || []).map((a) => a.name).join('/') || '未知歌手'
    }));
    state.screen = {
      mode: 'playlist',
      text: '',
      imageData: '',
      videoUrl: '',
      playlistTitle: String(title || '房间歌单'),
      playlistTracks: compactTracks,
      playing: false,
      offsetSec: 0,
      playAtMs: 0
    };
    World3D.setBigScreenPlaylist(state.screen.playlistTitle, compactTracks, activeTitle || state.music.title);
    if (broadcast) {
      broadcastMessage({
        type: 'screen_playlist',
        senderId: clientId,
        title: state.screen.playlistTitle,
        tracks: compactTracks,
        activeTitle: activeTitle || state.music.title,
        ts: Date.now()
      });
    }
  }

  function isFavSong(songId) {
    return state.favSongs.some((s) => String(s.id) === String(songId));
  }

  function saveFavSongs() {
    try { localStorage.setItem('trpg3d_fav_songs', JSON.stringify(state.favSongs.slice(0, 80))); } catch (_) {}
  }

  function toggleFavSong(song) {
    const idx = state.favSongs.findIndex((s) => String(s.id) === String(song.id));
    if (idx >= 0) {
      state.favSongs.splice(idx, 1);
      showToast(`已取消收藏：${song.name}`);
    } else {
      state.favSongs.unshift({ id: song.id, name: song.name, artist: song.artist, streamUrl: song.streamUrl || '' });
      showToast(`已收藏：${song.name}`);
    }
    saveFavSongs();
    if (state.musicSource === 'fav') {
      renderNcmTracks(state.favSongs, `我的收藏 (${state.favSongs.length})`);
    } else {
      renderNcmTracks(state.ncmCurrentTracks, state.ncmCurrentPlaylistTitle);
    }
  }

  function broadcastRoomPlaylist() {
    broadcastMessage({ type: 'room_playlist_sync', senderId: clientId, list: state.roomPlaylist, ts: Date.now() });
  }

  function addToRoomPlaylist(song) {
    if (state.roomPlaylist.some((s) => String(s.id) === String(song.id))) {
      showToast(`已在同步歌单中：${song.name}`);
      return;
    }
    state.roomPlaylist.push({ id: song.id, name: song.name, artist: song.artist, streamUrl: song.streamUrl || '' });
    broadcastRoomPlaylist();
    showToast(`已加入同步歌单：${song.name}`);
    if (state.musicSource === 'roomlist') {
      renderNcmTracks(state.roomPlaylist, `同步歌单 (${state.roomPlaylist.length})`);
    }
  }

  function removeFromRoomPlaylist(songId) {
    const idx = state.roomPlaylist.findIndex((s) => String(s.id) === String(songId));
    if (idx >= 0) {
      const removed = state.roomPlaylist.splice(idx, 1)[0];
      broadcastRoomPlaylist();
      showToast(`已移出同步歌单：${removed.name}`);
      if (state.musicSource === 'roomlist') {
        renderNcmTracks(state.roomPlaylist, `同步歌单 (${state.roomPlaylist.length})`);
      }
    }
  }

  function renderNcmTracks(songs, listTitle) {
    if (listTitle) state.ncmCurrentPlaylistTitle = listTitle;
    if (!songs || songs.length === 0) {
      state.ncmCurrentTracks = [];
      const emptyMsg = state.musicSource === 'fav'
        ? '暂无收藏歌曲，点歌曲右侧 ☆ 即可收藏'
        : (state.musicSource === 'roomlist' ? '同步歌单暂无歌曲，点歌曲右侧 + 加入全房歌单' : '未找到相关歌曲');
      el.ncmTrackList.innerHTML = `<span class="ban-empty">${emptyMsg}</span>`;
      el.btnScreenPlaylist.classList.add('hidden');
      return;
    }
    state.ncmCurrentTracks = songs.slice(0, 25).map((s) => ({
      id: s.id,
      name: s.name || s.title || '未知歌曲',
      artist: s.artist || (s.ar || s.artists || []).map((a) => a.name).join('/') || '未知歌手',
      streamUrl: s.streamUrl || '',
      lrc: s.lrc || ''
    }));
    const inRoomList = state.musicSource === 'roomlist';
    el.ncmTrackList.innerHTML = state.ncmCurrentTracks.map((s) => {
      const streamAttr = s.streamUrl ? ` data-stream-url="${escapeHtml(s.streamUrl)}"` : '';
      const fav = isFavSong(s.id);
      const roomBtn = inRoomList
        ? `<button type="button" class="ncm-mini-btn" data-roomlist-remove="${escapeHtml(String(s.id))}" title="移出同步歌单">✕</button>`
        : `<button type="button" class="ncm-mini-btn" data-roomlist-add="${escapeHtml(String(s.id))}" title="加入房间同步歌单">＋</button>`;
      return `<div class="ncm-track-item" data-song-id="${escapeHtml(String(s.id))}" data-song-name="${escapeHtml(s.name)}" data-song-artist="${escapeHtml(s.artist)}"${streamAttr}>
        <div class="ncm-track-info" data-play-song="1"><strong>${escapeHtml(s.name)}</strong><span>${escapeHtml(s.artist)}</span></div>
        <div class="ncm-track-actions">
          <button type="button" class="ncm-mini-btn${fav ? ' fav-active' : ''}" data-fav-toggle="${escapeHtml(String(s.id))}" title="${fav ? '取消收藏' : '收藏歌曲'}">${fav ? '★' : '☆'}</button>
          ${roomBtn}
          <button type="button" class="ncm-mini-btn" data-play-song="1" title="全房播放">▶</button>
        </div>
      </div>`;
    }).join('');
    if (canUseMedia()) el.btnScreenPlaylist.classList.remove('hidden');
  }

  function renderPlaylistChips(playlists, activeId) {
    if (!playlists || playlists.length === 0) {
      el.ncmPlaylistBar.classList.add('hidden');
      el.ncmPlaylistBar.innerHTML = '';
      return;
    }
    el.ncmPlaylistBar.classList.remove('hidden');
    el.ncmPlaylistBar.innerHTML = playlists.slice(0, 12).map((pl) => {
      const act = String(pl.id) === String(activeId) ? ' active' : '';
      return `<button type="button" class="ncm-playlist-chip${act}" data-playlist-id="${pl.id}" data-playlist-name="${escapeHtml(pl.name)}">${escapeHtml(pl.name)}</button>`;
    }).join('');
  }

  async function selectNcmPlaylist(playlistId, playlistName, autoCast = false) {
    renderPlaylistChips(state.ncmPlaylists, playlistId);
    el.ncmTrackList.innerHTML = '<span class="ban-empty">正在加载曲目...</span>';
    const tracksRes = await ncmFetch(`/playlist/track/all?id=${encodeURIComponent(playlistId)}&limit=20&timestamp=${Date.now()}`);
    const songs = tracksRes?.songs || [];
    renderNcmTracks(songs, playlistName || '网易云歌单');
    if (autoCast || state.screen.mode === 'playlist') {
      applyScreenPlaylist(state.ncmCurrentPlaylistTitle, state.ncmCurrentTracks, state.music.title, true);
    }
  }

  async function loadFreeNcmCharts(autoCast = false) {
    state.ncmPlaylists = FREE_NCM_CHARTS;
    await selectNcmPlaylist(FREE_NCM_CHARTS[0].id, `免费${FREE_NCM_CHARTS[0].name}`, autoCast);
  }

  function getProxyBase() {
    return (state.ncmWorkerUrl || 'https://trpg-3d-ncm-proxy-1054353031014.asia-east1.run.app').trim().replace(/\/$/, '');
  }

  async function loadKuwoTracks(query = '周杰伦') {
    el.ncmPlaylistBar.classList.add('hidden');
    el.ncmTrackList.innerHTML = '<span class="ban-empty">正在搜索酷我 VIP 免费曲库...</span>';
    const q = query || '周杰伦';
    const res = await fetchJsonWithTimeout(`${getProxyBase()}/kuwo/search?q=${encodeURIComponent(q)}&limit=18`, {}, 9000);
    const items = (res?.songs || []).map((s) => ({
      id: `kw_${s.id}`,
      name: s.name || '未知歌曲',
      artist: s.artist || '未知歌手'
    }));
    renderNcmTracks(items, `酷我免费：${q}`);
  }

  async function resolveKuwoByTitle(title, artist) {
    const q = `${title} ${artist || ''}`.trim();
    const sRes = await fetchJsonWithTimeout(`${getProxyBase()}/kuwo/search?q=${encodeURIComponent(q)}&limit=5`, {}, 8000);
    const first = sRes?.songs?.[0];
    if (!first) return null;
    const uRes = await fetchJsonWithTimeout(`${getProxyBase()}/kuwo/url?rid=${encodeURIComponent(first.id)}`, {}, 8000);
    return uRes?.url || null;
  }

  function extractSearchableSongQuery(rawTitle) {
    // Match 《歌名》- 歌手 pattern commonly used on Bilibili
    const fullMatch = String(rawTitle || '').match(/《([^》]+)》\s*[-–—]\s*([^\s'‘“\-–—|｜]+)/);
    if (fullMatch) return `${fullMatch[1].trim()} ${fullMatch[2].trim()}`;
    const bookMatch = String(rawTitle || '').match(/《([^》]+)》/);
    if (bookMatch) return bookMatch[1].trim();
    return String(rawTitle || '')
      .replace(/【[^】]*】|\[[^\]]*\]|\([^)]*\)|（[^）]*）/g, ' ')
      .replace(/[｜|·\-–—'"‘’“”]/g, ' ')
      .replace(/无损|音质|修复|4K|Hi-?Res|MV|完整版|歌词|纯享|现场|Live|版/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 28);
  }

  async function loadBiliTracks(query = '周杰伦 晴天 完整版') {
    el.ncmPlaylistBar.classList.add('hidden');
    el.ncmTrackList.innerHTML = '<span class="ban-empty">正在搜索 B站音频...</span>';
    const q = query || '热门歌曲 无损音质 完整版';
    const res = await fetchJsonWithTimeout(`${getProxyBase()}/bili/search?q=${encodeURIComponent(q)}&limit=18`, {}, 10000);
    const items = (res?.songs || []).map((s) => ({
      id: `bili_${s.id}`,
      name: s.name || '未知视频',
      artist: s.artist || 'B站UP主'
    }));
    renderNcmTracks(items, `B站音频：${q}`);
  }

  async function fetchNcmLyricByQuery(title, artist) {
    try {
      const cleanedTitle = extractSearchableSongQuery(title);
      const isBiliUploader = /\d+:\d{2}/.test(String(artist || '')) || /UP主|B站/i.test(String(artist || ''));
      const cleanArtist = isBiliUploader ? '' : String(artist || '').split(/[·\/&]/)[0].trim();
      const kw = `${cleanedTitle} ${cleanArtist}`.trim();
      if (!kw) return { lrc: '', tlrc: '' };
      const sData = await ncmFetch(`/cloudsearch?keywords=${encodeURIComponent(kw)}&limit=1&timestamp=${Date.now()}`);
      const sid = sData?.result?.songs?.[0]?.id;
      if (!sid) return { lrc: '', tlrc: '' };
      const lRes = await ncmFetch(`/lyric?id=${sid}`);
      return {
        lrc: lRes?.lrc?.lyric || '',
        tlrc: lRes?.tlyric?.lyric || ''
      };
    } catch (_) {
      return { lrc: '', tlrc: '' };
    }
  }

  async function loadAudiusTracks(query = '') {
    el.ncmPlaylistBar.classList.add('hidden');
    el.ncmTrackList.innerHTML = '<span class="ban-empty">正在加载 Audius 免费曲库...</span>';
    const url = query
      ? `https://discoveryprovider.audius.co/v1/tracks/search?query=${encodeURIComponent(query)}&limit=18&app_name=trpg3d`
      : `https://discoveryprovider.audius.co/v1/tracks/trending?limit=18&app_name=trpg3d`;
    const res = await fetchJsonWithTimeout(url, {}, 9000);
    const items = (res?.data || []).map((t) => ({
      id: `aud_${t.id}`,
      name: t.title || 'Untitled',
      artist: t.user?.name || t.user?.handle || 'Audius Artist',
      streamUrl: `https://discoveryprovider.audius.co/v1/tracks/${encodeURIComponent(t.id)}/stream?app_name=trpg3d`
    }));
    renderNcmTracks(items, query ? `Audius 搜索：${query}` : 'Audius 免费热门榜');
  }

  async function loadNcmPlaylists(autoCast = false) {
    const status = await ncmFetch(`/login/status?timestamp=${Date.now()}`);
    const uid = status?.data?.account?.id || status?.data?.profile?.userId;
    if (!uid) {
      await loadFreeNcmCharts(autoCast);
      showToast('未登录个人账号，已为你加载免费热歌榜');
      return;
    }
    const nick = status?.data?.profile?.nickname;
    if (nick) el.btnNcmQr.textContent = `${nick.slice(0, 6)}·重扫`;
    const pls = await ncmFetch(`/user/playlist?uid=${uid}&limit=12&timestamp=${Date.now()}`);
    state.ncmPlaylists = pls?.playlist || [];
    if (state.ncmPlaylists.length === 0) {
      await loadFreeNcmCharts(autoCast);
      return;
    }
    const first = state.ncmPlaylists[0];
    await selectNcmPlaylist(first.id, first.name, autoCast);
  }

  el.musicSourceBar.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-source]');
    if (!btn) return;
    const src = btn.getAttribute('data-source');
    state.musicSource = src;
    el.musicSourceBar.querySelectorAll('[data-source]').forEach((b) => b.classList.toggle('active', b === btn));
    try {
      if (src === 'bili') await loadBiliTracks(el.ncmSearchInput.value.trim() || '周杰伦 晴天 完整版');
      else if (src === 'ncm') await loadFreeNcmCharts(false);
      else if (src === 'kuwo') await loadKuwoTracks(el.ncmSearchInput.value.trim() || '周杰伦');
      else if (src === 'audius') await loadAudiusTracks(el.ncmSearchInput.value.trim());
      else if (src === 'roomlist') {
        el.ncmPlaylistBar.classList.add('hidden');
        renderNcmTracks(state.roomPlaylist, `同步歌单 (${state.roomPlaylist.length})`);
      } else if (src === 'fav') {
        el.ncmPlaylistBar.classList.add('hidden');
        renderNcmTracks(state.favSongs, `我的收藏 (${state.favSongs.length})`);
      }
    } catch (err) {
      el.ncmTrackList.innerHTML = `<span class="ban-empty">加载失败：${escapeHtml(err.message)}</span>`;
    }
  });

  el.ncmPlaylistBar.addEventListener('click', async (e) => {
    const chip = e.target.closest('[data-playlist-id]');
    if (!chip || !canUseMedia()) return;
    try {
      await selectNcmPlaylist(chip.getAttribute('data-playlist-id'), chip.getAttribute('data-playlist-name'), state.screen.mode === 'playlist');
    } catch (err) {
      showToast(`切换歌单失败：${err.message}`);
    }
  });

  el.btnScreenPlaylist.addEventListener('click', () => {
    if (!canUseMedia()) { showToast('房主暂未开放全员影音控制'); return; }
    if (!state.ncmCurrentTracks.length) { showToast('当前没有可投屏的歌单'); return; }
    applyScreenPlaylist(state.ncmCurrentPlaylistTitle || '房间歌单', state.ncmCurrentTracks, state.music.title, true);
    showToast('已将歌单投屏到房间大屏幕');
  });

  let qrPollTimer = null;
  let qrPollBusy = false;
  let qrFailCount = 0;
  el.btnNcmQr.addEventListener('click', async () => {
    if (!state.isHost) { showToast('仅房主可授权网易云'); return; }
    if (qrPollTimer) { clearInterval(qrPollTimer); qrPollTimer = null; }
    qrPollBusy = false;
    qrFailCount = 0;
    try {
      el.ncmQrBox.classList.remove('hidden');
      el.ncmQrStatus.textContent = '正在生成二维码...';
      const keyData = await ncmFetch(`/login/qr/key?timestamp=${Date.now()}`, { skipCookie: true });
      const unikey = keyData?.data?.unikey;
      if (!unikey) throw new Error('获取 unikey 失败');
      const qrData = await ncmFetch(`/login/qr/create?key=${encodeURIComponent(unikey)}&qrimg=true&timestamp=${Date.now()}`, { skipCookie: true });
      el.ncmQrImg.src = qrData?.data?.qrimg || '';
      el.ncmQrStatus.textContent = '请用网易云 App 扫码授权';
      qrPollTimer = setInterval(async () => {
        if (qrPollBusy) return;
        qrPollBusy = true;
        try {
          const chk = await ncmFetch(`/login/qr/check?key=${encodeURIComponent(unikey)}&timestamp=${Date.now()}`, { skipCookie: true });
          qrFailCount = 0;
          const code = Number(chk?.code);
          if (code === 800) {
            clearInterval(qrPollTimer); qrPollTimer = null;
            el.ncmQrStatus.textContent = '二维码已过期，请重新点击扫码';
          } else if (code === 801) {
            el.ncmQrStatus.textContent = '等待网易云 App 扫码...';
          } else if (code === 802) {
            const who = chk.nickname ? `（${chk.nickname}）` : '';
            el.ncmQrStatus.textContent = `已扫码${who}，请在手机上点击「确认登录」`;
          } else if (code === 803) {
            clearInterval(qrPollTimer); qrPollTimer = null;
            state.ncmCookie = cleanNcmCookie(chk.cookie || '');
            localStorage.setItem('trpg3d_ncm_cookie', state.ncmCookie);
            el.ncmQrStatus.textContent = '授权成功！正在加载歌单并投屏...';
            showToast('网易云授权成功！');
            try {
              await loadNcmPlaylists(true);
              el.ncmQrBox.classList.add('hidden');
            } catch (plErr) {
              el.ncmQrStatus.textContent = `授权成功，但读取歌单失败：${plErr.message}`;
            }
          } else {
            el.ncmQrStatus.textContent = chk?.message || `状态码 ${code}`;
          }
        } catch (pollErr) {
          qrFailCount += 1;
          if (qrFailCount >= 3) {
            el.ncmQrStatus.textContent = `网络较慢（${pollErr.message}），正在自动切换线路重试...`;
          }
        } finally {
          qrPollBusy = false;
        }
      }, 2200);
    } catch (err) {
      el.ncmQrBox.classList.add('hidden');
      showToast(`连接失败：${err.message}`);
    }
  });

  el.ncmSearchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); el.btnNcmSearch.click(); }
  });

  el.btnNcmSearch.addEventListener('click', async () => {
    if (!canUseMedia()) { showToast('房主暂未开放全员影音控制'); return; }
    const q = el.ncmSearchInput.value.trim();
    if (!q) return;
    try {
      if (state.musicSource === 'bili') {
        await loadBiliTracks(q);
      } else if (state.musicSource === 'kuwo') {
        await loadKuwoTracks(q);
      } else if (state.musicSource === 'audius') {
        await loadAudiusTracks(q);
      } else if (state.musicSource === 'roomlist') {
        const filtered = state.roomPlaylist.filter((s) => `${s.name} ${s.artist}`.toLowerCase().includes(q.toLowerCase()));
        renderNcmTracks(filtered, `同步歌单筛选：${q}`);
      } else if (state.musicSource === 'fav') {
        const filtered = state.favSongs.filter((s) => `${s.name} ${s.artist}`.toLowerCase().includes(q.toLowerCase()));
        renderNcmTracks(filtered, `收藏筛选：${q}`);
      } else {
        const data = await ncmFetch(`/cloudsearch?keywords=${encodeURIComponent(q)}&limit=15&timestamp=${Date.now()}`);
        renderNcmTracks(data?.result?.songs || [], `搜索：${q}`);
      }
    } catch (err) {
      showToast(`搜歌失败：${err.message}`);
    }
  });

  el.btnNcmPlaylists.addEventListener('click', async () => {
    if (!canUseMedia()) { showToast('房主暂未开放全员影音控制'); return; }
    try {
      if (state.musicSource === 'bili') {
        await loadBiliTracks(el.ncmSearchInput.value.trim() || '热门歌曲 完整版 无损');
      } else if (state.musicSource === 'kuwo') {
        await loadKuwoTracks(el.ncmSearchInput.value.trim() || '周杰伦');
      } else if (state.musicSource === 'audius') {
        await loadAudiusTracks('');
      } else if (state.musicSource === 'roomlist') {
        renderNcmTracks(state.roomPlaylist, `同步歌单 (${state.roomPlaylist.length})`);
      } else if (state.musicSource === 'fav') {
        renderNcmTracks(state.favSongs, `我的收藏 (${state.favSongs.length})`);
      } else {
        await loadNcmPlaylists(false);
      }
      showToast('已加载歌单，点「投屏」可显示到大屏幕');
    } catch (err) {
      showToast(`读取歌单失败：${err.message}`);
    }
  });

  el.ncmTrackList.addEventListener('click', async (e) => {
    const row = e.target.closest('[data-song-id]');
    if (!row) return;
    const id = row.getAttribute('data-song-id');
    const title = row.getAttribute('data-song-name');
    const artist = row.getAttribute('data-song-artist');
    const directStream = row.getAttribute('data-stream-url') || '';

    if (e.target.closest('[data-fav-toggle]')) {
      toggleFavSong({ id, name: title, artist, streamUrl: directStream });
      return;
    }
    if (e.target.closest('[data-roomlist-add]')) {
      addToRoomPlaylist({ id, name: title, artist, streamUrl: directStream });
      return;
    }
    if (e.target.closest('[data-roomlist-remove]')) {
      removeFromRoomPlaylist(id);
      return;
    }

    if (!canUseMedia()) { showToast('房主暂未开放全员影音控制'); return; }
    const allRows = Array.from(el.ncmTrackList.querySelectorAll('[data-song-id]'));
    state.currentTrackIdx = allRows.indexOf(row);

    if (directStream) {
      startMusicLocally({ title, artist, url: directStream, lrc: '', tlrc: '', playing: true, offsetSec: 0, playAtMs: Date.now() }, false);
      broadcastMusicSync();
      if (state.screen.mode === 'playlist' && state.screen.playlistTracks?.length) {
        applyScreenPlaylist(state.screen.playlistTitle, state.screen.playlistTracks, title, true);
      }
      showToast(`全房播放：${title}`);
      return;
    }

    if (String(id).startsWith('bili_')) {
      try {
        showToast(`正在解析 B站音频与分P：${title.slice(0, 16)}...`);
        const bvid = String(id).slice(5);
        const proxyBase = getProxyBase();
        const [uRes, pagesRes, lyrObj] = await Promise.all([
          fetchJsonWithTimeout(`${proxyBase}/bili/url?bvid=${encodeURIComponent(bvid)}`, {}, 10000),
          fetchJsonWithTimeout(`${proxyBase}/bili/pages?bvid=${encodeURIComponent(bvid)}`, {}, 6000).catch(() => null),
          fetchNcmLyricByQuery(title, artist)
        ]);
        if (!uRes?.url) { showToast('该 B站视频暂无可用音频流'); return; }

        const rawPages = pagesRes?.pages || pagesRes?.data || uRes?.pages || uRes?.parts || [];
        state.biliCurrentBvid = bvid;
        state.biliCurrentBaseTitle = title;
        state.biliCurrentArtist = artist;
        state.biliPartIdx = 0;
        state.biliParts = Array.isArray(rawPages) && rawPages.length > 1
          ? rawPages.map((pg, i) => ({
              page: Number(pg.page) || (i + 1),
              cid: pg.cid || '',
              part: pg.part || pg.title || `第${i + 1}P`
            }))
          : [];
        renderBiliPartsUI();

        const playUrl = proxyBase ? `${proxyBase}/proxy?url=${encodeURIComponent(uRes.url)}` : uRes.url;
        const firstTitle = state.biliParts.length > 1 ? `${title} [P1 ${state.biliParts[0].part}]` : title;
        startMusicLocally({ title: firstTitle, artist, url: playUrl, lrc: lyrObj.lrc || '', tlrc: lyrObj.tlrc || '', playing: true, offsetSec: 0, playAtMs: Date.now() }, false);
        broadcastMusicSync();
        if (state.screen.mode === 'playlist' && state.screen.playlistTracks?.length) {
          applyScreenPlaylist(state.screen.playlistTitle, state.screen.playlistTracks, title, true);
        }
        showToast(state.biliParts.length > 1
          ? `已识别 ${state.biliParts.length} 个分P，开始播放 P1（播完自动下一P）`
          : `全房播放（B站音源）：${title.slice(0, 20)}`);
      } catch (err) {
        showToast(`解析 B站音频失败：${err.message}`);
      }
      return;
    } else {
      state.biliCurrentBvid = '';
      state.biliParts = [];
      renderBiliPartsUI();
    }

    if (String(id).startsWith('kw_')) {
      try {
        const rid = String(id).slice(3);
        const [uRes, lyrObj] = await Promise.all([
          fetchJsonWithTimeout(`${getProxyBase()}/kuwo/url?rid=${encodeURIComponent(rid)}`, {}, 9000),
          fetchNcmLyricByQuery(title, artist)
        ]);
        if (!uRes?.url) { showToast('该歌曲暂未解析到可用直链'); return; }
        const base = getProxyBase();
        const playUrl = base ? `${base}/proxy?url=${encodeURIComponent(uRes.url)}` : uRes.url;
        startMusicLocally({ title, artist, url: playUrl, lrc: lyrObj.lrc || '', tlrc: lyrObj.tlrc || '', playing: true, offsetSec: 0, playAtMs: Date.now() }, false);
        broadcastMusicSync();
        if (state.screen.mode === 'playlist' && state.screen.playlistTracks?.length) {
          applyScreenPlaylist(state.screen.playlistTitle, state.screen.playlistTracks, title, true);
        }
        showToast(`全房播放（VIP免费源）：${title}`);
      } catch (err) {
        showToast(`解析失败：${err.message}`);
      }
      return;
    }

    try {
      const [uRes, lRes] = await Promise.all([
        ncmFetch(`/song/url/v1?id=${id}&level=standard`),
        ncmFetch(`/lyric?id=${id}`)
      ]);
      const songInfo = uRes?.data?.[0];
      const rawUrl = songInfo?.url;
      const isVipTrial = !rawUrl || Boolean(songInfo?.freeTrialInfo);
      const lrc = lRes?.lrc?.lyric || '';
      const tlrc = lRes?.tlyric?.lyric || '';
      let playUrl = '';
      let usedKuwoFallback = false;

      const base = getProxyBase();
      if (!isVipTrial && rawUrl) {
        const httpsUrl = rawUrl.replace(/^http:\/\//i, 'https://');
        playUrl = base ? `${base}/proxy?url=${encodeURIComponent(httpsUrl)}` : httpsUrl;
      } else {
        // Automatic VIP unlock fallback via Kuwo free source
        const kwUrl = await resolveKuwoByTitle(title, artist).catch(() => '');
        usedKuwoFallback = Boolean(kwUrl);
        if (kwUrl) {
          playUrl = base ? `${base}/proxy?url=${encodeURIComponent(kwUrl)}` : kwUrl;
        } else if (rawUrl) {
          const httpsUrl = rawUrl.replace(/^http:\/\//i, 'https://');
          playUrl = base ? `${base}/proxy?url=${encodeURIComponent(httpsUrl)}` : httpsUrl;
        }
      }

      if (!playUrl) {
        showToast('该歌曲暂无可用直链，可尝试切换「B站音源」或「酷我VIP」');
        return;
      }
      startMusicLocally({ title, artist, url: playUrl, lrc, tlrc, playing: true, offsetSec: 0, playAtMs: Date.now() }, false);
      broadcastMusicSync();
      if (state.screen.mode === 'playlist' && state.screen.playlistTracks?.length) {
        applyScreenPlaylist(state.screen.playlistTitle, state.screen.playlistTracks, title, true);
      }
      showToast(usedKuwoFallback ? `已自动解锁 VIP 完整版：${title}` : `全房播放：${title}`);
    } catch (err) {
      showToast(`解析歌曲失败：${err.message}`);
    }
  });

  // Auto-load default Bilibili audio source once when media drawer opens with empty list
  el.btnToggleMedia.addEventListener('click', () => {
    if (!el.mediaDrawer.classList.contains('hidden') && canUseMedia() && !state.ncmCurrentTracks.length) {
      loadBiliTracks('周杰伦 晴天 完整版').catch(() => loadFreeNcmCharts(false).catch(() => {}));
    }
  });

  el.btnPlayDirectAudio.addEventListener('click', () => {
    if (!canUseMedia()) { showToast('房主暂未开放全员影音控制'); return; }
    const url = el.directAudioUrl.value.trim();
    if (!url) { showToast('请输入音频直链'); return; }
    const title = el.directAudioTitle.value.trim() || '房间直链音乐';
    const lrc = el.directAudioLrc.value || '';
    startMusicLocally({ title, artist: '直链音频', url, lrc, playing: true, offsetSec: 0, playAtMs: Date.now() }, false);
    broadcastMusicSync();
    showToast(`全房播放：${title}`);
  });

  // --- 3D Big Screen (Direct Video / Image Chunked Transfer / Text Paste & Copy) ---
  el.tabBtnMusic.addEventListener('click', () => {
    el.tabBtnMusic.classList.add('active'); el.tabBtnScreen.classList.remove('active');
    el.paneMusic.classList.remove('hidden'); el.paneScreen.classList.add('hidden');
  });
  el.tabBtnScreen.addEventListener('click', () => {
    el.tabBtnScreen.classList.add('active'); el.tabBtnMusic.classList.remove('active');
    el.paneScreen.classList.remove('hidden'); el.paneMusic.classList.add('hidden');
  });

  function canEditScreen() {
    return state.isHost || state.allowGuestScreen;
  }

  function applyScreenPermUI() {
    const editable = canEditScreen();
    el.screenBoardBox.classList.toggle('hidden', !editable);
    el.btnClearScreen.classList.toggle('hidden', !editable);
    if (el.btnToggleGuestScreen) {
      el.btnToggleGuestScreen.textContent = `全员投稿：${state.allowGuestScreen ? '开' : '关'}`;
      el.btnToggleGuestScreen.classList.toggle('active', state.allowGuestScreen);
    }
  }

  el.btnToggleGuestScreen.addEventListener('click', () => {
    if (!state.isHost) return;
    state.allowGuestScreen = !state.allowGuestScreen;
    applyScreenPermUI();
    broadcastMessage({ type: 'screen_perm', senderId: clientId, allow: state.allowGuestScreen, ts: Date.now() });
  });

  function applyScreenText(text, broadcast = false) {
    screenVideoEl.pause();
    state.screen = { mode: 'text', text: String(text), imageData: '', videoUrl: '', playing: false, offsetSec: 0, playAtMs: 0 };
    World3D.setBigScreenText(state.screen.text);
    el.screenTextInput.value = state.screen.text;
    if (broadcast) broadcastMessage({ type: 'screen_text', senderId: clientId, text: state.screen.text, ts: Date.now() });
  }

  function applyScreenClear(broadcast = false) {
    screenVideoEl.pause();
    state.screen = { mode: 'empty', text: '', imageData: '', videoUrl: '', playing: false, offsetSec: 0, playAtMs: 0 };
    World3D.clearBigScreen();
    el.screenTextInput.value = '';
    if (broadcast) broadcastMessage({ type: 'screen_clear', senderId: clientId, ts: Date.now() });
  }

  const incomingImgBuffers = new Map();
  function broadcastImageChunks(dataUrl) {
    const chunkSize = 16000;
    const transferId = Math.random().toString(36).slice(2, 8);
    const total = Math.ceil(dataUrl.length / chunkSize);
    for (let i = 0; i < total; i++) {
      broadcastMessage({
        type: 'screen_img_chunk',
        senderId: clientId,
        transferId,
        idx: i,
        total,
        data: dataUrl.slice(i * chunkSize, (i + 1) * chunkSize)
      });
    }
  }

  function receiveImageChunk(msg) {
    if (!msg.transferId || msg.total > 40) return;
    let buf = incomingImgBuffers.get(msg.transferId);
    if (!buf) {
      buf = { total: msg.total, parts: new Array(msg.total), count: 0 };
      incomingImgBuffers.set(msg.transferId, buf);
    }
    if (buf.parts[msg.idx] === undefined) {
      buf.parts[msg.idx] = msg.data;
      buf.count++;
    }
    if (buf.count >= buf.total) {
      incomingImgBuffers.delete(msg.transferId);
      const dataUrl = buf.parts.join('');
      screenVideoEl.pause();
      state.screen = { mode: 'image', text: '', imageData: dataUrl, videoUrl: '', playing: false, offsetSec: 0, playAtMs: 0 };
      World3D.setBigScreenImage(dataUrl);
      showToast('大屏幕已更新图片');
    }
  }

  function compressAndSendImage(fileOrBlob) {
    if (!canEditScreen()) { showToast('当前仅房主可往大屏幕投图'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 1024;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const cw = Math.max(1, Math.round(img.width * scale));
        const ch = Math.max(1, Math.round(img.height * scale));
        const c = document.createElement('canvas');
        c.width = cw; c.height = ch;
        c.getContext('2d').drawImage(img, 0, 0, cw, ch);
        const dataUrl = c.toDataURL('image/jpeg', 0.78);
        screenVideoEl.pause();
        state.screen = { mode: 'image', text: '', imageData: dataUrl, videoUrl: '', playing: false, offsetSec: 0, playAtMs: 0 };
        World3D.setBigScreenImage(dataUrl);
        broadcastImageChunks(dataUrl);
        showToast('图片已压缩并同步到大屏幕');
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(fileOrBlob);
  }

  el.screenImageInput.addEventListener('change', (e) => {
    const f = e.target.files?.[0];
    if (f) compressAndSendImage(f);
    e.target.value = '';
  });

  el.btnScreenPostText.addEventListener('click', () => {
    if (!canEditScreen()) { showToast('当前仅房主可发文字到大屏幕'); return; }
    const txt = el.screenTextInput.value.trim();
    if (!txt) { applyScreenClear(true); return; }
    applyScreenText(txt, true);
    showToast('文字已投到大屏幕');
  });

  el.btnClearScreen.addEventListener('click', () => {
    if (!canEditScreen()) return;
    applyScreenClear(true);
    showToast('大屏幕已清空');
  });

  function formatScreenPlaylistText() {
    if (state.screen.mode !== 'playlist') return '';
    const title = state.screen.playlistTitle || '网易云歌单';
    const list = (state.screen.playlistTracks || []).map((t, i) => `${String(i + 1).padStart(2, '0')}. ${t.name} - ${t.artist}`);
    return `♪ ${title}\n${list.join('\n')}`;
  }

  function copyScreenTextToClipboard() {
    const txt = state.screen.mode === 'text'
      ? state.screen.text
      : state.screen.mode === 'playlist'
        ? formatScreenPlaylistText()
        : (state.screen.videoUrl || '');
    if (!txt) { showToast('大屏幕当前没有可复制的文字'); return; }
    navigator.clipboard?.writeText(txt).then(() => showToast('已复制大屏幕文字')).catch(() => showToast('请点「放大查看」手动划选复制'));
  }
  el.btnCopyScreenText.addEventListener('click', copyScreenTextToClipboard);
  el.btnModalCopyText.addEventListener('click', copyScreenTextToClipboard);

  window.addEventListener('paste', (e) => {
    const active = document.activeElement;
    if (active && ['INPUT', 'TEXTAREA'].includes(active.tagName) && active !== el.screenTextInput) return;
    if (!canEditScreen()) return;
    const items = e.clipboardData?.items || [];
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        e.preventDefault();
        const file = item.getAsFile();
        if (file) compressAndSendImage(file);
        return;
      }
    }
    const pastedText = e.clipboardData?.getData('text/plain');
    if (pastedText && (!active || active === document.body)) {
      applyScreenText(pastedText, true);
      showToast('已粘贴文字到大屏幕');
    }
  });

  function broadcastVideoSync() {
    if (!canUseMedia()) return;
    broadcastMessage({
      type: 'screen_video',
      senderId: clientId,
      url: state.screen.videoUrl,
      playing: state.screen.playing,
      offsetSec: Number((screenVideoEl.currentTime || state.screen.offsetSec || 0).toFixed(2)),
      playAtMs: Date.now(),
      ts: Date.now()
    });
  }

  function applyIncomingVideo(msg) {
    const urlChanged = state.screen.videoUrl !== msg.url;
    state.screen = {
      mode: 'video',
      text: '',
      imageData: '',
      videoUrl: msg.url || '',
      playing: Boolean(msg.playing),
      offsetSec: Number(msg.offsetSec) || 0,
      playAtMs: Number(msg.playAtMs) || Date.now()
    };
    if (!state.screen.videoUrl) {
      World3D.clearBigScreen();
      return;
    }
    if (urlChanged) {
      screenVideoEl.src = state.screen.videoUrl;
      World3D.setBigScreenVideo(screenVideoEl);
    }
    const targetTime = state.screen.playing
      ? state.screen.offsetSec + Math.max(0, (Date.now() - state.screen.playAtMs) / 1000)
      : state.screen.offsetSec;
    if (Math.abs((screenVideoEl.currentTime || 0) - targetTime) > 0.9) {
      try { screenVideoEl.currentTime = targetTime; } catch (_) {}
    }
    if (state.screen.playing) screenVideoEl.play().catch(() => {});
    else screenVideoEl.pause();
  }

  el.btnScreenPlayVideo.addEventListener('click', () => {
    if (!canUseMedia()) { showToast('房主暂未开放全员影音控制'); return; }
    const url = el.screenVideoUrl.value.trim();
    if (!url) { showToast('请先输入视频直链'); return; }
    applyIncomingVideo({ url, playing: true, offsetSec: 0, playAtMs: Date.now() });
    broadcastVideoSync();
    showToast('大屏幕已开始同步播放视频');
  });

  el.btnScreenPauseVideo.addEventListener('click', () => {
    if (!canUseMedia() || state.screen.mode !== 'video') return;
    applyIncomingVideo({ url: state.screen.videoUrl, playing: !state.screen.playing, offsetSec: screenVideoEl.currentTime || 0, playAtMs: Date.now() });
    broadcastVideoSync();
  });

  el.btnScreenZoom.addEventListener('click', () => {
    el.screenModalVideo.classList.add('hidden');
    el.screenModalImg.classList.add('hidden');
    el.screenModalText.classList.add('hidden');
    el.screenModalEmpty.classList.add('hidden');
    if (state.screen.mode === 'video' && state.screen.videoUrl) {
      el.screenModalVideo.src = state.screen.videoUrl;
      el.screenModalVideo.currentTime = screenVideoEl.currentTime || 0;
      if (state.screen.playing) el.screenModalVideo.play().catch(() => {});
      el.screenModalVideo.classList.remove('hidden');
    } else if (state.screen.mode === 'image' && state.screen.imageData) {
      el.screenModalImg.src = state.screen.imageData;
      el.screenModalImg.classList.remove('hidden');
    } else if (state.screen.mode === 'text' && state.screen.text) {
      el.screenModalText.value = state.screen.text;
      el.screenModalText.classList.remove('hidden');
    } else if (state.screen.mode === 'playlist') {
      el.screenModalText.value = formatScreenPlaylistText();
      el.screenModalText.classList.remove('hidden');
    } else {
      el.screenModalEmpty.classList.remove('hidden');
    }
    el.screenModal.classList.remove('hidden');
  });
  el.btnCloseScreenModal.addEventListener('click', () => {
    el.screenModalVideo.pause();
    el.screenModal.classList.add('hidden');
  });

  if (el.btnPool) el.btnPool.addEventListener('click', () => World3D.enterPoolMode());
  if (el.btnPoolExit) el.btnPoolExit.addEventListener('click', () => World3D.exitPoolMode(false));
  if (el.btnPoolReset) el.btnPoolReset.addEventListener('click', () => { World3D.resetPoolRack(true, false); if (el.poolPopTools) el.poolPopTools.classList.add('hidden'); if (el.btnPoolTools) el.btnPoolTools.classList.remove('active'); showToast('已重新摆球'); });

  function syncDayNightCycleUI() {
    const label = `10分钟昼夜循环：${state.dayNightCycle ? '开' : '关'}`;
    if (el.btnDnCycleToggle) {
      el.btnDnCycleToggle.textContent = label;
      el.btnDnCycleToggle.classList.toggle('active', state.dayNightCycle);
    }
    if (el.btnHostDnCycle) {
      el.btnHostDnCycle.textContent = `10分循环：${state.dayNightCycle ? '开' : '关'}`;
      el.btnHostDnCycle.classList.toggle('active', state.dayNightCycle);
    }
  }

  const DN_PRESETS = { dawn: 0.27, day: 0.50, dusk: 0.75, night: 0.92 };
  const DN_NAMES = { dawn: '清晨', day: '白天', dusk: '黄昏', night: '绝美星空' };
  function applyDayNightPreset(presetKey) {
    if (!state.isHost) { showToast('仅房主可切换昼夜'); return; }
    if (!(presetKey in DN_PRESETS)) return;
    state.dayTime = DN_PRESETS[presetKey];
    document.querySelectorAll('[data-dn-preset]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-dn-preset') === presetKey);
    });
    broadcastMessage({ type: 'daynight_sync', senderId: clientId, dayTime: state.dayTime, cycle: state.dayNightCycle, ts: Date.now() });
    showToast(`已切换为：${DN_NAMES[presetKey]}`);
  }

  document.querySelectorAll('[data-dn-preset]').forEach((btn) => {
    btn.addEventListener('click', () => applyDayNightPreset(btn.getAttribute('data-dn-preset')));
  });
  const toggleDnCycle = () => {
    if (!state.isHost) { showToast('仅房主可操作'); return; }
    state.dayNightCycle = !state.dayNightCycle;
    syncDayNightCycleUI();
    broadcastMessage({ type: 'daynight_sync', senderId: clientId, dayTime: Number(state.dayTime.toFixed(4)), cycle: state.dayNightCycle, ts: Date.now() });
    showToast(state.dayNightCycle ? '已开启 10 分钟昼夜自动循环' : '已暂停昼夜循环');
  };
  if (el.btnDnCycleToggle) el.btnDnCycleToggle.addEventListener('click', toggleDnCycle);
  if (el.btnHostDnCycle) el.btnHostDnCycle.addEventListener('click', toggleDnCycle);

  if (el.btnDaynightPop && el.daynightPop) {
    el.btnDaynightPop.addEventListener('click', () => {
      const hidden = el.daynightPop.classList.toggle('hidden');
      if (!hidden && el.bagDrawer) el.bagDrawer.classList.add('hidden');
    });
  }
  if (el.btnCloseDaynight && el.daynightPop) {
    el.btnCloseDaynight.addEventListener('click', () => el.daynightPop.classList.add('hidden'));
  }

  if (el.btnRoomLights) {
    el.btnRoomLights.addEventListener('click', () => {
      SFX.playWorld('switch');
      World3D.applyLightsState(!state.lightsOn, true);
      showToast(state.lightsOn ? '💡 已打开室内与码头灯光' : '🔌 已关闭灯光');
    });
  }
  if (el.btnTpPier) el.btnTpPier.addEventListener('click', () => World3D.teleportToPier());

  if (el.btnOpenBag && el.bagDrawer) {
    el.btnOpenBag.addEventListener('click', () => {
      const hidden = el.bagDrawer.classList.toggle('hidden');
      if (!hidden) {
        if (el.daynightPop) el.daynightPop.classList.add('hidden');
        World3D.renderFishBagUI();
      }
    });
  }
  if (el.btnCloseBag && el.bagDrawer) {
    el.btnCloseBag.addEventListener('click', () => el.bagDrawer.classList.add('hidden'));
  }
  if (el.btnBagClearSmall) {
    el.btnBagClearSmall.addEventListener('click', () => {
      const before = state.fishBag.length;
      state.fishBag = state.fishBag.filter((f) => f.sizeId !== 'small');
      const removed = before - state.fishBag.length;
      World3D.renderFishBagUI();
      showToast(removed > 0 ? `🗑 已清理 ${removed} 条小型鱼` : '背包里没有小型鱼');
    });
  }
  if (el.bagFishList) {
    el.bagFishList.addEventListener('click', (e) => {
      const holdBtn = e.target.closest('[data-fish-hold]');
      if (holdBtn) {
        World3D.holdFishFromBag(holdBtn.getAttribute('data-fish-hold'));
        return;
      }
      const dropBtn = e.target.closest('[data-fish-drop]');
      if (dropBtn) {
        const uid = dropBtn.getAttribute('data-fish-drop');
        state.fishBag = state.fishBag.filter((f) => f.uid !== uid);
        SFX.playWorld('trash');
        World3D.renderFishBagUI();
        showToast('🗑 已丢弃该鱼');
      }
    });
  }

  if (el.btnThrowFish) {
    el.btnThrowFish.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.btnThrowFish.addEventListener('click', (e) => { e.stopPropagation(); World3D.throwHeldFish(); });
  }
  if (el.btnFishToggle) {
    el.btnFishToggle.addEventListener('click', () => {
      if (state.fishingMode) World3D.exitFishingMode();
      else World3D.enterFishingMode();
    });
  }
  if (el.btnFishCast) el.btnFishCast.addEventListener('click', () => World3D.handleFishCastOrReel());
  if (el.btnFishExit) el.btnFishExit.addEventListener('click', () => World3D.exitFishingMode());

  syncDayNightCycleUI();
  World3D.applyLightsState(state.lightsOn, false);
  World3D.renderFishBagUI();

  applyMapUI(state.currentMap, false);
  applyHostUI();
  applyHandModeUI();
  applyDiceStyleUI(state.diceStyle);
  applyCustomUiPositions();
  const params = new URLSearchParams(window.location.search);
  connectRoom(params.get('room') || generateRoomCode());
})();
