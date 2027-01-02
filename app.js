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
  const FIXED_ROOM_ID = 'MAIN_SPACE';

  const DICE_STYLES = [
    { id: 'ivory', name: '象牙白' },
    { id: 'obsidian', name: '黑曜金' },
    { id: 'jade', name: '翡翠玉' },
    { id: 'bronze', name: '青铜铸' },
    { id: 'galaxy', name: '星河紫' },
    { id: 'walnut', name: '胡桃木' }
  ];

  const clientId = (() => {
    try {
      let id = localStorage.getItem('trpg3d_client_id');
      if (!id || !/^u_[a-z0-9_]{4,}$/i.test(id)) {
        id = 'u_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
        localStorage.setItem('trpg3d_client_id', id);
      }
      return id;
    } catch (_) {
      return 'u_' + Math.random().toString(36).slice(2, 10);
    }
  })();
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
    playerName: (() => {
      try {
        let nm = localStorage.getItem('trpg3d_name');
        if (!nm) {
          nm = `旅人${Math.floor(10 + Math.random() * 89)}`;
          localStorage.setItem('trpg3d_name', nm);
        }
        return nm;
      } catch (_) {
        return `旅人${Math.floor(10 + Math.random() * 89)}`;
      }
    })(),
    playerColor: (() => {
      try {
        let col = localStorage.getItem('trpg3d_color');
        if (!col) {
          col = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
          localStorage.setItem('trpg3d_color', col);
        }
        return col;
      } catch (_) {
        return AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
      }
    })(),
    currentMap: localStorage.getItem('trpg3d_map') || 'seaside', // 'seaside' | 'forest' | 'mono'
    diceStyle: localStorage.getItem('trpg3d_dice_style') || 'ivory',
    isHost: initialHostUnlocked,
    roomLocked: initialHostUnlocked && localStorage.getItem('trpg3d_room_locked') === 'true',
    kickedIds: new Set(),
    localBlocked: false,
    banAllDice: false,
    bannedPlayers: new Set(),
    uiHidden: false,
    layoutEditMode: false,
    uiPositions: savedUiPos,
    handMode: localStorage.getItem('trpg3d_hand') || 'split',
    viewMode: 'first',
    lastWalkViewMode: 'first',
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
    sprinting: false,
    sitting: false,
    seatBeforePos: null,
    yaw: spawnAngle,
    pitch: -0.04,
    camDist: 5.5,
    walkPhase: 0,
    isMoving: false,
    inWater: false,
    underwater: false,
    oxygen: 100,
    lowO2Warned: false,
    // Day-Night (10 min = 600s full cycle, host-controlled), Villa Lights & Fishing
    dayCycle: { phase: 0.48, auto: true, fast: false },
    villaLightsOn: true,
    fishBasket: (() => { try { return JSON.parse(localStorage.getItem('trpg3d_fish_basket') || '[]'); } catch (_) { return []; } })(),
    luckBuff: (() => { try { const v = JSON.parse(localStorage.getItem('trpg3d_luck_buff') || 'null'); return (v && v.charges > 0 && v.bonus > 0) ? v : { bonus: 0, charges: 0 }; } catch (_) { return { bonus: 0, charges: 0 }; } })(),
    holdingFish: false,
    fishingActive: false,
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
    btnRoomLock: document.getElementById('btn-room-lock'),
    hostKickedRow: document.getElementById('host-kicked-row'),
    hostKickedCount: document.getElementById('host-kicked-count'),
    btnClearKicked: document.getElementById('btn-clear-kicked'),
    accessBlockedModal: document.getElementById('access-blocked-modal'),
    blockedTitle: document.getElementById('blocked-title'),
    blockedDesc: document.getElementById('blocked-desc'),
    btnBlockedRetry: document.getElementById('btn-blocked-retry'),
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
    poolTimerArc: document.getElementById('pool-timer-arc'),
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
    poolTimerText: document.getElementById('pool-timer-text'),
    poolScoreText: document.getElementById('pool-score-text'),
    poolFoulText: document.getElementById('pool-foul-text'),
    poolSpinPad: document.getElementById('pool-spin-pad'),
    poolSpinDot: document.getElementById('pool-spin-dot'),
    poolSpinLabel: document.getElementById('pool-spin-label'),
    btnPoolSpinReset: document.getElementById('btn-pool-spin-reset'),
    btnPoolBih: document.getElementById('btn-pool-bih'),
    btnPoolReset: document.getElementById('btn-pool-reset'),
    btnPoolZoomReset: document.getElementById('btn-pool-zoom-reset'),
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
    btnCloseTopDrawer: document.getElementById('btn-close-top-drawer'),
    btnDrawerFishBasket: document.getElementById('btn-drawer-fish-basket'),
    drawerFishCount: document.getElementById('drawer-fish-count'),
    btnDrawerLightToggle: document.getElementById('btn-drawer-light-toggle'),
    btnDayAuto: document.getElementById('btn-day-auto'),
    btnDayFast: document.getElementById('btn-day-fast'),
    dayPresetGroup: document.getElementById('day-preset-group'),
    btnVillaLight: document.getElementById('btn-villa-light'),
    btnFishPick: document.getElementById('btn-fish-pick'),
    btnFishAction: document.getElementById('btn-fish-action'),
    btnFishStow: document.getElementById('btn-fish-stow'),
    btnFishBasket: document.getElementById('btn-fish-basket'),
    btnBbqAction: document.getElementById('btn-bbq-action'),
    luckBuffPill: document.getElementById('luck-buff-pill'),
    fishStatusPill: document.getElementById('fish-status-pill'),
    fishDrawer: document.getElementById('fish-drawer'),
    btnCloseFishDrawer: document.getElementById('btn-close-fish-drawer'),
    btnClearWorldFish: document.getElementById('btn-clear-world-fish'),
    fishStatsText: document.getElementById('fish-stats-text'),
    fishList: document.getElementById('fish-list'),
    btnGrabDie: document.getElementById('btn-grab-die'),
    btnJump: document.getElementById('btn-jump'),
    btnCrouch: document.getElementById('btn-crouch'),
    btnSprint: document.getElementById('btn-sprint'),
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
        const isOnWood = state.currentMap !== 'mono' && (
          (Math.abs(state.pos.x) < 11.2 && Math.abs(state.pos.z) < 11.2) ||
          (Math.abs(state.pos.x) < 8.6 && state.pos.z >= -18.4 && state.pos.z <= -11.2)
        );
        const onSandOrGrass = !isOnWood && state.currentMap !== 'mono';
        const sprintMul = state.sprinting && !state.crouching ? 1.38 : (state.crouching ? 0.62 : 1.0);
        const key = onSandOrGrass ? 'stepSand' : (Math.random() > 0.5 ? 'stepWood1' : 'stepWood2');
        const hasBuf = Boolean(buffers && buffers[key]);
        if (hasBuf) {
          playBuffer(key, Math.min(0.45, 0.24 * sprintMul), (state.sprinting ? 1.08 : 0.95) + Math.random() * 0.14);
        } else {
          // Procedural Web Audio fallback so footsteps always play cleanly without external wav files
          const c = getCtx();
          if (c) {
            const now = c.currentTime + 0.002;
            const vol = Math.min(0.28, 0.14 * sprintMul);
            if (onSandOrGrass) {
              const dur = 0.095;
              const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
              const data = buf.getChannelData(0);
              for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
              const src = c.createBufferSource(); src.buffer = buf;
              const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(950 + Math.random() * 380, now); bp.Q.value = 1.4;
              const g = c.createGain(); g.gain.setValueAtTime(vol * 1.15, now); g.gain.exponentialRampToValueAtTime(0.001, now + dur);
              src.connect(bp); bp.connect(g); g.connect(c.destination);
              src.start(now); src.stop(now + dur + 0.01);
            } else {
              const o = c.createOscillator();
              const g = c.createGain();
              o.type = 'triangle';
              const baseF = (state.currentMap === 'mono' ? 155 : 118) + (Math.random() - 0.5) * 26;
              o.frequency.setValueAtTime(baseF * (state.sprinting ? 1.15 : 1.0), now);
              o.frequency.exponentialRampToValueAtTime(48, now + 0.065);
              g.gain.setValueAtTime(vol, now);
              g.gain.exponentialRampToValueAtTime(0.001, now + 0.072);
              o.connect(g); g.connect(c.destination);
              o.start(now); o.stop(now + 0.08);
            }
          }
        }
      } else if (type === 'jump') {
        playBuffer('jump', 0.3, 1.15);
      }
    }

    let lastBallClackMs = 0;
    let lastRailThumpMs = 0;
    function playPool(kind, intensity = 0.8) {
      if (!state.soundEnabled) return;
      const c = getCtx();
      if (!c) return;
      const now = c.currentTime + 0.002;
      const amp = Math.max(0.12, Math.min(1.0, Number(intensity) || 0.7));

      if (kind === 'cue') {
        // Heavy maple shaft punch + dense chalked leather tip click
        const sub = c.createOscillator();
        const sg = c.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(195 + amp * 55, now);
        sub.frequency.exponentialRampToValueAtTime(58, now + 0.085);
        sg.gain.setValueAtTime(0.46 * amp, now);
        sg.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
        sub.connect(sg); sg.connect(c.destination);
        sub.start(now); sub.stop(now + 0.10);

        const body = c.createOscillator();
        const bg = c.createGain();
        body.type = 'triangle';
        body.frequency.setValueAtTime(340 + amp * 120, now);
        body.frequency.exponentialRampToValueAtTime(110, now + 0.055);
        bg.gain.setValueAtTime(0.28 * amp, now);
        bg.gain.exponentialRampToValueAtTime(0.001, now + 0.062);
        body.connect(bg); bg.connect(c.destination);
        body.start(now); body.stop(now + 0.068);

        if (noiseBuf) {
          const ns = c.createBufferSource();
          ns.buffer = noiseBuf;
          const bp = c.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(1150 + amp * 680, now);
          bp.Q.value = 1.9;
          const ng = c.createGain();
          ng.gain.setValueAtTime(0.40 * amp, now);
          ng.gain.exponentialRampToValueAtTime(0.001, now + 0.026);
          ns.connect(bp); bp.connect(ng); ng.connect(c.destination);
          ns.start(now); ns.stop(now + 0.032);
        }
      } else if (kind === 'ball') {
        // Amplified deep woody-cushion thump (based on the user's favorite rail sound)
        const nowMs = performance.now();
        if (nowMs - lastBallClackMs < 20) return;
        lastBallClackMs = nowMs;
        const pj = 0.94 + Math.random() * 0.12;

        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime((124 + amp * 30) * pj, now);
        o.frequency.exponentialRampToValueAtTime(38, now + 0.092);
        g.gain.setValueAtTime(Math.min(0.85, 0.68 * amp), now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.108);
        o.connect(g); g.connect(c.destination);
        o.start(now); o.stop(now + 0.114);

        const wood = c.createOscillator();
        const wg = c.createGain();
        wood.type = 'triangle';
        wood.frequency.setValueAtTime((255 + amp * 42) * pj, now);
        wood.frequency.exponentialRampToValueAtTime(86, now + 0.052);
        wg.gain.setValueAtTime(Math.min(0.50, 0.28 * amp), now);
        wg.gain.exponentialRampToValueAtTime(0.001, now + 0.060);
        wood.connect(wg); wg.connect(c.destination);
        wood.start(now); wood.stop(now + 0.065);
      } else if (kind === 'rail') {
        // Heavy vulcanized rubber cushion + solid wood cabinet thud
        const nowMs = performance.now();
        if (nowMs - lastRailThumpMs < 35) return;
        lastRailThumpMs = nowMs;
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(118 + amp * 28, now);
        o.frequency.exponentialRampToValueAtTime(38, now + 0.095);
        g.gain.setValueAtTime(0.46 * amp, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        o.connect(g); g.connect(c.destination);
        o.start(now); o.stop(now + 0.115);

        const wood = c.createOscillator();
        const wg = c.createGain();
        wood.type = 'triangle';
        wood.frequency.setValueAtTime(240 + amp * 40, now);
        wood.frequency.exponentialRampToValueAtTime(85, now + 0.05);
        wg.gain.setValueAtTime(0.18 * amp, now);
        wg.gain.exponentialRampToValueAtTime(0.001, now + 0.058);
        wood.connect(wg); wg.connect(c.destination);
        wood.start(now); wood.stop(now + 0.062);
      } else if (kind === 'pocket') {
        // Heavy slate drop + muffled leather net catch + subtle rail rattle
        [0, 0.095, 0.19].forEach((delay, idx) => {
          const t = now + delay;
          const o = c.createOscillator();
          const g = c.createGain();
          o.type = idx === 0 ? 'sine' : 'triangle';
          o.frequency.setValueAtTime(idx === 0 ? 148 : (idx === 1 ? 98 : 76), t);
          o.frequency.exponentialRampToValueAtTime(36, t + (idx === 0 ? 0.10 : 0.085));
          g.gain.setValueAtTime(idx === 0 ? 0.44 : (idx === 1 ? 0.30 : 0.14), t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.115);
          o.connect(g); g.connect(c.destination);
          o.start(t); o.stop(t + 0.12);
        });
      } else if (kind === 'rack') {
        [0, 0.032, 0.068, 0.11].forEach((delay, i) => {
          setTimeout(() => playPool('ball', 0.55 - i * 0.09), delay * 1000);
        });
      } else if (kind === 'foul') {
        [240, 175].forEach((freq, idx) => {
          const t = now + idx * 0.11;
          const o = c.createOscillator();
          const g = c.createGain();
          o.type = 'sawtooth';
          o.frequency.setValueAtTime(freq, t);
          g.gain.setValueAtTime(0.11, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
          o.connect(g); g.connect(c.destination);
          o.start(t); o.stop(t + 0.13);
        });
      } else if (kind === 'win') {
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
          const t = now + idx * 0.095;
          const o = c.createOscillator();
          const g = c.createGain();
          o.type = 'triangle';
          o.frequency.setValueAtTime(freq, t);
          g.gain.setValueAtTime(0.16, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
          o.connect(g); g.connect(c.destination);
          o.start(t); o.stop(t + 0.34);
        });
      }
    }

    function playSwitch(on = true) {
      if (!state.soundEnabled) return;
      const c = getCtx();
      if (!c) return;
      const now = c.currentTime + 0.002;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(on ? 920 : 620, now);
      o.frequency.exponentialRampToValueAtTime(on ? 420 : 280, now + 0.032);
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.036);
      o.connect(g); g.connect(c.destination);
      o.start(now); o.stop(now + 0.04);
    }

    function playFish(kind) {
      if (!state.soundEnabled) return;
      const c = getCtx();
      if (!c) return;
      const now = c.currentTime + 0.003;
      if (kind === 'cast') {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(280, now);
        o.frequency.exponentialRampToValueAtTime(760, now + 0.14);
        g.gain.setValueAtTime(0.14, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        o.connect(g); g.connect(c.destination);
        o.start(now); o.stop(now + 0.17);
      } else if (kind === 'splash' || kind === 'release') {
        if (noiseBuf) {
          const ns = c.createBufferSource();
          ns.buffer = noiseBuf;
          const bp = c.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(kind === 'release' ? 900 : 1200, now);
          bp.Q.value = 1.2;
          const ng = c.createGain();
          ng.gain.setValueAtTime(kind === 'release' ? 0.36 : 0.28, now);
          ng.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
          ns.connect(bp); bp.connect(ng); ng.connect(c.destination);
          ns.start(now); ns.stop(now + 0.18);
        }
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(340, now);
        o.frequency.exponentialRampToValueAtTime(110, now + 0.12);
        g.gain.setValueAtTime(0.16, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        o.connect(g); g.connect(c.destination);
        o.start(now); o.stop(now + 0.14);
      } else if (kind === 'bubble') {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(420 + Math.random() * 180, now);
        o.frequency.exponentialRampToValueAtTime(860 + Math.random() * 200, now + 0.06);
        g.gain.setValueAtTime(0.09, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
        o.connect(g); g.connect(c.destination);
        o.start(now); o.stop(now + 0.075);
      } else if (kind === 'bite') {
        [660, 990].forEach((freq, idx) => {
          const t = now + idx * 0.055;
          const o = c.createOscillator();
          const g = c.createGain();
          o.type = 'triangle';
          o.frequency.setValueAtTime(freq, t);
          g.gain.setValueAtTime(0.24, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
          o.connect(g); g.connect(c.destination);
          o.start(t); o.stop(t + 0.12);
        });
        playFish('splash');
      } else if (kind === 'catch') {
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
          const t = now + idx * 0.07;
          const o = c.createOscillator();
          const g = c.createGain();
          o.type = 'triangle';
          o.frequency.setValueAtTime(freq, t);
          g.gain.setValueAtTime(0.16, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
          o.connect(g); g.connect(c.destination);
          o.start(t); o.stop(t + 0.24);
        });
      } else if (kind === 'flop') {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(170, now);
        o.frequency.exponentialRampToValueAtTime(70, now + 0.055);
        g.gain.setValueAtTime(0.16, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
        o.connect(g); g.connect(c.destination);
        o.start(now); o.stop(now + 0.065);
      }
    }

    return { play, playPool, playSwitch, playFish };
  })();

  // --- 3D Seaside Architectural Villa, Ocean, Refined Furniture & Stylized Avatars ---
  const TABLE_RADIUS = 3.05;
  const TABLE_TOP_Y = 0.96;
  const HOUSE_HALF = 11.2;
  const DOOR_HALF_W = 2.9;

  const World3D = (() => {
    const renderer = new THREE.WebGLRenderer({ canvas: el.canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x6ec3f4);
    scene.fog = null;

    const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 380);

    // --- CPU-Backed Texture Helper (Prevents mobile OS background 2D canvas purge -> black textures) ---
    function canvasToDataTexture(canvas, opts = {}) {
      const w = canvas.width;
      const h = canvas.height;
      const ctx = canvas.getContext('2d');
      const pixels = ctx.getImageData(0, 0, w, h).data;
      const rowBytes = w * 4;
      const data = new Uint8Array(pixels.length);
      // Flip vertically in CPU memory to match CanvasTexture (flipY=true), since WebGL ignores UNPACK_FLIP_Y on ArrayBufferView
      for (let y = 0; y < h; y++) {
        const srcOff = (h - 1 - y) * rowBytes;
        const dstOff = y * rowBytes;
        data.set(pixels.subarray(srcOff, srcOff + rowBytes), dstOff);
      }
      const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
      tex.flipY = false;
      const isPOT = (w & (w - 1)) === 0 && (h & (h - 1)) === 0;
      const wantMipmaps = opts.generateMipmaps !== undefined ? opts.generateMipmaps : isPOT;
      tex.generateMipmaps = Boolean(wantMipmaps && isPOT);
      tex.minFilter = opts.minFilter || (tex.generateMipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter);
      tex.magFilter = opts.magFilter || THREE.LinearFilter;
      tex.wrapS = opts.wrapS || THREE.ClampToEdgeWrapping;
      tex.wrapT = opts.wrapT || THREE.ClampToEdgeWrapping;
      if (opts.anisotropy) tex.anisotropy = opts.anisotropy;
      tex.needsUpdate = true;
      canvas.width = 0;
      canvas.height = 0;
      return tex;
    }

    // --- Dynamic 10-Minute Day-Night Sky Dome (Ultra-HD Procedural Milky Way, Nebula & Atmospheric Airglow) ---
    const skyUniforms = {
      uZenith:      { value: new THREE.Color(0x1b6ed0) },
      uMid:         { value: new THREE.Color(0x5bb7f5) },
      uHorizon:     { value: new THREE.Color(0xd8f1ff) },
      uNadir:       { value: new THREE.Color(0x205d80) },
      uSunDir:      { value: new THREE.Vector3(0.35, 0.55, -0.75).normalize() },
      uSunTint:     { value: new THREE.Color(0xfff1c9) },
      uSunGlow:     { value: 0.32 },
      uNightFactor: { value: 0.0 },
      uTime:        { value: 0.0 }
    };
    const skyDomeMat = new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform vec3 uNadir;
        uniform vec3 uSunDir;
        uniform vec3 uSunTint;
        uniform float uSunGlow;
        uniform float uNightFactor;
        uniform float uTime;
        varying vec3 vDir;

        float hash31(vec3 p) {
          p = fract(p * 0.1031);
          p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }
        float noise3(vec3 p) {
          vec3 i = floor(p);
          vec3 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
          float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
          float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
          float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
          float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
          float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
          float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
          float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
          float nx00 = mix(n000, n100, f.x);
          float nx10 = mix(n010, n110, f.x);
          float nx01 = mix(n001, n101, f.x);
          float nx11 = mix(n011, n111, f.x);
          return mix(mix(nx00, nx10, f.y), mix(nx01, nx11, f.y), f.z);
        }
        float fbm3(vec3 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise3(p);
            p = p * 2.04 + vec3(13.7, -7.3, 5.1);
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 d = normalize(vDir);
          float h = d.y;
          vec3 col;
          if (h >= 0.0) {
            float t1 = smoothstep(0.0, 0.24, h);
            float t2 = smoothstep(0.20, 0.78, h);
            col = mix(uHorizon, uMid, t1);
            col = mix(col, uZenith, t2);
          } else {
            col = mix(uHorizon, uNadir, smoothstep(0.0, -0.45, h));
          }
          float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
          col += uSunTint * pow(sunDot, 10.0) * uSunGlow;

          if (uNightFactor > 0.01 && h > -0.02) {
            float horFade = smoothstep(0.0, 0.16, h);
            // Rotate slowly with sidereal motion matching nightSkyGroup
            float rot = -uTime * 0.0022;
            float cr = cos(rot), sr = sin(rot);
            vec3 sd = vec3(d.x * cr - d.z * sr, d.y, d.x * sr + d.z * cr);

            // Sweeping diagonal galactic plane coordinates
            vec3 galNormal = normalize(vec3(0.46, 0.52, -0.72));
            vec3 galCoreDir = normalize(vec3(-0.22, 0.58, -0.78));
            float galLat = dot(sd, galNormal);
            float coreFocus = pow(max(dot(sd, galCoreDir), 0.0), 2.4);

            // Multi-scale cosmic cloud structure & Great Rift dark dust lane
            float nLarge = fbm3(sd * 3.6 + vec3(1.2, 0.4, -0.8));
            float nDetail = fbm3(sd * 9.5 + vec3(nLarge * 1.4));
            float bandWide = exp(-galLat * galLat * 14.5);
            float bandTight = exp(-galLat * galLat * 46.0);
            float dustRift = smoothstep(0.36, 0.68, fbm3(sd * 7.2 + vec3(4.1, -2.2, 1.8))) * exp(-galLat * galLat * 68.0);

            vec3 mwOuter = vec3(0.11, 0.22, 0.46);   // Deep sapphire-indigo arm
            vec3 mwMid   = vec3(0.32, 0.46, 0.78);   // Luminous azure-violet
            vec3 mwRose  = vec3(0.46, 0.24, 0.48);   // Subtle nebula rose-violet wisps
            vec3 mwCore  = vec3(0.95, 0.80, 0.58);   // Warm champagne-gold galactic core

            vec3 mwColor = mix(mwOuter, mwMid, smoothstep(0.32, 0.72, nDetail));
            mwColor = mix(mwColor, mwRose, smoothstep(0.56, 0.84, nLarge) * 0.42);
            mwColor = mix(mwColor, mwCore, coreFocus * 0.62 * smoothstep(0.30, 0.78, nDetail));

            float mwDensity = (bandWide * (0.35 + 0.65 * nLarge) + bandTight * (0.45 + 0.85 * nDetail)) * (1.0 - dustRift * 0.62);
            col += mwColor * mwDensity * (0.30 + coreFocus * 0.28) * horFade * uNightFactor;

            // Subtle coastal teal-indigo horizon airglow
            float airglow = exp(-max(h, 0.0) * 9.5) * (0.5 + 0.5 * nLarge);
            col += vec3(0.035, 0.085, 0.145) * airglow * uNightFactor;

            // Ultra-fine Retina-crisp procedural background stardust (zero blur)
            vec3 cell = floor(sd * 280.0);
            float microHash = hash31(cell);
            if (microHash > 0.9915) {
              vec3 cellCenter = normalize(cell + 0.5);
              float angDist = length(sd - cellCenter) * 280.0;
              float microDot = smoothstep(0.42, 0.05, angDist);
              float tw = 0.65 + 0.35 * sin(uTime * (1.4 + fract(microHash * 91.7) * 2.5) + microHash * 62.8);
              float boost = (0.35 + 0.65 * bandWide) * microDot * tw * horFade * uNightFactor;
              vec3 microTint = mix(vec3(0.75, 0.86, 1.0), vec3(1.0, 0.93, 0.80), fract(microHash * 37.3));
              col += microTint * boost * 0.72;
            }
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(225, 48, 32), skyDomeMat);
    skyDome.renderOrder = -2;
    scene.add(skyDome);

    // --- HD Starfield, Milky Way Band, Shooting Stars & Detailed Cratered Moon ---
    function createSoftGlowTex(innerCol, midCol) {
      const c = document.createElement('canvas');
      c.width = 64; c.height = 64;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
      g.addColorStop(0.0, innerCol);
      g.addColorStop(0.28, midCol);
      g.addColorStop(1.0, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
      return canvasToDataTexture(c, { generateMipmaps: false, minFilter: THREE.LinearFilter });
    }
    const starGlowTex = createSoftGlowTex('rgba(255,255,255,1)', 'rgba(215,235,255,0.65)');
    const fireflyGlowTex = createSoftGlowTex('rgba(255,255,215,1)', 'rgba(210,255,115,0.65)');

    const nightSkyGroup = new THREE.Group();
    scene.add(nightSkyGroup);

    // --- Ultra-HD Multi-Layer Shader Starfield (Per-Star Size, Blackbody Color & Scintillation) ---
    const starPalette = [
      new THREE.Color(0x9bbcff), // O/B blue-white
      new THREE.Color(0xcfe4ff), // A icy blue-white
      new THREE.Color(0xffffff), // F pure diamond white
      new THREE.Color(0xfff6e0), // G warm ivory
      new THREE.Color(0xffdfa6), // K soft champagne gold
      new THREE.Color(0xffc9a8), // M pale peach-amber
      new THREE.Color(0xdbeafe)  // sapphire tint
    ];

    // Layer 1: 6,200 Razor-Sharp Deep-Field Stars (Custom Airy-Disc Shader)
    const starCount = 6200;
    const starPos = new Float32Array(starCount * 3);
    const starCol = new Float32Array(starCount * 3);
    const starSize = new Float32Array(starCount);
    const starPhase = new Float32Array(starCount);
    const starSpeed = new Float32Array(starCount);
    for (let i = 0; i < starCount; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(Math.max(-0.04, 1 - v * 1.04));
      const r = 196 + Math.random() * 16;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      const mag = Math.pow(Math.random(), 2.8);
      const bright = 0.42 + mag * 0.58;
      const sc = starPalette[Math.floor(Math.random() * starPalette.length)];
      starCol[i * 3] = sc.r * bright;
      starCol[i * 3 + 1] = sc.g * bright;
      starCol[i * 3 + 2] = sc.b * bright;
      starSize[i] = 1.45 + mag * 3.4;
      starPhase[i] = Math.random() * Math.PI * 2;
      starSpeed[i] = 1.1 + Math.random() * 2.8;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSize, 1));
    starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhase, 1));
    starGeo.setAttribute('aSpeed', new THREE.BufferAttribute(starSpeed, 1));
    const starMat = new THREE.ShaderMaterial({
      uniforms: {
        uOpacity:    { value: 0.0 },
        uTime:       { value: 0.0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      vertexShader: `
        attribute float aSize;
        attribute float aPhase;
        attribute float aSpeed;
        attribute vec3 color;
        uniform float uTime;
        uniform float uPixelRatio;
        varying vec3 vCol;
        varying float vTwinkle;
        void main() {
          vCol = color;
          vTwinkle = 0.72 + 0.28 * sin(uTime * aSpeed + aPhase);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(aSize * uPixelRatio * (210.0 / max(-mv.z, 1.0)), 1.2, 14.0);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying vec3 vCol;
        varying float vTwinkle;
        void main() {
          vec2 p = gl_PointCoord - 0.5;
          float r2 = dot(p, p);
          if (r2 > 0.25) discard;
          float core = exp(-r2 * 44.0);
          float halo = exp(-r2 * 9.5) * 0.42;
          float alpha = (core + halo) * vTwinkle * uOpacity;
          vec3 col = mix(vCol, vec3(1.0), core * 0.65);
          gl_FragColor = vec4(col, alpha);
        }
      `
    });
    const starPoints = new THREE.Points(starGeo, starMat);
    starPoints.renderOrder = -1;
    nightSkyGroup.add(starPoints);

    // Layer 2: 280 Diamond Hero Stars with Crisp 4-Point Optical Diffraction Spikes
    const heroCount = 280;
    const heroPos = new Float32Array(heroCount * 3);
    const heroCol = new Float32Array(heroCount * 3);
    const heroSize = new Float32Array(heroCount);
    const heroPhase = new Float32Array(heroCount);
    for (let i = 0; i < heroCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.08 + Math.random() * 0.90);
      const r = 191;
      heroPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      heroPos[i * 3 + 1] = r * Math.cos(phi);
      heroPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      const sc = starPalette[i % starPalette.length];
      heroCol[i * 3] = sc.r; heroCol[i * 3 + 1] = sc.g; heroCol[i * 3 + 2] = sc.b;
      heroSize[i] = 5.4 + Math.pow(Math.random(), 1.8) * 5.6;
      heroPhase[i] = Math.random() * Math.PI * 2;
    }
    const heroStarGeo = new THREE.BufferGeometry();
    heroStarGeo.setAttribute('position', new THREE.BufferAttribute(heroPos, 3));
    heroStarGeo.setAttribute('color', new THREE.BufferAttribute(heroCol, 3));
    heroStarGeo.setAttribute('aSize', new THREE.BufferAttribute(heroSize, 1));
    heroStarGeo.setAttribute('aPhase', new THREE.BufferAttribute(heroPhase, 1));
    const heroStarMat = new THREE.ShaderMaterial({
      uniforms: {
        uOpacity:    { value: 0.0 },
        uTime:       { value: 0.0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      vertexShader: `
        attribute float aSize;
        attribute float aPhase;
        attribute vec3 color;
        uniform float uTime;
        uniform float uPixelRatio;
        varying vec3 vCol;
        varying float vTwinkle;
        void main() {
          vCol = color;
          vTwinkle = 0.78 + 0.22 * sin(uTime * 2.4 + aPhase);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(aSize * uPixelRatio * (210.0 / max(-mv.z, 1.0)), 4.0, 26.0);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying vec3 vCol;
        varying float vTwinkle;
        void main() {
          vec2 p = gl_PointCoord - 0.5;
          float r2 = dot(p, p);
          if (r2 > 0.25) discard;
          // Slight 15-deg rotation for natural telescope diffraction spikes
          vec2 q = vec2(p.x * 0.966 - p.y * 0.259, p.x * 0.259 + p.y * 0.966);
          float core = exp(-r2 * 52.0);
          float glow = exp(-r2 * 10.5) * 0.45;
          float spikeH = exp(-abs(q.y) * 38.0) * exp(-abs(q.x) * 4.8) * 0.55;
          float spikeV = exp(-abs(q.x) * 38.0) * exp(-abs(q.y) * 4.8) * 0.55;
          float intensity = (core + glow + (spikeH + spikeV) * (0.75 + 0.25 * vTwinkle)) * vTwinkle;
          vec3 col = mix(vCol, vec3(1.0), clamp(core * 0.85 + (spikeH + spikeV) * 0.35, 0.0, 1.0));
          gl_FragColor = vec4(col, clamp(intensity, 0.0, 1.0) * uOpacity);
        }
      `
    });
    const heroStars = new THREE.Points(heroStarGeo, heroStarMat);
    heroStars.renderOrder = -1;
    nightSkyGroup.add(heroStars);

    // Layer 3: 2,200 Resolved Milky Way Star Clusters & Sparkling Nebula Dust aligned with Sky Dome Galactic Plane
    const mwCount = 2200;
    const mwPos = new Float32Array(mwCount * 3);
    const mwCol = new Float32Array(mwCount * 3);
    const mwSize = new Float32Array(mwCount);
    const mwPhase = new Float32Array(mwCount);
    const mwPalette = [
      new THREE.Color(0x93c5fd), new THREE.Color(0xc4b5fd),
      new THREE.Color(0x7dd3fc), new THREE.Color(0xfde68a), new THREE.Color(0xe0e7ff)
    ];
    const galNormalVec = new THREE.Vector3(0.46, 0.52, -0.72).normalize();
    const galU = new THREE.Vector3(0, 1, 0).cross(galNormalVec).normalize();
    const galV = new THREE.Vector3().crossVectors(galNormalVec, galU).normalize();
    for (let i = 0; i < mwCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const lat = (Math.random() - 0.5 + (Math.random() - 0.5)) * 0.26;
      const r = 200 + Math.random() * 8;
      const v3 = new THREE.Vector3()
        .addScaledVector(galU, Math.cos(ang))
        .addScaledVector(galV, Math.sin(ang))
        .addScaledVector(galNormalVec, lat)
        .normalize()
        .multiplyScalar(r);
      if (v3.y < 4) { v3.y = Math.abs(v3.y) + 5; v3.normalize().multiplyScalar(r); }
      mwPos[i * 3] = v3.x; mwPos[i * 3 + 1] = v3.y; mwPos[i * 3 + 2] = v3.z;
      const isFineStar = Math.random() < 0.72;
      const mc = mwPalette[i % mwPalette.length];
      const br = isFineStar ? (0.45 + Math.random() * 0.55) : (0.14 + Math.random() * 0.20);
      mwCol[i * 3] = mc.r * br; mwCol[i * 3 + 1] = mc.g * br; mwCol[i * 3 + 2] = mc.b * br;
      mwSize[i] = isFineStar ? (1.2 + Math.random() * 2.1) : (4.8 + Math.random() * 5.2);
      mwPhase[i] = Math.random() * Math.PI * 2;
    }
    const mwGeo = new THREE.BufferGeometry();
    mwGeo.setAttribute('position', new THREE.BufferAttribute(mwPos, 3));
    mwGeo.setAttribute('color', new THREE.BufferAttribute(mwCol, 3));
    mwGeo.setAttribute('aSize', new THREE.BufferAttribute(mwSize, 1));
    mwGeo.setAttribute('aPhase', new THREE.BufferAttribute(mwPhase, 1));
    const mwMat = new THREE.ShaderMaterial({
      uniforms: {
        uOpacity:    { value: 0.0 },
        uTime:       { value: 0.0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      vertexShader: `
        attribute float aSize;
        attribute float aPhase;
        attribute vec3 color;
        uniform float uTime;
        uniform float uPixelRatio;
        varying vec3 vCol;
        varying float vSoft;
        void main() {
          vCol = color;
          vSoft = step(3.5, aSize);
          float tw = 0.80 + 0.20 * sin(uTime * 1.6 + aPhase);
          vCol *= tw;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(aSize * uPixelRatio * (210.0 / max(-mv.z, 1.0)), 1.2, 22.0);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying vec3 vCol;
        varying float vSoft;
        void main() {
          vec2 p = gl_PointCoord - 0.5;
          float r2 = dot(p, p);
          if (r2 > 0.25) discard;
          float a = mix(exp(-r2 * 38.0), exp(-r2 * 7.5) * 0.42, vSoft);
          gl_FragColor = vec4(vCol, a * uOpacity);
        }
      `
    });
    const milkyWay = new THREE.Points(mwGeo, mwMat);
    milkyWay.renderOrder = -1;
    nightSkyGroup.add(milkyWay);

    // Shooting Stars (3 graceful gradient-tailed meteors with glowing heads)
    const shootingStars = [];
    for (let i = 0; i < 3; i++) {
      const mGroup = new THREE.Group();
      const segs = 10;
      const pts = [];
      const cols = [];
      for (let s = 0; s <= segs; s++) {
        const f = s / segs;
        pts.push(new THREE.Vector3(-f * 16, f * 5.6, 0));
        const b = Math.pow(1 - f, 1.9);
        cols.push(0.88 * b, 0.96 * b, 1.0 * b);
      }
      const sg = new THREE.BufferGeometry().setFromPoints(pts);
      sg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      const sm = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
      const sl = new THREE.Line(sg, sm);
      const headMat = new THREE.SpriteMaterial({
        map: starGlowTex, color: 0xf0f9ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false
      });
      const headSp = new THREE.Sprite(headMat);
      headSp.scale.set(3.4, 3.4, 1);
      mGroup.add(sl, headSp);
      mGroup.visible = false;
      scene.add(mGroup);
      shootingStars.push({ line: mGroup, mat: sm, headMat, active: false, timer: 3 + i * 5.5, age: 0, dur: 0.85, start: new THREE.Vector3(), vel: new THREE.Vector3() });
    }

    // Ultra-HD 1024x512 Detailed Cratered Moon + Dual-Layer Silver Corona (CPU-backed DataTexture)
    function createMoonTexture() {
      const c = document.createElement('canvas');
      c.width = 1024; c.height = 512;
      const ctx = c.getContext('2d');
      const bg = ctx.createLinearGradient(0, 0, 0, 512);
      bg.addColorStop(0, '#eef3fb');
      bg.addColorStop(0.5, '#f6f8fc');
      bg.addColorStop(1, '#e6edf7');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 1024, 512);

      // Subtle highland mottled regolith
      for (let i = 0; i < 420; i++) {
        const mx = (i * 197 + 43) % 1024;
        const my = (i * 113 + 29) % 512;
        const mr = 8 + (i % 7) * 5;
        ctx.fillStyle = (i % 2 === 0) ? 'rgba(182,196,216,0.14)' : 'rgba(255,255,255,0.12)';
        ctx.beginPath(); ctx.arc(mx, my, mr, 0, Math.PI * 2); ctx.fill();
      }
      // Realistic Lunar Maria (dark basalt plains)
      const maria = [
        [288, 208, 128, 76, 0.25], [472, 176, 152, 86, -0.15], [664, 268, 118, 72, 0.30],
        [378, 314, 96, 62, -0.22], [792, 196, 92, 58, 0.18], [552, 298, 84, 52, 0.12],
        [210, 292, 74, 48, -0.30]
      ];
      maria.forEach(([mx, my, rx, ry, rot]) => {
        const g = ctx.createRadialGradient(mx, my, 8, mx, my, rx);
        g.addColorStop(0, 'rgba(104,119,145,0.52)');
        g.addColorStop(0.62, 'rgba(126,142,168,0.30)');
        g.addColorStop(1, 'rgba(130,144,168,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(mx, my, rx, ry, rot, 0, Math.PI * 2); ctx.fill();
      });
      // Bright Tycho-style ray crater ejecta
      const tx = 588, ty = 372;
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      for (let r = 0; r < 14; r++) {
        const a = (r / 14) * Math.PI * 2 + 0.15;
        const len = 46 + (r % 3) * 32;
        ctx.lineWidth = 1.6 + (r % 2);
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx + Math.cos(a) * len, ty + Math.sin(a) * len); ctx.stroke();
      }
      // 96 Multi-scale craters with dark shadowed floors & sunlit upper-left rims
      for (let i = 0; i < 96; i++) {
        const cx = (i * 173 + 37) % 984 + 20;
        const cy = (i * 97 + 41) % 432 + 40;
        const cr = 3.2 + Math.pow((i * 19 % 100) / 100, 2.2) * 20;
        ctx.fillStyle = 'rgba(116,132,158,0.36)';
        ctx.beginPath(); ctx.arc(cx, cy, cr, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(92,106,130,0.26)';
        ctx.beginPath(); ctx.arc(cx + cr * 0.16, cy + cr * 0.14, cr * 0.72, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.48)';
        ctx.lineWidth = Math.max(1.0, cr * 0.12);
        ctx.beginPath(); ctx.arc(cx - cr * 0.08, cy - cr * 0.08, cr, Math.PI * 0.85, Math.PI * 1.85); ctx.stroke();
      }
      return canvasToDataTexture(c, {
        anisotropy: Math.min(4, renderer.capabilities.getMaxAnisotropy() || 1)
      });
    }
    const moonGroup = new THREE.Group();
    const moonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(5.8, 36, 28),
      new THREE.MeshBasicMaterial({ map: createMoonTexture(), color: 0xf8fbff, fog: false, depthWrite: false })
    );
    const moonInnerHalo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: starGlowTex, color: 0xe6f0ff, transparent: true, opacity: 0.52, depthWrite: false, blending: THREE.AdditiveBlending, fog: false
    }));
    moonInnerHalo.scale.set(22, 22, 1);
    const moonHalo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: starGlowTex, color: 0x9ec5ff, transparent: true, opacity: 0.30, depthWrite: false, blending: THREE.AdditiveBlending, fog: false
    }));
    moonHalo.scale.set(46, 46, 1);
    moonGroup.add(moonMesh, moonInnerHalo, moonHalo);
    moonGroup.position.set(-70, 52, -150);
    moonGroup.visible = false;
    scene.add(moonGroup);

    // Nighttime Fireflies (90 glowing golden-lime particles drifting over terrace, palms, beach & dock)
    const fireflyCount = 90;
    const ffPos = new Float32Array(fireflyCount * 3);
    const ffSeeds = [];
    for (let i = 0; i < fireflyCount; i++) {
      const bx = (Math.random() - 0.5) * 34;
      const by = 0.65 + Math.random() * 3.1;
      const bz = -34 + Math.random() * 44;
      ffPos[i * 3] = bx; ffPos[i * 3 + 1] = by; ffPos[i * 3 + 2] = bz;
      ffSeeds.push({ bx, by, bz, sp: 0.55 + Math.random() * 0.85, ph: Math.random() * Math.PI * 2, rx: 0.8 + Math.random() * 1.4, ry: 0.35 + Math.random() * 0.55 });
    }
    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
    const ffMat = new THREE.PointsMaterial({
      size: 0.42,
      map: fireflyGlowTex,
      color: 0xe6ff7a,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true
    });
    const fireflyPoints = new THREE.Points(ffGeo, ffMat);
    fireflyPoints.visible = false;
    scene.add(fireflyPoints);

    // --- Warm Golden Coastal Sunlight / Moonlight Shadow Rig (Texel-Snapped Zero Flicker) ---
    const hemiLight = new THREE.HemisphereLight(0xfff7e2, 0x8ea6a8, 0.92);
    scene.add(hemiLight);

    const shadowMapRes = Math.min(2048, renderer.capabilities.maxTextureSize || 2048);
    const SHADOW_HALF_SPAN = 20;
    const sunLight = new THREE.DirectionalLight(0xffe9bf, 1.75);
    sunLight.position.set(18, 22, -26);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(shadowMapRes, shadowMapRes);
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = 96;
    sunLight.shadow.camera.left = -SHADOW_HALF_SPAN;
    sunLight.shadow.camera.right = SHADOW_HALF_SPAN;
    sunLight.shadow.camera.top = SHADOW_HALF_SPAN;
    sunLight.shadow.camera.bottom = -SHADOW_HALF_SPAN;
    sunLight.shadow.bias = -0.00022;
    sunLight.shadow.normalBias = 0.016;
    sunLight.shadow.camera.updateProjectionMatrix();
    scene.add(sunLight);
    scene.add(sunLight.target);
    const shadowFollowPos = new THREE.Vector3(0, 0, 0);

    // Layered Warm Cozy Interior Lights + Real Night Shadow Casters (Chandelier Spot + Billiard Table Spot)
    const interiorShadowRes = Math.min(1024, renderer.capabilities.maxTextureSize || 1024);

    // Soft bounce fill (kept gentle at night so chandelier SpotLight shadows stay crisp & dramatic)
    const interiorFill = new THREE.PointLight(0xffd599, 0.55, 26, 1.35);
    interiorFill.position.set(0, 4.35, 0);
    scene.add(interiorFill);

    // Primary shadow-casting Chandelier SpotLight (casts real night room, furniture & character shadows)
    const interiorShadowLight = new THREE.SpotLight(0xffcf88, 0.45, 27, Math.PI * 0.46, 0.62, 1.25);
    interiorShadowLight.position.set(0, 4.30, 0);
    interiorShadowLight.target.position.set(0, 0, 0);
    interiorShadowLight.castShadow = true;
    interiorShadowLight.shadow.mapSize.set(interiorShadowRes, interiorShadowRes);
    interiorShadowLight.shadow.camera.near = 0.55;
    interiorShadowLight.shadow.camera.far = 21;
    interiorShadowLight.shadow.bias = -0.00045;
    interiorShadowLight.shadow.normalBias = 0.022;
    scene.add(interiorShadowLight);
    scene.add(interiorShadowLight.target);

    // Dedicated shadow-casting Billiard Pendant SpotLight (casts crisp table, cushion, ball, cue & floor shadows)
    const poolSpotLight = new THREE.SpotLight(0xffe4b5, 0.55, 11.5, Math.PI * 0.38, 0.50, 1.32);
    poolSpotLight.position.set(7.4, 2.72, -1.6);
    poolSpotLight.target.position.set(7.4, 0.86, -1.6);
    poolSpotLight.castShadow = true;
    poolSpotLight.shadow.mapSize.set(interiorShadowRes, interiorShadowRes);
    poolSpotLight.shadow.camera.near = 0.35;
    poolSpotLight.shadow.camera.far = 6.8;
    poolSpotLight.shadow.bias = -0.00035;
    poolSpotLight.shadow.normalBias = 0.012;
    scene.add(poolSpotLight);
    scene.add(poolSpotLight.target);

    const poolOverheadLight = new THREE.PointLight(0xffdfaa, 0, 10, 1.55);
    poolOverheadLight.position.set(7.4, 2.38, -1.6);
    scene.add(poolOverheadLight);

    const poolSideLight = new THREE.PointLight(0xffc478, 0, 9.5, 1.6);
    poolSideLight.position.set(5.4, 2.7, -0.2);
    scene.add(poolSideLight);

    const loungeLampLight = new THREE.PointLight(0xffbe73, 0, 13, 1.48);
    loungeLampLight.position.set(-7.1, 2.05, 0.35);
    scene.add(loungeLampLight);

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

    // --- Map Groups: 1) Seaside Scenery  2) Forest Meadow Scenery ---
    const seasideGroup = new THREE.Group();
    const forestGroup = new THREE.Group();
    scene.add(seasideGroup, forestGroup);

    // --- 1. SEASIDE SCENERY (Original Terrain + Exposed Dry White Sand + Curved Shore-Crashing Waves + Deeper Sea + Wooden Pier) ---
    function getShoreCurveOffset(x) {
      return Math.sin(x * 0.085) * 0.72 + Math.cos(x * 0.19 + 0.8) * 0.36 + Math.sin(x * 0.032) * 0.55;
    }
    function getShoreLineZ(x) {
      return -24.6 + getShoreCurveOffset(x);
    }

    const sandMat = new THREE.MeshStandardMaterial({ color: 0xf3ebd8, roughness: 0.95 });
    const sandBeach = new THREE.Mesh(new THREE.PlaneGeometry(180, 90), sandMat);
    sandBeach.rotation.x = -Math.PI / 2;
    sandBeach.position.set(0, -0.04, 20.6); // Exposed dry white sand down to shoreline (~ -24.4)
    sandBeach.receiveShadow = true;
    seasideGroup.add(sandBeach);

    // Submerged seabed slope dipping smoothly downward from shoreline (z=-23.8) to deep seabed (z=-51.4)
    const shoreSlope = new THREE.Mesh(new THREE.PlaneGeometry(180, 28), new THREE.MeshStandardMaterial({ color: 0x5c8b87, roughness: 0.96 }));
    shoreSlope.rotation.x = -Math.PI / 2 - 0.185;
    shoreSlope.position.set(0, -2.62, -37.2);
    shoreSlope.receiveShadow = true;
    seasideGroup.add(shoreSlope);

    const seabed = new THREE.Mesh(new THREE.PlaneGeometry(240, 130), new THREE.MeshStandardMaterial({ color: 0x16425b, roughness: 0.98 }));
    seabed.rotation.x = -Math.PI / 2;
    seabed.position.set(0, -5.15, -104);
    seabed.receiveShadow = true;
    seasideGroup.add(seabed);

    // Procedural Sky/Horizon Reflection EnvMap for realistic ocean water reflections (CPU-backed DataTexture)
    function createWaterEnvTexture() {
      const c = document.createElement('canvas');
      c.width = 512; c.height = 256;
      const ctx = c.getContext('2d');
      const g = ctx.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0.0, '#1e6fd9');
      g.addColorStop(0.28, '#5ab8f5');
      g.addColorStop(0.47, '#dcf2ff');
      g.addColorStop(0.51, '#ffffff');
      g.addColorStop(0.56, '#7dcbe0');
      g.addColorStop(0.75, '#19668c');
      g.addColorStop(1.0, '#0a2a45');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 256);

      const sunGlint = ctx.createRadialGradient(256, 114, 4, 256, 114, 72);
      sunGlint.addColorStop(0, 'rgba(255, 248, 214, 0.96)');
      sunGlint.addColorStop(0.35, 'rgba(255, 232, 170, 0.45)');
      sunGlint.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = sunGlint;
      ctx.fillRect(180, 42, 152, 144);

      const tex = canvasToDataTexture(c, { generateMipmaps: false, minFilter: THREE.LinearFilter });
      tex.mapping = THREE.EquirectangularReflectionMapping;
      tex.needsUpdate = true;
      return tex;
    }
    const oceanEnvTex = createWaterEnvTexture();

    // Smooth undulating ocean with analytic wave normals + sky/sun/moon reflection sheen
    const oceanGeo = new THREE.PlaneGeometry(240, 130, 72, 40);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanBaseY = new Float32Array(oceanGeo.attributes.position.count);
    const oceanColArr = new Float32Array(oceanGeo.attributes.position.count * 3);
    const colShallow = new THREE.Color(0x28a4be);
    const colMidSea  = new THREE.Color(0x11628a);
    const colDeepSea = new THREE.Color(0x093556);
    const tmpSeaCol  = new THREE.Color();
    for (let i = 0; i < oceanBaseY.length; i++) {
      oceanBaseY[i] = oceanGeo.attributes.position.getY(i);
      const wz = oceanGeo.attributes.position.getZ(i) - 89.8;
      const distOut = Math.max(0, Math.min(1, (-24.8 - wz) / 68));
      if (distOut < 0.25) tmpSeaCol.copy(colShallow).lerp(colMidSea, distOut / 0.25);
      else tmpSeaCol.copy(colMidSea).lerp(colDeepSea, (distOut - 0.25) / 0.75);
      oceanColArr[i * 3] = tmpSeaCol.r;
      oceanColArr[i * 3 + 1] = tmpSeaCol.g;
      oceanColArr[i * 3 + 2] = tmpSeaCol.b;
    }
    oceanGeo.setAttribute('color', new THREE.BufferAttribute(oceanColArr, 3));
    const oceanMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.07,
      metalness: 0.28,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      reflectivity: 0.95,
      envMap: oceanEnvTex,
      envMapIntensity: 1.38,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide
    });
    const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    oceanMesh.position.set(0, -0.34, -89.8);
    oceanMesh.receiveShadow = true;
    seasideGroup.add(oceanMesh);

    // Curved Shore-Crashing Wave Foam & Wet Sand Band (follows organic curve along the original coastline!)
    function createFoamLaceTexture() {
      const c = document.createElement('canvas');
      c.width = 256; c.height = 64;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, 256, 64);
      const g = ctx.createLinearGradient(0, 0, 0, 64);
      g.addColorStop(0.0, 'rgba(255,255,255,0)');
      g.addColorStop(0.24, 'rgba(244,252,255,0.45)');
      g.addColorStop(0.54, 'rgba(255,255,255,0.92)');
      g.addColorStop(0.84, 'rgba(240,250,255,0.52)');
      g.addColorStop(1.0, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 64);
      for (let i = 0; i < 160; i++) {
        const bx = (i * 47 + 13) % 256;
        const by = 14 + ((i * 29) % 36);
        const br = 2 + (i % 5);
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.85)' : 'rgba(220,244,252,0.45)';
        ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
      }
      return canvasToDataTexture(c, {
        generateMipmaps: false, minFilter: THREE.LinearFilter,
        wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping
      });
    }
    const foamLaceTex = createFoamLaceTexture();
    foamLaceTex.repeat.set(16, 1);

    function createCurvedShoreRibbon(widthZ, segmentsX = 72) {
      const geo = new THREE.PlaneGeometry(160, widthZ, segmentsX, 1);
      geo.rotateX(-Math.PI / 2);
      const pos = geo.attributes.position;
      const baseLocalZ = new Float32Array(pos.count);
      for (let i = 0; i < pos.count; i++) {
        baseLocalZ[i] = pos.getZ(i);
        const vx = pos.getX(i);
        pos.setZ(i, baseLocalZ[i] + getShoreCurveOffset(vx));
      }
      pos.needsUpdate = true;
      return { geo, baseLocalZ };
    }

    const wetSandRib = createCurvedShoreRibbon(3.2, 72);
    const wetSandMat = new THREE.MeshBasicMaterial({
      color: 0xbda782, transparent: true, opacity: 0.42, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
    });
    const wetSandStrip = new THREE.Mesh(wetSandRib.geo, wetSandMat);
    wetSandStrip.position.set(0, -0.028, -23.6);
    seasideGroup.add(wetSandStrip);

    // 3 Layered Curved Shore-Crashing Wave Foam Ribbons
    const surfLayers = [];
    [
      { w: 1.55, y: -0.014, baseZ: -24.0, phase: 0.0, amp: 1.25, op: 0.88 },
      { w: 1.25, y: -0.018, baseZ: -24.7, phase: 2.1, amp: 1.05, op: 0.68 },
      { w: 1.05, y: -0.022, baseZ: -25.4, phase: 4.2, amp: 0.85, op: 0.52 }
    ].forEach((cfg) => {
      const rib = createCurvedShoreRibbon(cfg.w, 72);
      const mat = new THREE.MeshBasicMaterial({
        map: foamLaceTex, color: 0xf6fdff, transparent: true, opacity: cfg.op, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
      });
      const mesh = new THREE.Mesh(rib.geo, mat);
      mesh.position.set(0, cfg.y, cfg.baseZ);
      seasideGroup.add(mesh);
      surfLayers.push({ mesh, geo: rib.geo, baseLocalZ: rib.baseLocalZ, mat, cfg });
    });

    // --- Wooden Fishing Dock / Pier (On Original Terrain, Zero Daytime Shadow Flicker!) ---
    const DOCK = {
      x: 5.4,
      rampZ1: -21.2, rampZ2: -23.2,
      walkHalfW: 1.25, walkZ2: -31.8,
      tipHalfW: 2.65, tipZ2: -35.8,
      topY: 0.56
    };
    const dockGroup = new THREE.Group();
    const dockPlankMat = new THREE.MeshStandardMaterial({ color: 0x9b724a, roughness: 0.82 });
    const dockTrimMat  = new THREE.MeshStandardMaterial({ color: 0x6b4a2d, roughness: 0.86 });
    const dockPilingMat = new THREE.MeshStandardMaterial({ color: 0x4b3421, roughness: 0.92 });
    const dockRopeMat  = new THREE.MeshStandardMaterial({ color: 0xc8b08a, roughness: 0.9 });

    const rampLen = Math.hypot(DOCK.rampZ1 - DOCK.rampZ2, DOCK.topY + 0.04);
    const rampMesh = new THREE.Mesh(new THREE.BoxGeometry(DOCK.walkHalfW * 2, 0.10, rampLen), dockPlankMat);
    rampMesh.position.set(DOCK.x, (DOCK.topY - 0.04) * 0.5 - 0.05, (DOCK.rampZ1 + DOCK.rampZ2) * 0.5);
    rampMesh.rotation.x = Math.atan2(DOCK.topY + 0.04, DOCK.rampZ1 - DOCK.rampZ2);
    rampMesh.castShadow = false; rampMesh.receiveShadow = true;
    dockGroup.add(rampMesh);

    const walkLen = DOCK.rampZ2 - DOCK.walkZ2;
    const walkTop = new THREE.Mesh(new THREE.BoxGeometry(DOCK.walkHalfW * 2, 0.09, walkLen), dockPlankMat);
    walkTop.position.set(DOCK.x, DOCK.topY - 0.045, (DOCK.rampZ2 + DOCK.walkZ2) * 0.5);
    walkTop.castShadow = false; walkTop.receiveShadow = true;
    const walkSub = new THREE.Mesh(new THREE.BoxGeometry(DOCK.walkHalfW * 2 - 0.18, 0.14, walkLen - 0.16), dockTrimMat);
    walkSub.position.set(DOCK.x, DOCK.topY - 0.17, (DOCK.rampZ2 + DOCK.walkZ2) * 0.5);
    walkSub.castShadow = true; walkSub.receiveShadow = false;
    dockGroup.add(walkTop, walkSub);

    const tipLen = DOCK.walkZ2 - DOCK.tipZ2;
    const tipTop = new THREE.Mesh(new THREE.BoxGeometry(DOCK.tipHalfW * 2, 0.09, tipLen), dockPlankMat);
    tipTop.position.set(DOCK.x, DOCK.topY - 0.045, (DOCK.walkZ2 + DOCK.tipZ2) * 0.5);
    tipTop.castShadow = false; tipTop.receiveShadow = true;
    const tipSub = new THREE.Mesh(new THREE.BoxGeometry(DOCK.tipHalfW * 2 - 0.18, 0.14, tipLen - 0.16), dockTrimMat);
    tipSub.position.set(DOCK.x, DOCK.topY - 0.17, (DOCK.walkZ2 + DOCK.tipZ2) * 0.5);
    tipSub.castShadow = true; tipSub.receiveShadow = false;
    dockGroup.add(tipTop, tipSub);

    const plankLineMat = new THREE.MeshBasicMaterial({
      color: 0x523820, transparent: true, opacity: 0.28,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
    });
    for (let pz = DOCK.rampZ2 - 0.35; pz > DOCK.tipZ2 + 0.15; pz -= 0.45) {
      const w = pz < DOCK.walkZ2 ? DOCK.tipHalfW * 2 - 0.06 : DOCK.walkHalfW * 2 - 0.06;
      const ln = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.03), plankLineMat);
      ln.rotation.x = -Math.PI / 2;
      ln.position.set(DOCK.x, DOCK.topY + 0.002, pz);
      dockGroup.add(ln);
    }

    const dockLanternMats = [];
    const dockLanternHalos = [];
    const dockLanternPools = [];
    const pilingCoords = [
      [-DOCK.walkHalfW + 0.08, -23.4, true], [DOCK.walkHalfW - 0.08, -23.4, true],
      [-DOCK.walkHalfW + 0.08, -27.5, false], [DOCK.walkHalfW - 0.08, -27.5, false],
      [-DOCK.walkHalfW + 0.08, -31.6, false], [DOCK.walkHalfW - 0.08, -31.6, false],
      [-DOCK.tipHalfW + 0.12, -31.9, false], [DOCK.tipHalfW - 0.12, -31.9, false],
      [-DOCK.tipHalfW + 0.12, -35.65, true], [DOCK.tipHalfW - 0.12, -35.65, true]
    ];
    pilingCoords.forEach(([ox, pz, hasLantern]) => {
      const h = hasLantern ? 5.6 : 5.1;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, h, 8), dockPilingMat);
      post.position.set(DOCK.x + ox, DOCK.topY + (hasLantern ? 1.15 : 0.65) - h * 0.5, pz);
      post.castShadow = true;
      dockGroup.add(post);
      if (hasLantern) {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.08, 8), dockTrimMat);
        cap.position.set(DOCK.x + ox, DOCK.topY + 1.18, pz);
        const bulbMat = new THREE.MeshStandardMaterial({ color: 0xffefc2, emissive: 0xffb347, emissiveIntensity: 0.15, roughness: 0.3 });
        const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.20, 8), bulbMat);
        bulb.position.set(DOCK.x + ox, DOCK.topY + 1.32, pz);
        const hat = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.12, 8), dockTrimMat);
        hat.position.set(DOCK.x + ox, DOCK.topY + 1.47, pz);
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({
          map: fireflyGlowTex, color: 0xffbe55, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending
        }));
        halo.position.set(DOCK.x + ox, DOCK.topY + 1.32, pz);
        halo.scale.set(2.2, 2.2, 1);
        const dPool = new THREE.Mesh(
          new THREE.PlaneGeometry(2.6, 2.6),
          new THREE.MeshBasicMaterial({
            map: fireflyGlowTex, color: 0xffb347, transparent: true, opacity: 0,
            depthWrite: false, blending: THREE.AdditiveBlending,
            polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
          })
        );
        dPool.rotation.x = -Math.PI / 2;
        dPool.position.set(DOCK.x + ox, DOCK.topY + 0.006, pz);
        dockGroup.add(cap, bulb, hat, halo, dPool);
        dockLanternMats.push(bulbMat);
        dockLanternHalos.push(halo);
        dockLanternPools.push(dPool.material);
      }
    });

    [-DOCK.walkHalfW + 0.08, DOCK.walkHalfW - 0.08].forEach((ox) => {
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 8.2, 6), dockRopeMat);
      rope.rotation.x = Math.PI / 2;
      rope.position.set(DOCK.x + ox, DOCK.topY + 0.56, -27.5);
      dockGroup.add(rope);
    });

    const dockCrate = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.44, 0.52), dockTrimMat);
    dockCrate.position.set(DOCK.x - 1.95, DOCK.topY + 0.22, -32.45);
    dockCrate.castShadow = true; dockCrate.receiveShadow = true;
    const dockBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.62, 10), dockPilingMat);
    dockBarrel.position.set(DOCK.x - 1.95, DOCK.topY + 0.31, -33.15);
    dockBarrel.castShadow = true; dockBarrel.receiveShadow = true;
    dockGroup.add(dockCrate, dockBarrel);

    const mooredBoat = new THREE.Group();
    const mbHull = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.42, 2.85), new THREE.MeshStandardMaterial({ color: 0x7c4f2b, roughness: 0.78 }));
    mbHull.position.y = 0.08; mbHull.castShadow = true;
    const mbInside = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 2.45), new THREE.MeshStandardMaterial({ color: 0x56351b, roughness: 0.9 }));
    mbInside.position.y = 0.24;
    const mbSeat = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.07, 0.28), dockPlankMat);
    mbSeat.position.set(0, 0.32, 0.1);
    const mbBow = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.85, 4), new THREE.MeshStandardMaterial({ color: 0x7c4f2b, roughness: 0.78 }));
    mbBow.rotation.x = -Math.PI / 2; mbBow.rotation.z = Math.PI / 4; mbBow.scale.set(0.95, 1, 0.48); mbBow.position.set(0, 0.08, -1.78);
    mooredBoat.add(mbHull, mbInside, mbSeat, mbBow);
    mooredBoat.position.set(DOCK.x + 2.75, -0.26, -29.2);
    mooredBoat.rotation.y = 0.08;
    dockGroup.add(mooredBoat);

    const dockLight = new THREE.PointLight(0xffb85c, 0, 16, 1.5);
    dockLight.position.set(DOCK.x, DOCK.topY + 2.1, -33.6);
    dockGroup.add(dockLight);

    seasideGroup.add(dockGroup);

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
    const coconutMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.85 });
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
      for (let c = 0; c < 3; c++) {
        const ca = (c * Math.PI * 2) / 3 + 0.4;
        const nut = new THREE.Mesh(new THREE.SphereGeometry(0.14 * scale, 8, 7), coconutMat);
        nut.position.set(Math.cos(ca) * 0.22 * scale, -0.22 * scale, Math.sin(ca) * 0.22 * scale);
        nut.castShadow = true;
        crown.add(nut);
      }
      pg.add(trunkGroup, crown);
      seasideGroup.add(pg);
      palms.push({ crown, phase: Math.random() * 6 });
    }
    [
      [-14, -17, 1.1, 0.16], [14, -16.5, 1.2, -0.14], [-18, -8, 1.0, 0.12],
      [17, -7, 1.15, -0.15], [-16, 10, 1.05, 0.1], [16, 12, 1.15, -0.12],
      // Coconut palms framing behind the house (z > HOUSE_HALF 11.2)
      [-10.5, 17.5, 1.18, 0.14], [-4.2, 20.5, 1.28, -0.10],
      [2.6, 19.2, 1.12, 0.12], [8.4, 21.0, 1.24, -0.13], [12.2, 16.8, 1.05, 0.16]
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
    const pondBed = new THREE.Mesh(
      new THREE.CylinderGeometry(3.85, 3.85, 0.04, 22),
      new THREE.MeshStandardMaterial({ color: 0x265466, roughness: 0.96 })
    );
    pondBed.position.set(11.5, -0.34, -22);
    forestGroup.add(pondBed);

    const pondWater = new THREE.Mesh(
      new THREE.CylinderGeometry(3.8, 3.8, 0.04, 22),
      new THREE.MeshStandardMaterial({ color: 0x5ab2cf, roughness: 0.14, metalness: 0.18, transparent: true, opacity: 0.72 })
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

    const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x2b2520, roughness: 0.45, metalness: 0.45 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xdff5ff, transparent: true, opacity: 0.16, roughness: 0.12, metalness: 0.15, depthWrite: false });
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
          top.position.set(dir * (2.9 + sideW / 2), 5.44, 0); top.castShadow = true; top.receiveShadow = true;
          const glass = new THREE.Mesh(new THREE.PlaneGeometry(sideW - 0.5, 4.5), glassMat);
          glass.position.set(dir * (2.9 + sideW / 2), 2.85, 0);
          const sill = new THREE.Mesh(new THREE.BoxGeometry(sideW, 0.1, 0.42), bronzeMat);
          sill.position.set(dir * (2.9 + sideW / 2), 0.56, 0);
          wg.add(low, top, glass, sill);
        });
        const lintel = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.85, 0.38), bronzeMat);
        lintel.position.set(0, 5.38, 0); lintel.castShadow = true; lintel.receiveShadow = true;
        [-2.95, 2.95].forEach((jx) => {
          const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 5.0, 0.38), bronzeMat);
          jamb.position.set(jx, 2.5, 0); jamb.castShadow = true; jamb.receiveShadow = true;
          wg.add(jamb);
        });
        wg.add(lintel);
      } else {
        const low = new THREE.Mesh(new THREE.BoxGeometry(width, 0.6, 0.32), wallMat);
        low.position.set(0, 0.3, 0); low.castShadow = true; low.receiveShadow = true;
        const header = new THREE.Mesh(new THREE.BoxGeometry(width, 0.75, 0.32), wallMat);
        header.position.set(0, 5.42, 0); header.castShadow = true; header.receiveShadow = true;
        const sill = new THREE.Mesh(new THREE.BoxGeometry(width, 0.1, 0.42), bronzeMat);
        sill.position.set(0, 0.62, 0);
        const glass = new THREE.Mesh(new THREE.PlaneGeometry(width - 1.0, 4.45), glassMat);
        glass.position.set(0, 2.85, 0);
        wg.add(low, header, sill, glass);
        [-7.4, -2.5, 2.5, 7.4].forEach((mx) => {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 4.5, 0.34), bronzeMat);
          post.position.set(mx, 2.85, 0); post.castShadow = true; post.receiveShadow = true;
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
      col.position.set(cx, 2.95, cz); col.castShadow = true; col.receiveShadow = true;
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
    pedestal.position.y = (TABLE_TOP_Y - 0.12) / 2; pedestal.castShadow = true; pedestal.receiveShadow = true;
    const pedestalRing = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.42, 0.06, 8), brassMat);
    pedestalRing.position.y = 0.03;
    scene.add(tableBase, brassTrim, tableTop, pedestal, pedestalRing);

    // --- Sittable Spots (6 Chairs + Sofa) ---
    const sittableSpots = [];

    // 2. Six Sculpted Designer Dining Chairs (Sittable!)
    function addDesignerChair(angle) {
      const ch = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 14), whiteCushionMat);
      seat.position.y = 0.48; seat.castShadow = true; seat.receiveShadow = true;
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
    sBase1.position.set(0, 0.24, 0); sBase1.castShadow = true; sBase1.receiveShadow = true;
    const sBase2 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.36, 1.85), whiteCushionMat);
    sBase2.position.set(1.12, 0.24, -1.35); sBase2.castShadow = true; sBase2.receiveShadow = true;
    const sBack1 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.65, 0.22), whiteCushionMat);
    sBack1.position.set(0, 0.65, 0.37); sBack1.castShadow = true; sBack1.receiveShadow = true;
    const sArm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.54, 0.95), whiteCushionMat);
    sArm.position.set(-1.5, 0.5, 0); sArm.castShadow = true; sArm.receiveShadow = true;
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
    ctTop.position.y = 0.42; ctTop.castShadow = true; ctTop.receiveShadow = true;
    const ctBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 0.4, 16), walnutMat);
    ctBase.position.y = 0.2; ctBase.castShadow = true; ctBase.receiveShadow = true;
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
      pot.position.y = 0.29; pot.castShadow = true; pot.receiveShadow = true;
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

    // --- Villa Interior Architectural Lighting + Clickable 3D Wall Switch ---
    const villaLightEmissives = [];
    const villaLightHalos = [];

    const chandelierGroup = new THREE.Group();
    const chanRod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.45, 8), brassMat);
    chanRod.position.y = 5.12;
    const chanRing = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.045, 10, 28), brassMat);
    chanRing.rotation.x = Math.PI / 2; chanRing.position.y = 4.42;
    const chanGlowMat = new THREE.MeshStandardMaterial({ color: 0xfff7dc, emissive: 0xffc66d, emissiveIntensity: 1.0, roughness: 0.25 });
    const chanGlowRing = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.026, 8, 28), chanGlowMat);
    chanGlowRing.rotation.x = Math.PI / 2; chanGlowRing.position.y = 4.38;
    const chanHalo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: fireflyGlowTex, color: 0xffd285, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    chanHalo.position.set(0, 4.32, 0); chanHalo.scale.set(4.8, 4.8, 1);
    chandelierGroup.add(chanRod, chanRing, chanGlowRing, chanHalo);
    scene.add(chandelierGroup);
    villaLightEmissives.push(chanGlowMat);
    villaLightHalos.push({ sprite: chanHalo, baseOp: 0.52 });

    [[-6.8, -6.8], [6.8, -6.8], [-6.8, 6.8], [6.8, 6.8]].forEach(([lx, lz]) => {
      const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 12), bronzeMat);
      bezel.position.set(lx, 5.68, lz);
      const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfff8e2, emissive: 0xffcc75, emissiveIntensity: 0.95, roughness: 0.2 });
      const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 12), bulbMat);
      bulb.position.set(lx, 5.65, lz);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: fireflyGlowTex, color: 0xffd58a, transparent: true, opacity: 0.34, depthWrite: false, blending: THREE.AdditiveBlending
      }));
      halo.position.set(lx, 5.45, lz); halo.scale.set(2.4, 2.4, 1);
      ceilingGroup.add(bezel, bulb, halo);
      villaLightEmissives.push(bulbMat);
      villaLightHalos.push({ sprite: halo, baseOp: 0.34 });
    });

    const floorLamp = new THREE.Group();
    const flBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.06, 12), brassMat);
    flBase.position.y = 0.03;
    const flPole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.85, 8), brassMat);
    flPole.position.y = 0.96;
    const flShadeMat = new THREE.MeshStandardMaterial({ color: 0xfff4d6, emissive: 0xffc46b, emissiveIntensity: 0.85, roughness: 0.65, side: THREE.DoubleSide });
    const flShade = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 0.38, 14, 1, true), flShadeMat);
    flShade.position.y = 1.92;
    const flHalo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: fireflyGlowTex, color: 0xffcb74, transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    flHalo.position.set(0, 1.88, 0); flHalo.scale.set(2.1, 2.1, 1);
    floorLamp.add(flBase, flPole, flShade, flHalo);
    floorLamp.position.set(-7.6, 0, -0.35);
    scene.add(floorLamp);
    villaLightEmissives.push(flShadeMat);
    villaLightHalos.push({ sprite: flHalo, baseOp: 0.42 });

    // Physical 3D Wall Rocker Switch on right jamb beside oceanfront glass doorway
    const WALL_SWITCH_POS = new THREE.Vector3(3.16, 1.42, -10.92);
    const wallSwitchGroup = new THREE.Group();
    wallSwitchGroup.position.copy(WALL_SWITCH_POS);
    const swPlate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.045), new THREE.MeshStandardMaterial({ color: 0xf4f4f2, roughness: 0.35 }));
    const swBezel = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.35, 0.025), bronzeMat);
    swBezel.position.z = -0.015;
    const swRocker = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.055), new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.35 }));
    swRocker.position.set(0, 0.02, 0.02);
    const swLedMat = new THREE.MeshBasicMaterial({ color: 0xffc45e });
    const swLed = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.016, 0.018), swLedMat);
    swLed.position.set(0, -0.105, 0.026);
    const swHitbox = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.72, 0.35), new THREE.MeshBasicMaterial({ visible: false }));
    wallSwitchGroup.add(swBezel, swPlate, swRocker, swLed, swHitbox);
    scene.add(wallSwitchGroup);

    // Warm Credenza Dome Lamp Inner Glow & Soft Halo (v26 Cozy Warm Lighting)
    const credenzaBulbMat = new THREE.MeshStandardMaterial({ color: 0xfff5d6, emissive: 0xffb85c, emissiveIntensity: 0.9, roughness: 0.25 });
    const credenzaBulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), credenzaBulbMat);
    credenzaBulb.position.set(-1.1, 1.30, 9.8);
    const credenzaHalo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: fireflyGlowTex, color: 0xffc46e, transparent: true, opacity: 0.38, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    credenzaHalo.position.set(-1.1, 1.32, 9.8);
    credenzaHalo.scale.set(2.0, 2.0, 1);
    scene.add(credenzaBulb, credenzaHalo);
    villaLightEmissives.push(credenzaBulbMat);
    villaLightHalos.push({ sprite: credenzaHalo, baseOp: 0.44 });

    // Classic 3-Shade Brass & Emerald Billiard Table Pendant Lamp + Soft Volumetric Cones (hides with ceilingGroup in top-down view)
    const villaWarmPools = [];
    const poolPendant = new THREE.Group();
    poolPendant.position.set(7.4, 0, -1.6);
    const ppBar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 2.3, 8), brassMat);
    ppBar.rotation.x = Math.PI / 2; ppBar.position.set(0, 3.05, 0);
    [-0.78, 0.78].forEach((pz) => {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 2.85, 8), brassMat);
      stem.position.set(0, 4.48, pz);
      poolPendant.add(stem);
    });
    const ppShadeMat = new THREE.MeshStandardMaterial({ color: 0x0f5c3e, roughness: 0.28, metalness: 0.35, side: THREE.DoubleSide });
    [-0.9, 0, 0.9].forEach((pz) => {
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.24, 16, 1, true), ppShadeMat);
      shade.position.set(0, 2.88, pz);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.014, 8, 24), brassMat);
      rim.rotation.x = Math.PI / 2; rim.position.set(0, 2.76, pz);
      const pBulbMat = new THREE.MeshStandardMaterial({ color: 0xffecc2, emissive: 0xffb347, emissiveIntensity: 0.65, roughness: 0.25 });
      const pBulb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), pBulbMat);
      pBulb.position.set(0, 2.78, pz);
      const pHalo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: fireflyGlowTex, color: 0xffd788, transparent: true, opacity: 0.34, depthWrite: false, blending: THREE.AdditiveBlending
      }));
      pHalo.position.set(0, 2.72, pz);
      pHalo.scale.set(2.1, 2.1, 1);
      const coneMat = new THREE.MeshBasicMaterial({
        color: 0xffd896, transparent: true, opacity: 0, depthWrite: false,
        blending: THREE.AdditiveBlending, side: THREE.DoubleSide
      });
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.92, 1.82, 16, 1, true), coneMat);
      cone.position.set(0, 1.84, pz);
      poolPendant.add(shade, rim, pBulb, pHalo, cone);
      villaLightEmissives.push(pBulbMat);
      villaLightHalos.push({ sprite: pHalo, baseOp: 0.36 });
      villaWarmPools.push({ mat: coneMat, baseOp: 0.04 });
    });
    ceilingGroup.add(poolPendant);

    // Soft Additive Warm Light Pools (Cozy Warm Night Glow on Floor, Tables & Open Oceanfront Porch)
    function addWarmGlowPool(x, y, z, w, h, colorHex, baseOp) {
      const mat = new THREE.MeshBasicMaterial({
        map: fireflyGlowTex, color: colorHex, transparent: true, opacity: 0,
        depthWrite: false, blending: THREE.AdditiveBlending,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      scene.add(m);
      villaWarmPools.push({ mat, baseOp });
      return m;
    }
    addWarmGlowPool(0, 0.025, 0, 11.5, 11.5, 0xffc675, 0.18);             // Center living room warm floor pool
    addWarmGlowPool(0, TABLE_TOP_Y + 0.012, 0, 5.4, 5.4, 0xffd899, 0.18); // Gaming table felt warm glow
    addWarmGlowPool(7.4, 0.865, -1.6, 2.3, 4.1, 0xffe0a3, 0.07);          // Pool table baize gentle glow
    addWarmGlowPool(-7.3, 0.025, 0.4, 6.8, 6.8, 0xffb866, 0.19);          // Lounge sofa & floor lamp cozy pool
    addWarmGlowPool(0, 0.148, -13.1, 9.6, 6.2, 0xffbe6e, 0.22);           // Warm amber glow spilling onto terrace deck

    // Soft Grounded Contact & Ambient-Occlusion Shadows (Night Room Furniture & Lit Pool Table Footprint)
    function createSoftContactShadowTex(isRect = false) {
      const c = document.createElement('canvas');
      c.width = 128; c.height = 128;
      const ctx = c.getContext('2d');
      if (isRect) {
        const g = ctx.createRadialGradient(64, 64, 18, 64, 64, 62);
        g.addColorStop(0.0, 'rgba(4, 6, 12, 0.72)');
        g.addColorStop(0.55, 'rgba(4, 6, 12, 0.46)');
        g.addColorStop(0.82, 'rgba(4, 6, 12, 0.16)');
        g.addColorStop(1.0, 'rgba(4, 6, 12, 0.0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 128, 128);
      } else {
        const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
        g.addColorStop(0.0, 'rgba(4, 6, 12, 0.68)');
        g.addColorStop(0.48, 'rgba(4, 6, 12, 0.36)');
        g.addColorStop(0.80, 'rgba(4, 6, 12, 0.10)');
        g.addColorStop(1.0, 'rgba(4, 6, 12, 0.0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 128, 128);
      }
      return canvasToDataTexture(c, { generateMipmaps: false, minFilter: THREE.LinearFilter });
    }
    const softRoundShadowTex = createSoftContactShadowTex(false);
    const softRectShadowTex = createSoftContactShadowTex(true);
    const villaContactShadows = [];
    function addContactShadow(x, y, z, w, l, baseOp, isRect = false, rotY = 0) {
      const mat = new THREE.MeshBasicMaterial({
        map: isRect ? softRectShadowTex : softRoundShadowTex,
        transparent: true,
        opacity: baseOp,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), mat);
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = rotY;
      m.position.set(x, y, z);
      m.renderOrder = 1;
      scene.add(m);
      villaContactShadows.push({ mat, baseOp });
      return m;
    }
    // Under-furniture soft AO shadows inside the villa
    addContactShadow(0, 0.026, 0, 6.2, 6.2, 0.38, false);            // Central gaming table shadow footprint
    addContactShadow(-7.6, 0.014, 1.8, 1.65, 3.85, 0.42, true);      // L-shaped sofa main body
    addContactShadow(-6.35, 0.014, 0.65, 2.25, 1.45, 0.38, true);    // L-shaped sofa chaise
    addContactShadow(-5.8, 0.015, 1.4, 2.15, 2.15, 0.36, false);     // Coffee table
    addContactShadow(0, 0.014, 9.8, 4.1, 1.35, 0.42, true);          // Walnut credenza
    addContactShadow(-7.8, 0.014, 9.7, 2.75, 1.15, 0.40, true);      // Left bookshelf
    addContactShadow(7.8, 0.014, 9.7, 2.75, 1.15, 0.40, true);       // Right bookshelf
    // Pool table deep overhead-lit floor shadow footprint (dramatically anchors the lit table at night)
    addContactShadow(7.4, 0.013, -1.6, 3.15, 5.05, 0.56, true);
    // Subtle AO discs under the 6 dining chairs
    for (let i = 0; i < 6; i++) {
      const ca = (i * Math.PI * 2) / 6 + 0.35;
      addContactShadow(Math.cos(ca) * 3.75, 0.026, Math.sin(ca) * 3.75, 1.15, 1.15, 0.28, false);
    }

    function applyVillaLightsVisual(nightFactor = 0) {
      const on = Boolean(state.villaLightsOn);
      const boost = 1 + nightFactor * 1.65;
      // Primary shadow-casting chandelier & pool spotlights drive crisp night shadows; fills stay balanced
      interiorShadowLight.intensity = on ? (0.42 + nightFactor * 2.75) : 0.0;
      interiorShadowLight.castShadow = on;
      interiorFill.intensity = on ? (0.34 + nightFactor * 0.70) : 0.0;
      poolSpotLight.intensity = on ? (0.55 + nightFactor * 2.45) : 0.0;
      poolSpotLight.castShadow = on;
      poolOverheadLight.intensity = on ? (0.14 + nightFactor * 0.42) : 0.0;
      poolSideLight.intensity = on ? (0.10 + nightFactor * 0.30) : 0.0;
      loungeLampLight.intensity = on ? (0.18 + nightFactor * 1.18) : 0.0;
      villaLightEmissives.forEach((m) => {
        m.emissiveIntensity = on ? (0.85 * boost) : 0.0;
      });
      villaLightHalos.forEach(({ sprite, baseOp }) => {
        sprite.material.opacity = on ? Math.min(0.95, baseOp * (0.42 + nightFactor * 1.12)) : 0;
      });
      villaWarmPools.forEach(({ mat, baseOp }) => {
        mat.opacity = on ? baseOp * Math.max(0, (nightFactor - 0.08) / 0.92) : 0;
      });
      villaContactShadows.forEach(({ mat, baseOp }) => {
        const mult = on ? (0.62 + nightFactor * 0.56) : (0.52 + nightFactor * 0.16);
        mat.opacity = Math.min(0.82, baseOp * mult);
      });
      swRocker.rotation.x = on ? -0.22 : 0.22;
      swLedMat.color.setHex(on ? 0xffc45e : 0x7dd3fc);
      if (el.btnDrawerLightToggle) el.btnDrawerLightToggle.textContent = `室内灯：${on ? '开' : '关'}`;
      if (el.btnVillaLight) el.btnVillaLight.textContent = on ? '关灯' : '开灯';
    }
    applyVillaLightsVisual(0);

    function toggleVillaLights(broadcast = true, forceState = null) {
      state.villaLightsOn = typeof forceState === 'boolean' ? forceState : !state.villaLightsOn;
      SFX.playSwitch(state.villaLightsOn);
      applyVillaLightsVisual(currentNightFactor);
      if (broadcast) {
        broadcastMessage({ type: 'villa_light', senderId: clientId, on: state.villaLightsOn, ts: Date.now() });
        showToast(state.villaLightsOn ? '已打开室内灯光' : '已关闭室内灯光');
      }
    }

    // --- 5. 3D 比赛级九尺联机台球桌（完全封闭箱体 + 零闪烁库边 + 高亮3D光束 + 接触阴影 + 完整8球裁判 + 独立双视角缩放） ---
    const POOL = {
      x: 7.4,
      z: -1.6,
      topY: 0.86,
      halfW: 0.96,
      halfL: 1.92,
      ballR: 0.043,
      pocketR: 0.092,
      pocketCornerR: 0.092,
      pocketSideR: 0.100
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

      // Subtle inner-cushion overhang ambient shadow around all 4 table rails
      const edgeW = 54;
      const gL = ctx.createLinearGradient(0, 0, edgeW, 0);
      gL.addColorStop(0, 'rgba(0,0,0,0.34)'); gL.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gL; ctx.fillRect(0, 0, edgeW, 2048);
      const gR = ctx.createLinearGradient(1024, 0, 1024 - edgeW, 0);
      gR.addColorStop(0, 'rgba(0,0,0,0.34)'); gR.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gR; ctx.fillRect(1024 - edgeW, 0, edgeW, 2048);
      const gT = ctx.createLinearGradient(0, 0, 0, edgeW);
      gT.addColorStop(0, 'rgba(0,0,0,0.34)'); gT.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gT; ctx.fillRect(0, 0, 1024, edgeW);
      const gB = ctx.createLinearGradient(0, 2048, 0, 2048 - edgeW);
      gB.addColorStop(0, 'rgba(0,0,0,0.34)'); gB.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gB; ctx.fillRect(0, 2048 - edgeW, 1024, edgeW);

      return canvasToDataTexture(c, {
        anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1)
      });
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
    subPlinth.castShadow = true; subPlinth.receiveShadow = true;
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
      leg.receiveShadow = true;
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
      { x: -POOL.halfW + 0.010, z: -POOL.halfL + 0.010, corner: true,  r: POOL.pocketCornerR },
      { x:  POOL.halfW - 0.010, z: -POOL.halfL + 0.010, corner: true,  r: POOL.pocketCornerR },
      { x: -POOL.halfW + 0.010, z:  POOL.halfL - 0.010, corner: true,  r: POOL.pocketCornerR },
      { x:  POOL.halfW - 0.010, z:  POOL.halfL - 0.010, corner: true,  r: POOL.pocketCornerR },
      { x: -POOL.halfW - 0.018, z: 0,                   corner: false, r: POOL.pocketSideR },
      { x:  POOL.halfW + 0.018, z: 0,                   corner: false, r: POOL.pocketSideR }
    ];
    POOL_POCKETS.forEach((pk) => {
      const pr = pk.r || POOL.pocketR;
      // Enclosed dark drop cup inside table
      const cup = new THREE.Mesh(
        new THREE.CylinderGeometry(pr * 0.92, pr * 0.82, 0.14, 22),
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
      const mouth = new THREE.Mesh(new THREE.CircleGeometry(pr * 0.90, 22), mouthMat);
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
      const tex = canvasToDataTexture(c);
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
      return canvasToDataTexture(c, { generateMipmaps: false, minFilter: THREE.LinearFilter });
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
      mesh.receiveShadow = true;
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
    poolGroup.add(aimVisualGroup, bihHaloMesh);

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
    let lastPoolShooterId = '';
    let poolAimSyncAt = 0;
    let poolAimWasActive = false;
    let lastPoolAimSent = { angle: 999, power: -1, sx: 999, sy: 999 };
    let poolStateSyncAt = 0;
    const remoteCueState = {
      active: false,
      angle: 0,
      power: 0,
      spinX: 0,
      spinY: 0,
      cx: 0,
      cz: 0,
      ts: 0,
      senderId: ''
    };
    const remoteCueRender = { angle: 0, power: 0, spinX: 0, spinY: 0, initialized: false };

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
        b.mesh.scale.set(1, 1, 1);
        b.mesh.quaternion.normalize();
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
      cue.mesh.quaternion.identity();
      cue.mesh.scale.set(1, 1, 1);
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
          b.mesh.quaternion.identity();
          b.mesh.scale.set(1, 1, 1);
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
      showToast(poolMatch.mode === '8ball' ? '已开启标准双人 8 球对局（45秒出杆计时）' : '已切换为自由练习模式');
    }

    function getPoolSnapshot(includeVel = false) {
      return {
        balls: poolBalls.map((b) => {
          const entry = { n: b.num, x: Number(b.x.toFixed(3)), z: Number(b.z.toFixed(3)), p: b.potted ? 1 : 0 };
          if (includeVel && !b.potted) {
            entry.vx = Number((b.vx || 0).toFixed(3));
            entry.vz = Number((b.vz || 0).toFixed(3));
            entry.sl = Number((b.slide || 0).toFixed(2));
          }
          return entry;
        }),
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

    function applyPoolSnapshot(snap, opts = null) {
      if (!snap) return;
      const isLiveMoving = Boolean(opts && opts.moving);
      const arr = Array.isArray(snap) ? snap : snap.balls;
      if (Array.isArray(arr) && arr.length === 16) {
        arr.forEach((it) => {
          const b = poolBalls[it.n];
          if (!b) return;
          const nx = Number(it.x) || 0;
          const nz = Number(it.z) || 0;
          const np = Boolean(it.p);
          if (isLiveMoving && !np && !b.potted) {
            const dist = Math.hypot(nx - b.x, nz - b.z);
            const blend = dist > 0.22 ? 1.0 : 0.48;
            b.x += (nx - b.x) * blend;
            b.z += (nz - b.z) * blend;
            if (typeof it.vx === 'number') b.vx = b.vx + (it.vx - b.vx) * 0.65;
            if (typeof it.vz === 'number') b.vz = b.vz + (it.vz - b.vz) * 0.65;
            if (typeof it.sl === 'number') b.slide = it.sl;
          } else {
            b.x = nx; b.z = nz;
            b.vx = isLiveMoving && !np && typeof it.vx === 'number' ? it.vx : 0;
            b.vz = isLiveMoving && !np && typeof it.vz === 'number' ? it.vz : 0;
            if (!isLiveMoving) b.slide = 0;
            b.potted = np;
          }
        });
      }
      if (snap.match) {
        poolMatch.mode = snap.match.mode === '8ball' ? '8ball' : 'free';
        poolMatch.turn = snap.match.turn === 2 ? 2 : 1;
        if (snap.match.groups) poolMatch.groups = snap.match.groups;
        if (snap.match.scores) poolMatch.scores = snap.match.scores;
        if (snap.match.fouls) poolMatch.fouls = snap.match.fouls;
        poolMatch.isBreak = Boolean(snap.match.isBreak);
        if (!isLiveMoving) poolMatch.turnStartMs = Date.now();
      }
      poolBallsMoving = isLiveMoving;
      syncPoolBallMeshes();
      if (!isLiveMoving) updatePoolMatchUI();
    }

    function applyPoolRemoteAim(msg) {
      if (!msg || !msg.senderId || msg.senderId === clientId) return;
      if (!msg.active) {
        if (!remoteCueState.senderId || remoteCueState.senderId === msg.senderId) {
          remoteCueState.active = false;
          remoteCueRender.initialized = false;
        }
        return;
      }
      remoteCueState.active = true;
      remoteCueState.angle = Number(msg.angle) || 0;
      remoteCueState.power = Math.max(0, Math.min(100, Number(msg.power) || 0));
      remoteCueState.spinX = Math.max(-1, Math.min(1, Number(msg.sx) || 0));
      remoteCueState.spinY = Math.max(-1, Math.min(1, Number(msg.sy) || 0));
      remoteCueState.cx = Number(msg.cx) || 0;
      remoteCueState.cz = Number(msg.cz) || 0;
      remoteCueState.ts = Date.now();
      remoteCueState.senderId = msg.senderId;
      // Gently align cue ball if stationary and slightly drifted from shooter
      if (!poolBallsMoving && !poolMatch.bihActive && typeof msg.cx === 'number' && typeof msg.cz === 'number') {
        const cue = poolBalls[0];
        if (cue && !cue.potted) {
          const d = Math.hypot(cue.x - remoteCueState.cx, cue.z - remoteCueState.cz);
          if (d > 0.008 && d < 0.25) {
            cue.x = remoteCueState.cx;
            cue.z = remoteCueState.cz;
            syncPoolBallMeshes();
          }
        }
      }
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

    function shootPoolBall(angle, powerPct, broadcast = false, cuePos = null, spin = null, shooterId = '') {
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

      const speed = 0.72 + Math.pow(pwr / 100, 1.18) * 4.28;
      cue.vx = -Math.sin(angle) * speed;
      cue.vz = -Math.cos(angle) * speed;
      cue.slide = 1.0;
      cueSpinPending = { x: sx, y: sy, hit: false };
      cueStrikeAnim = 1.0;
      poolBallsMoving = true;
      lastPoolShooterId = broadcast ? clientId : (shooterId || '');
      poolStateSyncAt = Date.now();
      remoteCueState.active = false;
      remoteCueRender.initialized = false;
      poolAimWasActive = false;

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
      const nowAim = Date.now();
      const show = state.viewMode === 'pool' && !poolBallsMoving && !poolMatch.bihActive && !cue.potted && !poolMatch.winner;

      // Broadcast local cue stick movement so opponents & bystanders see it live
      if (show) {
        const changed = !poolAimWasActive
          || Math.abs(poolAimAngle - lastPoolAimSent.angle) > 0.004
          || Math.abs(poolPowerPct - lastPoolAimSent.power) >= 1
          || Math.abs(poolSpinX - lastPoolAimSent.sx) > 0.02
          || Math.abs(poolSpinY - lastPoolAimSent.sy) > 0.02;
        if ((changed && nowAim - poolAimSyncAt >= 90) || (nowAim - poolAimSyncAt >= 900)) {
          poolAimSyncAt = nowAim;
          poolAimWasActive = true;
          lastPoolAimSent = { angle: poolAimAngle, power: poolPowerPct, sx: poolSpinX, sy: poolSpinY };
          broadcastMessage({
            type: 'pool_aim',
            senderId: clientId,
            active: true,
            angle: Number(poolAimAngle.toFixed(4)),
            power: Math.round(poolPowerPct),
            sx: Number(poolSpinX.toFixed(2)),
            sy: Number(poolSpinY.toFixed(2)),
            cx: Number(cue.x.toFixed(3)),
            cz: Number(cue.z.toFixed(3)),
            ts: nowAim
          });
        }
      } else if (poolAimWasActive) {
        poolAimWasActive = false;
        broadcastMessage({ type: 'pool_aim', senderId: clientId, active: false, ts: nowAim });
      }

      const showRemoteCue = !show && !poolBallsMoving && !poolMatch.winner && !cue.potted && remoteCueState.active && (nowAim - remoteCueState.ts < 3200);
      cueGroup.visible = show || cueStrikeAnim > 0 || showRemoteCue;
      aimVisualGroup.visible = show;
      bihHaloMesh.visible = state.viewMode === 'pool' && poolMatch.bihActive && !cue.potted;
      if (bihHaloMesh.visible) {
        bihHaloMesh.position.set(cue.x, POOL.topY + 0.006, cue.z);
      }

      if (show || cueStrikeAnim > 0) {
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
      } else if (showRemoteCue) {
        if (!remoteCueRender.initialized) {
          remoteCueRender.angle = remoteCueState.angle;
          remoteCueRender.power = remoteCueState.power;
          remoteCueRender.spinX = remoteCueState.spinX;
          remoteCueRender.spinY = remoteCueState.spinY;
          remoteCueRender.initialized = true;
        } else {
          let dAng = remoteCueState.angle - remoteCueRender.angle;
          while (dAng > Math.PI) dAng -= Math.PI * 2;
          while (dAng < -Math.PI) dAng += Math.PI * 2;
          remoteCueRender.angle += dAng * 0.35;
          remoteCueRender.power += (remoteCueState.power - remoteCueRender.power) * 0.35;
          remoteCueRender.spinX += (remoteCueState.spinX - remoteCueRender.spinX) * 0.35;
          remoteCueRender.spinY += (remoteCueState.spinY - remoteCueRender.spinY) * 0.35;
        }
        cueGroup.position.set(cue.x, POOL.topY + POOL.ballR, cue.z);
        cueGroup.rotation.y = remoteCueRender.angle;
        const pullback = (remoteCueRender.power / 100) * 0.44;
        cueInner.position.set(
          remoteCueRender.spinX * POOL.ballR * 0.52,
          remoteCueRender.spinY * POOL.ballR * 0.52,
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
      } else if (state.viewMode === 'pool' && poolMatch.mode === '8ball' && !poolBallsMoving && !poolMatch.winner) {
        const elapsed = (nowMs - poolMatch.turnStartMs) / 1000;
        const rem = Math.max(0, poolMatch.turnLimitSec - elapsed);
        if (el.poolTimerText) el.poolTimerText.textContent = `⏱ ${Math.ceil(rem)}s`;
        if (el.poolTimerArc) {
          el.poolTimerArc.setAttribute('opacity', '1');
          el.poolTimerArc.setAttribute('stroke-dashoffset', String((1 - rem / poolMatch.turnLimitSec) * 132));
          el.poolTimerArc.setAttribute('stroke', rem <= 10 ? '#f87171' : '#f5c96b');
        }
        if (rem <= 0) {
          // Automatic shot-clock timeout foul!
          const cur = poolMatch.turn;
          const opp = cur === 1 ? 2 : 1;
          const curName = cur === 1 ? poolMatch.p1Name : poolMatch.p2Name;
          const oppName = opp === 1 ? poolMatch.p1Name : poolMatch.p2Name;
          SFX.playPool('foul', 0.9);
          poolMatch.fouls[cur] = (poolMatch.fouls[cur] || 0) + 1;
          if (poolMatch.fouls[cur] >= 3) {
            declarePoolWinner(opp, `${curName} 超时且累计连续 3 次犯规，判负！`);
          } else {
            poolMatch.turn = opp;
            poolMatch.turnStartMs = Date.now();
            showToast(`⏱ ${curName} 出杆超时犯规！换 ${oppName} 获自由球`);
            startBallInHand(false);
          }
        }
      } else if (el.poolTimerArc) {
        el.poolTimerArc.setAttribute('opacity', '0');
      }

      if (poolBallsMoving) {
        const substeps = 8;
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
              if (Math.hypot(b.x - pk.x, b.z - pk.z) < (pk.r || POOL.pocketR)) {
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
            const railE = 0.81;
            const railGrip = 0.96;
            if (b.x > limX) {
              b.x = limX; railSpeed = Math.abs(b.vx); b.vx = -railSpeed * railE; b.vz *= railGrip; hitRail = true;
              if (b.num === 0 && Math.abs(cueSpinPending.x) > 0.05) { b.vz -= cueSpinPending.x * railSpeed * 0.30; cueSpinPending.x *= 0.42; }
            } else if (b.x < -limX) {
              b.x = -limX; railSpeed = Math.abs(b.vx); b.vx = railSpeed * railE; b.vz *= railGrip; hitRail = true;
              if (b.num === 0 && Math.abs(cueSpinPending.x) > 0.05) { b.vz += cueSpinPending.x * railSpeed * 0.30; cueSpinPending.x *= 0.42; }
            }
            if (b.z > limZ) {
              b.z = limZ; railSpeed = Math.max(railSpeed, Math.abs(b.vz)); b.vz = -Math.abs(b.vz) * railE; b.vx *= railGrip; hitRail = true;
              if (b.num === 0 && Math.abs(cueSpinPending.x) > 0.05) { b.vx += cueSpinPending.x * railSpeed * 0.30; cueSpinPending.x *= 0.42; }
            } else if (b.z < -limZ) {
              b.z = -limZ; railSpeed = Math.max(railSpeed, Math.abs(b.vz)); b.vz = Math.abs(b.vz) * railE; b.vx *= railGrip; hitRail = true;
              if (b.num === 0 && Math.abs(cueSpinPending.x) > 0.05) { b.vx -= cueSpinPending.x * railSpeed * 0.30; cueSpinPending.x *= 0.42; }
            }
            if (hitRail) {
              b.slide = Math.max(b.slide || 0, Math.min(0.55, railSpeed * 0.14));
              if (railSpeed > 0.3) SFX.playPool('rail', Math.min(1, railSpeed / 4.2));
              if (shotCtx) {
                if (shotCtx.firstHit !== null) shotCtx.railHitCount++;
                if (b.num > 0) shotCtx.breakRails.add(b.num);
              }
            }

            // Cloth friction (smooth rolling deceleration)
            const spd = Math.hypot(b.vx, b.vz);
            if (spd > 0.001) {
              let decel;
              if ((b.slide || 0) > 0) {
                // Phase 1: Kinetic sliding friction (ball bites cloth right after strike)
                b.slide = Math.max(0, b.slide - sdt * 2.2);
                decel = (1.18 * (0.45 + 0.55 * b.slide)) * sdt;
              } else {
                // Phase 2: Pure rolling friction (smooth long glide, gentle final settle)
                decel = (spd > 0.40 ? 0.38 : 0.58) * sdt;
              }
              const nextSpd = Math.max(0, spd - decel) * Math.pow(0.96, sdt);
              if (nextSpd < 0.022) {
                b.vx = 0; b.vz = 0;
              } else {
                const ratio = nextSpd / spd;
                b.vx *= ratio; b.vz *= ratio;
                anyMoving = true;
                rollAxis.set(b.vz, 0, -b.vx).normalize();
                rollQ.setFromAxisAngle(rollAxis, (nextSpd * sdt) / POOL.ballR);
                b.mesh.quaternion.premultiply(rollQ).normalize();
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
                  const imp = -0.94 * vn;
                  a.vx -= imp * nx; a.vz -= imp * nz;
                  b.vx += imp * nx; b.vz += imp * nz;
                  // Cut-induced throw (phenolic ball-ball tangential friction)
                  const tx = -nz; const tz = nx;
                  const vt = (b.vx - a.vx) * tx + (b.vz - a.vz) * tz;
                  const maxThrow = Math.abs(imp) * 0.045;
                  const jThrow = Math.max(-maxThrow, Math.min(maxThrow, -vt * 0.12));
                  a.vx -= jThrow * tx; a.vz -= jThrow * tz;
                  b.vx += jThrow * tx; b.vz += jThrow * tz;

                  a.slide = Math.max(a.slide || 0, Math.min(0.65, Math.abs(vn) * 0.14));
                  b.slide = Math.max(b.slide || 0, Math.min(0.65, Math.abs(vn) * 0.14));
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
          // Pool ball <-> 3D Dice physical collision interaction (mass-weighted impulse + spin)
          if (typeof tableDice !== 'undefined' && tableDice.length) {
            const ballWorldY = POOL.topY + POOL.ballR;
            for (let i = 0; i < poolBalls.length; i++) {
              const b = poolBalls[i];
              if (b.potted) continue;
              const bx = POOL.x + b.x;
              const bz = POOL.z + b.z;
              for (let j = 0; j < tableDice.length; j++) {
                const d = tableDice[j];
                if (!d || d.mode === 'table_roll' || !d.mesh) continue;
                const dp = d.mesh.position;
                if (Math.abs(dp.y - ballWorldY) > (d.radius + POOL.ballR * 1.4)) continue;
                const dx = dp.x - bx;
                const dz = dp.z - bz;
                const minDist = POOL.ballR + d.radius;
                const distSq = dx * dx + dz * dz;
                if (distSq < minDist * minDist && distSq > 1e-7) {
                  const dist = Math.sqrt(distSq);
                  const nx = dx / dist; const nz = dz / dist;
                  const overlap = minDist - dist;
                  // Heavier pool ball (m=1.0) vs lighter die (m=0.52)
                  const invBall = 1.0, invDie = 1.92;
                  const invSum = invBall + invDie;
                  b.x -= nx * overlap * (invBall / invSum);
                  b.z -= nz * overlap * (invBall / invSum);
                  dp.x += nx * overlap * (invDie / invSum);
                  dp.z += nz * overlap * (invDie / invSum);
                  const rvx = d.vel.x - b.vx;
                  const rvz = d.vel.z - b.vz;
                  const vn = rvx * nx + rvz * nz;
                  if (vn < 0) {
                    const e = 0.78;
                    const imp = -(1 + e) * vn / invSum;
                    b.vx -= imp * invBall * nx;
                    b.vz -= imp * invBall * nz;
                    d.vel.x += imp * invDie * nx;
                    d.vel.z += imp * invDie * nz;
                    d.vel.y = Math.max(d.vel.y, Math.min(1.4, Math.abs(vn) * 0.24));
                    d.angVel.x += (d.vel.z * 2.2);
                    d.angVel.z -= (d.vel.x * 2.2);
                    d.settled = false;
                    d.settleTimer = 0;
                    anyMoving = true;
                    if (Math.abs(vn) > 0.16 && nowMs - (d.lastClackTime || 0) > 60) {
                      d.lastClackTime = nowMs;
                      SFX.playPool('ball', Math.min(0.95, Math.abs(vn) / 3.8));
                    }
                  }
                }
              }
            }
          }
        }
        syncPoolBallMeshes();
        const shouldBroadcastPool = lastPoolShooterId === clientId || (isRoomKeeper() && !state.peers.has(lastPoolShooterId));
        if (anyMoving && shouldBroadcastPool && nowMs - poolStateSyncAt >= 160) {
          poolStateSyncAt = nowMs;
          broadcastMessage({ type: 'pool_state', senderId: clientId, moving: true, balls: getPoolSnapshot(true), ts: nowMs });
        }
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
          if (shouldBroadcastPool) {
            poolStateSyncAt = nowMs;
            broadcastMessage({ type: 'pool_state', senderId: clientId, moving: false, balls: getPoolSnapshot(false), ts: nowMs });
          }
        }
      }

      updateAimVisualization();
    }

    function enterPoolMode() {
      if (state.sitting) standUp();
      if (typeof stowFishingAll === 'function') stowFishingAll(true);
      if (el.fishDrawer) el.fishDrawer.classList.add('hidden');
      if (el.fishStatusPill) el.fishStatusPill.classList.add('hidden');
      if (state.viewMode === 'first' || state.viewMode === 'third') state.lastWalkViewMode = state.viewMode;
      state.viewMode = 'pool';
      poolCamMode = 'cue'; // Always start centered strictly on the cue ball!
      poolMatch.awayPaused = false;
      if (el.poolAwayPill) el.poolAwayPill.classList.add('hidden');
      if (poolMatch.mode === '8ball' && !poolMatch.winner) {
        poolMatch.turnStartMs = Date.now();
      }
      el.viewModeLabel.textContent = '台球视角';
      syncPoolSafeTop();
      if (el.poolUi) el.poolUi.classList.remove('hidden');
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
      state.viewMode = state.lastWalkViewMode || 'first';
      poolMatch.bihActive = false;
      el.viewModeLabel.textContent = state.viewMode === 'third' ? '第三人称' : '第一人称';
      closeAllPoolPops();
      if (el.poolUi) el.poolUi.classList.add('hidden');
      if (el.poolModal) el.poolModal.classList.add('hidden');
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

    // Bind Left Power Rail (drag down to pull cue back, release to shoot)
    if (el.poolPowerTrack) {
      let powerPtrId = null;
      let powerStartY = 0;
      const setPowerVisual = (pct) => {
        poolPowerPct = Math.max(0, Math.min(100, pct));
        if (el.poolPowerPct) el.poolPowerPct.textContent = `${Math.round(poolPowerPct)}%`;
        if (el.poolPowerFill) el.poolPowerFill.style.height = `${poolPowerPct}%`;
        if (el.poolPowerCue) el.poolPowerCue.style.top = `${4 + (poolPowerPct / 100) * 140}px`;
      };
      el.poolPowerTrack.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        if (poolBallsMoving || poolMatch.bihActive || poolMatch.winner) return;
        powerPtrId = e.pointerId;
        powerStartY = e.clientY;
        try { el.poolPowerTrack.setPointerCapture(e.pointerId); } catch (_) {}
        setPowerVisual(0);
      });
      el.poolPowerTrack.addEventListener('pointermove', (e) => {
        if (e.pointerId !== powerPtrId) return;
        e.stopPropagation();
        const dy = Math.max(0, e.clientY - powerStartY);
        const trackH = Math.max(120, el.poolPowerTrack.clientHeight - 24);
        setPowerVisual((dy / trackH) * 100);
      });
      const finishPowerDrag = (e) => {
        if (e.pointerId !== powerPtrId) return;
        powerPtrId = null;
        const firedPct = poolPowerPct;
        setPowerVisual(0);
        if (firedPct >= 8) {
          shootPoolBall(poolAimAngle, firedPct, true);
        }
      };
      el.poolPowerTrack.addEventListener('pointerup', finishPowerDrag);
      el.poolPowerTrack.addEventListener('pointercancel', finishPowerDrag);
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

    // --- 3-Map Switcher (Seaside Villa / Forest Meadow / Monochrome Pavilion) ---
    let currentNightFactor = 0;
    function applyMap(mapId) {
      seasideGroup.visible = mapId === 'seaside';
      forestGroup.visible = mapId === 'forest';
      monoPlane.visible = mapId === 'mono';

      if (mapId === 'mono') {
        skyDome.visible = false;
        nightSkyGroup.visible = false;
        moonGroup.visible = false;
        fireflyPoints.visible = false;
        shootingStars.forEach((s) => { s.line.visible = false; });
        sunDisc.visible = false;
        sunHalo.visible = false;
        sunOuterHalo.visible = false;
        sunCorona.visible = false;
        clouds.forEach((c) => { c.visible = false; });
        sunLight.color.setHex(0xffffff);
        sunLight.intensity = 1.45;
        sunLight.position.set(18, 26, -22);
        sunLight.target.position.set(0, 0, 0);
        hemiLight.color.setHex(0xffffff);
        hemiLight.groundColor.setHex(0xd4d4d4);
        hemiLight.intensity = 0.95;
        renderer.toneMappingExposure = 1.04;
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
        nightSkyGroup.visible = true;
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
        nightSkyGroup.visible = true;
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
      if (typeof updateDayNightCycle === 'function') updateDayNightCycle(0, performance.now() * 0.001);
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
      const tex = canvasToDataTexture(c, { generateMipmaps: false, minFilter: THREE.LinearFilter });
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
      const legL = new THREE.Mesh(legGeo, darkMat); legL.position.set(-0.12, 0.275, 0); legL.castShadow = true; legL.receiveShadow = true;
      const legR = new THREE.Mesh(legGeo, darkMat); legR.position.set(0.12, 0.275, 0); legR.castShadow = true; legR.receiveShadow = true;

      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.62, 0.28), bodyMat);
      torso.position.y = 0.88; torso.castShadow = true; torso.receiveShadow = true;

      const armGeo = new THREE.BoxGeometry(0.15, 0.52, 0.16);
      const armL = new THREE.Mesh(armGeo, bodyMat); armL.position.set(-0.34, 0.88, 0); armL.castShadow = true; armL.receiveShadow = true;
      const armR = new THREE.Mesh(armGeo, bodyMat); armR.position.set(0.34, 0.88, 0); armR.castShadow = true; armR.receiveShadow = true;

      const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), skinMat);
      head.position.y = 1.46; head.castShadow = true; head.receiveShadow = true;
      const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.04), darkMat); eyeL.position.set(-0.1, 1.48, -0.21);
      const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.04), darkMat); eyeR.position.set(0.1, 1.48, -0.21);

      bodyGroup.add(legL, legR, torso, armL, armR, head, eyeL, eyeR);

      // Soft grounded contact shadow underneath every character (scales/fades smoothly on jump, crouch & sit)
      const avatarShadowMat = new THREE.MeshBasicMaterial({
        map: softRoundShadowTex,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1
      });
      const avatarShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 1.16), avatarShadowMat);
      avatarShadow.rotation.x = -Math.PI / 2;
      avatarShadow.position.y = 0.019;
      avatarShadow.renderOrder = 2;
      root.add(avatarShadow);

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
            avatarShadow.scale.set(0.84, 0.84, 1);
            avatarShadowMat.opacity = 0.36;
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

          const shScale = inAir ? 0.72 : (crouching ? 1.12 : 1.0 + (moving ? Math.abs(Math.sin(walkPhase)) * 0.06 : 0));
          avatarShadow.scale.set(shScale, shScale, 1);
          avatarShadowMat.opacity = inAir ? 0.24 : (crouching ? 0.64 : 0.54);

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

      const tex = canvasToDataTexture(c, {
        anisotropy: Math.min(4, renderer.capabilities.getMaxAnisotropy() || 1)
      });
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
      if (typeof clearHeldFish === 'function' && state.holdingFish) clearHeldFish();
      if (typeof stowFishingAll === 'function' && state.fishingActive) stowFishingAll(true);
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

            // Pool table baize surface & cushion collision so dice interact physically on the pool table!
            const relPX = p.x - POOL.x;
            const relPZ = p.z - POOL.z;
            if (Math.abs(relPX) <= POOL.halfW + 0.08 && Math.abs(relPZ) <= POOL.halfL + 0.08 &&
                p.y - d.radius <= POOL.topY && p.y >= POOL.topY - 0.30 && d.vel.y <= 0.15) {
              p.y = POOL.topY + d.radius;
              if (Math.abs(d.vel.y) > 0.55 && nowMs - (d.lastClackTime || 0) > 90) {
                d.lastClackTime = nowMs;
                SFX.playPool('rail', Math.min(0.9, Math.abs(d.vel.y) / 4.2));
              }
              d.vel.y = Math.abs(d.vel.y) > 0.4 ? -d.vel.y * 0.38 : 0;
              d.vel.x *= 0.88; d.vel.z *= 0.88;
              d.angVel.x = (d.vel.z / d.radius) * 0.45 + d.angVel.x * 0.6;
              d.angVel.z = (-d.vel.x / d.radius) * 0.45 + d.angVel.z * 0.6;
              d.angVel.y *= 0.84;
              // Wake pool balls if a moving die collides with any ball on the table
              if (!poolBallsMoving && Math.hypot(d.vel.x, d.vel.z) > 0.18) {
                for (let bi = 0; bi < poolBalls.length; bi++) {
                  const pb = poolBalls[bi];
                  if (pb.potted) continue;
                  if (Math.hypot(p.x - (POOL.x + pb.x), p.z - (POOL.z + pb.z)) < POOL.ballR + d.radius + 0.03) {
                    poolBallsMoving = true;
                    break;
                  }
                }
              }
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

    // =========================================================================
    // --- 10-MINUTE DAY-NIGHT CYCLE ENGINE (Texel-Snapped Shadows + Moon + Fireflies) ---
    // =========================================================================
    const DAY_PRESETS = { dawn: 0.27, noon: 0.50, dusk: 0.74, night: 0.96 };
    const skyKeys = [
      { p: 0.00, zen: new THREE.Color(0x030714), mid: new THREE.Color(0x081329), hor: new THREE.Color(0x112240), nad: new THREE.Color(0x040b18), bg: new THREE.Color(0x081329), cld: new THREE.Color(0x283854) },
      { p: 0.22, zen: new THREE.Color(0x0b1633), mid: new THREE.Color(0x282852), hor: new THREE.Color(0x7c4966), nad: new THREE.Color(0x0c1b2e), bg: new THREE.Color(0x1c2240), cld: new THREE.Color(0x9a6d7b) },
      { p: 0.27, zen: new THREE.Color(0x24589c), mid: new THREE.Color(0x6fa6d6), hor: new THREE.Color(0xffb57a), nad: new THREE.Color(0x285675), bg: new THREE.Color(0x78a9d6), cld: new THREE.Color(0xffdfc4) },
      { p: 0.36, zen: new THREE.Color(0x1b6ed0), mid: new THREE.Color(0x5bb7f5), hor: new THREE.Color(0xd8f1ff), nad: new THREE.Color(0x205d80), bg: new THREE.Color(0x6ec3f4), cld: new THREE.Color(0xffffff) },
      { p: 0.64, zen: new THREE.Color(0x1c6ec8), mid: new THREE.Color(0x62b5ee), hor: new THREE.Color(0xe6f2ff), nad: new THREE.Color(0x225a7c), bg: new THREE.Color(0x74c0ee), cld: new THREE.Color(0xfffaf2) },
      { p: 0.74, zen: new THREE.Color(0x1e3268), mid: new THREE.Color(0x7d4b6a), hor: new THREE.Color(0xff8e53), nad: new THREE.Color(0x1e354f), bg: new THREE.Color(0x784964), cld: new THREE.Color(0xffb88c) },
      { p: 0.80, zen: new THREE.Color(0x0a132c), mid: new THREE.Color(0x1b2244), hor: new THREE.Color(0x4b3352), nad: new THREE.Color(0x081326), bg: new THREE.Color(0x141c38), cld: new THREE.Color(0x474566) },
      { p: 1.00, zen: new THREE.Color(0x030714), mid: new THREE.Color(0x081329), hor: new THREE.Color(0x112240), nad: new THREE.Color(0x040b18), bg: new THREE.Color(0x081329), cld: new THREE.Color(0x283854) }
    ];
    const tmpSunColor = new THREE.Color();
    const tmpMoonColor = new THREE.Color(0x8eb4ff);
    const tmpDayHemiSky = new THREE.Color(0xfff7e2);
    const tmpDuskHemiSky = new THREE.Color(0xffb07c);
    const tmpNightHemiSky = new THREE.Color(0x284375);
    const tmpDayHemiGnd = new THREE.Color(0x8ea6a8);
    const tmpNightHemiGnd = new THREE.Color(0x111a28);
    const nightFog = new THREE.FogExp2(0x0c1830, 0.0024);

    function sampleSkyKeys(p) {
      let a = skyKeys[0], b = skyKeys[skyKeys.length - 1];
      for (let i = 0; i < skyKeys.length - 1; i++) {
        if (p >= skyKeys[i].p && p <= skyKeys[i + 1].p) { a = skyKeys[i]; b = skyKeys[i + 1]; break; }
      }
      const span = Math.max(0.0001, b.p - a.p);
      const t = (p - a.p) / span;
      skyUniforms.uZenith.value.copy(a.zen).lerp(b.zen, t);
      skyUniforms.uMid.value.copy(a.mid).lerp(b.mid, t);
      skyUniforms.uHorizon.value.copy(a.hor).lerp(b.hor, t);
      skyUniforms.uNadir.value.copy(a.nad).lerp(b.nad, t);
      scene.background.copy(a.bg).lerp(b.bg, t);
      cloudMat.color.copy(a.cld).lerp(b.cld, t);
    }

    function updateDayNightCycle(dt, sec) {
      if (state.dayCycle.auto && dt > 0) {
        const mult = state.dayCycle.fast ? 20 : 1;
        state.dayCycle.phase = (state.dayCycle.phase + (dt * mult) / 600) % 1;
      }
      if (state.currentMap === 'mono') {
        currentNightFactor = 0;
        scene.fog = null;
        applyVillaLightsVisual(0);
        return;
      }

      const p = ((state.dayCycle.phase % 1) + 1) % 1;
      const sunAngle = (p - 0.25) * Math.PI * 2;
      const sunElev = Math.sin(sunAngle);
      const sunHoriz = Math.cos(sunAngle);

      const sunDir = new THREE.Vector3(sunHoriz * 0.84, sunElev * 0.90, -0.52 - Math.abs(sunElev) * 0.16).normalize();
      const moonDir = new THREE.Vector3(-sunHoriz * 0.78, -sunElev * 0.86, -0.58).normalize();

      const skyDist = 175;
      sunDisc.position.copy(sunDir).multiplyScalar(skyDist);
      sunHalo.position.copy(sunDisc.position);
      sunOuterHalo.position.copy(sunDisc.position);
      sunCorona.position.copy(sunDisc.position);
      const showSun = sunDir.y > -0.08;
      sunDisc.visible = showSun;
      sunHalo.visible = showSun;
      sunOuterHalo.visible = showSun;
      sunCorona.visible = showSun;

      moonGroup.position.copy(moonDir).multiplyScalar(172);
      moonGroup.visible = moonDir.y > -0.05;

      sampleSkyKeys(p);
      skyUniforms.uSunDir.value.copy(sunDir);

      const dayFactor = Math.max(0, Math.min(1, (sunElev + 0.06) / 0.34));
      const nightFactor = Math.max(0, Math.min(1, (-sunElev + 0.08) / 0.32));
      const twilightFactor = Math.max(0, 1 - Math.abs(sunElev) * 4.2);
      currentNightFactor = nightFactor;

      skyUniforms.uSunGlow.value = showSun ? (0.28 + twilightFactor * 0.55) : 0.0;
      skyUniforms.uSunTint.value.setHex(twilightFactor > 0.35 ? 0xff9d5c : 0xfff3cc);
      skyUniforms.uNightFactor.value = nightFactor;
      skyUniforms.uTime.value = sec;

      const starVis = Math.max(0, Math.min(1, (nightFactor - 0.08) / 0.62));
      starMat.uniforms.uOpacity.value = starVis;
      starMat.uniforms.uTime.value = sec;
      heroStarMat.uniforms.uOpacity.value = starVis;
      heroStarMat.uniforms.uTime.value = sec;
      mwMat.uniforms.uOpacity.value = starVis * 0.88;
      mwMat.uniforms.uTime.value = sec;
      nightSkyGroup.rotation.y = sec * 0.0022;
      nightSkyGroup.visible = starVis > 0.01;
      cloudMat.opacity = 0.22 + dayFactor * 0.58;

      shootingStars.forEach((ss) => {
        if (starVis < 0.40) { ss.line.visible = false; ss.active = false; return; }
        if (!ss.active) {
          ss.timer -= dt;
          if (ss.timer <= 0) {
            ss.active = true; ss.age = 0; ss.timer = 5.5 + Math.random() * 10;
            const side = Math.random() < 0.5 ? 1 : -1;
            ss.start.set((Math.random() - 0.5) * 150, 78 + Math.random() * 52, -138 - Math.random() * 34);
            ss.vel.set(side * (46 + Math.random() * 26), -18 - Math.random() * 12, (Math.random() - 0.5) * 16);
            ss.line.position.copy(ss.start);
            ss.line.scale.x = side;
            ss.line.visible = true;
          }
        } else {
          ss.age += dt;
          const pr = ss.age / ss.dur;
          if (pr >= 1) { ss.active = false; ss.line.visible = false; }
          else {
            ss.line.position.addScaledVector(ss.vel, dt);
            const fade = Math.sin(pr * Math.PI) * starVis;
            ss.mat.opacity = fade * 0.94;
            if (ss.headMat) ss.headMat.opacity = fade * 0.98;
          }
        }
      });

      const ffVis = Math.max(0, Math.min(1, (nightFactor + twilightFactor * 0.45 - 0.15) / 0.55));
      fireflyPoints.visible = ffVis > 0.02;
      if (fireflyPoints.visible) {
        ffMat.opacity = ffVis * (0.72 + Math.sin(sec * 3.1) * 0.22);
        const fpa = ffGeo.attributes.position;
        for (let i = 0; i < fireflyCount; i++) {
          const s = ffSeeds[i];
          fpa.setXYZ(
            i,
            s.bx + Math.sin(sec * s.sp + s.ph) * s.rx,
            s.by + Math.sin(sec * s.sp * 1.4 + s.ph * 1.7) * s.ry,
            s.bz + Math.cos(sec * s.sp * 0.85 + s.ph) * s.rx
          );
        }
        fpa.needsUpdate = true;
      }

      // Smooth Light Direction + Accurate Light-Space Texel-Snapped Target Tracking (Zero Stutter, Zero Flicker!)
      const activeDir = sunElev >= -0.02 ? sunDir : moonDir;
      const clampedY = Math.max(0.24, activeDir.y);
      const lightVec = new THREE.Vector3(activeDir.x, clampedY, activeDir.z).normalize();

      const desiredX = state.viewMode === 'pool' ? POOL.x : (state.viewMode === 'screen' ? 0 : state.pos.x);
      const desiredZ = state.viewMode === 'pool' ? POOL.z : (state.viewMode === 'screen' ? 5.5 : state.pos.z);
      if (dt > 0) {
        const followAlpha = Math.min(1, dt * 12);
        shadowFollowPos.x += (desiredX - shadowFollowPos.x) * followAlpha;
        shadowFollowPos.z += (desiredZ - shadowFollowPos.z) * followAlpha;
      } else {
        shadowFollowPos.x = desiredX;
        shadowFollowPos.z = desiredZ;
      }

      const lightFwd = lightVec.clone().negate();
      const worldUpRef = Math.abs(lightFwd.y) > 0.99 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
      const lightRight = new THREE.Vector3().crossVectors(worldUpRef, lightFwd).normalize();
      const lightUp = new THREE.Vector3().crossVectors(lightFwd, lightRight).normalize();
      const texelWorld = (SHADOW_HALF_SPAN * 2) / shadowMapRes;
      const uProj = shadowFollowPos.dot(lightRight);
      const vProj = shadowFollowPos.dot(lightUp);
      const wProj = shadowFollowPos.dot(lightFwd);
      const snappedU = Math.round(uProj / texelWorld) * texelWorld;
      const snappedV = Math.round(vProj / texelWorld) * texelWorld;
      const snappedTarget = new THREE.Vector3()
        .addScaledVector(lightRight, snappedU)
        .addScaledVector(lightUp, snappedV)
        .addScaledVector(lightFwd, wProj);

      sunLight.target.position.copy(snappedTarget);
      sunLight.target.updateMatrixWorld();
      sunLight.position.copy(snappedTarget).addScaledVector(lightVec, 42);

      if (sunElev >= -0.02) {
        tmpSunColor.setHex(0xffe9bf).lerp(new THREE.Color(0xff9c5e), twilightFactor * 0.72);
        sunLight.color.copy(tmpSunColor);
        const baseSun = state.currentMap === 'forest' ? 1.55 : 1.72;
        sunLight.intensity = (0.35 + dayFactor * (baseSun - 0.35)) + audioBeat * 0.45;
      } else {
        sunLight.color.copy(tmpMoonColor);
        sunLight.intensity = 0.24 + nightFactor * 0.34;
      }

      // Cozy Warm Night Balance: deeper cool ambient so warm interior lights pop cleanly
      hemiLight.color.copy(tmpDayHemiSky).lerp(tmpDuskHemiSky, twilightFactor * 0.65).lerp(tmpNightHemiSky, nightFactor);
      hemiLight.groundColor.copy(tmpDayHemiGnd).lerp(tmpNightHemiGnd, nightFactor);
      hemiLight.intensity = 0.24 + dayFactor * 0.68 + twilightFactor * 0.08;
      renderer.toneMappingExposure = 1.04 + nightFactor * (state.villaLightsOn ? 0.18 : 0.06);

      if (nightFactor > 0.05) {
        nightFog.color.copy(skyUniforms.uHorizon.value);
        nightFog.density = nightFactor * 0.0024;
        scene.fog = nightFog;
      } else {
        scene.fog = null;
      }

      oceanMat.color.setRGB(
        1.0 - nightFactor * 0.44,
        1.0 - nightFactor * 0.36,
        1.0 - nightFactor * 0.18
      );
      oceanMat.envMapIntensity = 1.48 - nightFactor * 0.55 + twilightFactor * 0.35;

      const lanternOn = Math.max(nightFactor, twilightFactor * 0.75);
      dockLight.intensity = state.currentMap === 'seaside' ? lanternOn * 2.2 : 0;
      dockLanternMats.forEach((m) => { m.emissiveIntensity = 0.12 + lanternOn * 1.65; });
      dockLanternHalos.forEach((h) => { h.material.opacity = lanternOn * 0.76; });
      dockLanternPools.forEach((pm) => { pm.opacity = lanternOn * 0.30; });

      applyVillaLightsVisual(nightFactor);
    }

    // =========================================================================
    // --- MC-STYLE FISHING + 28 REAL 3D GLB FISH MODELS (CC0 Quaternius) ---
    //     Includes Giant Great White Shark (shark.glb), Blue Whale, Dolphin,
    //     Manta Ray, Goblin Shark & 23 colorful reef/deep-sea species!
    // =========================================================================
    const FISH_SPECIES = [
      // --- 传说 (Legendary) ---
      { id: 'shark',          glb: 'shark.glb',          pack: 'fish', glbLen: 4.80, fpScale: 0.34, name: '巨型大白鲨',     rarity: '传说', weight: 4,  minCm: 420, maxCm: 640,  kgFactor: 0.240, scale: 1.78, body: 0x5c6875, belly: 0xf1f5f9, fin: 0x3f4a56, stripe: 0x1e293b, shape: 'shark' },
      { id: 'whale',          glb: 'whale.glb',          pack: 'fish', glbLen: 6.20, fpScale: 0.28, name: '深海蓝鲸',       rarity: '传说', weight: 2,  minCm: 760, maxCm: 1200, kgFactor: 0.380, scale: 2.10, body: 0x3b6ea5, belly: 0xdbeafe, fin: 0x1e3a5f, stripe: 0x60a5fa, shape: 'shark' },
      { id: 'goblin_shark',   glb: 'goblin_shark.glb',   pack: 'cute', glbLen: 3.20, fpScale: 0.42, name: '深海尖吻鲨',     rarity: '传说', weight: 3,  minCm: 280, maxCm: 420,  kgFactor: 0.165, scale: 1.42, body: 0xb99199, belly: 0xf5e8ea, fin: 0x8f626c, stripe: 0x6b444c, shape: 'shark' },
      // --- 史诗 (Epic) ---
      { id: 'manta',          glb: 'manta.glb',          pack: 'fish', glbLen: 3.00, fpScale: 0.42, name: '夜光魔鬼鱼',     rarity: '史诗', weight: 4,  minCm: 190, maxCm: 330,  kgFactor: 0.110, scale: 1.25, body: 0x1e293b, belly: 0xe2e8f0, fin: 0x38bdf8, stripe: 0x7dd3fc, shape: 'manta' },
      { id: 'dolphin',        glb: 'dolphin.glb',        pack: 'fish', glbLen: 2.75, fpScale: 0.45, name: '海湾飞旋海豚',   rarity: '史诗', weight: 4,  minCm: 190, maxCm: 280,  kgFactor: 0.092, scale: 1.20, body: 0x6488a6, belly: 0xeef4f8, fin: 0x41607a, stripe: 0x94b3cc, shape: 'shark' },
      { id: 'swordfish',      glb: 'swordfish.glb',      pack: 'cute', glbLen: 2.60, fpScale: 0.46, name: '皇冠旗鱼',       rarity: '史诗', weight: 5,  minCm: 165, maxCm: 270,  kgFactor: 0.095, scale: 1.18, body: 0x1d4e89, belly: 0xdbeafe, fin: 0x0ea5e9, stripe: 0x7dd3fc, shape: 'marlin' },
      { id: 'sunfish',        glb: 'sunfish.glb',        pack: 'cute', glbLen: 2.05, fpScale: 0.48, name: '巨型翻车鱼',     rarity: '史诗', weight: 4,  minCm: 150, maxCm: 260,  kgFactor: 0.130, scale: 1.15, body: 0x8d99ae, belly: 0xedf2f4, fin: 0x5c677d, stripe: 0x2b2d42, shape: 'disc' },
      { id: 'anglerfish',     glb: 'anglerfish.glb',     pack: 'cute', glbLen: 1.10, fpScale: 0.72, name: '深海灯笼鱼',     rarity: '史诗', weight: 5,  minCm: 55,  maxCm: 120,  kgFactor: 0.068, scale: 0.85, body: 0x3b2f4a, belly: 0x6b5b7b, fin: 0x22182d, stripe: 0xfef08a, shape: 'puffer' },
      // --- 稀有 (Rare) ---
      { id: 'tuna',           glb: 'tuna.glb',           pack: 'cute', glbLen: 1.70, fpScale: 0.62, name: '蓝鳍金枪鱼',     rarity: '稀有', weight: 8,  minCm: 95,  maxCm: 175,  kgFactor: 0.085, scale: 0.96, body: 0x1e3a8a, belly: 0xe2e8f0, fin: 0xfacc15, stripe: 0x38bdf8, shape: 'tuna' },
      { id: 'grouper',        glb: 'grouper.glb',        pack: 'cute', glbLen: 1.12, fpScale: 0.78, name: '深海石斑鱼',     rarity: '稀有', weight: 8,  minCm: 58,  maxCm: 105,  kgFactor: 0.055, scale: 0.78, body: 0x6b4f3a, belly: 0xd6c4b0, fin: 0x443122, stripe: 0x2b1e14, shape: 'classic' },
      { id: 'koi',            glb: 'koi.glb',            pack: 'cute', glbLen: 0.92, fpScale: 0.85, name: '御品锦鲤',       rarity: '稀有', weight: 7,  minCm: 48,  maxCm: 88,   kgFactor: 0.038, scale: 0.70, body: 0xef4444, belly: 0xfff7ed, fin: 0xf97316, stripe: 0x1c1917, shape: 'classic' },
      { id: 'snapper',        glb: 'snapper.glb',        pack: 'cute', glbLen: 0.88, fpScale: 0.85, name: '珊瑚红鲷鱼',     rarity: '稀有', weight: 9,  minCm: 35,  maxCm: 64,   kgFactor: 0.030, scale: 0.62, body: 0xdc2626, belly: 0xfecaca, fin: 0xf87171, stripe: 0x991b1b, shape: 'disc' },
      { id: 'lionfish',       glb: 'lionfish.glb',       pack: 'cute', glbLen: 0.84, fpScale: 0.85, name: '赤霞狮子鱼',     rarity: '稀有', weight: 7,  minCm: 28,  maxCm: 48,   kgFactor: 0.024, scale: 0.60, body: 0xd97706, belly: 0xfef3c7, fin: 0xb91c1c, stripe: 0x451a03, shape: 'disc' },
      { id: 'black_lionfish', glb: 'black_lionfish.glb', pack: 'cute', glbLen: 0.84, fpScale: 0.85, name: '墨影狮子鱼',     rarity: '稀有', weight: 6,  minCm: 28,  maxCm: 48,   kgFactor: 0.024, scale: 0.60, body: 0x1f2937, belly: 0xe5e7eb, fin: 0x4b5563, stripe: 0x030712, shape: 'disc' },
      { id: 'puffer',         glb: 'puffer.glb',         pack: 'cute', glbLen: 0.72, fpScale: 0.88, name: '黄金刺河豚',     rarity: '稀有', weight: 8,  minCm: 24,  maxCm: 42,   kgFactor: 0.045, scale: 0.56, body: 0xeab308, belly: 0xfef9c3, fin: 0xca8a04, stripe: 0x713f12, shape: 'puffer' },
      { id: 'blobfish',       glb: 'blobfish.glb',       pack: 'cute', glbLen: 0.72, fpScale: 0.88, name: '深海忧郁水滴鱼', rarity: '稀有', weight: 6,  minCm: 25,  maxCm: 40,   kgFactor: 0.036, scale: 0.58, body: 0xf4a9b8, belly: 0xfce7f3, fin: 0xdc7a8e, stripe: 0x9d174d, shape: 'puffer' },
      { id: 'moorish_idol',   glb: 'moorish_idol.glb',   pack: 'cute', glbLen: 0.68, fpScale: 0.90, name: '神像角蝶鱼',     rarity: '稀有', weight: 7,  minCm: 18,  maxCm: 28,   kgFactor: 0.015, scale: 0.52, body: 0xfef08a, belly: 0xffffff, fin: 0x111827, stripe: 0x0f172a, shape: 'disc' },
      { id: 'cowfish',        glb: 'cowfish.glb',        pack: 'cute', glbLen: 0.66, fpScale: 0.90, name: '黄金角箱鲀',     rarity: '稀有', weight: 7,  minCm: 20,  maxCm: 36,   kgFactor: 0.022, scale: 0.52, body: 0xf59e0b, belly: 0xfef3c7, fin: 0xd97706, stripe: 0x78350f, shape: 'puffer' },
      { id: 'mandarin',       glb: 'mandarin.glb',       pack: 'cute', glbLen: 0.62, fpScale: 0.92, name: '翡翠麒麟鱼',     rarity: '稀有', weight: 7,  minCm: 14,  maxCm: 24,   kgFactor: 0.012, scale: 0.50, body: 0x0d9488, belly: 0xf97316, fin: 0x2563eb, stripe: 0xfacc15, shape: 'classic' },
      // --- 普通 (Common) ---
      { id: 'parrotfish',     glb: 'parrotfish.glb',     pack: 'cute', glbLen: 0.78, fpScale: 0.90, name: '彩虹鹦鹉鱼',     rarity: '普通', weight: 10, minCm: 32,  maxCm: 58,   kgFactor: 0.025, scale: 0.60, body: 0x06b6d4, belly: 0xf472b6, fin: 0x10b981, stripe: 0xfacc15, shape: 'classic' },
      { id: 'piranha',        glb: 'piranha.glb',        pack: 'cute', glbLen: 0.62, fpScale: 0.92, name: '赤腹食人鱼',     rarity: '普通', weight: 10, minCm: 20,  maxCm: 34,   kgFactor: 0.020, scale: 0.52, body: 0x475569, belly: 0xdc2626, fin: 0x991b1b, stripe: 0x1e293b, shape: 'disc' },
      { id: 'bluetang',       glb: 'bluetang.glb',       pack: 'cute', glbLen: 0.60, fpScale: 0.92, name: '蓝唐王鱼',       rarity: '普通', weight: 12, minCm: 20,  maxCm: 34,   kgFactor: 0.012, scale: 0.48, body: 0x1d4ed8, belly: 0x3b82f6, fin: 0xfacc15, stripe: 0x0f172a, shape: 'disc' },
      { id: 'yellowtang',     glb: 'yellowtang.glb',     pack: 'cute', glbLen: 0.58, fpScale: 0.92, name: '柠檬黄三角鱼',   rarity: '普通', weight: 12, minCm: 16,  maxCm: 26,   kgFactor: 0.011, scale: 0.46, body: 0xfacc15, belly: 0xfef08a, fin: 0xeab308, stripe: 0xca8a04, shape: 'disc' },
      { id: 'butterflyfish',  glb: 'butterflyfish.glb',  pack: 'cute', glbLen: 0.58, fpScale: 0.92, name: '阳光蝴蝶鱼',     rarity: '普通', weight: 12, minCm: 14,  maxCm: 24,   kgFactor: 0.010, scale: 0.46, body: 0xfde047, belly: 0xfefce8, fin: 0x0f172a, stripe: 0x1e293b, shape: 'disc' },
      { id: 'betta',          glb: 'betta.glb',          pack: 'cute', glbLen: 0.56, fpScale: 0.95, name: '曜彩斗鱼',       rarity: '普通', weight: 11, minCm: 12,  maxCm: 20,   kgFactor: 0.009, scale: 0.46, body: 0x6366f1, belly: 0xc4b5fd, fin: 0xec4899, stripe: 0x312e81, shape: 'slim' },
      { id: 'goldfish',       glb: 'goldfish.glb',       pack: 'cute', glbLen: 0.54, fpScale: 0.95, name: '朱砂金鱼',       rarity: '普通', weight: 12, minCm: 14,  maxCm: 26,   kgFactor: 0.011, scale: 0.46, body: 0xf97316, belly: 0xffedd5, fin: 0xfb923c, stripe: 0xea580c, shape: 'classic' },
      { id: 'clownfish',      glb: 'clownfish.glb',      pack: 'cute', glbLen: 0.52, fpScale: 0.95, name: '热带小丑鱼',     rarity: '普通', weight: 14, minCm: 12,  maxCm: 22,   kgFactor: 0.010, scale: 0.44, body: 0xf97316, belly: 0xfed7aa, fin: 0x1e1e1e, stripe: 0xffffff, shape: 'clown' },
      { id: 'tetra',          glb: 'tetra.glb',          pack: 'cute', glbLen: 0.46, fpScale: 0.98, name: '霓虹灯鱼',       rarity: '普通', weight: 14, minCm: 10,  maxCm: 18,   kgFactor: 0.007, scale: 0.40, body: 0x06b6d4, belly: 0xef4444, fin: 0x38bdf8, stripe: 0x0284c7, shape: 'slim' },
      // --- 7 种写实形态精细程序化鱼 (Procedural Fine Anatomy) ---
      { id: 'shark_fine',     procedural: true, procType: 'shark',  fpScale: 0.36, name: '深海白鲨王',     rarity: '传说', weight: 3,  minCm: 380, maxCm: 580,  kgFactor: 0.230, scale: 0.72, body: 0x475569, belly: 0xf8fafc, fin: 0x334155, stripe: 0x1e293b, shape: 'shark' },
      { id: 'tuna_fine',      procedural: true, procType: 'tuna',   fpScale: 0.56, name: '极速蓝鳍金枪鱼', rarity: '稀有', weight: 8,  minCm: 95,  maxCm: 180,  kgFactor: 0.088, scale: 0.58, body: 0x1d4ed8, belly: 0xf8fafc, fin: 0xfacc15, stripe: 0x0b1936, shape: 'tuna' },
      { id: 'salmon_fine',    procedural: true, procType: 'salmon', fpScale: 0.62, name: '挪威三文鱼',     rarity: '稀有', weight: 9,  minCm: 65,  maxCm: 120,  kgFactor: 0.052, scale: 0.54, body: 0x3b7388, belly: 0xf8fafc, fin: 0x64748b, stripe: 0xf472b6, shape: 'classic' },
      { id: 'koi_fine',       procedural: true, procType: 'koi',    fpScale: 0.72, name: '丹顶红白锦鲤',   rarity: '稀有', weight: 8,  minCm: 48,  maxCm: 90,   kgFactor: 0.040, scale: 0.52, body: 0xdc2626, belly: 0xffffff, fin: 0xfdba74, stripe: 0x111827, shape: 'classic' },
      { id: 'angel_fine',     procedural: true, procType: 'angel',  fpScale: 0.85, name: '银纹神仙鱼',     rarity: '稀有', weight: 8,  minCm: 18,  maxCm: 32,   kgFactor: 0.016, scale: 0.44, body: 0xe2e8f0, belly: 0xf8fafc, fin: 0x334155, stripe: 0x0f172a, shape: 'disc' },
      { id: 'clown_fine',     procedural: true, procType: 'clown',  fpScale: 0.90, name: '珊瑚三带小丑鱼', rarity: '普通', weight: 12, minCm: 12,  maxCm: 24,   kgFactor: 0.011, scale: 0.42, body: 0xf97316, belly: 0xfdba74, fin: 0x0f172a, stripe: 0xffffff, shape: 'clown' },
      { id: 'betta_fine',     procedural: true, procType: 'betta',  fpScale: 0.92, name: '皇冠红蓝斗鱼',   rarity: '普通', weight: 11, minCm: 12,  maxCm: 22,   kgFactor: 0.010, scale: 0.44, body: 0xdc2626, belly: 0x7f1d1d, fin: 0x1d4ed8, stripe: 0x1e3a8a, shape: 'slim' }
    ];

    function getSpecies(id) {
      return FISH_SPECIES.find((s) => s.id === id) || FISH_SPECIES[FISH_SPECIES.length - 2] || FISH_SPECIES[0];
    }

    // GLTF model loader cache (uses THREE.GLTFLoader + THREE.SkeletonUtils for independent per-fish animations)
    const fishGltfLoader = (typeof THREE.GLTFLoader === 'function') ? new THREE.GLTFLoader() : null;
    const fishGltfCache = new Map();
    // All 28 Quaternius GLBs naturally face +Z after Armature -90° X transform
    const FISH_PACK_YAW = { fish: 0, cute: 0 };

    // Position-welded smooth normal averaging: eliminates low-poly faceting while keeping UVs & SkinnedMesh rigging intact
    function smoothFishGeometryNormals(geo) {
      const pos = geo && geo.attributes && geo.attributes.position;
      if (!pos || pos.count < 3) return;
      if (!geo.attributes.normal) geo.computeVertexNormals();
      const norm = geo.attributes.normal;
      const idx = geo.index;
      const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
      const bucket = new Map();
      const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
      const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), fn = new THREE.Vector3();

      function keyAt(i) {
        return `${Math.round(pos.getX(i) * 1e5)}_${Math.round(pos.getY(i) * 1e5)}_${Math.round(pos.getZ(i) * 1e5)}`;
      }
      function addNormal(i, nVec) {
        const k = keyAt(i);
        let acc = bucket.get(k);
        if (!acc) { acc = [0, 0, 0]; bucket.set(k, acc); }
        acc[0] += nVec.x; acc[1] += nVec.y; acc[2] += nVec.z;
      }

      for (let t = 0; t < triCount; t++) {
        const i0 = idx ? idx.getX(t * 3) : t * 3;
        const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        v0.fromBufferAttribute(pos, i0);
        v1.fromBufferAttribute(pos, i1);
        v2.fromBufferAttribute(pos, i2);
        e1.subVectors(v1, v0);
        e2.subVectors(v2, v0);
        fn.crossVectors(e1, e2); // Area-weighted normal for cleanest organic smoothing
        addNormal(i0, fn);
        addNormal(i1, fn);
        addNormal(i2, fn);
      }

      for (let i = 0; i < pos.count; i++) {
        const acc = bucket.get(keyAt(i));
        if (acc) {
          const len = Math.hypot(acc[0], acc[1], acc[2]) || 1;
          norm.setXYZ(i, acc[0] / len, acc[1] / len, acc[2] / len);
        }
      }
      norm.needsUpdate = true;
    }

    function enhanceFishTemplateOnce(sceneRoot) {
      const processedMats = new Set();
      sceneRoot.traverse((obj) => {
        if ((obj.isMesh || obj.isSkinnedMesh) && obj.geometry) {
          smoothFishGeometryNormals(obj.geometry);
          const mats = obj.material ? (Array.isArray(obj.material) ? obj.material : [obj.material]) : [];
          mats.forEach((mat) => {
            if (!mat || processedMats.has(mat)) return;
            processedMats.add(mat);
            const mName = (mat.name || '').toLowerCase();
            if (mName.includes('eye')) {
              mat.roughness = 0.12;
              mat.metalness = 0.05;
              mat.flatShading = false;
              mat.needsUpdate = true;
              return;
            }
            mat.flatShading = false;
            mat.roughness = 0.16;
            mat.metalness = 0.08;
            if (typeof oceanEnvTex !== 'undefined' && oceanEnvTex) {
              mat.envMap = oceanEnvTex;
              mat.envMapIntensity = 1.45;
            }
            if (mat.color) {
              // Brighten aquatic colors cleanly so fish pop vividly both underwater & on land
              mat.color.offsetHSL(0, 0.07, 0.13);
              mat.color.lerp(new THREE.Color(0xffffff), 0.10);
              if (mat.emissive) {
                mat.emissive.copy(mat.color).multiplyScalar(0.32);
                mat.emissiveIntensity = 1.0;
              }
            }
            mat.needsUpdate = true;
          });
        }
      });
    }

    function loadFishGltf(speciesId, cb) {
      const sp = getSpecies(speciesId);
      if (!fishGltfLoader || !sp.glb) return;
      const key = sp.glb;
      let rec = fishGltfCache.get(key);
      if (rec) {
        if (rec.status === 'loaded') cb(rec.gltf, sp);
        else if (rec.status === 'loading') rec.waiters.push(cb);
        return;
      }
      rec = { status: 'loading', gltf: null, waiters: [cb], retried: false };
      fishGltfCache.set(key, rec);
      const attemptLoad = () => {
        fishGltfLoader.load(
          `models/fish/${sp.glb}`,
          (gltf) => {
            try { enhanceFishTemplateOnce(gltf.scene); } catch (_) {}
            rec.status = 'loaded';
            rec.gltf = gltf;
            const waiters = rec.waiters.splice(0, rec.waiters.length);
            waiters.forEach((fn) => { try { fn(gltf, sp); } catch (_) {} });
          },
          undefined,
          () => {
            if (!rec.retried) {
              rec.retried = true;
              setTimeout(attemptLoad, 600);
              return;
            }
            rec.status = 'error';
            rec.waiters.length = 0;
          }
        );
      };
      attemptLoad();
    }

    function computeExactFishBounds(rootObj) {
      rootObj.updateMatrixWorld(true);
      const box = new THREE.Box3();
      const v = new THREE.Vector3();
      rootObj.traverse((obj) => {
        if (!(obj.isMesh || obj.isSkinnedMesh) || !obj.geometry || !obj.geometry.attributes.position) return;
        const pos = obj.geometry.attributes.position;
        if (obj.isSkinnedMesh && typeof obj.boneTransform === 'function') {
          if (obj.skeleton) obj.skeleton.update();
          for (let i = 0; i < pos.count; i++) {
            v.fromBufferAttribute(pos, i);
            obj.boneTransform(i, v);
            v.applyMatrix4(obj.matrixWorld);
            box.expandByPoint(v);
          }
        } else {
          for (let i = 0; i < pos.count; i++) {
            v.fromBufferAttribute(pos, i);
            v.applyMatrix4(obj.matrixWorld);
            box.expandByPoint(v);
          }
        }
      });
      if (box.isEmpty()) box.setFromObject(rootObj);
      return box;
    }

    function buildGltfFishInstance(gltf, sp, extraScale) {
      const wrapper = new THREE.Group();
      const rawClone = (THREE.SkeletonUtils && typeof THREE.SkeletonUtils.clone === 'function')
        ? THREE.SkeletonUtils.clone(gltf.scene)
        : gltf.scene.clone(true);

      rawClone.traverse((obj) => {
        if (obj.isMesh || obj.isSkinnedMesh) {
          obj.castShadow = true;
          obj.receiveShadow = false;
          // Prevent SkinnedMesh frustum culling pop when bone anim moves beyond initial bbox
          if (obj.isSkinnedMesh) obj.frustumCulled = false;
        }
      });

      wrapper.add(rawClone);
      let mixer = null;
      const actions = {};
      if (Array.isArray(gltf.animations) && gltf.animations.length > 0) {
        mixer = new THREE.AnimationMixer(rawClone);
        gltf.animations.forEach((clip) => {
          const n = (clip.name || '').toLowerCase();
          if (n.includes('swimming_normal') || n.endsWith('|swim') || n === 'swim') {
            actions.swim = mixer.clipAction(clip);
          } else if (n.includes('out_of_water')) {
            actions.flop = mixer.clipAction(clip);
          } else if (n.includes('swimming_fast')) {
            actions.fast = mixer.clipAction(clip);
          }
        });
        if (!actions.swim) actions.swim = actions.fast || mixer.clipAction(gltf.animations[0]);
        if (!actions.flop) actions.flop = actions.swim;
        if (actions.swim) actions.swim.play();
        mixer.update(0);
      }

      const box = computeExactFishBounds(rawClone);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      // Rotate yaw only if pack override requires it (0 = already faces +Z nose-forward)
      const yawFix = FISH_PACK_YAW[sp.pack] || 0;
      const pivot = new THREE.Group();
      rawClone.position.set(-center.x, -center.y, -center.z);
      pivot.add(rawClone);
      pivot.rotation.y = yawFix;

      const maxHoriz = Math.max(size.z, size.x, 0.001);
      const targetLen = (sp.glbLen || 0.72) * extraScale;
      const normScale = targetLen / maxHoriz;
      pivot.scale.setScalar(normScale);

      const finalGroup = new THREE.Group();
      finalGroup.add(pivot);

      const scaledHeight = Math.max(0.18, size.y * normScale);
      const scaledWidth = Math.max(0.18, size.x * normScale);
      // When lying on its side on land (rotation.z = Math.PI/2), vertical half-thickness is scaledWidth * 0.5 + fin/flop margin
      const sideGroundOffset = Math.max(0.18, scaledWidth * 0.5) + 0.08;
      return {
        node: finalGroup,
        mixer,
        actions,
        activeKey: 'swim',
        radius: Math.max(0.20, Math.min(1.15, Math.max(scaledHeight, scaledWidth) * 0.45)),
        halfHeight: Math.max(0.14, Math.min(0.95, scaledHeight * 0.5)),
        sideGroundOffset
      };
    }


    // --- 7 种写实形态程序化 3D 鱼模型生成器 (与现有 28 种 .glb 共存) ---
    const PROC_FISH_SPECS = {
      koi: {
        len: 2.05, pattern: 'koi', scales: true, scaleColor: 'rgba(15,23,42,0.12)',
        colors: { back: '#f8fafc', mid: '#fff7ed', side: '#fef2f2', belly: '#ffffff' },
        finColor: 0xf8fafc, accentFin: 0xfdba74, rough: 0.32, metal: 0.16,
        top: [[0, 0.09], [0.16, 0.15], [0.42, 0.34], [0.68, 0.36], [0.88, 0.23], [1, 0.04]],
        bot: [[0, -0.08], [0.16, -0.14], [0.45, -0.30], [0.72, -0.30], [0.90, -0.16], [1, -0.03]],
        hw:  [[0, 0.04], [0.20, 0.10], [0.48, 0.23], [0.74, 0.22], [0.92, 0.11], [1, 0.02]],
        eye: { u: 0.85, y: 0.06, r: 0.052 },
        tail: [[-0.02, 0.08], [-0.28, 0.34, -0.52, 0.42], [-0.40, 0.0, -0.52, -0.40], [-0.28, -0.32, -0.02, -0.08]],
        dorsal: [[0.22, 0.16], [0.02, 0.46, -0.34, 0.42], [-0.30, 0.26, -0.40, 0.12]],
        anal: [[-0.36, -0.14], [-0.52, -0.34], [-0.62, -0.28], [-0.48, -0.12]],
        pect: { u: 0.69, y: -0.13, pts: [[0.04, 0.02], [-0.24, -0.18, -0.34, -0.28], [-0.14, -0.32, 0.06, -0.06]] },
        barbels: true
      },
      tuna: {
        len: 2.35, pattern: 'tuna', scales: true, scaleColor: 'rgba(255,255,255,0.12)',
        colors: { back: '#0b1936', mid: '#1d4ed8', side: '#cbd5e1', belly: '#f8fafc' },
        finColor: 0x1e3a5f, accentFin: 0xfacc15, rough: 0.26, metal: 0.32,
        top: [[0, 0.04], [0.14, 0.12], [0.40, 0.40], [0.66, 0.42], [0.88, 0.22], [1, 0.01]],
        bot: [[0, -0.04], [0.14, -0.11], [0.42, -0.38], [0.68, -0.36], [0.88, -0.18], [1, -0.01]],
        hw:  [[0, 0.025], [0.18, 0.09], [0.48, 0.27], [0.74, 0.23], [0.92, 0.09], [1, 0.015]],
        eye: { u: 0.85, y: 0.06, r: 0.056 },
        tail: [[0.02, 0.04], [-0.18, 0.32, -0.36, 0.54], [-0.16, 0.0, -0.36, -0.52], [-0.18, -0.30, 0.02, -0.04]],
        dorsal: [[0.14, 0.34], [0.02, 0.64, -0.22, 0.46], [-0.26, 0.30]],
        dorsal2: [[-0.28, 0.26], [-0.36, 0.52], [-0.46, 0.20]],
        anal: [[-0.30, -0.26], [-0.40, -0.52], [-0.48, -0.19]],
        finlets: 5,
        pect: { u: 0.68, y: -0.06, pts: [[0.04, 0.03], [-0.38, -0.06, -0.56, -0.14], [-0.30, -0.16, 0.04, -0.05]] }
      },
      salmon: {
        len: 2.25, pattern: 'salmon', scales: true, scaleColor: 'rgba(255,255,255,0.22)',
        colors: { back: '#1f3f52', mid: '#3b7388', side: '#e2e8f0', belly: '#f8fafc' },
        finColor: 0x475569, accentFin: 0x64748b, rough: 0.28, metal: 0.26,
        top: [[0, 0.08], [0.16, 0.14], [0.46, 0.28], [0.74, 0.27], [0.90, 0.16], [1, 0.02]],
        bot: [[0, -0.08], [0.16, -0.13], [0.46, -0.27], [0.74, -0.25], [0.90, -0.14], [1, -0.02]],
        hw:  [[0, 0.03], [0.20, 0.08], [0.50, 0.18], [0.76, 0.16], [0.92, 0.07], [1, 0.018]],
        eye: { u: 0.87, y: 0.05, r: 0.044 },
        tail: [[0.02, 0.07], [-0.26, 0.26, -0.44, 0.34], [-0.28, 0.0, -0.44, -0.34], [-0.26, -0.26, 0.02, -0.07]],
        dorsal: [[0.08, 0.24], [-0.06, 0.50], [-0.22, 0.42], [-0.22, 0.22]],
        adipose: [[-0.68, 0.14], [-0.76, 0.25], [-0.84, 0.12]],
        anal: [[-0.44, -0.18], [-0.56, -0.36], [-0.66, -0.30], [-0.62, -0.16]],
        pect: { u: 0.72, y: -0.14, pts: [[0.04, 0.02], [-0.22, -0.14, -0.30, -0.22], [-0.14, -0.24, 0.04, -0.04]] }
      },
      clown: {
        len: 1.48, pattern: 'clown', scales: false,
        colors: { back: '#ea580c', mid: '#f97316', side: '#fb923c', belly: '#fdba74' },
        finColor: 0xf97316, accentFin: 0x0f172a, rough: 0.36, metal: 0.06,
        top: [[0, 0.12], [0.20, 0.24], [0.50, 0.38], [0.78, 0.33], [0.94, 0.18], [1, 0.02]],
        bot: [[0, -0.11], [0.20, -0.22], [0.50, -0.35], [0.78, -0.29], [0.94, -0.15], [1, -0.02]],
        hw:  [[0, 0.035], [0.24, 0.10], [0.54, 0.18], [0.80, 0.15], [0.94, 0.07], [1, 0.02]],
        eye: { u: 0.84, y: 0.08, r: 0.056 },
        tail: [[0.02, 0.11], [-0.26, 0.28, -0.38, 0.16], [-0.42, 0.0, -0.38, -0.16], [-0.26, -0.28, 0.02, -0.11]],
        dorsal: [[0.26, 0.28], [0.12, 0.56, -0.06, 0.44], [-0.24, 0.56, -0.42, 0.22]],
        anal: [[-0.22, -0.26], [-0.36, -0.48], [-0.48, -0.34], [-0.46, -0.18]],
        pect: { u: 0.66, y: -0.08, pts: [[0.02, 0.04], [-0.24, 0.02, -0.30, -0.14], [-0.14, -0.28, 0.02, -0.08]] }
      },
      angel: {
        len: 1.42, pattern: 'angel', scales: true, scaleColor: 'rgba(15,23,42,0.12)',
        colors: { back: '#94a3b8', mid: '#e2e8f0', side: '#f8fafc', belly: '#e2e8f0' },
        finColor: 0xcbd5e1, accentFin: 0x334155, rough: 0.26, metal: 0.28,
        top: [[0, 0.10], [0.22, 0.36], [0.50, 0.62], [0.76, 0.38], [0.92, 0.14], [1, 0.02]],
        bot: [[0, -0.10], [0.22, -0.34], [0.50, -0.58], [0.76, -0.34], [0.92, -0.12], [1, -0.02]],
        hw:  [[0, 0.02], [0.26, 0.06], [0.54, 0.095], [0.80, 0.07], [0.94, 0.03], [1, 0.01]],
        eye: { u: 0.80, y: 0.10, r: 0.056 },
        tail: [[0.02, 0.09], [-0.30, 0.44, -0.44, 0.48], [-0.28, 0.0, -0.44, -0.48], [-0.30, -0.42, 0.02, -0.09]],
        dorsal: [[0.14, 0.46], [-0.14, 0.96, -0.46, 1.18], [-0.28, 0.68, -0.32, 0.24]],
        anal: [[0.04, -0.46], [-0.22, -0.98, -0.52, -1.16], [-0.32, -0.66, -0.34, -0.24]],
        pect: { u: 0.68, y: -0.12, pts: [[0.02, 0.02], [-0.22, -0.10, -0.28, -0.20], [-0.12, -0.22, 0.02, -0.04]] }
      },
      betta: {
        len: 1.45, pattern: 'betta', scales: true, scaleColor: 'rgba(255,255,255,0.16)',
        colors: { back: '#1e3a8a', mid: '#dc2626', side: '#ef4444', belly: '#7f1d1d' },
        finColor: 0xdc2626, accentFin: 0x1d4ed8, rough: 0.28, metal: 0.28,
        top: [[0, 0.10], [0.22, 0.16], [0.54, 0.24], [0.80, 0.22], [0.94, 0.12], [1, 0.02]],
        bot: [[0, -0.09], [0.22, -0.15], [0.54, -0.23], [0.80, -0.19], [0.94, -0.10], [1, -0.02]],
        hw:  [[0, 0.028], [0.25, 0.07], [0.56, 0.115], [0.82, 0.095], [0.94, 0.045], [1, 0.015]],
        eye: { u: 0.85, y: 0.05, r: 0.046 },
        tail: [[0.02, 0.09], [-0.30, 0.64, -0.68, 0.62], [-0.82, 0.0, -0.68, -0.60], [-0.30, -0.62, 0.02, -0.09]],
        dorsal: [[0.14, 0.20], [-0.08, 0.66, -0.52, 0.62], [-0.46, 0.34, -0.52, 0.12]],
        anal: [[0.10, -0.18], [-0.14, -0.68, -0.58, -0.64], [-0.52, -0.34, -0.56, -0.10]],
        pect: { u: 0.70, y: -0.10, pts: [[0.02, 0.02], [-0.26, -0.14, -0.34, -0.26], [-0.14, -0.28, 0.02, -0.04]] }
      },
      shark: {
        len: 2.75, pattern: 'shark', scales: false,
        colors: { back: '#334155', mid: '#475569', side: '#94a3b8', belly: '#f8fafc' },
        finColor: 0x475569, accentFin: 0x334155, rough: 0.44, metal: 0.08,
        top: [[0, 0.06], [0.16, 0.14], [0.42, 0.36], [0.68, 0.38], [0.88, 0.24], [1, 0.02]],
        bot: [[0, -0.06], [0.16, -0.11], [0.42, -0.26], [0.68, -0.28], [0.88, -0.18], [1, -0.04]],
        hw:  [[0, 0.04], [0.18, 0.10], [0.46, 0.28], [0.72, 0.26], [0.90, 0.13], [1, 0.02]],
        eye: { u: 0.87, y: 0.05, r: 0.040 },
        tail: [[0.02, 0.05], [-0.24, 0.46, -0.44, 0.72], [-0.26, 0.02, -0.38, -0.46], [-0.20, -0.26, 0.02, -0.05]],
        dorsal: [[0.18, 0.32], [0.02, 0.88, -0.18, 0.84], [-0.14, 0.56, -0.24, 0.26]],
        dorsal2: [[-0.68, 0.14], [-0.76, 0.28], [-0.84, 0.12]],
        anal: [[-0.66, -0.12], [-0.76, -0.26], [-0.84, -0.10]],
        pect: { u: 0.65, y: -0.18, pts: [[0.10, 0.04], [-0.36, -0.34, -0.52, -0.52], [-0.18, -0.42, 0.06, -0.08]] }
      }
    };
    const procFishTexCache = new Map();
    function evalProcCurve(pts, u) {
      if (u <= pts[0][0]) return pts[0][1];
      if (u >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        if (u >= a[0] && u <= b[0]) {
          const t = (u - a[0]) / Math.max(1e-6, b[0] - a[0]);
          const s = t * t * (3 - 2 * t);
          return a[1] + (b[1] - a[1]) * s;
        }
      }
      return pts[0][1];
    }
    function makeProcFishTex(procType, spec) {
      if (procFishTexCache.has(procType)) return procFishTexCache.get(procType);
      const w = 512, h = 256;
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const ctx = cv.getContext('2d');
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0.0, spec.colors.back); grad.addColorStop(0.45, spec.colors.mid);
      grad.addColorStop(0.76, spec.colors.side); grad.addColorStop(1.0, spec.colors.belly);
      ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
      if (spec.pattern === 'koi') {
        [[0.80,0.32,48,34,'#dc2626'],[0.58,0.28,62,40,'#ea580c'],[0.36,0.35,56,36,'#dc2626'],[0.18,0.42,34,24,'#dc2626'],[0.48,0.48,22,16,'#111827'],[0.67,0.44,18,14,'#111827']].forEach(([ux,vy,rx,ry,col]) => {
          ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(ux*w, vy*h, rx, ry, 0.15, 0, Math.PI*2); ctx.fill();
        });
      } else if (spec.pattern === 'tuna') {
        const sh = ctx.createLinearGradient(0, h*0.32, 0, h*0.62);
        sh.addColorStop(0,'rgba(186,230,253,0)'); sh.addColorStop(0.5,'rgba(224,242,254,0.48)'); sh.addColorStop(1,'rgba(186,230,253,0)');
        ctx.fillStyle = sh; ctx.fillRect(0, 0, w, h);
      } else if (spec.pattern === 'salmon') {
        const pk = ctx.createLinearGradient(0, h*0.38, 0, h*0.64);
        pk.addColorStop(0,'rgba(244,114,182,0)'); pk.addColorStop(0.5,'rgba(244,114,182,0.42)'); pk.addColorStop(1,'rgba(244,114,182,0)');
        ctx.fillStyle = pk; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = 'rgba(15,23,42,0.52)';
        for (let k = 0; k < 56; k++) { ctx.beginPath(); ctx.arc((0.12+(k*0.073)%0.65)*w, (0.10+((k*0.19)%0.32))*h, 2.2+(k%3)*0.9, 0, Math.PI*2); ctx.fill(); }
      } else if (spec.pattern === 'clown') {
        [[0.76,36],[0.46,46],[0.16,26]].forEach(([ux,bw]) => {
          ctx.fillStyle = '#0f172a'; ctx.beginPath(); ctx.roundRect(ux*w-bw*0.62, -10, bw*1.24, h+20, 22); ctx.fill();
          ctx.fillStyle = '#f8fafc'; ctx.beginPath(); ctx.roundRect(ux*w-bw*0.44, -10, bw*0.88, h+20, 18); ctx.fill();
        });
      } else if (spec.pattern === 'angel') {
        [[0.81,20],[0.58,28],[0.34,24],[0.14,18]].forEach(([ux,bw]) => { ctx.fillStyle = 'rgba(15,23,42,0.78)'; ctx.fillRect(ux*w-bw*0.5, 0, bw, h); });
      } else if (spec.pattern === 'betta') {
        const ir = ctx.createLinearGradient(0, 0, w, 0);
        ir.addColorStop(0,'#991b1b'); ir.addColorStop(0.55,'#dc2626'); ir.addColorStop(0.85,'#1e3a8a'); ir.addColorStop(1,'#0f172a');
        ctx.fillStyle = ir; ctx.fillRect(0, 0, w, h);
      } else if (spec.pattern === 'shark') {
        const cs = ctx.createLinearGradient(0, h*0.48, 0, h*0.64);
        cs.addColorStop(0,'#475569'); cs.addColorStop(0.55,'#94a3b8'); cs.addColorStop(1,'#f8fafc');
        ctx.fillStyle = cs; ctx.fillRect(0, h*0.48, w, h*0.52);
        ctx.strokeStyle = 'rgba(15,23,42,0.78)'; ctx.lineWidth = 4;
        for (let g = 0; g < 5; g++) { const gx = (0.63+g*0.025)*w; ctx.beginPath(); ctx.moveTo(gx,h*0.40); ctx.quadraticCurveTo(gx-5,h*0.52,gx+1,h*0.64); ctx.stroke(); }
        ctx.strokeStyle = 'rgba(15,23,42,0.85)'; ctx.lineWidth = 4.5;
        ctx.beginPath(); ctx.moveTo(0.82*w,0.72*h); ctx.quadraticCurveTo(0.89*w,0.70*h,0.94*w,0.66*h); ctx.stroke();
      }
      if (spec.scales) {
        ctx.strokeStyle = spec.scaleColor || 'rgba(255,255,255,0.16)'; ctx.lineWidth = 1.1;
        const sx = 17, sy = 14;
        for (let r = 0; r < h/sy+1; r++) {
          const off = (r%2)*(sx*0.5);
          for (let c = -1; c < w/sx+2; c++) { ctx.beginPath(); ctx.arc(c*sx+off, r*sy, sx*0.52, -Math.PI*0.36, Math.PI*0.36); ctx.stroke(); }
        }
      }
      if (spec.pattern !== 'shark') {
        ctx.strokeStyle = 'rgba(15,23,42,0.48)'; ctx.lineWidth = 3.2;
        ctx.beginPath(); ctx.arc(w*0.70, h*0.52, 46, Math.PI*0.68, Math.PI*1.32); ctx.stroke();
        ctx.strokeStyle = 'rgba(15,23,42,0.58)'; ctx.lineWidth = 3.0;
        ctx.beginPath(); ctx.moveTo(0.92*w,0.55*h); ctx.lineTo(0.99*w,0.53*h); ctx.stroke();
      }
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      procFishTexCache.set(procType, tex);
      return tex;
    }
    function makeProcFinGeo(pts, thick = 0.018) {
      const sh = new THREE.Shape();
      sh.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) {
        const p = pts[i];
        if (p.length === 4) sh.quadraticCurveTo(p[0], p[1], p[2], p[3]);
        else sh.lineTo(p[0], p[1]);
      }
      sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: true, bevelThickness: thick*0.35, bevelSize: thick*0.25, bevelSegments: 2, curveSegments: 14 });
      g.translate(0, 0, -thick*0.5);
      return g;
    }
    function makeProcLoftedBody(len, topPts, botPts, halfWPts, segU = 32, segV = 22) {
      const pos = [], uvs = [], idx = [];
      for (let i = 0; i <= segU; i++) {
        const u = i / segU, x = (u - 0.5) * len;
        const topY = evalProcCurve(topPts, u), botY = evalProcCurve(botPts, u);
        const cy = (topY + botY) * 0.5, ry = Math.max(0.004, (topY - botY) * 0.5);
        const ep = Math.sin(Math.pow(u, 0.9) * Math.PI);
        const rz = Math.max(0.003, evalProcCurve(halfWPts, u) * (i === 0 || i === segU ? 0.08 : (0.18 + 0.82 * Math.pow(ep, 0.25))));
        for (let j = 0; j <= segV; j++) {
          const th = (j / segV) * Math.PI * 2;
          pos.push(x, cy + Math.cos(th) * ry, Math.sin(th) * rz);
          uvs.push(u, 0.5 + 0.5 * Math.cos(th));
        }
      }
      const row = segV + 1;
      for (let i = 0; i < segU; i++) for (let j = 0; j < segV; j++) {
        const a = i*row+j, b = (i+1)*row+j, c = (i+1)*row+(j+1), d = i*row+(j+1);
        idx.push(a, d, b, b, d, c);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(idx); geo.computeVertexNormals();
      return geo;
    }
    function buildProceduralFineFish(sp, extraScale = 1) {
      const spec = PROC_FISH_SPECS[sp.procType] || PROC_FISH_SPECS.koi;
      const root = new THREE.Group();
      const inner = new THREE.Group();
      // Rotate so +X snout maps to +Z forward (matching all 28 Quaternius GLB fish)
      inner.rotation.y = -Math.PI / 2;

      const bodyMat = new THREE.MeshStandardMaterial({ map: makeProcFishTex(sp.procType, spec), color: 0xffffff, roughness: spec.rough, metalness: spec.metal });
      const finMat = new THREE.MeshStandardMaterial({ color: spec.finColor, roughness: 0.42, metalness: 0.14, side: THREE.DoubleSide });
      const accentMat = new THREE.MeshStandardMaterial({ color: spec.accentFin, roughness: 0.38, metalness: 0.14, side: THREE.DoubleSide });
      const irisMat = new THREE.MeshStandardMaterial({ name: 'proc_eye_iris', color: 0xe2e8f0, roughness: 0.14, metalness: 0.05 });
      const pupilMat = new THREE.MeshStandardMaterial({ name: 'proc_eye_pupil', color: 0x0f172a, roughness: 0.08, metalness: 0.18 });

      const body = new THREE.Mesh(makeProcLoftedBody(spec.len, spec.top, spec.bot, spec.hw), bodyMat);
      body.castShadow = true; body.receiveShadow = true;
      inner.add(body);

      const tailPivot = new THREE.Group();
      tailPivot.position.set(-spec.len * 0.49, 0, 0);
      const tail = new THREE.Mesh(makeProcFinGeo(spec.tail, 0.020), finMat);
      tail.castShadow = true;
      tailPivot.add(tail);
      inner.add(tailPivot);

      const dorsal = new THREE.Mesh(makeProcFinGeo(spec.dorsal, 0.018), (spec.pattern === 'koi' || spec.pattern === 'betta' || spec.pattern === 'angel') ? accentMat : finMat);
      dorsal.castShadow = true; inner.add(dorsal);
      if (spec.dorsal2) inner.add(new THREE.Mesh(makeProcFinGeo(spec.dorsal2, 0.015), spec.pattern === 'tuna' ? accentMat : finMat));
      if (spec.adipose) inner.add(new THREE.Mesh(makeProcFinGeo(spec.adipose, 0.014), finMat));
      if (spec.anal) inner.add(new THREE.Mesh(makeProcFinGeo(spec.anal, 0.016), (spec.pattern === 'tuna' || spec.pattern === 'betta') ? accentMat : finMat));
      if (spec.finlets) {
        for (let f = 0; f < spec.finlets; f++) {
          const fx = -spec.len * (0.28 + f * 0.04);
          const topFl = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.08, 4), accentMat);
          topFl.position.set(fx, 0.16 - f * 0.022, 0); topFl.rotation.z = 0.35;
          const botFl = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.08, 4), accentMat);
          botFl.position.set(fx, -0.15 + f * 0.022, 0); botFl.rotation.z = Math.PI - 0.35;
          inner.add(topFl, botFl);
        }
      }
      const fins = [];
      [-1, 1].forEach((side) => {
        const pf = new THREE.Mesh(makeProcFinGeo(spec.pect.pts, 0.014), spec.pattern === 'koi' ? accentMat : finMat);
        pf.position.set((spec.pect.u - 0.5) * spec.len, spec.pect.y, side * (evalProcCurve(spec.hw, spec.pect.u) * 0.85));
        pf.rotation.y = side * -0.45; pf.rotation.x = side * 0.35; pf.castShadow = true;
        inner.add(pf);
        fins.push({ mesh: pf, baseZ: pf.rotation.z, side });
      });
      const ex = (spec.eye.u - 0.5) * spec.len, ez = evalProcCurve(spec.hw, spec.eye.u) * 0.78;
      [-1, 1].forEach((side) => {
        const iris = new THREE.Mesh(new THREE.SphereGeometry(spec.eye.r, 14, 10), irisMat);
        iris.position.set(ex, spec.eye.y, side * ez); iris.scale.set(1, 1, 0.55);
        const pupil = new THREE.Mesh(new THREE.SphereGeometry(spec.eye.r * 0.58, 12, 8), pupilMat);
        pupil.position.set(ex + spec.eye.r * 0.14, spec.eye.y, side * (ez + spec.eye.r * 0.38)); pupil.scale.set(1, 1, 0.45);
        inner.add(iris, pupil);
      });
      if (spec.barbels) {
        const bMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.6 });
        [-1, 1].forEach((side) => {
          const b = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.003, 0.11, 5), bMat);
          b.position.set(spec.len * 0.46, -0.05, side * 0.06); b.rotation.z = 0.85; b.rotation.y = side * 0.4;
          inner.add(b);
        });
      }
      const sc = sp.scale * extraScale;
      inner.scale.setScalar(sc);
      root.add(inner);
      return {
        speciesId: sp.id, sp, mesh: root, isGlb: false, glbInst: null, isProceduralFine: true,
        radius: Math.max(0.20, Math.min(1.0, spec.len * 0.45 * sc)),
        halfHeight: Math.max(0.14, Math.min(0.68, 0.32 * sc)),
        sideGroundOffset: Math.max(0.14, Math.min(0.55, 0.22 * sc)),
        lastAnimTime: null,
        animate(t, mode) {
          const freq = mode === 'flop' ? 18 : (mode === 'swim' ? 10.5 : 7.0);
          const amp = mode === 'flop' ? 0.52 : (mode === 'swim' ? 0.32 : 0.22);
          tailPivot.rotation.y = Math.sin(t * freq) * amp;
          inner.rotation.y = -Math.PI / 2 + Math.sin(t * freq - 0.6) * (amp * 0.22);
          fins.forEach((f) => { f.mesh.rotation.z = f.baseZ + Math.sin(t * freq * 0.7) * 0.12 * f.side; });
        }
      };
    }

    function createFishModel(speciesId, extraScale = 1) {
      const _spCheck = getSpecies(speciesId);
      if (_spCheck && _spCheck.procedural) return buildProceduralFineFish(_spCheck, extraScale);
      const sp = getSpecies(speciesId);
      const root = new THREE.Group();
      const placeholder = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color: sp.body, roughness: 0.22, metalness: 0.08, emissive: sp.body, emissiveIntensity: 0.22 });
      const bellyMat = new THREE.MeshStandardMaterial({ color: sp.belly, roughness: 0.28, metalness: 0.06, emissive: sp.belly, emissiveIntensity: 0.18 });
      const finMat = new THREE.MeshStandardMaterial({ color: sp.fin, roughness: 0.28, side: THREE.DoubleSide, emissive: sp.fin, emissiveIntensity: 0.18 });
      const eyeWMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const eyePMat = new THREE.MeshBasicMaterial({ color: 0x090b10 });

      const midPivot = new THREE.Group();
      const tailPivot = new THREE.Group();
      const fins = [];
      let wingL = null, wingR = null;

      if (sp.shape === 'shark') {
        const torso = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), bodyMat);
        torso.scale.set(0.76, 0.72, 1.95);
        placeholder.add(torso);
        const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.48, 4), finMat);
        dorsal.scale.set(0.24, 1, 0.95); dorsal.rotation.x = -0.28; dorsal.position.set(0, 0.36, -0.04);
        placeholder.add(dorsal);
        midPivot.position.set(0, 0, -0.48);
        const midSeg = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.66, 8), bodyMat);
        midSeg.rotation.x = -Math.PI / 2; midSeg.scale.set(0.8, 1, 0.85); midSeg.position.set(0, 0, -0.28);
        midPivot.add(midSeg);
        tailPivot.position.set(0, 0, -0.58);
        const upperLobe = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.56, 4), finMat);
        upperLobe.scale.set(0.20, 1, 0.78); upperLobe.rotation.x = -0.68; upperLobe.position.set(0, 0.18, -0.18);
        tailPivot.add(upperLobe);
        midPivot.add(tailPivot);
        placeholder.add(midPivot);
      } else if (sp.shape === 'manta') {
        const glowMat = new THREE.MeshStandardMaterial({ color: sp.body, emissive: 0x1d4ed8, emissiveIntensity: 0.35, roughness: 0.22 });
        const core = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 8), glowMat);
        core.scale.set(1.25, 0.36, 1.55);
        placeholder.add(core);
        [-1, 1].forEach((side) => {
          const wp = new THREE.Group();
          wp.position.set(side * 0.20, 0, 0.04);
          const wing = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.78, 4), glowMat);
          wing.scale.set(0.95, 1, 0.14); wing.rotation.z = -side * Math.PI / 2; wing.position.set(side * 0.36, 0, -0.04);
          wp.add(wing); placeholder.add(wp);
          if (side < 0) wingL = wp; else wingR = wp;
        });
      } else {
        const isDisc = sp.shape === 'disc';
        const isSlim = sp.shape === 'slim';
        const sx = isDisc ? 0.42 : (isSlim ? 0.45 : 0.62);
        const sy = isDisc ? 0.92 : (isSlim ? 0.56 : 0.72);
        const sz = isDisc ? 1.18 : 1.48;
        const body = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), bodyMat);
        body.scale.set(sx, sy, sz);
        placeholder.add(body);
        const bel = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), bellyMat);
        bel.scale.set(sx * 0.94, sy * 0.56, sz * 0.92); bel.position.set(0, -sy * 0.11, 0.02);
        placeholder.add(bel);
        const ew = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), eyeWMat);
        ew.position.set(sx * 0.21, sy * 0.08, sz * 0.18);
        const ep = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), eyePMat);
        ep.position.set(sx * 0.24, sy * 0.08, sz * 0.20);
        placeholder.add(ew, ep);
        midPivot.position.set(0, 0, -sz * 0.21);
        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 4), finMat);
        tail.scale.set(0.2, 1, 0.85); tail.rotation.x = -Math.PI / 2; tail.position.z = -0.14;
        tailPivot.add(tail); midPivot.add(tailPivot); placeholder.add(midPivot);
      }

      placeholder.traverse((obj) => { if (obj.isMesh) obj.castShadow = true; });
      const phScale = sp.scale * extraScale;
      placeholder.scale.setScalar(phScale);
      root.add(placeholder);

      const handle = {
        speciesId: sp.id,
        sp,
        mesh: root,
        isGlb: false,
        glbInst: null,
        radius: Math.max(0.20, Math.min(0.95, 0.30 * phScale)),
        halfHeight: Math.max(0.14, Math.min(0.65, 0.20 * phScale)),
        sideGroundOffset: Math.max(0.20, Math.min(0.75, 0.24 * phScale)),
        lastAnimTime: null,
        animate(t, mode) {
          if (handle.glbInst && handle.glbInst.mixer) {
            const inst = handle.glbInst;
            const wantKey = (mode === 'flop' && inst.actions.flop) ? 'flop' : 'swim';
            if (inst.activeKey !== wantKey && inst.actions[wantKey]) {
              const prev = inst.actions[inst.activeKey];
              const next = inst.actions[wantKey];
              if (prev) prev.fadeOut(0.15);
              next.reset().fadeIn(0.15).play();
              inst.activeKey = wantKey;
            }
            const cur = inst.actions[inst.activeKey];
            if (cur) cur.timeScale = mode === 'flop' ? 1.85 : (mode === 'swim' ? 1.05 : 0.72);
            const dt = handle.lastAnimTime === null ? 0.016 : Math.min(0.08, Math.max(0, t - handle.lastAnimTime));
            handle.lastAnimTime = t;
            inst.mixer.update(dt);
            return;
          }
          if (wingL && wingR) {
            const amp = mode === 'flop' ? 0.55 : (mode === 'swim' ? 0.42 : 0.28);
            const spd = mode === 'flop' ? 14 : (mode === 'swim' ? 6.5 : 4.2);
            const flap = Math.sin(t * spd) * amp;
            wingL.rotation.z = flap;
            wingR.rotation.z = -flap;
            return;
          }
          const freq = mode === 'flop' ? 18 : (mode === 'swim' ? 10.5 : 7.5);
          const amp = mode === 'flop' ? 0.58 : (mode === 'swim' ? 0.38 : 0.28);
          midPivot.rotation.y = Math.sin(t * freq) * amp;
          tailPivot.rotation.y = Math.sin(t * freq - 0.85) * (amp * 1.25);
          fins.forEach((f) => {
            f.mesh.rotation.z = f.baseZ + Math.sin(t * freq * 0.7) * 0.16 * f.side;
          });
        }
      };

      // Seamlessly upgrade placeholder to real 3D GLB model once loaded
      loadFishGltf(sp.id, (gltf) => {
        const inst = buildGltfFishInstance(gltf, sp, extraScale);
        root.remove(placeholder);
        root.add(inst.node);
        handle.glbInst = inst;
        handle.isGlb = true;
        handle.radius = inst.radius;
        handle.halfHeight = inst.halfHeight;
        handle.sideGroundOffset = inst.sideGroundOffset;
      });

      return handle;
    }

    // --- Naturally Spawning & Synchronized Water Fish (Seaside Giants + Reef Schools + Pond Fish) ---
    const ambientSeaFishGroup = new THREE.Group();
    seasideGroup.add(ambientSeaFishGroup);
    const AMBIENT_FISH_CONFIGS = [
      // Giant Great White Shark cruising right past the wooden fishing dock (dorsal fin breaches -0.34 surface!)
      { id: 'shark',          scale: 1.32, cx: 4.5,  cz: -41.5, rx: 14.5, rz: 4.2,  y: -1.04, speed: 0.24, phase: 0.0,  bob: 0.08, finBreach: true },
      // Giant Blue Whale gliding cleanly beneath the outer waves
      { id: 'whale',          scale: 1.35, cx: -6.0, cz: -55.0, rx: 24.0, rz: 6.5,  y: -1.78, speed: 0.14, phase: 1.4,  bob: 0.14 },
      // Deep-sea Goblin Shark patrolling west flank
      { id: 'goblin_shark',   scale: 1.05, cx: -14.0,cz: -44.5, rx: 11.0, rz: 4.0,  y: -1.32, speed: 0.22, phase: 3.1,  bob: 0.10 },
      // Giant Manta Ray gliding underwater near dock tip
      { id: 'manta',          scale: 1.05, cx: 11.5, cz: -39.0, rx: 8.5,  rz: 3.4,  y: -1.16, speed: 0.27, phase: 2.2,  bob: 0.10 },
      // Playful Dolphin circling close to the pier (leaps gracefully out of the waves!)
      { id: 'dolphin',        scale: 1.00, cx: -1.5, cz: -36.8, rx: 9.0,  rz: 3.2,  y: -0.96, speed: 0.36, phase: 0.8,  bob: 0.14, leap: true },
      // Swordfish & Tuna cruising mid-sea
      { id: 'swordfish',      scale: 0.95, cx: 16.0, cz: -45.5, rx: 10.5, rz: 3.8,  y: -1.18, speed: 0.34, phase: 4.2,  bob: 0.08 },
      { id: 'tuna',           scale: 0.92, cx: -7.5, cz: -39.5, rx: 7.5,  rz: 2.8,  y: -1.16, speed: 0.42, phase: 5.0,  bob: 0.07 }
    ];
    const ambientSeaFish = AMBIENT_FISH_CONFIGS.map((cfg) => {
      const model = createFishModel(cfg.id, cfg.scale);
      ambientSeaFishGroup.add(model.mesh);
      return { cfg, model };
    });

    // Dynamic Natural Water Fish Spawner (fish spawn naturally in ocean & forest pond, roam organically, and can inspect/approach fishing hooks)
    const naturalWaterFish = [];
    const REEF_AND_SEA_POOL = ['shark_fine', 'tuna_fine', 'salmon_fine', 'angel_fine', 'clown_fine', 'clownfish', 'bluetang', 'yellowtang', 'butterflyfish', 'moorish_idol', 'parrotfish', 'lionfish', 'black_lionfish', 'koi', 'snapper', 'puffer', 'goldfish', 'mandarin', 'cowfish', 'grouper', 'betta', 'tetra', 'tuna'];
    const POND_SPECIES_POOL = ['koi', 'koi_fine', 'angel_fine', 'betta_fine', 'goldfish', 'betta', 'tetra', 'clownfish', 'puffer'];

    let waterFishSyncTick = 0;
    let lastWaterFishSyncAt = 0;
    function spawnNaturalWaterFish(mapType = 'seaside', nearPos = null, remoteSpec = null) {
      const isForest = mapType === 'forest';
      const pool = isForest ? POND_SPECIES_POOL : REEF_AND_SEA_POOL;
      const speciesId = (remoteSpec && remoteSpec.s) ? remoteSpec.s : pool[Math.floor(Math.random() * pool.length)];
      const scale = (remoteSpec && Number(remoteSpec.sc) > 0) ? Number(remoteSpec.sc) : (isForest ? (0.58 + Math.random() * 0.22) : (0.92 + Math.random() * 0.32));
      const model = createFishModel(speciesId, scale);
      let x, y, z;
      if (remoteSpec && typeof remoteSpec.x === 'number') {
        x = remoteSpec.x; y = Number(remoteSpec.y) || (isForest ? -0.14 : -0.85); z = remoteSpec.z;
      } else if (isForest) {
        const ang = Math.random() * Math.PI * 2;
        const dist = 0.6 + Math.random() * 2.2;
        x = 11.5 + Math.cos(ang) * dist;
        z = -22 + Math.sin(ang) * dist;
        y = -0.14;
      } else if (nearPos) {
        const ang = Math.random() * Math.PI * 2;
        const dist = 4.2 + Math.random() * 3.4;
        x = nearPos.x + Math.cos(ang) * dist;
        z = Math.min(getShoreLineZ(x) - 1.6, nearPos.z + Math.sin(ang) * dist);
        y = -0.78 - Math.random() * 0.35;
      } else {
        x = -20 + Math.random() * 40;
        z = -28.5 - Math.random() * 22;
        y = -0.72 - Math.random() * 0.48;
      }
      model.mesh.position.set(x, y, z);
      model.mesh.scale.setScalar(remoteSpec ? 1.0 : 0.08);
      (isForest ? forestGroup : ambientSeaFishGroup).add(model.mesh);
      const heading = (remoteSpec && typeof remoteSpec.h === 'number') ? remoteSpec.h : (Math.random() * Math.PI * 2);
      const rec = {
        id: (remoteSpec && remoteSpec.id) ? String(remoteSpec.id) : ('wf_' + Math.random().toString(36).slice(2, 9)),
        mapType,
        speciesId,
        scale,
        model,
        x, y, z,
        targetX: (remoteSpec && typeof remoteSpec.tx === 'number') ? remoteSpec.tx : (x + Math.cos(heading) * 4),
        targetZ: (remoteSpec && typeof remoteSpec.tz === 'number') ? remoteSpec.tz : (z + Math.sin(heading) * 4),
        syncX: x, syncY: y, syncZ: z, syncH: heading, syncActive: Boolean(remoteSpec),
        heading,
        speed: (remoteSpec && Number(remoteSpec.sp) > 0) ? Number(remoteSpec.sp) : (isForest ? (0.55 + Math.random() * 0.35) : (0.85 + Math.random() * 0.65)),
        wanderTimer: 2 + Math.random() * 4,
        age: (remoteSpec && typeof remoteSpec.a === 'number') ? remoteSpec.a : 0,
        maxAge: (remoteSpec && Number(remoteSpec.ma) > 0) ? Number(remoteSpec.ma) : (28 + Math.random() * 24),
        engaged: false
      };
      naturalWaterFish.push(rec);
      return rec;
    }

    function getNaturalFishSnapshot() {
      return naturalWaterFish.map((nf) => ({
        id: nf.id,
        m: nf.mapType,
        s: nf.speciesId,
        sc: Number((nf.scale || 1).toFixed(2)),
        x: Number(nf.x.toFixed(2)),
        y: Number(nf.y.toFixed(2)),
        z: Number(nf.z.toFixed(2)),
        h: Number(nf.heading.toFixed(2)),
        sp: Number(nf.speed.toFixed(2)),
        tx: Number(nf.targetX.toFixed(2)),
        tz: Number(nf.targetZ.toFixed(2)),
        a: Number(nf.age.toFixed(1)),
        ma: Number(nf.maxAge.toFixed(1))
      }));
    }

    function applyNaturalFishSync(list) {
      if (!Array.isArray(list)) return;
      lastWaterFishSyncAt = Date.now();
      const incomingIds = new Set();
      const byId = new Map(naturalWaterFish.map((nf) => [nf.id, nf]));
      for (const item of list) {
        if (!item || !item.id || !item.s) continue;
        incomingIds.add(item.id);
        const existing = byId.get(item.id);
        if (existing) {
          existing.syncActive = true;
          existing.syncX = Number(item.x) || existing.x;
          existing.syncY = typeof item.y === 'number' ? item.y : existing.y;
          existing.syncZ = Number(item.z) || existing.z;
          existing.syncH = typeof item.h === 'number' ? item.h : existing.heading;
          existing.targetX = typeof item.tx === 'number' ? item.tx : existing.targetX;
          existing.targetZ = typeof item.tz === 'number' ? item.tz : existing.targetZ;
          existing.speed = Number(item.sp) > 0 ? Number(item.sp) : existing.speed;
          existing.age = typeof item.a === 'number' ? item.a : existing.age;
          existing.maxAge = Number(item.ma) > 0 ? Number(item.ma) : existing.maxAge;
        } else {
          spawnNaturalWaterFish(item.m === 'forest' ? 'forest' : 'seaside', null, item);
        }
      }
      for (let i = naturalWaterFish.length - 1; i >= 0; i--) {
        const nf = naturalWaterFish[i];
        if (!incomingIds.has(nf.id)) {
          (nf.mapType === 'forest' ? forestGroup : ambientSeaFishGroup).remove(nf.model.mesh);
          naturalWaterFish.splice(i, 1);
        }
      }
    }

    for (let i = 0; i < 14; i++) spawnNaturalWaterFish('seaside');
    for (let i = 0; i < 5; i++) spawnNaturalWaterFish('forest');


    // --- 3D Fishing Rod, Line, Bobber & MC Bubble Trail ---
    const rodGroup = new THREE.Group();
    const rodButt = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.029, 0.06, 12), new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.55, metalness: 0.25 }));
    rodButt.position.y = 0.03;
    const rodHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.36, 12), new THREE.MeshStandardMaterial({ color: 0x9c6b3e, roughness: 0.78 }));
    rodHandle.position.y = 0.22;
    const rodCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.055, 12), new THREE.MeshStandardMaterial({ color: 0xd4a44a, metalness: 0.78, roughness: 0.26 }));
    rodCollar.position.y = 0.42;
    const rodBlank = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.018, 1.72, 10), new THREE.MeshStandardMaterial({ color: 0x2d3748, metalness: 0.32, roughness: 0.38 }));
    rodBlank.position.y = 1.29;
    const rodTipGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0062, 0.16, 8), new THREE.MeshStandardMaterial({ color: 0xff5a45, emissive: 0x66180d, emissiveIntensity: 0.45, roughness: 0.35 }));
    rodTipGlow.position.y = 2.20;
    const rodReelFoot = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.05, 0.06), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.3 }));
    rodReelFoot.position.set(0, 0.41, -0.035);
    const rodReel = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.052, 14), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.78, roughness: 0.22 }));
    rodReel.rotation.z = Math.PI / 2; rodReel.position.set(0, 0.41, -0.068);
    const rodReelSpool = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.06, 12), new THREE.MeshStandardMaterial({ color: 0xd9a84e, metalness: 0.8, roughness: 0.22 }));
    rodReelSpool.rotation.z = Math.PI / 2; rodReelSpool.position.set(0, 0.41, -0.068);
    const rodReelCrank = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.012, 0.014), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.7, roughness: 0.25 }));
    rodReelCrank.position.set(0.042, 0.41, -0.068);
    const guideRingMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 });
    [0.78, 1.18, 1.58, 1.94].forEach((gy, gi) => {
      const r = 0.021 - gi * 0.0032;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0026, 6, 12), guideRingMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, gy, -(r + 0.012));
      rodGroup.add(ring);
    });
    const rodTipMarker = new THREE.Object3D();
    rodTipMarker.position.set(0, 2.28, 0);
    rodGroup.add(rodButt, rodHandle, rodCollar, rodBlank, rodTipGlow, rodReelFoot, rodReel, rodReelSpool, rodReelCrank, rodTipMarker);
    rodGroup.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
    rodGroup.visible = false;
    scene.add(rodGroup);

    const bobberGroup = new THREE.Group();
    const bobTop = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.3 }));
    const bobBot = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 }));
    const bobPin = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.16, 6), new THREE.MeshBasicMaterial({ color: 0x111111 }));
    bobPin.position.y = 0.06;
    bobberGroup.add(bobTop, bobBot, bobPin);
    bobberGroup.visible = false;
    scene.add(bobberGroup);

    const linePts = Array.from({ length: 14 }, () => new THREE.Vector3());
    const fishingLineGeo = new THREE.BufferGeometry().setFromPoints(linePts);
    const fishingLine = new THREE.Line(fishingLineGeo, new THREE.LineBasicMaterial({ color: 0xf1f5f9, transparent: true, opacity: 0.85 }));
    fishingLine.visible = false;
    scene.add(fishingLine);

    const bobberRippleMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0, depthWrite: false });
    const bobberRipple = new THREE.Mesh(new THREE.RingGeometry(0.09, 0.16, 20), bobberRippleMat);
    bobberRipple.rotation.x = -Math.PI / 2;
    bobberRipple.visible = false;
    scene.add(bobberRipple);

    const fishParticles = [];
    const splashGeo = new THREE.SphereGeometry(0.055, 6, 6);
    function spawnWaterSplash(x, y, z, count = 8, big = false) {
      for (let i = 0; i < count; i++) {
        const m = new THREE.Mesh(splashGeo, new THREE.MeshBasicMaterial({ color: 0xe8f9ff, transparent: true, opacity: 0.88 }));
        m.position.set(x + (Math.random() - 0.5) * 0.18, y, z + (Math.random() - 0.5) * 0.18);
        const ang = Math.random() * Math.PI * 2;
        const spd = (big ? 1.8 : 0.9) + Math.random() * (big ? 1.9 : 1.1);
        scene.add(m);
        fishParticles.push({
          mesh: m,
          vel: new THREE.Vector3(Math.cos(ang) * spd, (big ? 3.2 : 1.8) + Math.random() * 1.8, Math.sin(ang) * spd),
          age: 0,
          life: 0.45 + Math.random() * 0.3
        });
      }
    }

    const fishState = {
      phase: 'idle',
      bobberPos: new THREE.Vector3(),
      waitTimer: 0,
      approachTimer: 0,
      approachDur: 2.2,
      approachStart: new THREE.Vector3(),
      bubbleTick: 0,
      biteTimer: 0,
      waterY: -0.34,
      deepBonus: false,
      hookFish: null,
      pendingEntry: null,
      willCommit: true,
      teaseCount: 0,
      castTimer: 0,
      castDur: 0.72,
      castReleased: false,
      castStartPos: new THREE.Vector3(),
      castTargetPos: new THREE.Vector3(),
      plungeTimer: 0,
      yankTimer: 0
    };

    const escapingFish = [];
    let heldFish = null;
    const worldFish = [];
    const flyingFish = [];

    function releaseHookFishToSwimAway() {
      if (!fishState.hookFish) return;
      const hf = fishState.hookFish;
      fishState.hookFish = null;
      const p = hf.model.mesh.position;
      const dx = p.x - fishState.bobberPos.x;
      const dz = p.z - fishState.bobberPos.z;
      const dir = new THREE.Vector3(Math.abs(dx) < 0.05 ? (Math.random() - 0.5) : dx, 0, Math.abs(dz) < 0.05 ? -1 : dz).normalize();
      escapingFish.push({ model: hf.model, dir, age: 0, dur: 2.4 });
    }

    function saveFishBasket() {
      try { localStorage.setItem('trpg3d_fish_basket', JSON.stringify(state.fishBasket.slice(0, 60))); } catch (_) {}
      renderFishBasketUI();
    }

    function pickRandomFish(deepBonus = false) {
      const weights = FISH_SPECIES.map((s) => {
        if (!deepBonus) return s.weight;
        if (s.id === 'shark' || s.id === 'whale' || s.id === 'goblin_shark') return s.weight * 2.8;
        if (s.rarity === '传说') return s.weight * 2.4;
        if (s.rarity === '史诗') return s.weight * 1.8;
        if (s.rarity === '稀有') return s.weight * 1.3;
        return s.weight;
      });
      const total = weights.reduce((a, b) => a + b, 0);
      let r = Math.random() * total;
      let chosen = FISH_SPECIES[0];
      for (let i = 0; i < FISH_SPECIES.length; i++) {
        r -= weights[i];
        if (r <= 0) { chosen = FISH_SPECIES[i]; break; }
      }
      const len = Math.round(chosen.minCm + Math.random() * (chosen.maxCm - chosen.minCm));
      const kg = Number((len * chosen.kgFactor * (0.88 + Math.random() * 0.28)).toFixed(2));
      return {
        id: 'f_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
        speciesId: chosen.id,
        name: chosen.name,
        rarity: chosen.rarity,
        lengthCm: len,
        weightKg: kg,
        ts: Date.now()
      };
    }

    function clearHeldFish(silentBroadcast = false) {
      const had = Boolean(heldFish);
      if (heldFish) {
        scene.remove(heldFish.model.mesh);
        heldFish = null;
      }
      state.holdingFish = false;
      state.heldFishInfo = null;
      if (!state.holdingDie && el.btnGrabDie) {
        el.btnGrabDie.textContent = `拿D${state.handDieSides || 20}`;
        el.btnGrabDie.classList.remove('active');
      }
      if (had && !silentBroadcast && typeof broadcastState === 'function') broadcastState('move');
    }

    function holdFishEntry(entry, silent = false) {
      if (!entry) return;
      if (state.holdingDie) clearHeldDie();
      if (fishState.phase !== 'idle') stowFishingAll(true);
      clearHeldFish(true);
      const sp = getSpecies(entry.speciesId);
      const sizeRatio = Math.max(0.85, Math.min(1.22, entry.lengthCm / ((sp.minCm + sp.maxCm) * 0.5)));
      const model = createFishModel(entry.speciesId, sizeRatio);
      scene.add(model.mesh);
      heldFish = { entry, model, sizeRatio };
      state.holdingFish = true;
      state.heldFishInfo = {
        speciesId: entry.speciesId,
        name: entry.name,
        rarity: entry.rarity,
        lengthCm: entry.lengthCm
      };
      if (el.btnGrabDie) {
        el.btnGrabDie.textContent = '扔鱼';
        el.btnGrabDie.classList.add('active');
      }
      if (typeof broadcastState === 'function') broadcastState('move');
      if (!silent) showToast(`已手持「${entry.name}」(${entry.lengthCm}cm)，点「扔鱼」或按 F 可扔到地上或海里`);
    }

    function spawnThrownFish(params) {
      const { speciesId, entry, ox, oy, oz, vx, vy, vz, ownerId, fishId, silentDuplicate } = params;
      const resolvedId = fishId || (entry && entry.id) || ('rf_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6));
      if (worldFish.some((wf) => wf.fishId === resolvedId)) {
        return false;
      }
      const sp = getSpecies(speciesId);
      const finalEntry = entry ? { ...entry, id: resolvedId } : {
        id: resolvedId,
        speciesId,
        name: sp.name,
        rarity: sp.rarity,
        lengthCm: Math.round((sp.minCm + sp.maxCm) * 0.5),
        weightKg: Number((((sp.minCm + sp.maxCm) * 0.5) * sp.kgFactor).toFixed(2)),
        ts: Date.now()
      };
      const sizeRatio = Math.max(0.85, Math.min(1.22, finalEntry.lengthCm / ((sp.minCm + sp.maxCm) * 0.5)));
      const model = createFishModel(speciesId, sizeRatio);
      model.mesh.position.set(ox, oy, oz);
      model.mesh.rotation.set(0, Math.atan2(vx, vz), 0);
      scene.add(model.mesh);
      const item = {
        fishId: resolvedId,
        ownerId: ownerId || clientId,
        speciesId,
        entry: finalEntry,
        model,
        vel: new THREE.Vector3(vx, vy, vz),
        inSea: false,
        swimAge: 0,
        swimDir: new THREE.Vector3(vx, 0, Math.min(-0.6, vz)).normalize(),
        flopTimer: 0.4 + Math.random() * 0.9,
        age: 0
      };
      worldFish.push(item);
      if (worldFish.length > 22) {
        const old = worldFish.shift();
        scene.remove(old.model.mesh);
      }
      return true;
    }

    function removeWorldFishById(fishId) {
      if (!fishId) return false;
      const idx = worldFish.findIndex((wf) => wf.fishId === fishId);
      if (idx < 0) return false;
      const wf = worldFish.splice(idx, 1)[0];
      scene.remove(wf.model.mesh);
      return true;
    }

    function getWorldFishSnapshot() {
      return worldFish
        .filter((wf) => !wf.inSea)
        .slice(-14)
        .map((wf) => ({
          fishId: wf.fishId,
          ownerId: wf.ownerId,
          speciesId: wf.speciesId,
          entry: wf.entry,
          ox: Number(wf.model.mesh.position.x.toFixed(2)),
          oy: Number(wf.model.mesh.position.y.toFixed(2)),
          oz: Number(wf.model.mesh.position.z.toFixed(2)),
          vx: Number(wf.vel.x.toFixed(2)),
          vy: Number(wf.vel.y.toFixed(2)),
          vz: Number(wf.vel.z.toFixed(2))
        }));
    }

    function throwHeldFish() {
      if (!heldFish) return;
      const entry = heldFish.entry;
      const startPos = heldFish.model.mesh.position.clone();
      clearHeldFish(true);

      const bIdx = state.fishBasket.findIndex((f) => f.id === entry.id);
      if (bIdx >= 0) {
        state.fishBasket.splice(bIdx, 1);
        saveFishBasket();
      }

      const cosP = Math.cos(Math.max(-0.35, Math.min(0.65, state.pitch + 0.16)));
      const sinP = Math.sin(Math.max(-0.35, Math.min(0.65, state.pitch + 0.16)));
      const speed = 7.4;
      const vx = -Math.sin(state.yaw) * cosP * speed;
      const vy = sinP * speed + 3.1;
      const vz = -Math.cos(state.yaw) * cosP * speed;

      SFX.playFish('cast');
      spawnThrownFish({ fishId: entry.id, speciesId: entry.speciesId, entry, ox: startPos.x, oy: startPos.y, oz: startPos.z, vx, vy, vz, ownerId: clientId });
      if (typeof broadcastState === 'function') broadcastState('move');
      broadcastMessage({
        type: 'fish_throw',
        senderId: clientId,
        playerName: state.playerName,
        fishId: entry.id,
        speciesId: entry.speciesId,
        entry,
        ox: Number(startPos.x.toFixed(2)),
        oy: Number(startPos.y.toFixed(2)),
        oz: Number(startPos.z.toFixed(2)),
        vx: Number(vx.toFixed(2)),
        vy: Number(vy.toFixed(2)),
        vz: Number(vz.toFixed(2))
      });
    }

    function findNearestWorldFish() {
      let bestIdx = -1;
      let bestDist = 2.6;
      for (let i = 0; i < worldFish.length; i++) {
        const wf = worldFish[i];
        if (wf.inSea) continue;
        const d = Math.hypot(wf.model.mesh.position.x - state.pos.x, wf.model.mesh.position.z - state.pos.z);
        if (d < bestDist) { bestDist = d; bestIdx = i; }
      }
      return bestIdx;
    }

    function pickupNearestFish() {
      const idx = findNearestWorldFish();
      if (idx < 0) return false;
      const wf = worldFish.splice(idx, 1)[0];
      scene.remove(wf.model.mesh);
      state.fishBasket.unshift(wf.entry);
      saveFishBasket();
      holdFishEntry(wf.entry, true);
      broadcastMessage({ type: 'fish_pickup', senderId: clientId, playerName: state.playerName, fishId: wf.fishId });
      showToast(`拾起了「${wf.entry.name}」(${wf.entry.lengthCm}cm)`);
      return true;
    }

    function clearWorldFish(silent = false) {
      while (worldFish.length > 0) {
        const wf = worldFish.pop();
        scene.remove(wf.model.mesh);
      }
      if (!silent) {
        broadcastMessage({ type: 'fish_clear', senderId: clientId, playerName: state.playerName });
        showToast('已清理地面上的鱼');
      }
    }

    function isPointInFishableWater(wx, wz) {
      if (state.currentMap === 'seaside') return wz < getShoreLineZ(wx) - 0.35;
      if (state.currentMap === 'forest') return Math.hypot(wx - 11.5, wz + 22) < 3.6;
      return false;
    }

    function isNearFishingSpot() {
      if (state.viewMode === 'pool' || state.viewMode === 'screen' || state.currentMap === 'mono') return false;
      if (state.currentMap === 'seaside') return state.pos.z < -13.2;
      if (state.currentMap === 'forest') return Math.hypot(state.pos.x - 11.5, state.pos.z + 22) < 7.2;
      return false;
    }

    function updateFishStatusUI(text = '', isBite = false) {
      if (!el.fishStatusPill) return;
      if (!text) {
        el.fishStatusPill.classList.add('hidden');
        el.fishStatusPill.classList.remove('bite');
      } else {
        el.fishStatusPill.textContent = text;
        el.fishStatusPill.classList.remove('hidden');
        el.fishStatusPill.classList.toggle('bite', isBite);
      }
    }

    function stowFishingAll(silent = false) {
      releaseHookFishToSwimAway();
      fishState.phase = 'idle';
      fishState.pendingEntry = null;
      state.fishingActive = false;
      rodGroup.visible = false;
      bobberGroup.visible = false;
      fishingLine.visible = false;
      bobberRipple.visible = false;
      updateFishStatusUI('');
      if (el.btnFishAction) el.btnFishAction.classList.remove('fish-bite');
      if (!silent) showToast('已收起钓竿');
    }

    function castFishingLine() {
      releaseHookFishToSwimAway();
      const fwdX = -Math.sin(state.yaw);
      const fwdZ = -Math.cos(state.yaw);
      let landX = 0, landZ = 0, found = false;
      for (let dist = 3.2; dist <= 13.5; dist += 0.8) {
        const tx = state.pos.x + fwdX * dist;
        const tz = state.pos.z + fwdZ * dist;
        if (isPointInFishableWater(tx, tz)) {
          landX = tx + fwdX * 1.4;
          landZ = tz + fwdZ * 1.4;
          found = true;
          break;
        }
      }
      if (!found) {
        showToast('请面向海面或池塘后再抛杆');
        return;
      }
      const waterY = state.currentMap === 'forest' ? 0.02 : -0.32;
      const castDist = Math.hypot(landX - state.pos.x, landZ - state.pos.z);
      fishState.bobberPos.set(landX, waterY, landZ);
      fishState.castTargetPos.set(landX, waterY, landZ);
      rodGroup.updateMatrixWorld(true);
      rodTipMarker.getWorldPosition(fishState.castStartPos);
      fishState.waterY = waterY;
      fishState.deepBonus = state.currentMap === 'seaside' && landZ < -31.0;
      fishState.phase = 'casting';
      fishState.castTimer = 0;
      fishState.castDur = Math.min(0.84, 0.58 + castDist * 0.02);
      fishState.castReleased = false;
      fishState.plungeTimer = 0;
      fishState.waitTimer = (fishState.deepBonus ? 2.2 : 2.8) + Math.random() * 2.8;
      fishState.approachTimer = 0;
      fishState.biteTimer = 0;
      fishState.pendingEntry = null;
      fishState.teaseCount = 0;
      bobberGroup.position.copy(fishState.castStartPos);
      bobberGroup.visible = true;
      fishingLine.visible = true;
      bobberRipple.visible = false;
      SFX.playFish('cast');
      updateFishStatusUI('抛竿入水中...');
    }

    function startHookApproach(bp) {
      releaseHookFishToSwimAway();
      const entry = pickRandomFish(fishState.deepBonus);
      const sp = getSpecies(entry.speciesId);
      const sizeRatio = Math.max(0.85, Math.min(1.20, entry.lengthCm / ((sp.minCm + sp.maxCm) * 0.5)));
      const isForest = state.currentMap === 'forest';
      const fishScale = isForest ? Math.min(0.85, sizeRatio) : sizeRatio;
      const model = createFishModel(entry.speciesId, fishScale);

      let sx = bp.x, sz = bp.z;
      if (isForest) {
        const ang = Math.random() * Math.PI * 2;
        const r = 1.8 + Math.random() * 1.4;
        sx = 11.5 + Math.cos(ang) * r;
        sz = -22 + Math.sin(ang) * r;
      } else {
        const ang = Math.random() * Math.PI * 2;
        const dist = 4.5 + Math.random() * 3.0;
        sx = bp.x + Math.cos(ang) * dist;
        sz = Math.min(getShoreLineZ(sx) - 1.5, bp.z + Math.sin(ang) * dist);
      }
      const sy = isForest ? -0.18 : (fishState.waterY - (sp.glbLen > 2.5 ? 0.55 : 0.36));
      model.mesh.position.set(sx, sy, sz);
      scene.add(model.mesh);

      // Probabilistic commit (72% bites hook; 28% teases/inspects then swims away, max 1 tease before guaranteed commit)
      const willCommit = fishState.teaseCount >= 1 || Math.random() < 0.72;
      if (!willCommit) fishState.teaseCount += 1;
      const dur = willCommit ? (2.1 + Math.random() * 1.1) : (1.9 + Math.random() * 0.8);

      fishState.hookFish = { entry, model, startX: sx, startY: sy, startZ: sz, yaw: Math.atan2(bp.x - sx, bp.z - sz) };
      fishState.pendingEntry = entry;
      fishState.willCommit = willCommit;
      fishState.approachDur = dur;
      fishState.approachTimer = dur;
      fishState.approachStart.set(sx, sy, sz);
      fishState.bubbleTick = 0;
      fishState.phase = 'approaching';
      const bigLabel = (sp.rarity === '传说' || sp.rarity === '史诗') ? '巨物鱼影' : '鱼儿';
      updateFishStatusUI(`水下有${bigLabel}正在游向鱼钩...`);
    }

    function handleFishingAction() {
      if (state.viewMode === 'pool') return;
      if (state.holdingDie) clearHeldDie();
      if (state.holdingFish) clearHeldFish();

      if (fishState.phase === 'idle') {
        fishState.phase = 'equipped';
        state.fishingActive = true;
        rodGroup.visible = true;
        showToast('已装备钓竿，面向大海点「抛杆」');
        return;
      }
      if (fishState.phase === 'equipped') {
        castFishingLine();
        return;
      }
      if (fishState.phase === 'casting') {
        return;
      }
      if (fishState.phase === 'biting') {
        const entry = fishState.pendingEntry || pickRandomFish(fishState.deepBonus);
        const startPos = fishState.bobberPos.clone();
        const sp = getSpecies(entry.speciesId);
        if (fishState.hookFish) {
          scene.remove(fishState.hookFish.model.mesh);
          fishState.hookFish = null;
        }
        fishState.pendingEntry = null;
        SFX.playFish('catch');
        spawnWaterSplash(startPos.x, startPos.y + 0.06, startPos.z, (sp.id === 'shark' || sp.id === 'whale') ? 24 : 12, true);

        fishState.phase = 'equipped';
        fishState.yankTimer = 0.34;
        bobberGroup.visible = false;
        fishingLine.visible = false;
        bobberRipple.visible = false;
        updateFishStatusUI('');
        if (el.btnFishAction) el.btnFishAction.classList.remove('fish-bite');

        const leapRatio = Math.max(0.85, Math.min(1.22, entry.lengthCm / ((sp.minCm + sp.maxCm) * 0.5)));
        const leapModel = createFishModel(entry.speciesId, leapRatio);
        leapModel.mesh.position.copy(startPos);
        scene.add(leapModel.mesh);
        flyingFish.push({ entry, model: leapModel, start: startPos, age: 0, dur: 0.72 });
        broadcastMessage({ type: 'fish_catch', senderId: clientId, playerName: state.playerName, entry });
        showToast(`钓到了【${entry.rarity}】${entry.name} (${entry.lengthCm}cm · ${entry.weightKg}kg)！`);
        // Naturally spawn a replacement fish in water to replenish ecosystem
        if (naturalWaterFish.length < 22 && (isRoomKeeper() || state.peers.size === 0)) {
          spawnNaturalWaterFish(state.currentMap === 'forest' ? 'forest' : 'seaside');
        }
        return;
      }
      releaseHookFishToSwimAway();
      fishState.pendingEntry = null;
      fishState.phase = 'equipped';
      fishState.yankTimer = 0.26;
      bobberGroup.visible = false;
      fishingLine.visible = false;
      bobberRipple.visible = false;
      updateFishStatusUI('');
      SFX.playFish('splash');
      showToast('提前收杆了，再试一次吧');
    }

    function stepFishingAndFish(dt, sec) {
      const sinY = Math.sin(state.yaw);
      const cosY = Math.cos(state.yaw);
      const fwdX = -sinY, fwdZ = -cosY;
      const rightX = cosY, rightZ = -sinY;
      const eyeOffset = state.sitting ? 1.22 : (state.crouching ? 1.12 : 1.56);

      if (fishState.yankTimer > 0) fishState.yankTimer = Math.max(0, fishState.yankTimer - dt);
      if (fishState.plungeTimer > 0) fishState.plungeTimer = Math.max(0, fishState.plungeTimer - dt);

      // Compute dynamic rod swing offset for casting / biting / yank reel-in
      let castSwing = 0;
      let castForwardPush = 0;
      let castRoll = 0;
      if (fishState.phase === 'casting') {
        fishState.castTimer += dt;
        const p = Math.min(1, fishState.castTimer / Math.max(0.25, fishState.castDur));
        if (p < 0.26) {
          // Stage 1: Wind-up backswing
          const t = p / 0.26;
          const s = Math.sin(t * Math.PI * 0.5);
          castSwing = -0.68 * s;
          castForwardPush = -0.11 * s;
          castRoll = -0.14 * s;
        } else if (p < 0.46) {
          // Stage 2: Crisp forward whip snap
          const t = (p - 0.26) / 0.20;
          const s = t * t * (3 - 2 * t);
          castSwing = -0.68 + (0.62 + 0.68) * s;
          castForwardPush = -0.11 + 0.25 * s;
          castRoll = -0.14 + 0.22 * s;
        } else {
          // Stage 3: Elastic tip rebound settling into cast posture
          const t = (p - 0.46) / 0.54;
          const damp = Math.exp(-4.6 * t);
          castSwing = 0.62 * (1 - t * 0.72) + Math.sin(t * Math.PI * 2.5) * 0.11 * damp;
          castForwardPush = 0.14 * (1 - t * 0.85);
          castRoll = 0.08 * (1 - t);
        }
      } else if (fishState.yankTimer > 0) {
        const yt = fishState.yankTimer / 0.34;
        castSwing = -0.46 * Math.sin(yt * Math.PI);
        castForwardPush = -0.06 * Math.sin(yt * Math.PI);
      }

      if (rodGroup.visible) {
        const walkBobX = state.isMoving ? Math.cos(state.walkPhase) * 0.018 : Math.sin(sec * 1.4) * 0.005;
        const walkBobY = state.isMoving ? Math.abs(Math.sin(state.walkPhase)) * 0.022 : Math.sin(sec * 2.2) * 0.007;
        const biteShake = fishState.phase === 'biting' ? Math.sin(sec * 26) * 0.12 : 0;
        if (state.viewMode === 'first') {
          // First-person camera-space viewmodel anchored to lower-right foreground
          const fpPitch = Math.max(-0.55, Math.min(0.68, state.pitch * 0.74));
          const cosP = Math.cos(fpPitch);
          const sinP = Math.sin(fpPitch);
          const cFwdX = -sinY * cosP, cFwdY = sinP, cFwdZ = -cosY * cosP;
          const cUpX = sinY * sinP, cUpY = cosP, cUpZ = cosY * sinP;
          const skyHideDrop = Math.max(0, state.pitch - 0.72) * 0.24;
          const fDist = 0.44 + castForwardPush;
          const rDist = 0.30 + walkBobX;
          const uDist = -0.34 + walkBobY - skyHideDrop;
          const ey = state.pos.y + eyeOffset;
          rodGroup.position.set(
            state.pos.x + cFwdX * fDist + rightX * rDist + cUpX * uDist,
            ey + cFwdY * fDist + cUpY * uDist,
            state.pos.z + cFwdZ * fDist + rightZ * rDist + cUpZ * uDist
          );
          const baseTilt = fishState.phase === 'biting'
            ? 0.84 + biteShake
            : ((fishState.phase === 'cast' || fishState.phase === 'approaching') ? 0.96 : 0.76);
          rodGroup.rotation.order = 'YXZ';
          rodGroup.rotation.set(fpPitch - baseTilt - castSwing, state.yaw + 0.16, 0.14 + castRoll);
        } else {
          rodGroup.position.set(
            state.pos.x + fwdX * (0.26 + castForwardPush * 0.7) + rightX * 0.38,
            state.pos.y + (state.crouching ? 0.65 : 0.92) + walkBobY,
            state.pos.z + fwdZ * (0.26 + castForwardPush * 0.7) + rightZ * 0.38
          );
          const baseTilt = fishState.phase === 'biting'
            ? 0.62 + biteShake
            : ((fishState.phase === 'cast' || fishState.phase === 'approaching') ? 0.72 : 0.44);
          rodGroup.rotation.order = 'YXZ';
          rodGroup.rotation.set(-baseTilt - castSwing, state.yaw, castRoll);
        }
        rodGroup.updateMatrixWorld(true);
      }

      if (fishState.phase === 'casting') {
        const p = Math.min(1, fishState.castTimer / Math.max(0.25, fishState.castDur));
        const tipWorld = new THREE.Vector3();
        rodTipMarker.getWorldPosition(tipWorld);
        const lPos = fishingLineGeo.attributes.position;
        if (p < 0.28) {
          // Bobber dangles from rod tip during backswing wind-up
          bobberGroup.position.set(tipWorld.x, tipWorld.y - 0.17, tipWorld.z);
          bobberGroup.rotation.set(0, 0, Math.sin(sec * 12) * 0.15);
          for (let i = 0; i < 14; i++) {
            const t = i / 13;
            lPos.setXYZ(i, tipWorld.x, tipWorld.y - 0.17 * t, tipWorld.z);
          }
          lPos.needsUpdate = true;
        } else {
          if (!fishState.castReleased) {
            fishState.castReleased = true;
            fishState.castStartPos.copy(tipWorld);
          }
          const flightT = Math.min(1, (p - 0.28) / 0.72);
          const horizT = 1 - Math.pow(1 - flightT, 1.32);
          const sp = fishState.castStartPos;
          const tp = fishState.castTargetPos;
          const horizDist = Math.hypot(tp.x - sp.x, tp.z - sp.z);
          const arcH = Math.min(3.1, 1.1 + horizDist * 0.16);
          const bx = sp.x + (tp.x - sp.x) * horizT;
          const bz = sp.z + (tp.z - sp.z) * horizT;
          const by = sp.y + (tp.y - sp.y) * flightT + Math.sin(flightT * Math.PI) * arcH;
          bobberGroup.position.set(bx, by, bz);
          bobberGroup.rotation.set(flightT * 5.2, 0, flightT * 3.1);
          const lineSag = 0.22 * Math.sin(flightT * Math.PI);
          for (let i = 0; i < 14; i++) {
            const t = i / 13;
            const lx = tipWorld.x + (bx - tipWorld.x) * t;
            const ly = tipWorld.y + (by + 0.05 - tipWorld.y) * t + Math.sin(t * Math.PI) * lineSag;
            const lz = tipWorld.z + (bz - tipWorld.z) * t;
            lPos.setXYZ(i, lx, ly, lz);
          }
          lPos.needsUpdate = true;

          if (flightT >= 1) {
            // Splashdown!
            fishState.bobberPos.copy(tp);
            fishState.phase = 'cast';
            fishState.plungeTimer = 0.58;
            bobberGroup.rotation.set(0, 0, 0);
            bobberRipple.position.set(tp.x, fishState.waterY + 0.04, tp.z);
            bobberRipple.visible = true;
            SFX.playFish('splash');
            spawnWaterSplash(tp.x, fishState.waterY + 0.06, tp.z, 14, false);
            updateFishStatusUI(fishState.deepBonus ? '深水区已抛杆 · 水中鱼儿正在聚拢...' : '已抛杆 · 水中鱼儿概率游近中...');
          }
        }
      } else if (fishState.phase === 'cast' || fishState.phase === 'approaching' || fishState.phase === 'biting') {
        const bp = fishState.bobberPos;
        const distFromPlayer = Math.hypot(bp.x - state.pos.x, bp.z - state.pos.z);
        if (distFromPlayer > 22) {
          stowFishingAll(false);
        } else {
          const plungeDip = fishState.plungeTimer > 0 ? -Math.sin((fishState.plungeTimer / 0.58) * Math.PI * 2.2) * (fishState.plungeTimer / 0.58) * 0.22 : 0;
          let bobY = fishState.waterY + Math.sin(sec * 3.1) * 0.045 + plungeDip;
          if (fishState.phase === 'cast') {
            fishState.waitTimer -= dt;
            if (fishState.waitTimer <= 0) {
              // Probabilistic trigger: 78% chance a fish takes notice right now, otherwise brief extra wait
              if (Math.random() < 0.78 || fishState.teaseCount > 0) {
                startHookApproach(bp);
              } else {
                fishState.waitTimer = 1.4 + Math.random() * 1.8;
                updateFishStatusUI('海面平静 · 鱼儿正在四处巡游...');
              }
            }
          } else if (fishState.phase === 'approaching') {
            fishState.approachTimer -= dt;
            fishState.bubbleTick -= dt;
            const dur = Math.max(0.5, fishState.approachDur || 2.1);
            const prog = Math.min(1, 1 - Math.max(0, fishState.approachTimer / dur));
            const ease = 1 - Math.pow(1 - prog, 2);
            const targetStop = fishState.willCommit ? 0.92 : 0.72;
            const bx = fishState.approachStart.x + (bp.x - fishState.approachStart.x) * (ease * targetStop);
            const bz = fishState.approachStart.z + (bp.z - fishState.approachStart.z) * (ease * targetStop);
            if (fishState.hookFish) {
              const hf = fishState.hookFish;
              const targetY = fishState.waterY - 0.16;
              const by = hf.startY + (targetY - hf.startY) * ease;
              hf.model.mesh.position.set(bx, by, bz);
              const headingYaw = Math.atan2(bp.x - bx, bp.z - bz);
              hf.model.mesh.rotation.set(0.10 * (1 - prog), headingYaw, 0);
              hf.model.animate(sec + 2.1, 'swim');
            }
            if (fishState.bubbleTick <= 0) {
              fishState.bubbleTick = 0.22;
              spawnWaterSplash(bx, fishState.waterY + 0.03, bz, 2, false);
              SFX.playFish('bubble');
            }
            if (fishState.approachTimer <= 0) {
              if (!fishState.willCommit) {
                // Curious fish inspected the hook & swam away probabilistically
                spawnWaterSplash(bx, fishState.waterY + 0.04, bz, 4, false);
                releaseHookFishToSwimAway();
                fishState.pendingEntry = null;
                fishState.phase = 'cast';
                fishState.waitTimer = 1.6 + Math.random() * 2.2;
                updateFishStatusUI('有鱼游近试探了一下 · 等待下一条靠近...');
              } else {
                fishState.phase = 'biting';
                fishState.biteTimer = 2.35;
                SFX.playFish('bite');
                spawnWaterSplash(bp.x, fishState.waterY + 0.05, bp.z, 12, true);
                updateFishStatusUI('咬钩了！立即点「收杆!」', true);
              }
            }
          } else if (fishState.phase === 'biting') {
            fishState.biteTimer -= dt;
            bobY = fishState.waterY - 0.24 + Math.sin(sec * 28) * 0.05;
            if (fishState.hookFish) {
              const hf = fishState.hookFish;
              const orbAng = sec * 5.2;
              const ox = bp.x + Math.cos(orbAng) * 0.32;
              const oz = bp.z + Math.sin(orbAng) * 0.32;
              hf.model.mesh.position.set(ox, fishState.waterY - 0.12 + Math.sin(sec * 18) * 0.04, oz);
              hf.model.mesh.rotation.set(-0.18, Math.atan2(-Math.sin(orbAng), Math.cos(orbAng)), 0);
              hf.model.animate(sec + 5.0, 'flop');
            }
            if (fishState.biteTimer <= 0) {
              releaseHookFishToSwimAway();
              fishState.pendingEntry = null;
              fishState.phase = 'cast';
              fishState.waitTimer = 2.6 + Math.random() * 3.0;
              updateFishStatusUI('鱼儿挣脱游走了 · 继续等待鱼儿靠近...');
              showToast('错过时机，鱼游走了，继续等待下一条');
            }
          }
          bobberGroup.position.set(bp.x, bobY, bp.z);
          bobberRipple.position.set(bp.x, fishState.waterY + 0.035, bp.z);
          const ripPhase = (sec * (fishState.phase === 'biting' ? 2.8 : 0.9)) % 1;
          bobberRipple.scale.setScalar(1 + ripPhase * (fishState.phase === 'biting' ? 5.2 : 2.6));
          bobberRippleMat.opacity = (1 - ripPhase) * (fishState.phase === 'biting' ? 0.9 : 0.45);

          const tipWorld = new THREE.Vector3();
          rodTipMarker.getWorldPosition(tipWorld);
          const lPos = fishingLineGeo.attributes.position;
          const sag = fishState.phase === 'biting' ? 0.08 : 0.35;
          for (let i = 0; i < 14; i++) {
            const t = i / 13;
            const lx = tipWorld.x + (bp.x - tipWorld.x) * t;
            const ly = tipWorld.y + (bobY + 0.06 - tipWorld.y) * t - Math.sin(t * Math.PI) * sag;
            const lz = tipWorld.z + (bp.z - tipWorld.z) * t;
            lPos.setXYZ(i, lx, ly, lz);
          }
          lPos.needsUpdate = true;
        }
      }

      // Escaping fish (spooked / missed fish swimming back into deep water nose-forward)
      for (let i = escapingFish.length - 1; i >= 0; i--) {
        const ef = escapingFish[i];
        ef.age += dt;
        const p = ef.model.mesh.position;
        p.x += ef.dir.x * 3.2 * dt;
        p.z += ef.dir.z * 3.2 * dt;
        p.y -= 0.55 * dt;
        ef.model.mesh.rotation.set(0.18, Math.atan2(ef.dir.x, ef.dir.z), 0);
        ef.model.animate(sec + i, 'swim');
        const fade = Math.max(0.05, 1 - Math.max(0, (ef.age - ef.dur * 0.65) / (ef.dur * 0.35)));
        ef.model.mesh.scale.setScalar(fade);
        if (ef.age >= ef.dur) {
          scene.remove(ef.model.mesh);
          escapingFish.splice(i, 1);
        }
      }

      for (let i = flyingFish.length - 1; i >= 0; i--) {
        const ff = flyingFish[i];
        ff.age += dt;
        const t = Math.min(1, ff.age / ff.dur);
        const tx = state.pos.x + fwdX * 0.65;
        const ty = state.pos.y + 1.15;
        const tz = state.pos.z + fwdZ * 0.65;
        ff.model.mesh.position.set(
          ff.start.x + (tx - ff.start.x) * t,
          ff.start.y + (ty - ff.start.y) * t + Math.sin(t * Math.PI) * 2.8,
          ff.start.z + (tz - ff.start.z) * t
        );
        ff.model.mesh.rotation.y = state.yaw + t * Math.PI * 2;
        ff.model.animate(sec, 'flop');
        if (t >= 1) {
          scene.remove(ff.model.mesh);
          flyingFish.splice(i, 1);
          state.fishBasket.unshift(ff.entry);
          saveFishBasket();
          holdFishEntry(ff.entry, true);
        }
      }

      // Animate naturally spawning meandering water fish (authoritative keeper syncs positions to all peers)
      const keeperAuthority = (typeof isRoomKeeper !== 'function') || isRoomKeeper() || (state.peers && state.peers.size === 0) || (Date.now() - lastWaterFishSyncAt > 8000);
      for (let i = naturalWaterFish.length - 1; i >= 0; i--) {
        const nf = naturalWaterFish[i];
        const isForest = nf.mapType === 'forest';
        if ((isForest && state.currentMap !== 'forest') || (!isForest && state.currentMap !== 'seaside')) continue;
        nf.age += dt;
        if (keeperAuthority) {
          nf.wanderTimer -= dt;
          if (nf.wanderTimer <= 0 || Math.hypot(nf.targetX - nf.x, nf.targetZ - nf.z) < 0.7) {
            nf.wanderTimer = 2.5 + Math.random() * 4.5;
            if (isForest) {
              const ang = Math.random() * Math.PI * 2;
              const rad = 0.5 + Math.random() * 2.5;
              nf.targetX = 11.5 + Math.cos(ang) * rad;
              nf.targetZ = -22 + Math.sin(ang) * rad;
            } else {
              nf.targetX = Math.max(-24, Math.min(24, nf.x + (Math.random() - 0.5) * 14));
              nf.targetZ = Math.min(getShoreLineZ(nf.targetX) - 1.8, Math.max(-56, nf.z + (Math.random() - 0.5) * 14));
            }
          }
          const desired = Math.atan2(nf.targetX - nf.x, nf.targetZ - nf.z);
          let diff = desired - nf.heading;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          nf.heading += diff * Math.min(1, dt * 2.2);
          nf.x += Math.sin(nf.heading) * nf.speed * dt;
          nf.z += Math.cos(nf.heading) * nf.speed * dt;
        } else {
          // Guest: smooth dead-reckoning + gentle correction toward room keeper's authoritative coordinates
          nf.x += Math.sin(nf.heading) * nf.speed * dt;
          nf.z += Math.cos(nf.heading) * nf.speed * dt;
          if (nf.syncActive) {
            nf.x += (nf.syncX - nf.x) * Math.min(1, dt * 3.5);
            nf.y += (nf.syncY - nf.y) * Math.min(1, dt * 3.5);
            nf.z += (nf.syncZ - nf.z) * Math.min(1, dt * 3.5);
            let hDiff = nf.syncH - nf.heading;
            while (hDiff > Math.PI) hDiff -= Math.PI * 2;
            while (hDiff < -Math.PI) hDiff += Math.PI * 2;
            nf.heading += hDiff * Math.min(1, dt * 4.5);
          }
        }
        const bobY = nf.y + Math.sin(sec * 1.4 + i) * 0.04;
        nf.model.mesh.position.set(nf.x, bobY, nf.z);
        nf.model.mesh.rotation.set(0, nf.heading, 0);
        const grow = nf.age < 0.9 ? (0.1 + 0.9 * (nf.age / 0.9)) : (nf.age > nf.maxAge - 1.0 ? Math.max(0.05, nf.maxAge - nf.age) : 1.0);
        nf.model.mesh.scale.setScalar(grow);
        nf.model.animate(sec + i * 0.51, 'swim');
        if (keeperAuthority && nf.age >= nf.maxAge) {
          (isForest ? forestGroup : ambientSeaFishGroup).remove(nf.model.mesh);
          naturalWaterFish.splice(i, 1);
          spawnNaturalWaterFish(nf.mapType);
        }
      }
      if (keeperAuthority && state.peers && state.peers.size > 0 && typeof broadcastMessage === 'function') {
        waterFishSyncTick -= dt;
        if (waterFishSyncTick <= 0) {
          waterFishSyncTick = 2.0;
          broadcastMessage({ type: 'water_fish_sync', senderId: clientId, list: getNaturalFishSnapshot(), ts: Date.now() });
        }
      }

      // Animate ambient sea giants (synchronized wall-clock orbit so all players see Giant Great White Shark together!)
      if (state.currentMap === 'seaside' && ambientSeaFishGroup.visible) {
        const epochSec = Date.now() * 0.001;
        for (let i = 0; i < ambientSeaFish.length; i++) {
          const { cfg, model } = ambientSeaFish[i];
          const a = epochSec * cfg.speed + cfg.phase;
          const x = cfg.cx + Math.cos(a) * cfg.rx;
          const z = cfg.cz + Math.sin(a) * cfg.rz;
          const dx = -Math.sin(a) * cfg.rx * cfg.speed;
          const dz = Math.cos(a) * cfg.rz * cfg.speed;
          let y = cfg.y + Math.sin(epochSec * 1.15 + cfg.phase * 2) * (cfg.bob || 0.06);
          let pitch = 0;
          if (cfg.leap) {
            const wave = Math.sin(epochSec * 0.9 + cfg.phase);
            if (wave > 0.55) {
              const lift = (wave - 0.55) / 0.45;
              y += Math.sin(lift * Math.PI) * 1.15;
              pitch = -Math.cos(lift * Math.PI) * 0.45;
            }
          } else if (cfg.finBreach) {
            // Giant Great White Shark glides just beneath surface so its tall dorsal fin cleanly slices the waves
            y = cfg.y + Math.sin(epochSec * 0.65) * 0.08;
          }
          model.mesh.position.set(x, y, z);
          model.mesh.rotation.set(pitch, Math.atan2(dx, dz), 0);
          model.animate(sec + i * 0.37, 'swim');
        }
      }

      if (heldFish) {
        const m = heldFish.model.mesh;
        const sp = getSpecies(heldFish.entry.speciesId);
        if (state.viewMode === 'first') {
          const fpS = sp.fpScale || 1;
          m.scale.setScalar(fpS);
          m.position.set(state.pos.x + fwdX * 0.95 + rightX * 0.28, state.pos.y + eyeOffset - 0.24 + Math.sin(sec * 3.4) * 0.025, state.pos.z + fwdZ * 0.95 + rightZ * 0.28);
        } else {
          m.scale.setScalar(1);
          const distOff = sp.glbLen > 2.5 ? 0.92 : 0.68;
          m.position.set(state.pos.x + fwdX * distOff + rightX * 0.42, state.pos.y + (state.crouching ? 0.72 : 0.98) + Math.sin(sec * 3.4) * 0.025, state.pos.z + fwdZ * distOff + rightZ * 0.42);
        }
        m.rotation.set(0, state.yaw + Math.PI * 0.5, 0);
        heldFish.model.animate(sec, 'hand');
      }

      const players = [{ x: state.pos.x, y: state.pos.y, z: state.pos.z, moving: state.isMoving, vx: state.isMoving ? fwdX * 4.2 : 0, vz: state.isMoving ? fwdZ * 4.2 : 0 }];
      for (const peer of state.peers.values()) {
        players.push({ x: peer.x, y: peer.y, z: peer.z, moving: Boolean(peer.moving), vx: 0, vz: 0 });
        // Sync & animate remote peer's held fish (full 3D visibility across multiplayer!)
        if (peer.avatar) {
          const info = peer.heldFishInfo;
          const desiredKey = info && info.speciesId ? `${info.speciesId}:${info.lengthCm || 0}` : '';
          if (peer.heldFishKey !== desiredKey) {
            if (peer.heldFishModel) {
              peer.avatar.root.remove(peer.heldFishModel.mesh);
              peer.heldFishModel = null;
            }
            peer.heldFishKey = desiredKey;
            if (desiredKey) {
              const psp = getSpecies(info.speciesId);
              const lenVal = Number(info.lengthCm) || ((psp.minCm + psp.maxCm) * 0.5);
              const pRatio = Math.max(0.85, Math.min(1.22, lenVal / ((psp.minCm + psp.maxCm) * 0.5)));
              const pModel = createFishModel(info.speciesId, pRatio);
              peer.avatar.root.add(pModel.mesh);
              peer.heldFishModel = pModel;
            }
          }
          if (peer.heldFishModel) {
            const psp = peer.heldFishModel.sp;
            const zOff = psp && psp.glbLen > 2.5 ? -0.92 : -0.68;
            peer.heldFishModel.mesh.position.set(0.42, (peer.crouching ? 0.72 : 0.98) + Math.sin(sec * 3.4) * 0.025, zOff);
            peer.heldFishModel.mesh.rotation.set(0, Math.PI * 0.5, 0);
            peer.heldFishModel.animate(sec + 0.5, 'hand');
          }
        }
      }

      for (let i = worldFish.length - 1; i >= 0; i--) {
        const wf = worldFish[i];
        wf.age += dt;
        const p = wf.model.mesh.position;
        const r = wf.model.radius;
        const hOff = wf.model.sideGroundOffset || wf.model.halfHeight || (r * 0.78 + 0.06);

        if (wf.inSea) {
          wf.swimAge += dt;
          const speed = (wf.speciesId === 'shark' || wf.speciesId === 'whale') ? 3.4 : 2.3;
          p.x += wf.swimDir.x * speed * dt;
          p.z += wf.swimDir.z * speed * dt;
          const targetY = -0.58 - Math.min(2.2, wf.swimAge * 0.22);
          p.y += (targetY - p.y) * Math.min(1, dt * 3);
          wf.model.mesh.rotation.set(0, Math.atan2(wf.swimDir.x, wf.swimDir.z), 0);
          wf.model.animate(sec + i, 'swim');
          if (wf.swimAge > 14 || p.z < -76) {
            scene.remove(wf.model.mesh);
            worldFish.splice(i, 1);
          }
          continue;
        }

        const onDock = isOnDock(p.x, p.z, p.y);
        if (!onDock && isPointInFishableWater(p.x, p.z) && p.y <= -0.18) {
          wf.inSea = true;
          wf.swimAge = 0;
          wf.swimDir.set((Math.random() - 0.5) * 0.7, 0, -1).normalize();
          SFX.playFish('release');
          spawnWaterSplash(p.x, -0.25, p.z, (wf.speciesId === 'shark' || wf.speciesId === 'whale') ? 22 : 10, true);
          if (wf.ownerId === clientId) showToast(`「${wf.entry.name}」回归大海游向深处了`);
          continue;
        }

        wf.vel.y += -19.0 * dt;
        p.addScaledVector(wf.vel, dt);

        const rTable = Math.hypot(p.x, p.z);
        if (rTable <= TABLE_RADIUS && p.y - hOff <= TABLE_TOP_Y && p.y >= TABLE_TOP_Y - 0.35 && wf.vel.y <= 0.15) {
          p.y = TABLE_TOP_Y + hOff;
          if (Math.abs(wf.vel.y) > 0.8) SFX.playFish('flop');
          wf.vel.y = Math.abs(wf.vel.y) > 0.9 ? -wf.vel.y * 0.32 : 0;
          wf.vel.x *= 0.84; wf.vel.z *= 0.84;
        }

        const gY = getGroundHeight(p.x, p.z, p.y);
        if (p.y - hOff <= gY) {
          p.y = gY + hOff;
          if (Math.abs(wf.vel.y) > 0.8) SFX.playFish('flop');
          wf.vel.y = Math.abs(wf.vel.y) > 0.9 ? -wf.vel.y * 0.32 : 0;
          wf.vel.x *= 0.84; wf.vel.z *= 0.84;
          wf.flopTimer -= dt;
          if (wf.flopTimer <= 0) {
            wf.flopTimer = 0.75 + Math.random() * 1.1;
            wf.vel.y = 1.65 + Math.random() * 0.9;
            wf.vel.x += (Math.random() - 0.5) * 1.2;
            wf.vel.z += (Math.random() - 0.5) * 1.2;
            wf.model.mesh.rotation.y += (Math.random() - 0.5) * 1.4;
          }
        }

        if (Math.abs(p.x) < HOUSE_HALF && Math.abs(p.z) < HOUSE_HALF) {
          const wl = HOUSE_HALF - r;
          if (p.x > wl) { p.x = wl; wf.vel.x = -Math.abs(wf.vel.x) * 0.5; }
          if (p.x < -wl) { p.x = -wl; wf.vel.x = Math.abs(wf.vel.x) * 0.5; }
          if (p.z > wl) { p.z = wl; wf.vel.z = -Math.abs(wf.vel.z) * 0.5; }
          if (p.z < -wl && Math.abs(p.x) > DOOR_HALF_W - r) { p.z = -wl; wf.vel.z = Math.abs(wf.vel.z) * 0.5; }
        }

        for (let k = 0; k < players.length; k++) {
          const pl = players[k];
          if (Math.abs(p.y - pl.y) > 1.7) continue;
          const dx = p.x - pl.x, dz = p.z - pl.z;
          const dist = Math.hypot(dx, dz);
          const minD = 0.48 + r;
          if (dist < minD && dist > 0.001) {
            const nx = dx / dist, nz = dz / dist;
            p.x = pl.x + nx * minD; p.z = pl.z + nz * minD;
            const kick = pl.moving ? 4.2 : 1.6;
            wf.vel.x = nx * kick + pl.vx * 0.35;
            wf.vel.z = nz * kick + pl.vz * 0.35;
            wf.vel.y = Math.max(wf.vel.y, pl.moving ? 2.1 : 0.8);
            SFX.playFish('flop');
          }
        }

        for (let j = i - 1; j >= 0; j--) {
          const ob = worldFish[j];
          if (ob.inSea) continue;
          const dx = p.x - ob.model.mesh.position.x, dz = p.z - ob.model.mesh.position.z;
          const dist = Math.hypot(dx, dz);
          const minD = r + ob.model.radius;
          if (dist < minD && dist > 0.001) {
            const nx = dx / dist, nz = dz / dist;
            const ov = (minD - dist) * 0.5;
            p.x += nx * ov; p.z += nz * ov;
            ob.model.mesh.position.x -= nx * ov; ob.model.mesh.position.z -= nz * ov;
          }
        }

        // Final ground clamp so no horizontal bump or flop anim dips below floor/dock/sand
        const finalGY = getGroundHeight(p.x, p.z, p.y);
        if (!isPointInFishableWater(p.x, p.z) || isOnDock(p.x, p.z, p.y)) {
          if (p.y < finalGY + hOff) p.y = finalGY + hOff;
        }

        wf.model.mesh.rotation.z = Math.PI * 0.5;
        wf.model.animate(sec + i * 1.3, 'flop');
      }

      for (let i = fishParticles.length - 1; i >= 0; i--) {
        const pt = fishParticles[i];
        pt.age += dt;
        const pr = pt.age / pt.life;
        if (pr >= 1) {
          scene.remove(pt.mesh);
          pt.mesh.material.dispose();
          fishParticles.splice(i, 1);
          continue;
        }
        pt.vel.y -= 9.8 * dt;
        pt.mesh.position.addScaledVector(pt.vel, dt);
        pt.mesh.material.opacity = (1 - pr) * 0.85;
        pt.mesh.scale.setScalar(1 - pr * 0.5);
      }

      if (state.viewMode !== 'pool') {
        const nearSwitch = Math.hypot(state.pos.x - WALL_SWITCH_POS.x, state.pos.z - WALL_SWITCH_POS.z) < 3.6;
        if (el.btnVillaLight) el.btnVillaLight.classList.toggle('hidden', !nearSwitch);

        const nearWorldFish = findNearestWorldFish() >= 0;
        if (el.btnFishPick) el.btnFishPick.classList.toggle('hidden', !nearWorldFish);

        const nearWater = isNearFishingSpot();
        const showFishBtn = nearWater || fishState.phase !== 'idle';
        if (el.btnFishAction) {
          el.btnFishAction.classList.toggle('hidden', !showFishBtn);
          const lbl = fishState.phase === 'idle' ? '钓鱼' : (fishState.phase === 'equipped' ? '抛杆' : (fishState.phase === 'casting' ? '抛竿中' : (fishState.phase === 'biting' ? '收杆!' : '收杆')));
          if (el.btnFishAction.textContent !== lbl) el.btnFishAction.textContent = lbl;
          el.btnFishAction.classList.toggle('fish-bite', fishState.phase === 'biting');
        }
        if (el.btnFishStow) {
          const showStow = fishState.phase !== 'idle' || Boolean(heldFish);
          el.btnFishStow.classList.toggle('hidden', !showStow);
          el.btnFishStow.textContent = heldFish ? '收进篓' : '收竿';
        }
        if (el.btnFishBasket) {
          const showBasketBtn = nearWater || fishState.phase !== 'idle' || Boolean(heldFish) || nearWorldFish;
          el.btnFishBasket.classList.toggle('hidden', !showBasketBtn);
        }
      }
    }


    // =========================================================================
    // --- Outdoor Charcoal BBQ Grill (All 28 Fish Species, Giant Scaling, Progressive Cook Visuals & Eat -> Luck Buff) ---
    // =========================================================================
    const BBQ_POS_SEASIDE = new THREE.Vector3(5.6, 0.14, -15.0);
    const BBQ_POS_FOREST = new THREE.Vector3(5.6, 0.14, -15.0);
    const bbqActivePos = new THREE.Vector3().copy(BBQ_POS_SEASIDE);
    const BBQ_GRATE_Y = 0.94;

    function buildBbqGrillMesh() {
      const grp = new THREE.Group();
      const enamelMat = new THREE.MeshStandardMaterial({ color: 0x1e2229, roughness: 0.38, metalness: 0.62 });
      const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x2f3640, roughness: 0.44, metalness: 0.72 });
      const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.18, metalness: 0.90 });
      const cedarMat = new THREE.MeshStandardMaterial({ color: 0x936239, roughness: 0.74 });
      const tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.88 });
      const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a44a, roughness: 0.28, metalness: 0.82 });
      const emberMat = new THREE.MeshStandardMaterial({ color: 0x3b1204, emissive: 0xff4500, emissiveIntensity: 1.4, roughness: 0.85 });
      const flameMat = new THREE.MeshBasicMaterial({ color: 0xff8c1a, transparent: true, opacity: 0.78, depthWrite: false, blending: THREE.AdditiveBlending });

      // Ground contact shadow on the deck
      const shMat = new THREE.MeshBasicMaterial({ map: softRoundShadowTex, transparent: true, opacity: 0.56, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(2.95, 2.05), shMat);
      sh.rotation.x = -Math.PI / 2; sh.position.y = 0.012; sh.renderOrder = 1;
      grp.add(sh);

      // Curved barrel lower firebox chamber (half-cylinder trough + side caps + rolled steel lip)
      const drumGeo = new THREE.CylinderGeometry(0.42, 0.42, 1.42, 20, 1, false, 0, Math.PI);
      drumGeo.rotateZ(Math.PI / 2);
      drumGeo.rotateX(Math.PI);
      const lowerDrum = new THREE.Mesh(drumGeo, enamelMat);
      lowerDrum.position.set(0, 0.92, 0);
      lowerDrum.castShadow = true; lowerDrum.receiveShadow = true;
      grp.add(lowerDrum);

      // Solid end caps + rolled stainless lip
      [-0.71, 0.71].forEach((ex) => {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.425, 0.425, 0.035, 20, 1, false, 0, Math.PI), enamelMat);
        cap.rotation.z = Math.PI / 2; cap.rotation.x = Math.PI;
        cap.position.set(ex, 0.92, 0); cap.castShadow = true;
        grp.add(cap);
      });
      const frontLip = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.036, 0.045), chromeMat);
      frontLip.position.set(0, 0.92, -0.42);
      const backLip = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.036, 0.045), chromeMat);
      backLip.position.set(0, 0.92, 0.42);
      grp.add(frontLip, backLip);
      [-0.72, 0.72].forEach((sx) => {
        const sideLip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.036, 0.88), chromeMat);
        sideLip.position.set(sx, 0.92, 0);
        grp.add(sideLip);
      });

      // Hinged curved barrel lid tilted open at back
      const lidPivot = new THREE.Group();
      lidPivot.position.set(0, 0.93, 0.42);
      lidPivot.rotation.x = -1.24;
      const lidGeo = new THREE.CylinderGeometry(0.43, 0.43, 1.44, 20, 1, false, 0, Math.PI);
      lidGeo.rotateZ(Math.PI / 2);
      const lidShell = new THREE.Mesh(lidGeo, enamelMat);
      lidShell.position.set(0, 0, -0.42); lidShell.castShadow = true;
      lidPivot.add(lidShell);
      [-0.72, 0.72].forEach((ex) => {
        const lCap = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.032, 20, 1, false, 0, Math.PI), enamelMat);
        lCap.rotation.z = Math.PI / 2; lCap.position.set(ex, 0, -0.42);
        lidPivot.add(lCap);
      });
      // Lid thermometer dial & chrome bezel
      const dialBezel = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.025, 16), chromeMat);
      dialBezel.position.set(0, 0.34, -0.71); dialBezel.rotation.x = 0.78;
      const dialFace = new THREE.Mesh(new THREE.CircleGeometry(0.056, 16), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 }));
      dialFace.position.set(0, 0.352, -0.72); dialFace.rotation.x = 0.78 - Math.PI / 2;
      const dialNeedle = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.042, 0.006), new THREE.MeshBasicMaterial({ color: 0xdc2626 }));
      dialNeedle.position.set(0.008, 0.358, -0.722); dialNeedle.rotation.set(0.78 - Math.PI / 2, 0, -0.55);
      const dialPin = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.014, 8), darkSteelMat);
      dialPin.position.set(0, 0.356, -0.723); dialPin.rotation.x = 0.78;
      lidPivot.add(dialBezel, dialFace, dialNeedle, dialPin);
      // Curved stainless brackets + cedar lid handle
      [-0.26, 0.26].forEach((hx) => {
        const br = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.14, 8), chromeMat);
        br.position.set(hx, 0.12, -0.88); br.rotation.x = 1.2;
        lidPivot.add(br);
      });
      const lidHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.62, 12), cedarMat);
      lidHandle.rotation.z = Math.PI / 2; lidHandle.position.set(0, 0.15, -0.95);
      lidPivot.add(lidHandle);
      // Side chrome vent damper
      const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.02, 12), chromeMat);
      vent.rotation.z = Math.PI / 2; vent.position.set(-0.74, 0.14, -0.42);
      lidPivot.add(vent);
      grp.add(lidPivot);
      // Rear chrome hinge brackets
      [-0.45, 0.45].forEach((hx) => {
        const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.10, 0.08), chromeMat);
        hinge.position.set(hx, 0.93, 0.43);
        grp.add(hinge);
      });

      // A-frame angled tubular steel legs + cross braces
      [[-0.64, -0.32, -0.08, -0.06], [0.64, -0.32, 0.08, -0.06], [-0.64, 0.32, -0.08, 0.06], [0.64, 0.32, 0.08, 0.06]].forEach(([lx, lz, tx, tz]) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.026, 0.78, 10), darkSteelMat);
        leg.position.set(lx + tx * 0.5, 0.37, lz + tz * 0.5);
        leg.rotation.z = tx * 1.1; leg.rotation.x = -tz * 1.1;
        leg.castShadow = true;
        grp.add(leg);
      });
      // Lower slatted wooden storage shelf + charcoal bag prop
      for (let sz = -0.26; sz <= 0.27; sz += 0.13) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.028, 0.10), cedarMat);
        slat.position.set(0, 0.24, sz); slat.castShadow = true; slat.receiveShadow = true;
        grp.add(slat);
      }
      const bag = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.22), new THREE.MeshStandardMaterial({ color: 0x3b2f2f, roughness: 0.92 }));
      bag.position.set(-0.34, 0.37, 0); bag.rotation.y = 0.22; bag.castShadow = true;
      grp.add(bag);
      // Hanging steel grease drip bucket under right end of firebox
      const dripBucket = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.058, 0.14, 12), chromeMat);
      dripBucket.position.set(0.62, 0.56, 0); dripBucket.castShadow = true;
      const dripRim = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.008, 6, 14), chromeMat);
      dripRim.rotation.x = Math.PI / 2; dripRim.position.set(0.62, 0.63, 0);
      const dripSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.09, 8), darkSteelMat);
      dripSpout.position.set(0.62, 0.66, 0);
      grp.add(dripBucket, dripRim, dripSpout);

      // Steel axle + rubberized wheels with brass hubcaps
      const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.86, 8), chromeMat);
      axle.rotation.x = Math.PI / 2; axle.position.set(-0.70, 0.115, 0);
      grp.add(axle);
      [-0.42, 0.42].forEach((wz) => {
        const tire = new THREE.Mesh(new THREE.TorusGeometry(0.10, 0.03, 10, 20), tireMat);
        tire.position.set(-0.70, 0.115, wz);
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.028, 12), chromeMat);
        rim.rotation.x = Math.PI / 2; rim.position.set(-0.70, 0.115, wz);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.04, 10), brassMat);
        hub.rotation.x = Math.PI / 2; hub.position.set(-0.70, 0.115, wz);
        grp.add(tire, rim, hub);
      });

      // Left-side push handle bar
      const leftBar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.68, 8), chromeMat);
      leftBar.rotation.x = Math.PI / 2; leftBar.position.set(-0.92, 0.88, 0);
      [-0.28, 0.28].forEach((bz) => {
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 8), chromeMat);
        arm.rotation.z = Math.PI / 2; arm.position.set(-0.81, 0.88, bz);
        grp.add(arm);
      });
      grp.add(leftBar);

      // Right-side slatted cedar prep table + plate + ketchup/mustard bottles + hanging spatula/tongs
      for (let tz = -0.34; tz <= 0.35; tz += 0.17) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.034, 0.14), cedarMat);
        slat.position.set(1.04, 0.90, tz); slat.castShadow = true; slat.receiveShadow = true;
        grp.add(slat);
      }
      const trayFrame = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.026, 0.82), darkSteelMat);
      trayFrame.position.set(1.04, 0.875, 0);
      grp.add(trayFrame);
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.024, 18), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.28 }));
      plate.position.set(1.04, 0.93, 0.12); grp.add(plate);
      const ketchup = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.17, 12), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 }));
      ketchup.position.set(1.16, 1.00, -0.22);
      const mustard = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.15, 12), new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.4 }));
      mustard.position.set(1.03, 0.99, -0.25);
      const kCap = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.04, 10), new THREE.MeshStandardMaterial({ color: 0xfef2f2, roughness: 0.35 }));
      kCap.position.set(1.16, 1.10, -0.22);
      const mCap = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.036, 10), new THREE.MeshStandardMaterial({ color: 0xfef9c3, roughness: 0.35 }));
      mCap.position.set(1.03, 1.08, -0.25);
      const salt = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.09, 10), chromeMat);
      salt.position.set(0.92, 0.96, -0.18);
      grp.add(ketchup, mustard, kCap, mCap, salt);
      // Hanging stainless spatula & tongs on side rail
      const toolRail = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.56, 8), chromeMat);
      toolRail.rotation.x = Math.PI / 2; toolRail.position.set(1.36, 0.88, 0);
      grp.add(toolRail);
      const spatHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.34, 6), cedarMat);
      spatHandle.position.set(1.36, 0.70, -0.10);
      const spatBlade = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.11, 0.075), chromeMat);
      spatBlade.position.set(1.36, 0.49, -0.10);
      const tongA = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.32, 0.016), chromeMat);
      tongA.position.set(1.36, 0.70, 0.12); tongA.rotation.x = 0.08;
      const tongB = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.32, 0.016), chromeMat);
      tongB.position.set(1.36, 0.70, 0.14); tongB.rotation.x = -0.08;
      grp.add(spatHandle, spatBlade, tongA, tongB);

      // Layered glowing charcoal bed + coal lumps + subtle flame tongues
      const coalBed = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.09, 0.72), emberMat);
      coalBed.position.set(0, 0.78, 0);
      grp.add(coalBed);
      for (let i = 0; i < 22; i++) {
        const coal = new THREE.Mesh(new THREE.DodecahedronGeometry(0.055 + (i % 3) * 0.015, 0), emberMat);
        coal.position.set((Math.random() - 0.5) * 1.18, 0.835, (Math.random() - 0.5) * 0.58);
        coal.scale.set(1.15, 0.52, 0.92);
        grp.add(coal);
      }
      const flames = [];
      for (let i = 0; i < 5; i++) {
        const fl = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.18, 6), flameMat);
        fl.position.set(-0.42 + i * 0.21, 0.88, (i % 2 === 0 ? -0.08 : 0.09));
        grp.add(fl);
        flames.push({ mesh: fl, phase: i * 1.4 });
      }

      // Dense stainless grill grate rods
      for (let gx = -0.66; gx <= 0.67; gx += 0.085) {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.80, 6), chromeMat);
        bar.rotation.x = Math.PI / 2; bar.position.set(gx, BBQ_GRATE_Y, 0);
        grp.add(bar);
      }
      for (const gz of [-0.36, -0.12, 0.12, 0.36]) {
        const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 1.38, 6), chromeMat);
        cross.rotation.z = Math.PI / 2; cross.position.set(0, BBQ_GRATE_Y - 0.01, gz);
        grp.add(cross);
      }

      // Warm flickering firelight
      const fireLight = new THREE.PointLight(0xff7a2e, 1.7, 9.0, 1.55);
      fireLight.position.set(0, 1.28, 0);
      grp.add(fireLight);

      const fishSlot = new THREE.Object3D();
      fishSlot.position.set(0, BBQ_GRATE_Y + 0.0085, 0);
      grp.add(fishSlot);

      return { group: grp, emberMat, fireLight, flames, fishSlot };
    }

    const bbqSeaside = buildBbqGrillMesh();
    bbqSeaside.group.position.copy(BBQ_POS_SEASIDE);
    bbqSeaside.group.rotation.y = -0.28;
    seasideGroup.add(bbqSeaside.group);

    const bbqForest = buildBbqGrillMesh();
    bbqForest.group.position.copy(BBQ_POS_FOREST);
    bbqForest.group.rotation.y = -0.28;
    forestGroup.add(bbqForest.group);

    function getActiveBbq() {
      return state.currentMap === 'forest' ? bbqForest : bbqSeaside;
    }

    const bbqParticles = [];
    const bbqSmokeGeo = new THREE.SphereGeometry(0.08, 6, 6);
    const bbqSparkGeo = new THREE.SphereGeometry(0.022, 5, 5);
    function spawnBbqParticle(wx, wy, wz, isSpark = false) {
      const mat = new THREE.MeshBasicMaterial({
        color: isSpark ? 0xffae33 : 0xe5e7eb,
        transparent: true,
        opacity: isSpark ? 0.95 : 0.36,
        depthWrite: false
      });
      const m = new THREE.Mesh(isSpark ? bbqSparkGeo : bbqSmokeGeo, mat);
      m.position.set(wx + (Math.random() - 0.5) * 0.9, wy, wz + (Math.random() - 0.5) * 0.45);
      scene.add(m);
      bbqParticles.push({
        mesh: m, isSpark,
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.22, isSpark ? (1.1 + Math.random() * 1.0) : (0.62 + Math.random() * 0.42), (Math.random() - 0.5) * 0.22),
        age: 0, life: isSpark ? (0.42 + Math.random() * 0.3) : (1.0 + Math.random() * 0.7)
      });
    }

    const bbqState = {
      active: false,
      sessionId: '',
      ownerId: '',
      ownerName: '',
      entry: null,
      model: null,
      boundGlb: false,
      materials: [],
      progress: 0,
      startedAt: 0,
      notifiedDone: false,
      cookDur: 28,
      smokeTick: 0,
      sparkTick: 0,
      syncTick: 0,
      side: 0,
      flips: 0,
      flipAnim: 1,
      flipDur: 0.48,
      flipFromZ: Math.PI * 0.5,
      flipToZ: Math.PI * 0.5,
      flipCooldown: 0,
      lastEatenSessionId: '',
      lastEatenTs: 0
    };

    function bindGrillFishMaterials(model) {
      const matList = [];
      const seenMats = new Map();
      const cloneOne = (orig) => {
        if (!orig) return orig;
        const mName = (orig.name || '').toLowerCase();
        const isEye = mName.includes('eye');
        if (seenMats.has(orig)) return seenMats.get(orig);
        const cloned = orig.clone();
        seenMats.set(orig, cloned);
        matList.push({
          mat: cloned,
          isEye,
          origColor: cloned.color ? cloned.color.clone() : new THREE.Color(0xffffff),
          origEmissive: cloned.emissive ? cloned.emissive.clone() : new THREE.Color(0x000000),
          origRoughness: typeof cloned.roughness === 'number' ? cloned.roughness : (isEye ? 0.15 : 0.4)
        });
        return cloned;
      };
      model.mesh.traverse((o) => {
        if (!(o.isMesh || o.isSkinnedMesh) || !o.material) return;
        o.material = Array.isArray(o.material) ? o.material.map(cloneOne) : cloneOne(o.material);
      });
      bbqState.materials = matList;
      bbqState.boundGlb = Boolean(model.isGlb);
      seatGrillFishOnGrate();
    }

    const _bbqBox = new THREE.Box3();
    const _bbqSlotWorld = new THREE.Vector3();
    function seatGrillFishOnGrate() {
      if (!bbqState.model || !bbqState.model.mesh) return;
      const bbq = getActiveBbq();
      if (!bbq || !bbq.fishSlot) return;
      const mesh = bbqState.model.mesh;
      if (mesh.parent !== bbq.fishSlot) bbq.fishSlot.add(mesh);
      mesh.updateMatrixWorld(true);
      bbq.fishSlot.getWorldPosition(_bbqSlotWorld);
      _bbqBox.setFromObject(mesh);
      if (isFinite(_bbqBox.min.y)) {
        const deltaY = _bbqSlotWorld.y - _bbqBox.min.y;
        mesh.position.y += deltaY;
        bbqState.restLocalY = mesh.position.y;
      }
    }

    const bbqGoldColor = new THREE.Color(0x8a4812);
    const bbqRoastColor = new THREE.Color(0x2d1205);
    const bbqWarmEmissive = new THREE.Color(0x220a02);
    const bbqEyeCookedColor = new THREE.Color(0x8c5b2e);
    const bbqEyeCharColor = new THREE.Color(0x4a2910);

    function getCookDurationForEntry(entry) {
      if (!entry) return 28;
      if (entry.rarity === '传说') return 48;
      if (entry.rarity === '史诗') return 40;
      if (entry.rarity === '稀有') return 32;
      return 24;
    }

    function getLuckRewardForEntry(entry) {
      if (!entry) return { bonus: 1, charges: 3 };
      if (entry.rarity === '传说') return { bonus: 4, charges: 6 };
      if (entry.rarity === '史诗') return { bonus: 3, charges: 5 };
      if (entry.rarity === '稀有') return { bonus: 2, charges: 4 };
      return { bonus: 1, charges: 3 };
    }

    function clearBbqMeshOnly() {
      if (bbqState.model) {
        bbqSeaside.fishSlot.remove(bbqState.model.mesh);
        bbqForest.fishSlot.remove(bbqState.model.mesh);
        bbqState.model = null;
      }
      bbqState.materials = [];
      bbqState.boundGlb = false;
    }

    function saveBbqStateLocal() {
      try {
        if (!bbqState.active || !bbqState.entry) {
          localStorage.removeItem('trpg3d_bbq_state');
          return;
        }
        localStorage.setItem('trpg3d_bbq_state', JSON.stringify({
          sessionId: bbqState.sessionId,
          ownerId: bbqState.ownerId,
          ownerName: bbqState.ownerName,
          entry: {
            id: bbqState.entry.id,
            speciesId: bbqState.entry.speciesId,
            name: bbqState.entry.name,
            rarity: bbqState.entry.rarity,
            lengthCm: bbqState.entry.lengthCm,
            weightKg: bbqState.entry.weightKg
          },
          startedAt: bbqState.startedAt,
          cookDur: bbqState.cookDur,
          side: bbqState.side,
          flips: bbqState.flips
        }));
      } catch (_) {}
    }

    function restoreBbqStateLocal() {
      try {
        const raw = localStorage.getItem('trpg3d_bbq_state');
        if (!raw) return;
        const saved = JSON.parse(raw);
        if (!saved || !saved.entry || !saved.entry.speciesId) return;
        if (state.currentMap === 'mono') return;
        const dur = Number(saved.cookDur) > 0 ? Number(saved.cookDur) : getCookDurationForEntry(saved.entry);
        const startedAt = Number(saved.startedAt) > 0 ? Number(saved.startedAt) : Date.now();
        const prog = Math.max(0, Math.min(1, (Date.now() - startedAt) / (dur * 1000)));
        placeFishOnGrill(saved.entry, true, {
          sessionId: saved.sessionId,
          ownerId: saved.ownerId,
          ownerName: saved.ownerName,
          startedAt,
          cookDur: dur,
          progress: prog,
          side: saved.side || 0,
          flips: saved.flips || 0,
          silent: true
        });
      } catch (_) {}
    }

    function getBbqSnapshot() {
      if (!bbqState.active || !bbqState.entry) {
        return { active: false, sessionId: bbqState.lastEatenSessionId || '', ts: Date.now() };
      }
      return {
        active: true,
        sessionId: bbqState.sessionId,
        ownerId: bbqState.ownerId,
        ownerName: bbqState.ownerName,
        entry: {
          id: bbqState.entry.id,
          speciesId: bbqState.entry.speciesId,
          name: bbqState.entry.name,
          rarity: bbqState.entry.rarity,
          lengthCm: bbqState.entry.lengthCm,
          weightKg: bbqState.entry.weightKg
        },
        progress: Number((bbqState.startedAt > 0 && bbqState.cookDur > 0 ? Math.max(0, Math.min(1, (Date.now() - bbqState.startedAt) / (bbqState.cookDur * 1000))) : bbqState.progress).toFixed(4)),
        startedAt: bbqState.startedAt,
        cookDur: bbqState.cookDur,
        side: bbqState.side,
        flips: bbqState.flips,
        ts: Date.now()
      };
    }

    function placeFishOnGrill(entry, isRemote = false, remoteMeta = null) {
      if (!entry) return false;
      if (state.currentMap === 'mono') {
        if (!isRemote) showToast('此地图无烧烤架');
        return false;
      }
      if (!isRemote) {
        if (bbqState.active && bbqState.progress < 1.0) {
          showToast(`${bbqState.entry.name} ${Math.round(bbqState.progress * 100)}%`);
          return false;
        }
        if (bbqState.active && bbqState.progress >= 1.0) eatGrilledFish(false);
        if (heldFish && heldFish.entry && heldFish.entry.id === entry.id) clearHeldFish();
      }
      clearBbqMeshOnly();

      const sp = getSpecies(entry.speciesId);
      if (!sp) return false;
      const sizeRatio = Math.max(0.85, Math.min(1.22, (Number(entry.lengthCm) || ((sp.minCm + sp.maxCm) * 0.5)) / ((sp.minCm + sp.maxCm) * 0.5)));
      const model = createFishModel(entry.speciesId, sizeRatio);

      const initSide = remoteMeta && Number(remoteMeta.side) === 1 ? 1 : 0;
      const initZ = Math.PI * 0.5 + (initSide === 1 ? Math.PI : 0);
      model.mesh.position.set(0, 0, 0);
      model.mesh.rotation.set(0, Math.PI * 0.5, initZ);
      getActiveBbq().fishSlot.add(model.mesh);

      bbqState.active = true;
      bbqState.sessionId = (remoteMeta && remoteMeta.sessionId) ? String(remoteMeta.sessionId) : `${clientId}_${Date.now()}_${Math.floor(Math.random() * 999)}`;
      bbqState.ownerId = (remoteMeta && remoteMeta.ownerId) ? String(remoteMeta.ownerId) : clientId;
      bbqState.ownerName = (remoteMeta && remoteMeta.ownerName) ? String(remoteMeta.ownerName) : (state.playerName || '旅人');
      bbqState.entry = entry;
      bbqState.model = model;
      bindGrillFishMaterials(model);
      bbqState.cookDur = (remoteMeta && Number(remoteMeta.cookDur) > 0) ? Number(remoteMeta.cookDur) : getCookDurationForEntry(entry);
      if (remoteMeta && Number(remoteMeta.startedAt) > 0) {
        bbqState.startedAt = Number(remoteMeta.startedAt);
        bbqState.progress = Math.max(0, Math.min(1, (Date.now() - bbqState.startedAt) / (bbqState.cookDur * 1000)));
      } else {
        const initProg = (remoteMeta && typeof remoteMeta.progress === 'number') ? Math.max(0, Math.min(1, remoteMeta.progress)) : 0;
        bbqState.progress = initProg;
        bbqState.startedAt = Date.now() - initProg * bbqState.cookDur * 1000;
      }
      bbqState.notifiedDone = bbqState.progress >= 1.0;
      bbqState.side = initSide;
      bbqState.flips = remoteMeta && Number(remoteMeta.flips) >= 0 ? Number(remoteMeta.flips) : 0;
      bbqState.flipAnim = 1;
      bbqState.flipFromZ = initZ;
      bbqState.flipToZ = initZ;
      bbqState.flipCooldown = 0;
      bbqState.syncTick = 3.5;

      const bp = getActiveBbq().group.position;
      for (let i = 0; i < 6; i++) spawnBbqParticle(bp.x, bp.y + 1.0, bp.z, i % 2 === 0);
      if (!isRemote) {
        SFX.playFish('splash');
        showToast(`上架：${entry.name}`);
        if (typeof broadcastMessage === 'function') {
          broadcastMessage({
            type: 'bbq_place',
            senderId: clientId,
            senderName: state.playerName || '旅人',
            sessionId: bbqState.sessionId,
            ownerId: bbqState.ownerId,
            ownerName: bbqState.ownerName,
            entry: {
              id: entry.id,
              speciesId: entry.speciesId,
              name: entry.name,
              rarity: entry.rarity,
              lengthCm: entry.lengthCm,
              weightKg: entry.weightKg
            },
            cookDur: bbqState.cookDur,
            startedAt: bbqState.startedAt,
            progress: Number(bbqState.progress.toFixed(4)),
            side: bbqState.side,
            flips: bbqState.flips,
            ts: Date.now()
          });
        }
      } else if (!(remoteMeta && remoteMeta.silent)) {
        showToast(`${(remoteMeta && remoteMeta.senderName) || bbqState.ownerName} 上架：${entry.name}`);
      }
      saveBbqStateLocal();
      return true;
    }

    function eatGrilledFish(isRemote = false, remoteMeta = null) {
      if (!isRemote) {
        if (!bbqState.active || bbqState.progress < 1.0 || !bbqState.entry) {
          showToast('未熟');
          return false;
        }
      } else {
        if (!bbqState.active) return false;
        if (remoteMeta && remoteMeta.sessionId && bbqState.sessionId && remoteMeta.sessionId !== bbqState.sessionId) {
          return false;
        }
      }

      const entry = bbqState.entry;
      const eatenSessionId = bbqState.sessionId;
      const eatenOwnerId = bbqState.ownerId;
      const eatenTs = (remoteMeta && Number(remoteMeta.ts)) || Date.now();

      // Remove from local basket if present (so the same fish cannot be infinitely re-grilled by its owner)
      if (entry && (!isRemote || eatenOwnerId === clientId)) {
        const bIdx = state.fishBasket.findIndex((f) => f.id === entry.id);
        if (bIdx >= 0) {
          state.fishBasket.splice(bIdx, 1);
          saveFishBasket();
          renderFishBasketUI();
        }
      }

      clearBbqMeshOnly();
      bbqState.lastEatenSessionId = eatenSessionId;
      bbqState.lastEatenTs = eatenTs;
      bbqState.active = false;
      bbqState.sessionId = '';
      bbqState.ownerId = '';
      bbqState.ownerName = '';
      bbqState.entry = null;
      bbqState.progress = 0;
      bbqState.startedAt = 0;
      bbqState.notifiedDone = false;
      saveBbqStateLocal();

      if (isRemote) {
        const bp = getActiveBbq().group.position;
        for (let i = 0; i < 6; i++) spawnBbqParticle(bp.x, bp.y + 1.05, bp.z, i % 2 === 0);
        const eater = (remoteMeta && remoteMeta.senderName) || '旅人';
        const fName = (remoteMeta && remoteMeta.entryName) || (entry && entry.name) || '烤鱼';
        showToast(`${eater} 吃掉了 ${fName}`);
        updateFishStatusUI('');
        return true;
      }

      const reward = getLuckRewardForEntry(entry);
      const nextBonus = Math.min(6, Math.max(state.luckBuff.bonus || 0, reward.bonus) + (state.luckBuff.charges > 0 ? 1 : 0));
      const nextCharges = Math.min(10, (state.luckBuff.charges || 0) + reward.charges);
      state.luckBuff = { bonus: nextBonus, charges: nextCharges };
      try { localStorage.setItem('trpg3d_luck_buff', JSON.stringify(state.luckBuff)); } catch (_) {}
      applyLuckBuffUI();

      for (let i = 0; i < 10; i++) spawnBbqParticle(state.pos.x, state.pos.y + 1.25, state.pos.z, true);
      SFX.playFish('catch');
      showToast(`概率提升 +${nextBonus} (${nextCharges}次)`);
      updateFishStatusUI('');

      if (typeof broadcastMessage === 'function') {
        broadcastMessage({
          type: 'bbq_eat',
          senderId: clientId,
          senderName: state.playerName || '旅人',
          sessionId: eatenSessionId,
          entryName: entry ? entry.name : '烤鱼',
          ts: eatenTs
        });
      }
      return true;
    }

    function isNearBbqGrill() {
      if (state.viewMode === 'pool' || state.viewMode === 'screen' || state.currentMap === 'mono') return false;
      const bp = getActiveBbq().group.position;
      return Math.hypot(state.pos.x - bp.x, state.pos.z - bp.z) < 3.4;
    }

    function flipGrilledFish(isRemote = false, remoteMeta = null) {
      if (!bbqState.active || !bbqState.model) return false;
      if (!isRemote) {
        if (bbqState.progress >= 1.0) return false;
        if (bbqState.flipCooldown > 0) return false;
        bbqState.side = bbqState.side === 0 ? 1 : 0;
        bbqState.flips += 1;
        bbqState.flipCooldown = 0.5;
      } else {
        if (remoteMeta && remoteMeta.sessionId && bbqState.sessionId && remoteMeta.sessionId !== bbqState.sessionId) return false;
        if (remoteMeta && typeof remoteMeta.progress === 'number') {
          bbqState.progress = Math.max(bbqState.progress, Math.min(1, remoteMeta.progress));
        }
        bbqState.side = (remoteMeta && Number(remoteMeta.side) === 1) ? 1 : 0;
        if (remoteMeta && Number(remoteMeta.flips) >= 0) bbqState.flips = Number(remoteMeta.flips);
      }

      bbqState.flipFromZ = bbqState.model.mesh.rotation.z;
      bbqState.flipToZ = Math.PI * 0.5 + (bbqState.side === 1 ? Math.PI : 0);
      bbqState.flipAnim = 0;

      const bp = getActiveBbq().group.position;
      for (let i = 0; i < 6; i++) spawnBbqParticle(bp.x, bp.y + 0.98, bp.z, i % 2 === 0);
      SFX.playFish('splash');
      if (!isRemote) {
        showToast('翻面');
        if (typeof broadcastMessage === 'function') {
          broadcastMessage({
            type: 'bbq_flip',
            senderId: clientId,
            senderName: state.playerName || '旅人',
            sessionId: bbqState.sessionId,
            side: bbqState.side,
            flips: bbqState.flips,
            startedAt: bbqState.startedAt,
            progress: Number(bbqState.progress.toFixed(4)),
            ts: Date.now()
          });
        }
      } else {
        showToast(`${(remoteMeta && remoteMeta.senderName) || '旅人'} 翻面`);
      }
      saveBbqStateLocal();
      return true;
    }

    function applyBbqRemote(msg) {
      if (!msg || !msg.type) return;
      if (msg.type === 'bbq_place' && msg.entry) {
        if (msg.sessionId && msg.sessionId === bbqState.lastEatenSessionId) return;
        placeFishOnGrill(msg.entry, true, msg);
      } else if (msg.type === 'bbq_flip') {
        flipGrilledFish(true, msg);
      } else if (msg.type === 'bbq_eat') {
        eatGrilledFish(true, msg);
      } else if (msg.type === 'bbq_sync') {
        if (!msg.active || !msg.entry) {
          if (bbqState.active && msg.sessionId && msg.sessionId === bbqState.sessionId) {
            clearBbqMeshOnly();
            bbqState.active = false;
            bbqState.sessionId = '';
            bbqState.entry = null;
            bbqState.progress = 0;
          }
          return;
        }
        if (msg.sessionId && msg.sessionId === bbqState.lastEatenSessionId) return;
        if (!bbqState.active || (msg.sessionId && bbqState.sessionId !== msg.sessionId)) {
          placeFishOnGrill(msg.entry, true, { ...msg, silent: true });
        } else {
          if (Number(msg.startedAt) > 0) {
            bbqState.startedAt = Number(msg.startedAt);
            bbqState.cookDur = Number(msg.cookDur) > 0 ? Number(msg.cookDur) : bbqState.cookDur;
            bbqState.progress = Math.max(0, Math.min(1, (Date.now() - bbqState.startedAt) / (bbqState.cookDur * 1000)));
            saveBbqStateLocal();
          } else if (typeof msg.progress === 'number') {
            bbqState.progress = Math.max(bbqState.progress, Math.min(1, msg.progress));
          }
          if (typeof msg.side === 'number' && msg.side !== bbqState.side && bbqState.flipAnim >= 1) {
            bbqState.side = msg.side;
            bbqState.flipFromZ = bbqState.model ? bbqState.model.mesh.rotation.z : Math.PI * 0.5;
            bbqState.flipToZ = Math.PI * 0.5 + (bbqState.side === 1 ? Math.PI : 0);
            bbqState.flipAnim = 0;
          }
        }
      }
    }

    function handleBbqAction() {
      if (state.currentMap === 'mono') return;
      if (bbqState.active) {
        if (bbqState.progress >= 1.0) eatGrilledFish(false);
        else flipGrilledFish(false);
        return;
      }
      if (heldFish && heldFish.entry) { placeFishOnGrill(heldFish.entry, false); return; }
      if (state.fishBasket.length > 0) { placeFishOnGrill(state.fishBasket[0], false); return; }
      showToast('鱼篓为空');
    }

    function stepBbqGrill(dt, sec) {
      if (state.currentMap === 'mono') return;
      const bbq = getActiveBbq();
      const bp = bbq.group.position;
      const pulse = 0.85 + Math.sin(sec * 7.2) * 0.15 + Math.cos(sec * 11.4) * 0.08;
      bbq.emberMat.emissiveIntensity = (bbqState.active ? 1.85 : 1.15) * pulse;
      bbq.fireLight.intensity = (bbqState.active ? 2.4 : 1.35) * pulse;
      if (bbq.flames) {
        bbq.flames.forEach((f) => {
          const s = 0.78 + Math.sin(sec * 12 + f.phase) * 0.28;
          f.mesh.scale.set(0.9 + Math.cos(sec * 9 + f.phase) * 0.12, bbqState.active ? s * 1.25 : s * 0.85, 0.9);
        });
      }

      bbqState.smokeTick -= dt;
      bbqState.sparkTick -= dt;
      if (bbqState.smokeTick <= 0) {
        bbqState.smokeTick = bbqState.active ? 0.17 : 0.48;
        spawnBbqParticle(bp.x, bp.y + 1.02, bp.z, false);
      }
      if (bbqState.active && bbqState.sparkTick <= 0) {
        bbqState.sparkTick = 0.26;
        spawnBbqParticle(bp.x, bp.y + 0.94, bp.z, true);
      }

      if (bbqState.active && bbqState.model) {
        if (bbqState.model.mesh.parent !== bbq.fishSlot) bbq.fishSlot.add(bbqState.model.mesh);
        if (bbqState.model.isGlb && !bbqState.boundGlb) bindGrillFishMaterials(bbqState.model);
        if (bbqState.startedAt > 0 && bbqState.cookDur > 0) {
          bbqState.progress = Math.max(0, Math.min(1.0, (Date.now() - bbqState.startedAt) / (bbqState.cookDur * 1000)));
        } else if (bbqState.progress < 1.0) {
          bbqState.progress = Math.min(1.0, bbqState.progress + dt / bbqState.cookDur);
        }
        if (bbqState.progress >= 1.0 && !bbqState.notifiedDone) {
          bbqState.notifiedDone = true;
          SFX.playFish('catch');
          showToast(`已熟：${bbqState.entry.name}`);
        }
        bbqState.syncTick -= dt;
        if (bbqState.syncTick <= 0 && (bbqState.ownerId === clientId || isRoomKeeper()) && typeof broadcastMessage === 'function') {
          bbqState.syncTick = 4.0;
          broadcastMessage({ type: 'bbq_sync', senderId: clientId, ...getBbqSnapshot() });
        }
        if (bbqState.flipCooldown > 0) bbqState.flipCooldown = Math.max(0, bbqState.flipCooldown - dt);
        const p = bbqState.progress;
        let tossArcY = 0;
        if (bbqState.flipAnim < 1) {
          bbqState.flipAnim = Math.min(1, bbqState.flipAnim + dt / bbqState.flipDur);
          const t = bbqState.flipAnim;
          const ease = 1 - Math.pow(1 - t, 3);
          bbqState.model.mesh.rotation.z = bbqState.flipFromZ + (bbqState.flipToZ - bbqState.flipFromZ) * ease;
          tossArcY = Math.sin(t * Math.PI) * 0.34;
          if (bbqState.flipAnim >= 1) seatGrillFishOnGrate();
        }
        if (typeof bbqState.restLocalY !== 'number') seatGrillFishOnGrate();
        const restY = typeof bbqState.restLocalY === 'number' ? bbqState.restLocalY : 0;
        bbqState.model.mesh.position.y = restY + tossArcY + (p < 1.0 ? Math.abs(Math.sin(sec * 18)) * 0.003 : 0);
        bbqState.materials.forEach((rec) => {
          if (!rec.mat.color) return;
          if (rec.isEye) {
            if (p < 0.35) {
              rec.mat.color.copy(rec.origColor);
              if (typeof rec.mat.roughness === 'number') rec.mat.roughness = rec.origRoughness;
            } else if (p <= 0.72) {
              const et = (p - 0.35) / 0.37;
              rec.mat.color.copy(rec.origColor).lerp(bbqEyeCookedColor, et * 0.90);
              if (typeof rec.mat.roughness === 'number') rec.mat.roughness = rec.origRoughness + (0.78 - rec.origRoughness) * et;
            } else {
              const et = (p - 0.72) / 0.28;
              const eyeMid = rec.origColor.clone().lerp(bbqEyeCookedColor, 0.90);
              rec.mat.color.copy(eyeMid).lerp(bbqEyeCharColor, et * 0.65);
              if (typeof rec.mat.roughness === 'number') rec.mat.roughness = 0.78 + et * 0.10;
            }
            return;
          }
          if (p <= 0.45) {
            rec.mat.color.copy(rec.origColor).lerp(bbqGoldColor, (p / 0.45) * 0.80);
          } else {
            const mid = rec.origColor.clone().lerp(bbqGoldColor, 0.80);
            rec.mat.color.copy(mid).lerp(bbqRoastColor, ((p - 0.45) / 0.55) * 0.88);
          }
          if (rec.mat.emissive) {
            rec.mat.emissive.copy(rec.origEmissive).lerp(bbqWarmEmissive, p * 0.82);
            rec.mat.emissiveIntensity = p >= 1.0 ? (0.30 + Math.sin(sec * 4.5) * 0.08) : (0.20 * p);
          }
          if (typeof rec.mat.roughness === 'number') {
            rec.mat.roughness = Math.max(0.22, rec.origRoughness * (1 - p * 0.35));
          }
        });
      }

      for (let i = bbqParticles.length - 1; i >= 0; i--) {
        const pt = bbqParticles[i];
        pt.age += dt;
        if (pt.age >= pt.life) {
          scene.remove(pt.mesh); pt.mesh.material.dispose();
          bbqParticles.splice(i, 1); continue;
        }
        const pr = pt.age / pt.life;
        pt.mesh.position.addScaledVector(pt.vel, dt);
        if (!pt.isSpark) {
          pt.mesh.scale.setScalar(1 + pr * 1.4);
          pt.mesh.material.opacity = (1 - pr) * 0.36;
        } else {
          pt.mesh.material.opacity = (1 - pr) * 0.95;
        }
      }

      const nearBbq = isNearBbqGrill();
      if (el.btnBbqAction) {
        el.btnBbqAction.classList.toggle('hidden', !nearBbq);
        if (nearBbq) {
          el.btnBbqAction.classList.remove('bbq-btn-active', 'bbq-btn-ready');
          if (!bbqState.active) el.btnBbqAction.textContent = '烤';
          else if (bbqState.progress < 1.0) {
            el.btnBbqAction.textContent = '翻';
            el.btnBbqAction.classList.add('bbq-btn-active');
          } else {
            el.btnBbqAction.textContent = '吃';
            el.btnBbqAction.classList.add('bbq-btn-ready');
          }
        }
      }
      if (bbqState.active && fishState.phase === 'idle') {
        if (bbqState.progress >= 1.0) updateFishStatusUI(`${bbqState.entry.name} 已熟`, true);
        else updateFishStatusUI(`${bbqState.entry.name} ${Math.round(bbqState.progress * 100)}%`);
      }
    }

    function isOnDock(x, z, y) {
      if (state.currentMap !== 'seaside') return false;
      if (y < 0.05 && z < DOCK.rampZ2) return false;
      const onRamp = Math.abs(x - DOCK.x) <= DOCK.walkHalfW && z <= DOCK.rampZ1 && z >= DOCK.rampZ2;
      const onWalk = Math.abs(x - DOCK.x) <= DOCK.walkHalfW && z <= DOCK.rampZ2 && z >= DOCK.walkZ2;
      const onTip  = Math.abs(x - DOCK.x) <= DOCK.tipHalfW  && z <= DOCK.walkZ2 && z >= DOCK.tipZ2;
      return onRamp || onWalk || onTip;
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
        if (Math.abs(x - DOCK.x) <= DOCK.walkHalfW && z <= DOCK.rampZ1 && z >= DOCK.rampZ2) {
          const t = (DOCK.rampZ1 - z) / (DOCK.rampZ1 - DOCK.rampZ2);
          const rampY = -0.04 + t * (DOCK.topY + 0.04);
          if (currentY >= rampY - 0.45) return rampY;
        }
        if (currentY >= DOCK.topY - 0.42) {
          if (Math.abs(x - DOCK.x) <= DOCK.walkHalfW && z <= DOCK.rampZ2 && z >= DOCK.walkZ2) return DOCK.topY;
          if (Math.abs(x - DOCK.x) <= DOCK.tipHalfW  && z <= DOCK.walkZ2 && z >= DOCK.tipZ2)  return DOCK.topY;
        }
        if (Math.abs(x) <= 8.55 && z <= -HOUSE_HALF && z >= -18.3) {
          return 0.14;
        }
        const shoreZ = getShoreLineZ(x);
        if (z <= -18.3 && z >= shoreZ) {
          return -0.04;
        }
        if (z < shoreZ) {
          return Math.max(-5.1, -0.04 - (shoreZ - z) * 0.185);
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
      if (k === 'l') toggleVillaLights(true);
      if (k === 'g') { if (isNearFishingSpot() || fishState.phase !== 'idle') handleFishingAction(); }
      if (k === 'e') { if (!pickupNearestFish()) sitAtNearest(); }
      if (k === 'b') { handleBbqAction(); }
      if (k === 'f') { if (heldFish) throwHeldFish(); else if (heldDie) throwHeldDie(); else grabDieForHand(); }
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
    function setSprint(on) {
      state.sprinting = Boolean(on);
      if (state.sprinting && state.crouching) setCrouch(false);
      if (el.btnSprint) el.btnSprint.classList.toggle('active', state.sprinting);
    }
    if (el.btnSprint) {
      el.btnSprint.addEventListener('pointerdown', (e) => e.stopPropagation());
      el.btnSprint.addEventListener('click', () => setSprint(!state.sprinting));
    }
    el.btnSit.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.btnSit.addEventListener('click', (e) => { e.stopPropagation(); sitAtNearest(); });
    el.btnGrabDie.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.btnGrabDie.addEventListener('click', (e) => {
      e.stopPropagation();
      if (heldFish) { throwHeldFish(); return; }
      if (heldDie) throwHeldDie();
      else grabDieForHand();
    });

    let camPointerId = null;
    let lastCamPtr = { x: 0, y: 0 };
    let camDownOrigin = { x: 0, y: 0 };
    const switchRaycaster = new THREE.Raycaster();
    const activePoolPointers = new Map();
    let lastPinchDist = 0;

    el.canvas.addEventListener('pointerdown', (e) => {
      if (state.layoutEditMode) return;
      if (state.viewMode === 'pool') {
        activePoolPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (activePoolPointers.size === 2) {
          const pts = Array.from(activePoolPointers.values());
          lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          camPointerId = null;
          return;
        }
        if (poolMatch.bihActive && activePoolPointers.size === 1) {
          camPointerId = e.pointerId;
          dragCueBallByScreen(e.clientX, e.clientY);
          return;
        }
      }
      if (camPointerId !== null) return;
      camPointerId = e.pointerId;
      lastCamPtr = { x: e.clientX, y: e.clientY };
      camDownOrigin = { x: e.clientX, y: e.clientY };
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
      const dx = Math.max(-70, Math.min(70, e.clientX - lastCamPtr.x));
      const dy = Math.max(-70, Math.min(70, e.clientY - lastCamPtr.y));
      lastCamPtr = { x: e.clientX, y: e.clientY };
      if (state.viewMode === 'pool') {
        poolAimAngle -= dx * 0.0052;
        if (poolCamMode === 'cue') {
          poolCuePitch = Math.max(0.16, Math.min(0.78, poolCuePitch + dy * 0.0035));
        }
      } else {
        state.yaw -= dx * 0.0055;
        state.pitch = Math.max(-1.28, Math.min(1.48, state.pitch - dy * 0.0048));
      }
    });

    const endCamDrag = (e) => {
      activePoolPointers.delete(e.pointerId);
      if (activePoolPointers.size < 2) lastPinchDist = 0;
      if (e.pointerId === camPointerId) {
        camPointerId = null;
        if (state.viewMode !== 'pool' && !state.layoutEditMode && Math.hypot(e.clientX - camDownOrigin.x, e.clientY - camDownOrigin.y) < 9) {
          const rect = el.canvas.getBoundingClientRect();
          const ndc = new THREE.Vector2(
            ((e.clientX - rect.left) / rect.width) * 2 - 1,
            -((e.clientY - rect.top) / rect.height) * 2 + 1
          );
          switchRaycaster.setFromCamera(ndc, camera);
          if (switchRaycaster.intersectObject(swHitbox, false).length > 0) {
            toggleVillaLights(true);
          }
        }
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

      updateDayNightCycle(dt, sec);

      if (state.currentMap === 'seaside') {
        // Animate Smooth Ocean Waves + Fast Analytic Normals (crisp water reflections with zero computeVertexNormals lag!)
        const posAttr = oceanGeo.attributes.position;
        const normAttr = oceanGeo.attributes.normal;
        const beatAmp = 1 + audioBeat * 1.15;
        for (let i = 0; i < posAttr.count; i++) {
          const vx = posAttr.getX(i);
          const vz = posAttr.getZ(i);
          const wave = (Math.sin(vx * 0.16 + sec * 1.4) * 0.14 + Math.cos(vz * 0.22 + sec * 1.1) * 0.12) * beatAmp;
          posAttr.setY(i, oceanBaseY[i] + wave);
          const dHx = (Math.cos(vx * 0.16 + sec * 1.4) * 0.14 * 0.16) * beatAmp;
          const dHz = (-Math.sin(vz * 0.22 + sec * 1.1) * 0.12 * 0.22) * beatAmp;
          const nx = -dHx * 3.8 - Math.cos(vx * 0.58 - sec * 2.1 + vz * 0.25) * 0.085;
          const nz = -dHz * 3.8 - Math.sin(vz * 0.64 + sec * 1.8 - vx * 0.21) * 0.085;
          const invLen = 1 / Math.hypot(nx, 1, nz);
          normAttr.setXYZ(i, nx * invLen, invLen, nz * invLen);
        }
        posAttr.needsUpdate = true;
        normAttr.needsUpdate = true;

        // Animate Curved Shore-Crashing Wave Foam Ribbons organically surging & receding on white sand
        surfLayers.forEach((sl) => {
          const sp = sl.geo.attributes.position;
          const phase = sec * 1.12 + sl.cfg.phase;
          const surge = Math.sin(phase);
          for (let i = 0; i < sp.count; i++) {
            const vx = sp.getX(i);
            const localWave = Math.sin(phase + vx * 0.045) * sl.cfg.amp + Math.cos(sec * 0.85 - vx * 0.09) * 0.26;
            sp.setZ(i, sl.baseLocalZ[i] + getShoreCurveOffset(vx) + localWave);
          }
          sp.needsUpdate = true;
          const crestFade = 0.45 + Math.max(0, (surge + 1) * 0.5) * 0.55;
          sl.mat.opacity = Math.min(0.95, sl.cfg.op * crestFade * (1 - currentNightFactor * 0.32));
        });
        wetSandMat.opacity = 0.32 + Math.max(0, Math.sin(sec * 1.12)) * 0.16;

        mooredBoat.position.y = -0.26 + Math.sin(sec * 1.65) * 0.065;
        mooredBoat.rotation.z = Math.sin(sec * 1.3) * 0.045;
        mooredBoat.rotation.x = Math.cos(sec * 1.1) * 0.03;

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
        const activeSprint = (state.sprinting || keys.has('shift')) && !state.crouching && !state.inWater;
        const speed = state.inWater ? 3.5 : (state.crouching ? 2.4 : (activeSprint ? 7.6 : 4.6));
        const nf = moveFwd / Math.max(1, mag);
        const nr = moveRight / Math.max(1, mag);
        const sinY = Math.sin(state.yaw); const cosY = Math.cos(state.yaw);
        const vx = (-sinY * nf + cosY * nr) * speed * dt;
        const vz = (-cosY * nf - sinY * nr) * speed * dt;

        const next = resolveHorizontalCollisions(state.pos.x + vx, state.pos.z + vz, state.pos.x, state.pos.z, state.pos.y);
        state.pos.x = next.x;
        state.pos.z = next.z;
        state.walkPhase += dt * (state.inWater ? 8.5 : (state.crouching ? 7.5 : (activeSprint ? 16.5 : 11)));
        state.isMoving = true;

        stepTimer += dt;
        const stepInterval = state.crouching ? 0.52 : (activeSprint ? 0.24 : 0.36);
        if (!state.inWater && state.onGround && stepTimer > stepInterval) {
          stepTimer = 0;
          SFX.play('step');
        }
      } else {
        state.isMoving = false;
      }

      // Vertical Physics: Ocean Buoyancy / Diving vs Land Gravity (White Sand Beach & Dock are strictly DRY!)
      const groundY = getGroundHeight(state.pos.x, state.pos.z, state.pos.y);
      const onDockNow = isOnDock(state.pos.x, state.pos.z, state.pos.y);
      const inWater = state.currentMap === 'seaside' && !state.sitting && !onDockNow && state.pos.z < getShoreLineZ(state.pos.x) - 0.15 && state.pos.y < -0.18;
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
        const baseLookY = state.pos.y + (state.sitting ? 0.96 : (state.crouching ? 1.0 : 1.32));
        const skyPitch = Math.max(0, state.pitch - 0.25);
        const skyLookLift = skyPitch > 0 ? Math.tan(Math.min(1.22, skyPitch)) * 2.4 : 0;
        const skyFwd = skyPitch > 0 ? Math.min(2.6, skyPitch * 2.4) : 0;
        camera.lookAt(state.pos.x - sinY * skyFwd, baseLookY + skyLookLift, state.pos.z - cosY * skyFwd);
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
      stepFishingAndFish(dt, sec);
      stepBbqGrill(dt, sec);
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
        frontTex: canvasToDataTexture(fc),
        sideTex: canvasToDataTexture(sc),
        haloTex: canvasToDataTexture(hc, { generateMipmaps: false, minFilter: THREE.LinearFilter })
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

    function redrawBigScreenFromState() {
      if (state.screen.mode === 'text' && state.screen.text) {
        setBigScreenText(state.screen.text);
      } else if (state.screen.mode === 'image' && state.screen.imageData) {
        setBigScreenImage(state.screen.imageData);
      } else if (state.screen.mode === 'playlist' && state.screen.playlistTracks) {
        setBigScreenPlaylist(state.screen.playlistTitle, state.screen.playlistTracks, state.music.title);
      } else if (state.screen.mode === 'lyrics') {
        lastBigScreenMusicDrawMs = 0;
        drawBigScreenMusicOverlay(performance.now() * 0.001);
      } else if (state.screen.mode === 'video' && videoTex) {
        videoTex.needsUpdate = true;
      } else {
        drawIdleBigScreen();
      }
    }

    let contextLostReloadTimer = null;
    let restorePassTimer = null;

    function reuploadTexture(tex, seen) {
      if (!tex || seen.has(tex)) return;
      seen.add(tex);
      if (tex.isVideoTexture) {
        tex.needsUpdate = true;
        return;
      }
      // Dispose old GPU texture handle & re-upload intact CPU pixel buffer cleanly
      tex.dispose();
      tex.needsUpdate = true;
    }

    function refreshGraphics(isManual = false) {
      const gl = renderer.getContext();
      if (gl && typeof gl.isContextLost === 'function' && gl.isContextLost()) {
        if (isManual) {
          window.location.reload();
        } else if (!contextLostReloadTimer) {
          contextLostReloadTimer = setTimeout(() => {
            contextLostReloadTimer = null;
            const curGl = renderer.getContext();
            if (curGl && typeof curGl.isContextLost === 'function' && curGl.isContextLost()) {
              window.location.reload();
            }
          }, 1800);
        }
        return;
      }
      if (contextLostReloadTimer) {
        clearTimeout(contextLostReloadTimer);
        contextLostReloadTimer = null;
      }

      lastTime = performance.now();
      renderer.resetState();

      // Re-upload all CPU-backed DataTextures across sky, dice, pool table, pool balls, shadows, nameplates & 3D lyrics
      const seenTex = new Set();
      const refreshMaterial = (mat) => {
        if (!mat) return;
        if (Array.isArray(mat)) {
          mat.forEach(refreshMaterial);
          return;
        }
        if (mat.map && mat.map !== screenCanvasTex && mat.map !== lyricTex) {
          reuploadTexture(mat.map, seenTex);
        }
        if (mat.envMap) {
          reuploadTexture(mat.envMap, seenTex);
        }
        mat.needsUpdate = true;
      };

      scene.traverse((obj) => {
        if (obj.material) refreshMaterial(obj.material);
      });
      textureCache.forEach((mat) => refreshMaterial(mat));
      sky3DTexCache.forEach((bundle) => {
        reuploadTexture(bundle.frontTex, seenTex);
        reuploadTexture(bundle.sideTex, seenTex);
        reuploadTexture(bundle.haloTex, seenTex);
      });

      // Redraw dynamic big screen canvas from JS state so a background-purged 2D canvas never uploads black
      redrawBigScreenFromState();
      if (screenDisplayMat.map === screenCanvasTex) {
        reuploadTexture(screenCanvasTex, seenTex);
      }
      screenDisplayMat.needsUpdate = true;

      // Rebuild shadow map FBO in case mobile GPU evicted framebuffer memory while backgrounded
      if (sunLight.shadow && sunLight.shadow.map) {
        sunLight.shadow.map.dispose();
        sunLight.shadow.map = null;
      }
      renderer.shadowMap.needsUpdate = true;

      applyMap(state.currentMap);
      resize();
      renderer.render(scene, camera);
    }

    function scheduleGraphicsRestore() {
      if (restorePassTimer) {
        clearTimeout(restorePassTimer);
        restorePassTimer = null;
      }
      requestAnimationFrame(() => refreshGraphics(false));
      restorePassTimer = setTimeout(() => {
        restorePassTimer = null;
        if (!document.hidden) refreshGraphics(false);
      }, 320);
    }

    el.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    }, false);
    el.canvas.addEventListener('webglcontextrestored', () => {
      scheduleGraphicsRestore();
      showToast('画面上下文已自动恢复');
    }, false);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        scheduleGraphicsRestore();
      }
    });
    restoreBbqStateLocal();
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && bbqState.active && bbqState.startedAt > 0 && bbqState.cookDur > 0) {
        bbqState.progress = Math.max(0, Math.min(1.0, (Date.now() - bbqState.startedAt) / (bbqState.cookDur * 1000)));
        if ((bbqState.ownerId === clientId || isRoomKeeper()) && typeof broadcastMessage === 'function') {
          broadcastMessage({ type: 'bbq_sync', senderId: clientId, ...getBbqSnapshot() });
        }
      }
    });
    window.addEventListener('pageshow', (e) => {
      if (e.persisted || !document.hidden) {
        scheduleGraphicsRestore();
      }
    });

    return {
      applyMap, refreshGraphics, sittableSpots, localAvatar, createAvatar,
      scene, launchDiceOnTable, clearTableDice, grabDieForHand, throwHeldDie, clearHeldDie, spawnPhysicsDie,
      update3DLyrics, setAudioBeat, triggerCritVFX, setBigScreenText, setBigScreenImage, setBigScreenVideo, setBigScreenPlaylist, clearBigScreen,
      toggleVillaLights, applyVillaLightsVisual, handleFishingAction, stowFishingAll, holdFishEntry, clearHeldFish, throwHeldFish, pickupNearestFish, clearWorldFish, spawnThrownFish, removeWorldFishById, getWorldFishSnapshot, getNaturalFishSnapshot, applyNaturalFishSync, placeFishOnGrill, eatGrilledFish, flipGrilledFish, handleBbqAction, getBbqSnapshot, applyBbqRemote, restoreBbqStateLocal, FISH_COUNT: FISH_SPECIES.length,
      setDayPreset: (presetId) => {
        if (DAY_PRESETS[presetId] !== undefined) {
          state.dayCycle.phase = DAY_PRESETS[presetId];
          updateDayNightCycle(0, performance.now() * 0.001);
        }
      },
      syncDayCycleState: () => { updateDayNightCycle(0, performance.now() * 0.001); },
      enterPoolMode, exitPoolMode, shootPoolBall, resetPoolRack, getPoolSnapshot, applyPoolSnapshot, applyPoolRemoteAim, applyPoolCuePlace: (cx, cz) => { poolBalls[0].x = cx; poolBalls[0].z = cz; poolBalls[0].potted = false; syncPoolBallMeshes(); }, applyPoolRemoteReset: (msg) => { if (msg.mode === '8ball' || msg.mode === 'free') poolMatch.mode = msg.mode; if (msg.scores) poolMatch.scores = msg.scores; if (msg.turn === 1 || msg.turn === 2) poolMatch.turn = msg.turn; resetPoolRack(false, true); }, onPoolPeerLeave: (peerName) => { if (state.viewMode === 'pool' && poolMatch.mode === '8ball' && !poolMatch.winner) { showToast(`⚠️ ${peerName} 已离开/掉线，可继续当前球局或重新开局`); } }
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
        if (payload.luckBonus > 0) txt += ` (+${payload.luckBonus})`;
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

  function applyRoomLockUI() {
    if (el.btnRoomLock) {
      el.btnRoomLock.textContent = state.roomLocked ? '禁止加入：开' : '禁止加入：关';
      el.btnRoomLock.classList.toggle('danger-active', state.roomLocked);
    }
    if (el.hostKickedRow && el.hostKickedCount) {
      const cnt = state.kickedIds.size;
      el.hostKickedRow.classList.toggle('hidden', cnt === 0);
      el.hostKickedCount.textContent = `已移出 ${cnt} 人（本场禁止重进）`;
    }
  }

  function showBlockedOverlay(reason) {
    if (state.isHost || state.localBlocked) return;
    state.localBlocked = true;
    if (state.mqttClient) { try { state.mqttClient.end(true); } catch (_) {} state.mqttClient = null; }
    if (state.bc) { try { state.bc.close(); } catch (_) {} state.bc = null; }
    for (const peer of state.peers.values()) { if (peer.avatar) World3D.scene.remove(peer.avatar.root); }
    state.peers.clear();
    updateRoster();
    setConnStatus('offline', reason === 'kicked' ? '已被移出' : '禁止加入');
    if (el.blockedTitle && el.blockedDesc && el.accessBlockedModal) {
      if (reason === 'kicked') {
        el.blockedTitle.textContent = '你已被房主移出房间';
        el.blockedDesc.textContent = '房主已将你请出当前专属空间。如需重新进入，请联系房主解除限制。';
      } else {
        el.blockedTitle.textContent = '房间已禁止多人加入';
        el.blockedDesc.textContent = '房主当前开启了「禁止加入」模式，暂不接受其他玩家进入。';
      }
      el.accessBlockedModal.classList.remove('hidden');
    }
  }

  function kickPlayerById(targetId) {
    if (!state.isHost || !targetId || targetId === clientId) return;
    const peer = state.peers.get(targetId);
    const peerName = peer ? peer.name : '该玩家';
    state.kickedIds.add(targetId);
    const kickMsg = { type: 'room_kick', senderId: clientId, targetId, reason: 'kicked', ts: Date.now() };
    broadcastMessage(kickMsg);
    setTimeout(() => broadcastMessage({ ...kickMsg, ts: Date.now() }), 260);
    if (peer) {
      if (peer.avatar) World3D.scene.remove(peer.avatar.root);
      state.peers.delete(targetId);
    }
    state.bannedPlayers.delete(targetId);
    updateRoster();
    applyRoomLockUI();
    showToast(`已将 ${peerName} 踢出房间`);
  }

  function renderHostBanList() {
    if (!el.hostBanList) return;
    applyRoomLockUI();
    if (state.peers.size === 0) {
      el.hostBanList.innerHTML = '<span class="ban-empty">暂无其他玩家在线</span>';
      return;
    }
    const items = [];
    for (const [id, peer] of state.peers.entries()) {
      const isBanned = state.bannedPlayers.has(id);
      items.push(
        `<div class="host-member-row">` +
          `<span class="host-member-name"><span class="host-member-dot" style="background:${escapeHtml(peer.color || '#4cd495')}"></span>${escapeHtml(peer.name)}</span>` +
          `<span class="host-member-btns">` +
            `<button type="button" class="ban-player-btn ${isBanned ? 'banned' : ''}" data-ban-id="${escapeHtml(id)}">${isBanned ? '已禁骰' : '禁骰'}</button>` +
            `<button type="button" class="kick-player-btn" data-kick-id="${escapeHtml(id)}">踢出</button>` +
          `</span>` +
        `</div>`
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

  function applyLuckBuffUI() {
    if (!el.luckBuffPill) return;
    const hasLuck = state.luckBuff && state.luckBuff.charges > 0 && state.luckBuff.bonus > 0;
    el.luckBuffPill.classList.toggle('hidden', !hasLuck);
    if (hasLuck) {
      el.luckBuffPill.textContent = `概率提升 +${state.luckBuff.bonus} (${state.luckBuff.charges})`;
    }
  }

  function triggerRoll(formulaStr) {
    if (isLocalDiceBanned()) {
      showToast(state.banAllDice ? '房主已开启全体禁骰' : '房主已禁止你投骰子');
      return;
    }
    if (state.holdingDie) World3D.clearHeldDie();
    const res = executeFormula(formulaStr, state.mode);
    if (!res) { showToast('公式格式有误，如 1d20+5'); return; }
    let luckApplied = 0;
    if (state.luckBuff && state.luckBuff.charges > 0 && state.luckBuff.bonus > 0) {
      luckApplied = state.luckBuff.bonus;
      res.dice.forEach((d) => {
        if (!d.dropped) d.value = Math.min(d.sides, d.value + luckApplied);
      });
      res.total = res.dice.reduce((acc, d) => acc + (d.dropped ? 0 : d.value * d.sign), 0) + res.modifier;
      const active = res.dice.filter((d) => !d.dropped);
      if (active.length === 1) {
        if (active[0].sides === 20) {
          if (active[0].value === 20) res.crit = 'success';
          else if (active[0].value === 1) res.crit = 'fail';
        }
      }
      state.luckBuff.charges -= 1;
      if (state.luckBuff.charges <= 0) state.luckBuff = { bonus: 0, charges: 0 };
      try { localStorage.setItem('trpg3d_luck_buff', JSON.stringify(state.luckBuff)); } catch (_) {}
      applyLuckBuffUI();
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
      luckBonus: luckApplied,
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
    if (state.localBlocked) return;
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
      isHost: Boolean(state.isHost),
      heldFish: state.heldFishInfo || null,
      ts: Date.now()
    });
  }

  // Deterministic room keeper election: host if online, otherwise smallest active clientId
  function isRoomKeeper() {
    if (state.isHost) return true;
    const now = Date.now();
    let smallestId = clientId;
    for (const [pid, p] of state.peers.entries()) {
      if (!p || now - (p.lastSeen || 0) > 25000) continue;
      if (p.isHost) return false;
      if (pid < smallestId) smallestId = pid;
    }
    return smallestId === clientId;
  }

  function broadcastMessage(msg) {
    const str = JSON.stringify(msg);
    if (state.bc) state.bc.postMessage(msg);
    if (state.mqttClient && state.mqttClient.connected) {
      state.mqttClient.publish(`trpg-3d-room/v2/${state.roomId}`, str, { qos: 0 });
    }
  }

  function handleIncoming(msg) {
    if (!msg || msg.senderId === clientId || state.localBlocked) return;
    if (msg.type === 'room_kick') {
      if (!state.isHost && msg.targetId === clientId) {
        showBlockedOverlay(msg.reason || 'kicked');
      }
      return;
    }
    if (msg.type === 'room_lock') {
      if (!state.isHost) {
        state.roomLocked = Boolean(msg.locked);
      }
      return;
    }
    if (msg.type === 'hello' || msg.type === 'move') {
      let peer = state.peers.get(msg.senderId);
      const isNew = !peer;
      // Host enforces Kick Blacklist & Room Lock (forbid new joins)
      if (state.isHost && (state.kickedIds.has(msg.senderId) || (state.roomLocked && isNew))) {
        const reason = state.kickedIds.has(msg.senderId) ? 'kicked' : 'locked';
        broadcastMessage({ type: 'room_kick', senderId: clientId, targetId: msg.senderId, reason, ts: Date.now() });
        if (peer) {
          if (peer.avatar) World3D.scene.remove(peer.avatar.root);
          state.peers.delete(msg.senderId);
          updateRoster();
        }
        return;
      }
      if (!peer) {
        const avatar = World3D.createAvatar(msg.name || '旅人', msg.color || '#4cd495', true);
        avatar.root.position.set(msg.x || 0, msg.y || 0, msg.z || 5);
        World3D.scene.add(avatar.root);
        peer = {
          name: msg.name || '旅人', color: msg.color || '#4cd495',
          x: msg.x || 0, y: msg.y || 0, z: msg.z || 5, yaw: msg.yaw || 0,
          targetX: msg.x || 0, targetY: msg.y || 0, targetZ: msg.z || 5, targetYaw: msg.yaw || 0,
          moving: Boolean(msg.moving), crouching: Boolean(msg.crouching), sitting: Boolean(msg.sitting),
          isHost: Boolean(msg.isHost),
          heldFishInfo: msg.heldFish || null, heldFishKey: '', heldFishModel: null,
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
        if ('isHost' in msg) peer.isHost = Boolean(msg.isHost);
        if ('heldFish' in msg) peer.heldFishInfo = msg.heldFish || null;
        peer.lastSeen = Date.now();
      }
      if (isNew || msg.type === 'hello') {
        broadcastState('move');
        const wfSnap = World3D.getWorldFishSnapshot ? World3D.getWorldFishSnapshot() : [];
        if (wfSnap.length) {
          broadcastMessage({ type: 'fish_world_sync', senderId: clientId, list: wfSnap, ts: Date.now() });
        }
        if (World3D.getBbqSnapshot) {
          const bbqSnap = World3D.getBbqSnapshot();
          if (bbqSnap && bbqSnap.active) {
            broadcastMessage({ type: 'bbq_sync', senderId: clientId, ...bbqSnap });
          }
        }
        if (isRoomKeeper()) {
          broadcastMessage({ type: 'map', senderId: clientId, map: state.currentMap, ts: Date.now() });
          broadcastMessage({ type: 'day_cycle', senderId: clientId, phase: Number(state.dayCycle.phase.toFixed(4)), auto: state.dayCycle.auto, fast: state.dayCycle.fast, ts: Date.now() });
          broadcastMessage({ type: 'villa_light', senderId: clientId, on: state.villaLightsOn, ts: Date.now() });
          broadcastMessage({ type: 'pool_state', senderId: clientId, balls: World3D.getPoolSnapshot(), ts: Date.now() });
          if (World3D.getNaturalFishSnapshot) {
            broadcastMessage({ type: 'water_fish_sync', senderId: clientId, list: World3D.getNaturalFishSnapshot(), ts: Date.now() });
          }
        }
        if (state.isHost) {
          broadcastBanState();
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
        { x: Number(msg.sx) || 0, y: Number(msg.sy) || 0 },
        msg.senderId || ''
      );
    } else if (msg.type === 'pool_cue_place') {
      World3D.applyPoolCuePlace(Number(msg.cx) || 0, Number(msg.cz) || 0);
    } else if (msg.type === 'pool_reset') {
      World3D.applyPoolRemoteReset(msg);
    } else if (msg.type === 'pool_state') {
      World3D.applyPoolSnapshot(msg.balls, { moving: Boolean(msg.moving) });
    } else if (msg.type === 'pool_aim') {
      World3D.applyPoolRemoteAim(msg);
    } else if (msg.type === 'pool_away') {
      const who = msg.playerName || '对手';
      showToast(msg.forfeit ? `🎱 ${who} 已认输离场` : `🎱 ${who} 暂离台球桌（保留60秒）`);
    } else if (msg.type === 'day_cycle') {
      if (typeof msg.phase === 'number') state.dayCycle.phase = ((msg.phase % 1) + 1) % 1;
      if (typeof msg.auto === 'boolean') state.dayCycle.auto = msg.auto;
      if (typeof msg.fast === 'boolean') state.dayCycle.fast = msg.fast;
      World3D.syncDayCycleState();
      applyDayCycleUI();
    } else if (msg.type === 'villa_light') {
      World3D.toggleVillaLights(false, Boolean(msg.on));
    } else if (msg.type === 'fish_throw' && msg.speciesId) {
      World3D.spawnThrownFish({
        fishId: msg.fishId || (msg.entry && msg.entry.id),
        ownerId: msg.senderId,
        speciesId: msg.speciesId,
        entry: msg.entry || null,
        ox: Number(msg.ox) || 0,
        oy: Number(msg.oy) || 1.2,
        oz: Number(msg.oz) || -18,
        vx: Number(msg.vx) || 0,
        vy: Number(msg.vy) || 2,
        vz: Number(msg.vz) || -5
      });
    } else if (msg.type === 'fish_catch' && msg.entry) {
      const who = msg.playerName || '玩家';
      showToast(`🎣 ${who} 钓到了【${msg.entry.rarity}】${msg.entry.name} (${msg.entry.lengthCm}cm)！`);
    } else if (msg.type === 'fish_pickup' && msg.fishId) {
      if (typeof World3D.removeWorldFishById === 'function') World3D.removeWorldFishById(msg.fishId);
    } else if (msg.type === 'bbq_place' || msg.type === 'bbq_flip' || msg.type === 'bbq_eat' || msg.type === 'bbq_sync') {
      if (typeof World3D.applyBbqRemote === 'function') World3D.applyBbqRemote(msg);
    } else if (msg.type === 'fish_clear') {
      if (typeof World3D.clearWorldFish === 'function') World3D.clearWorldFish(true);
    } else if (msg.type === 'water_fish_sync' && Array.isArray(msg.list)) {
      if (!isRoomKeeper() && typeof World3D.applyNaturalFishSync === 'function') {
        World3D.applyNaturalFishSync(msg.list);
      }
    } else if (msg.type === 'fish_world_sync' && Array.isArray(msg.list)) {
      msg.list.forEach((f) => {
        if (!f || !f.speciesId) return;
        World3D.spawnThrownFish({
          fishId: f.fishId || (f.entry && f.entry.id),
          ownerId: f.ownerId || msg.senderId,
          speciesId: f.speciesId,
          entry: f.entry || null,
          ox: Number(f.ox) || 0,
          oy: Number(f.oy) || 0.8,
          oz: Number(f.oz) || -18,
          vx: Number(f.vx) || 0,
          vy: Number(f.vy) || 0,
          vz: Number(f.vz) || 0
        });
      });
    } else if (msg.type === 'roll') {
      if (state.banAllDice || state.bannedPlayers.has(msg.senderId)) return;
      displayRoll(msg, true);
      appendLog(msg, true);
    }
  }

  function connectRoom() {
    state.roomId = FIXED_ROOM_ID;
    state.localBlocked = false;
    if (el.roomDisplay) el.roomDisplay.textContent = '唯一主房间';
    const url = new URL(window.location.href);
    if (url.searchParams.has('room')) {
      url.searchParams.delete('room');
      window.history.replaceState({}, '', url);
    }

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
      state.viewMode = state.lastWalkViewMode || 'first';
      if (el.btnViewScreen) {
        el.btnViewScreen.classList.remove('active');
        el.btnViewScreen.textContent = '看大屏';
      }
    } else {
      state.viewMode = state.viewMode === 'third' ? 'first' : 'third';
      state.lastWalkViewMode = state.viewMode;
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
    applyRoomLockUI();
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
      if (el.fishDrawer) el.fishDrawer.classList.add('hidden');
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

  function closeTopDrawer() {
    el.topDrawer.classList.add('hidden');
    el.topArrow.textContent = '▼';
    el.btnTopDrawer.setAttribute('aria-expanded', 'false');
  }

  el.btnTopDrawer.addEventListener('click', () => {
    const open = el.topDrawer.classList.toggle('hidden');
    el.topArrow.textContent = open ? '▼' : '▲';
    el.btnTopDrawer.setAttribute('aria-expanded', String(!open));
    if (!open) {
      el.logDrawer.classList.add('hidden');
      el.mediaDrawer.classList.add('hidden');
      if (el.fishDrawer) el.fishDrawer.classList.add('hidden');
    }
  });

  if (el.btnCloseTopDrawer) {
    el.btnCloseTopDrawer.addEventListener('click', (e) => {
      e.stopPropagation();
      closeTopDrawer();
    });
  }

  el.btnToggleLog.addEventListener('click', () => {
    const hidden = el.logDrawer.classList.toggle('hidden');
    if (!hidden) {
      closeTopDrawer();
      el.mediaDrawer.classList.add('hidden');
      if (el.fishDrawer) el.fishDrawer.classList.add('hidden');
    }
  });

  el.btnToggleMedia.addEventListener('click', () => {
    const hidden = el.mediaDrawer.classList.toggle('hidden');
    if (!hidden) {
      closeTopDrawer();
      el.logDrawer.classList.add('hidden');
      if (el.fishDrawer) el.fishDrawer.classList.add('hidden');
    }
  });

  // --- Fish Basket Drawer, Villa Light & Host-Only Day-Night Controls ---
  function renderFishBasketUI() {
    if (el.drawerFishCount) el.drawerFishCount.textContent = String(state.fishBasket.length);
    if (!el.fishList) return;
    const uniqSpecies = new Set(state.fishBasket.map((f) => f.speciesId)).size;
    let biggest = null;
    state.fishBasket.forEach((f) => { if (!biggest || f.lengthCm > biggest.lengthCm) biggest = f; });
    const totalFishSpecies = (World3D && World3D.FISH_COUNT) || 28;
    if (el.fishStatsText) {
      el.fishStatsText.textContent = biggest
        ? `渔获 ${state.fishBasket.length} 条 · 图鉴 ${uniqSpecies}/${totalFishSpecies} · 最大 ${biggest.name} ${biggest.lengthCm}cm`
        : `图鉴 0/${totalFishSpecies} · 含巨型大白鲨等28种3D鱼类`;
    }
    if (state.fishBasket.length === 0) {
      el.fishList.innerHTML = '<li class="fish-empty">鱼篓还是空的。<br />前往沙滩或木质码头点击「钓鱼」抛杆吧！<br />含巨型大白鲨、蓝鲸等28种3D鱼类</li>';
      return;
    }
    el.fishList.innerHTML = state.fishBasket.map((f) => {
      const rCls = f.rarity === '传说' ? 'legend' : (f.rarity === '史诗' ? 'epic' : '');
      return `<li class="fish-item" data-fish-id="${escapeHtml(f.id)}">
        <div class="fish-item-info">
          <div class="fish-item-top">
            <span>${escapeHtml(f.name)}</span>
            <span class="fish-rarity-tag ${rCls}">${escapeHtml(f.rarity)}</span>
          </div>
          <span class="fish-item-meta">${f.lengthCm} cm · ${f.weightKg} kg</span>
        </div>
        <div class="fish-item-actions">
          <button type="button" class="mini-pill grill-pill" data-fish-grill="${escapeHtml(f.id)}">烤</button>
          <button type="button" class="mini-pill" data-fish-hold="${escapeHtml(f.id)}">持</button>
          <button type="button" class="mini-pill" data-fish-drop="${escapeHtml(f.id)}">丢</button>
        </div>
      </li>`;
    }).join('');
  }

  function toggleFishDrawer(forceOpen = null) {
    if (!el.fishDrawer) return;
    const shouldOpen = typeof forceOpen === 'boolean' ? forceOpen : el.fishDrawer.classList.contains('hidden');
    el.fishDrawer.classList.toggle('hidden', !shouldOpen);
    if (shouldOpen) {
      closeTopDrawer();
      el.logDrawer.classList.add('hidden');
      el.mediaDrawer.classList.add('hidden');
      renderFishBasketUI();
    }
  }

  if (el.btnDrawerFishBasket) el.btnDrawerFishBasket.addEventListener('click', () => toggleFishDrawer(true));
  if (el.btnFishBasket) {
    el.btnFishBasket.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.btnFishBasket.addEventListener('click', (e) => { e.stopPropagation(); toggleFishDrawer(); });
  }
  if (el.btnCloseFishDrawer) el.btnCloseFishDrawer.addEventListener('click', () => toggleFishDrawer(false));
  if (el.btnClearWorldFish) el.btnClearWorldFish.addEventListener('click', () => World3D.clearWorldFish());
  if (el.fishList) {
    el.fishList.addEventListener('click', (e) => {
      const grillBtn = e.target.closest('[data-fish-grill]');
      if (grillBtn) {
        const fid = grillBtn.getAttribute('data-fish-grill');
        const found = state.fishBasket.find((f) => f.id === fid);
        if (found) {
          if (World3D.placeFishOnGrill(found)) toggleFishDrawer(false);
        }
        return;
      }
      const holdBtn = e.target.closest('[data-fish-hold]');
      if (holdBtn) {
        const fid = holdBtn.getAttribute('data-fish-hold');
        const found = state.fishBasket.find((f) => f.id === fid);
        if (found) {
          World3D.holdFishEntry(found, false);
          toggleFishDrawer(false);
        }
        return;
      }
      const dropBtn = e.target.closest('[data-fish-drop]');
      if (dropBtn) {
        const fid = dropBtn.getAttribute('data-fish-drop');
        const idx = state.fishBasket.findIndex((f) => f.id === fid);
        if (idx >= 0) {
          const rm = state.fishBasket.splice(idx, 1)[0];
          localStorage.setItem('trpg3d_fish_basket', JSON.stringify(state.fishBasket.slice(0, 60)));
          renderFishBasketUI();
          showToast(`已从鱼篓移除：${rm.name}`);
        }
      }
    });
  }

  if (el.btnDrawerLightToggle) el.btnDrawerLightToggle.addEventListener('click', () => World3D.toggleVillaLights(true));
  if (el.btnVillaLight) {
    el.btnVillaLight.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.btnVillaLight.addEventListener('click', (e) => { e.stopPropagation(); World3D.toggleVillaLights(true); });
  }
  if (el.btnBbqAction) {
    el.btnBbqAction.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.btnBbqAction.addEventListener('click', (e) => { e.stopPropagation(); World3D.handleBbqAction(); });
  }
  if (el.btnFishPick) {
    el.btnFishPick.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.btnFishPick.addEventListener('click', (e) => { e.stopPropagation(); World3D.pickupNearestFish(); });
  }
  if (el.btnFishAction) {
    el.btnFishAction.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.btnFishAction.addEventListener('click', (e) => { e.stopPropagation(); World3D.handleFishingAction(); });
  }
  if (el.btnFishStow) {
    el.btnFishStow.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.btnFishStow.addEventListener('click', (e) => {
      e.stopPropagation();
      if (state.holdingFish) { World3D.clearHeldFish(); showToast('已收进鱼篓'); }
      else World3D.stowFishingAll(false);
    });
  }

  function applyDayCycleUI(activePreset = null) {
    if (el.btnDayAuto) {
      el.btnDayAuto.textContent = `自动：${state.dayCycle.auto ? '开' : '关'}`;
      el.btnDayAuto.classList.toggle('active', state.dayCycle.auto);
    }
    if (el.btnDayFast) {
      el.btnDayFast.classList.toggle('active', state.dayCycle.fast);
    }
    if (el.dayPresetGroup && activePreset) {
      el.dayPresetGroup.querySelectorAll('[data-day-preset]').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-day-preset') === activePreset);
      });
    }
  }

  function broadcastDayCycle() {
    if (!state.isHost) return;
    broadcastMessage({
      type: 'day_cycle',
      senderId: clientId,
      phase: Number(state.dayCycle.phase.toFixed(4)),
      auto: state.dayCycle.auto,
      fast: state.dayCycle.fast,
      ts: Date.now()
    });
  }

  if (el.btnDayAuto) {
    el.btnDayAuto.addEventListener('click', () => {
      if (!state.isHost) { showToast('仅房主可更改昼夜循环'); return; }
      state.dayCycle.auto = !state.dayCycle.auto;
      applyDayCycleUI();
      broadcastDayCycle();
      showToast(state.dayCycle.auto ? '已开启 10 分钟昼夜自动循环' : '已暂停昼夜自动循环');
    });
  }
  if (el.btnDayFast) {
    el.btnDayFast.addEventListener('click', () => {
      if (!state.isHost) { showToast('仅房主可更改昼夜循环'); return; }
      state.dayCycle.fast = !state.dayCycle.fast;
      if (state.dayCycle.fast) state.dayCycle.auto = true;
      applyDayCycleUI();
      broadcastDayCycle();
      showToast(state.dayCycle.fast ? '已开启 20x 昼夜快速预览' : '已恢复 10 分钟正常昼夜速度');
    });
  }
  if (el.dayPresetGroup) {
    el.dayPresetGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-day-preset]');
      if (!btn) return;
      if (!state.isHost) { showToast('仅房主可更改昼夜时段'); return; }
      const preset = btn.getAttribute('data-day-preset');
      World3D.setDayPreset(preset);
      applyDayCycleUI(preset);
      broadcastDayCycle();
      const labels = { dawn: '清晨', noon: '正午', dusk: '黄昏', night: '深夜星空' };
      showToast(`房主切换时段：${labels[preset] || preset}`);
    });
  }
  applyDayCycleUI('noon');
  renderFishBasketUI();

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
  if (el.btnRoomLock) {
    el.btnRoomLock.addEventListener('click', () => {
      if (!state.isHost) { showToast('仅房主可操作'); return; }
      state.roomLocked = !state.roomLocked;
      localStorage.setItem('trpg3d_room_locked', String(state.roomLocked));
      applyRoomLockUI();
      broadcastMessage({ type: 'room_lock', senderId: clientId, locked: state.roomLocked, ts: Date.now() });
      showToast(state.roomLocked ? '已开启禁止加入（新玩家无法进入）' : '已解除禁止加入，允许其他玩家进入');
    });
  }
  if (el.btnClearKicked) {
    el.btnClearKicked.addEventListener('click', () => {
      if (!state.isHost) return;
      state.kickedIds.clear();
      applyRoomLockUI();
      showToast('已清空本场踢出限制名单');
    });
  }
  if (el.btnBlockedRetry) {
    el.btnBlockedRetry.addEventListener('click', () => {
      if (el.accessBlockedModal) el.accessBlockedModal.classList.add('hidden');
      connectRoom();
      showToast('正在重新尝试进入房间...');
    });
  }

  el.hostBanList.addEventListener('click', (e) => {
    if (!state.isHost) return;
    const kickBtn = e.target.closest('[data-kick-id]');
    if (kickBtn) {
      kickPlayerById(kickBtn.getAttribute('data-kick-id'));
      return;
    }
    const btn = e.target.closest('[data-ban-id]');
    if (!btn) return;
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
        state.viewMode = state.lastWalkViewMode || 'first';
        el.viewModeLabel.textContent = state.viewMode === 'third' ? '第三人称' : '第一人称';
        el.btnViewScreen.textContent = '看大屏';
        el.btnViewScreen.classList.remove('active');
        showToast('已返回玩家视角');
      } else {
        if (state.viewMode === 'first' || state.viewMode === 'third') state.lastWalkViewMode = state.viewMode;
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

  if (el.btnSwitchRoom) {
    el.btnSwitchRoom.addEventListener('click', () => { showToast('当前网站已设为唯一主房间'); });
  }
  if (el.btnCancelRoom && el.roomModal) {
    el.btnCancelRoom.addEventListener('click', () => el.roomModal.classList.add('hidden'));
  }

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
    World3D.refreshGraphics(true);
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
  musicAudio.addEventListener('ended', () => {
    if (canUseMedia() && el.ncmTrackList.querySelectorAll('[data-song-id]').length > 0) {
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
        showToast(`正在解析 B站音频：${title.slice(0, 18)}...`);
        const bvid = String(id).slice(5);
        const [uRes, lyrObj] = await Promise.all([
          fetchJsonWithTimeout(`${getProxyBase()}/bili/url?bvid=${encodeURIComponent(bvid)}`, {}, 10000),
          fetchNcmLyricByQuery(title, artist)
        ]);
        if (!uRes?.url) { showToast('该 B站视频暂无可用音频流'); return; }
        const base = getProxyBase();
        const playUrl = base ? `${base}/proxy?url=${encodeURIComponent(uRes.url)}` : uRes.url;
        startMusicLocally({ title, artist, url: playUrl, lrc: lyrObj.lrc || '', tlrc: lyrObj.tlrc || '', playing: true, offsetSec: 0, playAtMs: Date.now() }, false);
        broadcastMusicSync();
        if (state.screen.mode === 'playlist' && state.screen.playlistTracks?.length) {
          applyScreenPlaylist(state.screen.playlistTitle, state.screen.playlistTracks, title, true);
        }
        showToast(`全房播放（B站音源）：${title.slice(0, 20)}`);
      } catch (err) {
        showToast(`解析 B站音频失败：${err.message}`);
      }
      return;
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

  applyMapUI(state.currentMap, false);
  applyHostUI();
  applyHandModeUI();
  applyDiceStyleUI(state.diceStyle);
  applyCustomUiPositions();
  applyRoomLockUI();
  applyLuckBuffUI();
  connectRoom(FIXED_ROOM_ID);

  // --- Background Room Keep-Alive Heartbeat (Web Worker resists tab throttling) ---
  (function startRoomKeepAlive() {
    let beatCount = 0;
    const onBeat = () => {
      if (!state.roomId || state.localBlocked) return;
      beatCount += 1;
      // Nudge MQTT reconnect if socket slept in background
      if (state.mqttClient && !state.mqttClient.connected && !state.mqttClient.reconnecting) {
        try { state.mqttClient.reconnect(); } catch (_) {}
      }
      // Keep presence alive for other peers every ~5s
      if (beatCount % 2 === 0 && state.mqttClient && state.mqttClient.connected) {
        broadcastState('move');
        if (isRoomKeeper() && World3D && typeof World3D.getBbqSnapshot === 'function') {
          const snap = World3D.getBbqSnapshot();
          if (snap && snap.active) {
            broadcastMessage({ type: 'bbq_sync', senderId: clientId, ...snap });
          }
        }
      }
    };
    try {
      const blob = new Blob(['setInterval(function(){ postMessage(1); }, 2500);'], { type: 'application/javascript' });
      const wk = new Worker(URL.createObjectURL(blob));
      wk.onmessage = onBeat;
    } catch (_) {
      setInterval(onBeat, 2500);
    }
  })();

})();
