(() => {
  'use strict';

  // --- Safe storage helpers (fallback to in-memory map if localStorage is blocked/full) ---
  const _memStorage = new Map();
  function readStorage(key, fallback = null) {
    try {
      const v = localStorage.getItem(key);
      return v !== null ? v : (_memStorage.has(key) ? _memStorage.get(key) : fallback);
    } catch (_) {
      return _memStorage.has(key) ? _memStorage.get(key) : fallback;
    }
  }
  function writeStorage(key, value) {
    const s = String(value);
    _memStorage.set(key, s);
    try { localStorage.setItem(key, s); } catch (_) {}
  }
  function removeStorage(key) {
    _memStorage.delete(key);
    try { localStorage.removeItem(key); } catch (_) {}
  }

  function normalizeNickname(raw) {
    return String(raw || '').normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, 8);
  }

  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  // --- Prevent accidental pinch zoom on iOS Safari (WITHOUT blocking button taps!) ---
  ['gesturestart', 'gesturechange', 'gestureend'].forEach((evt) => {
    document.addEventListener(evt, (e) => e.preventDefault(), { passive: false });
  });

  // UI elements
  const hud = document.getElementById('hud');
  const progFill = document.getElementById('prog-fill');
  const progMarker = document.getElementById('prog-marker');
  const hudScore = document.getElementById('hud-score');
  const hudCombo = document.getElementById('hud-combo');
  const hudDiff = document.getElementById('hud-diff');
  const hudTod = document.getElementById('hud-time-of-day');
  const hudSpeed = document.getElementById('hud-speed');
  const hudHp = document.getElementById('hud-hp');
  const hudSoundBtn = document.getElementById('hud-sound-btn');
  const airStatus = document.getElementById('air-status');
  const airFlipText = document.getElementById('air-flip-text');
  const hintLeft = document.getElementById('hint-left');
  const hintCenter = document.getElementById('hint-center');
  const hintRight = document.getElementById('hint-right');

  const titleScreen = document.getElementById('title-screen');
  const btnEasy = document.getElementById('btn-easy');
  const btnNormal = document.getElementById('btn-normal');
  const btnPlay = document.getElementById('btn-play');
  const mapSlider = document.getElementById('map-slider');
  const mapSliderName = document.getElementById('map-slider-name');
  const guestNote = document.getElementById('guest-note');
  const btnPause = document.getElementById('btn-pause');
  const pauseScreen = document.getElementById('pause-screen');
  const btnResume = document.getElementById('btn-resume');
  const btnQuit = document.getElementById('btn-quit');
  const hudBestBar = document.getElementById('hud-best-bar');
  const hudBestScore = document.getElementById('hud-best-score');
  const pwShield = document.getElementById('pw-shield');
  const pwShieldSec = document.getElementById('pw-shield-sec');
  const pwRainbow = document.getElementById('pw-rainbow');
  const pwRainbowSec = document.getElementById('pw-rainbow-sec');
  const editorScreen = document.getElementById('editor-screen');
  const skinEditorCanvas = document.getElementById('skin-editor-canvas');
  const editorPalette = document.getElementById('editor-palette');
  const btnEditorClear = document.getElementById('btn-editor-clear');
  const btnEditorSave = document.getElementById('btn-editor-save');
  const btnEditorCancel = document.getElementById('btn-editor-cancel');
  const nickError = document.getElementById('nick-error');
  const lbTabEasy = document.getElementById('lb-tab-easy');
  const lbTabNormal = document.getElementById('lb-tab-normal');
  const lbTabCommunity = document.getElementById('lb-tab-community');
  const lbRankingPane = document.getElementById('lb-ranking-pane');
  const lbCommunityPane = document.getElementById('lb-community-pane');
  const communityForm = document.getElementById('community-form');
  const commLockedMsg = document.getElementById('comm-locked-msg');
  const commAuthorName = document.getElementById('comm-author-name');
  const commMsg = document.getElementById('comm-msg');
  const commError = document.getElementById('comm-error');
  const communityList = document.getElementById('community-list');
  const chkGhost = document.getElementById('chk-ghost');
  const btnSound = document.getElementById('btn-sound');
  const btnShop = document.getElementById('btn-shop');
  const titleCoins = document.getElementById('title-coins');
  const shopScreen = document.getElementById('shop-screen');
  const shopCoins = document.getElementById('shop-coins');
  const shopNote = document.getElementById('shop-note');
  const skinGrid = document.getElementById('skin-grid');
  const btnCloseShop = document.getElementById('btn-close-shop');
  const btnGoogleLogin = document.getElementById('btn-google-login');
  const authUserRow = document.getElementById('auth-user-row');
  const authUserName = document.getElementById('auth-user-name');
  const btnLogout = document.getElementById('btn-logout');

  const gameoverScreen = document.getElementById('gameover-screen');
  const resultBadge = document.getElementById('result-badge');
  const resultTitle = document.getElementById('result-title');
  const resultMeta = document.getElementById('result-meta');
  const coinRewardEl = document.getElementById('coin-reward');
  const finalScoreEl = document.getElementById('final-score');
  const finalRideEl = document.getElementById('final-ride');
  const finalFlipEl = document.getElementById('final-flip');
  const finalBonusEl = document.getElementById('final-bonus');
  const scoreForm = document.getElementById('score-form');
  const nicknameInput = document.getElementById('nickname-input');
  const btnSubmitScore = document.getElementById('btn-submit-score');
  const lbTitle = document.getElementById('lb-title');
  const lbModeBadge = document.getElementById('lb-mode-badge');
  const lbMyRank = document.getElementById('lb-my-rank');
  const leaderboardList = document.getElementById('leaderboard-list');
  const btnRetry = document.getElementById('btn-retry');
  const btnHome = document.getElementById('btn-home');
  const btnShareCard = document.getElementById('btn-share-card');

  // --- Game constants ---
  const GRAVITY = 960;           // 부드럽고 시원한 체공감
  const JUMP_VEL = -445;         // 평지 점프는 낮게 (평지에서는 1바퀴 플립이 안 되게!)
  const RAMP_BOOST = -640;       // 점프대 빅에어
  const BACKFLIP_SPEED = Math.PI * 2.08;  // 백플립 속도 (기존 감각 유지)
  const FRONTFLIP_SPEED = Math.PI * 1.62; // 프런트플립은 살짝 느리고 어렵게!
  const FLIP_DAMPING = 9.0;
  const MAX_HP = 1; // 원코인(1-heart) 모드!

  // Easy: ~3분 완주 (평균 ~375px/s 기준 약 68,000px)
  // Normal: ~5분 완주 (평균 ~465px/s 기준 약 140,000px)
  const COURSE_LENGTH = {
    easy: 68000,
    normal: 140000
  };
  const BASE_SPEED = {
    easy: 295,
    normal: 365
  };
  const DAY_CYCLE_SEC = 150; // 2.5분마다 낮 <-> 밤 순환

  // Landing angle thresholds (no boring edge slowdown: half clean, half crash!)
  const CLEAN_LAND_RAD = 1.19; // ~68도 이내: 보드 정상 착지 (점수 O, 속도 유지!)
  // > 1.19 rad: 거꾸로 착지 (하트 -1!)

  // --- Original 8-bit Archetype Skins (equal price: 800C, basic free!) ---
  const PROFILE_KEY_GUEST = 'slope_ski_profile_v2_guest';
  function getProfileKey(userId) {
    return userId ? `slope_ski_profile_v2_${userId}` : PROFILE_KEY_GUEST;
  }
  function getCustomSkinKey(userId) {
    return userId ? `slope_ski_custom_skin_v2_${userId}` : 'slope_ski_custom_skin_v2_guest';
  }
  function defaultProfile() {
    return { coins: 0, unlocked: ['basic'], selected: 'basic', customSkin: null };
  }
  const SKIN_PRICE = 800;
  const SKINS = [
    {
      id: 'basic',
      name: '기본 보더',
      desc: '클래식',
      price: 0,
      board: '#ffd93d', tip: '#ff595e', jacket: '#5ce1e6', stripe: '#ffffff',
      cape: '#ff595e', helmet: '#1e2a4a', goggle: '#ff8c42', pants: '#1e2a4a',
      skin: '#ffd7b5', trail: '#e8f4ff', extra: 'none'
    },
    {
      id: 'worker',
      name: '노가다',
      desc: '안전모 · 형광 조끼',
      price: SKIN_PRICE,
      board: '#f59e0b', tip: '#1f2937', jacket: '#d9f927', stripe: '#cbd5e1',
      cape: '#facc15', helmet: '#facc15', goggle: '#111827', pants: '#2563eb',
      skin: '#f2c29b', trail: '#fde047', extra: 'worker'
    },
    {
      id: 'office',
      name: '직장인',
      desc: '블랙 슈트 · 넥타이',
      price: SKIN_PRICE,
      board: '#334155', tip: '#94a3b8', jacket: '#111827', stripe: '#e5e7eb',
      cape: '#374151', helmet: '#1f2937', goggle: '#0f172a', pants: '#111827',
      skin: '#ffd7b5', trail: '#cbd5e1', extra: 'office'
    },
    {
      id: 'barista',
      name: '자영업자',
      desc: '멜빵 · 커피 한 잔',
      price: SKIN_PRICE,
      board: '#92400e', tip: '#fef3c7', jacket: '#d6b48a', stripe: '#78350f',
      cape: '#78350f', helmet: '#3f2e21', goggle: '#451a03', pants: '#3b4252',
      skin: '#ffd7b5', trail: '#fde68a', extra: 'barista'
    },
    {
      id: 'ice_queen',
      name: '겨울여왕',
      desc: '얼음 망토',
      price: SKIN_PRICE,
      board: '#8be9fd', tip: '#ffffff', jacket: '#4dc9f6', stripe: '#e0fbff',
      cape: '#c8f4ff', helmet: '#ffe066', goggle: '#ffffff', pants: '#3b82b6',
      skin: '#ffe6d5', trail: '#b8f2ff', extra: 'none'
    },
    {
      id: 'web_hero',
      name: '거미타이즈',
      desc: '레드/블루 수트',
      price: SKIN_PRICE,
      board: '#ff2e43', tip: '#1e50b8', jacket: '#e62235', stripe: '#1e50b8',
      cape: '#e62235', helmet: '#e62235', goggle: '#ffffff', pants: '#1e50b8',
      skin: '#e62235', trail: '#ffffff', extra: 'none'
    },
    {
      id: 'green_giant',
      name: '초록 거인',
      desc: '파워 그린',
      price: SKIN_PRICE,
      board: '#8b3dff', tip: '#6bcb77', jacket: '#49b84d', stripe: '#2e7d32',
      cape: '#8b3dff', helmet: '#1c1f24', goggle: '#2e7d32', pants: '#6b3fa0',
      skin: '#57cc59', trail: '#7dff84', extra: 'none'
    },
    {
      id: 'thunder_god',
      name: '망치왕',
      desc: '붉은 망토 · 번개',
      price: SKIN_PRICE,
      board: '#b0b8c8', tip: '#ffd93d', jacket: '#2c3e55', stripe: '#ffd93d',
      cape: '#d92626', helmet: '#c8d1dc', goggle: '#5ce1e6', pants: '#1b2230',
      skin: '#ffd7b5', trail: '#ffe45e', extra: 'none'
    },
    {
      id: 'custom',
      name: '나만의 스킨',
      desc: '16×16 도트 제작',
      price: 2000,
      board: '#ffd93d', tip: '#ff595e', jacket: '#a78bfa', stripe: '#ffffff',
      cape: '#5ce1e6', helmet: '#1e2a4a', goggle: '#ffd93d', pants: '#1e2a4a',
      skin: '#ffd7b5', trail: '#e8f4ff', extra: 'custom'
    }
  ];

  // --- Custom 16x16 Pixel Skin Editor ---
  const EDITOR_COLORS = [
    '#0f172a', '#ffffff', '#ef4444', '#f97316', '#facc15',
    '#84cc16', '#22c55e', '#14b8a6', '#06b6d4', '#3b82f6',
    '#6366f1', '#a855f7', '#ec4899', '#f43f5e', '#78350f',
    '#d6b48a', '#ffd7b5', '#64748b', '#cbd5e1', 'ERASE'
  ];
  let editorColor = '#ef4444';
  let customPixels = Array(256).fill(null);
  let editorPainting = false;

  function loadCustomPixels() {
    customPixels = Array(256).fill(null);
    try {
      const raw = profile.customSkin || readStorage(getCustomSkinKey(currentUser ? currentUser.id : null));
      if (raw) {
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (Array.isArray(parsed) && parsed.length === 256) customPixels = parsed;
      }
    } catch (_) {}
  }

  function enforceLockedBoardPixels() {
    // Rows 14-15 are locked to the standard snowboard so hitbox & stance stay identical!
    for (let x = 0; x < 16; x++) {
      customPixels[14 * 16 + x] = null;
      customPixels[15 * 16 + x] = null;
    }
    for (let x = 2; x <= 13; x++) customPixels[14 * 16 + x] = '#ffd93d';
    customPixels[14 * 16 + 2] = '#ff595e';
    customPixels[14 * 16 + 13] = '#ff595e';
    for (let x = 3; x <= 12; x++) customPixels[15 * 16 + x] = '#1e2a4a';
    customPixels[14 * 16 + 5] = '#111827';
    customPixels[14 * 16 + 10] = '#111827';
  }

  function renderEditorCanvas() {
    if (!skinEditorCanvas) return;
    enforceLockedBoardPixels();
    const ectx = skinEditorCanvas.getContext('2d');
    const cell = 16;
    ectx.clearRect(0, 0, 256, 256);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const col = customPixels[y * 16 + x];
        if (col) {
          ectx.fillStyle = col;
          ectx.fillRect(x * cell, y * cell, cell, cell);
        } else {
          ectx.fillStyle = y >= 14 ? '#2b344d' : ((x + y) % 2 === 0 ? '#1f2b45' : '#182238');
          ectx.fillRect(x * cell, y * cell, cell, cell);
        }
        ectx.strokeStyle = y >= 14 ? 'rgba(255,217,61,0.32)' : 'rgba(255,255,255,0.09)';
        ectx.strokeRect(x * cell, y * cell, cell, cell);
      }
    }
    // Highlight divider above locked board zone
    ectx.strokeStyle = '#ffd93d';
    ectx.lineWidth = 2;
    ectx.beginPath();
    ectx.moveTo(0, 14 * cell);
    ectx.lineTo(256, 14 * cell);
    ectx.stroke();
    ectx.lineWidth = 1;
  }

  function paintEditorAt(clientX, clientY) {
    if (!skinEditorCanvas) return;
    const rect = skinEditorCanvas.getBoundingClientRect();
    const gx = Math.floor(((clientX - rect.left) / rect.width) * 16);
    const gy = Math.floor(((clientY - rect.top) / rect.height) * 16);
    if (gx < 0 || gx >= 16 || gy < 0 || gy >= 14) return; // Rows 14-15 locked!
    customPixels[gy * 16 + gx] = editorColor === 'ERASE' ? null : editorColor;
    renderEditorCanvas();
  }

  function initEditorUI() {
    if (!editorPalette || !skinEditorCanvas) return;
    editorPalette.innerHTML = '';
    for (const c of EDITOR_COLORS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pal-swatch' + (c === editorColor ? ' active' : '');
      if (c === 'ERASE') {
        btn.style.background = '#334155';
        btn.textContent = '✕';
        btn.title = '지우개';
      } else {
        btn.style.background = c;
      }
      btn.addEventListener('click', () => {
        editorColor = c;
        editorPalette.querySelectorAll('.pal-swatch').forEach((el) => el.classList.remove('active'));
        btn.classList.add('active');
      });
      editorPalette.appendChild(btn);
    }

    skinEditorCanvas.addEventListener('pointerdown', (e) => {
      editorPainting = true;
      paintEditorAt(e.clientX, e.clientY);
    });
    window.addEventListener('pointermove', (e) => {
      if (editorPainting) paintEditorAt(e.clientX, e.clientY);
    });
    window.addEventListener('pointerup', () => { editorPainting = false; });

    if (btnEditorClear) {
      btnEditorClear.addEventListener('click', () => {
        customPixels = Array(256).fill(null);
        enforceLockedBoardPixels();
        renderEditorCanvas();
      });
    }
    if (btnEditorCancel) {
      btnEditorCancel.addEventListener('click', () => {
        editorScreen.classList.add('hidden');
      });
    }
    if (btnEditorSave) {
      btnEditorSave.addEventListener('click', () => {
        profile.customSkin = JSON.stringify(customPixels);
        profile.selected = 'custom';
        writeStorage(getCustomSkinKey(currentUser ? currentUser.id : null), profile.customSkin);
        saveProfile(profile);
        sfxClear();
        editorScreen.classList.add('hidden');
        renderShop();
      });
    }
  }

  function openSkinEditor() {
    loadCustomPixels();
    // Seed simple template if upper body is completely blank
    if (customPixels.slice(0, 14 * 16).every((v) => !v)) {
      for (let x = 6; x <= 9; x++) for (let y = 3; y <= 6; y++) customPixels[y * 16 + x] = '#ffd7b5';
      for (let x = 5; x <= 10; x++) for (let y = 7; y <= 12; y++) customPixels[y * 16 + x] = '#5ce1e6';
      customPixels[13 * 16 + 6] = '#1e2a4a';
      customPixels[13 * 16 + 9] = '#1e2a4a';
    }
    enforceLockedBoardPixels();
    renderEditorCanvas();
    editorScreen.classList.remove('hidden');
  }

  function loadProfile(userId = null) {
    try {
      const raw = readStorage(getProfileKey(userId));
      if (raw) {
        const p = JSON.parse(raw);
        if (p && typeof p.coins === 'number' && Array.isArray(p.unlocked)) {
          return {
            coins: Math.max(0, Math.floor(p.coins)),
            unlocked: Array.from(new Set(['basic', ...p.unlocked])),
            selected: p.selected || 'basic',
            customSkin: p.customSkin || null
          };
        }
      }
    } catch (_) {}
    return defaultProfile();
  }

  // --- Supabase Client (Auth + Cloud Profile Sync) ---
  const SUPABASE_URL = 'https://yyrgitsttxfyvspmyxuq.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_Nb6LGPF3jpfnhZgiklZJlw_35KeaEPj';
  const sb = window.supabase && typeof window.supabase.createClient === 'function'
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)
    : null;
  let currentUser = null;
  let lastLoadedUserId = null;

  function saveProfile(p) {
    writeStorage(getProfileKey(currentUser ? currentUser.id : null), JSON.stringify(p));
    if (sb && currentUser) {
      syncProfileToCloud(p, currentUser).catch(() => {});
    }
  }

  async function syncProfileToCloud(p, userOverride) {
    const u = userOverride || currentUser;
    if (!sb || !u) return false;
    const displayName = (
      (u.user_metadata && (u.user_metadata.full_name || u.user_metadata.name)) ||
      (u.email ? u.email.split('@')[0] : '')
    ).slice(0, 40);
    const { error } = await sb.from('profiles').upsert({
      user_id: u.id,
      display_name: displayName,
      coins: Math.max(0, Math.floor(p.coins)),
      unlocked_skins: Array.isArray(p.unlocked) ? p.unlocked : ['basic'],
      selected_skin: p.selected || 'basic',
      custom_skin: p.customSkin || null,
      updated_at: new Date().toISOString()
    }, { onConflict: 'user_id' });
    return !error;
  }

  async function loadAndMergeCloudProfile(user) {
    if (!sb || !user) return;
    const uid = user.id;
    const { data, error } = await sb
      .from('profiles')
      .select('display_name, coins, unlocked_skins, selected_skin, custom_skin')
      .eq('user_id', uid)
      .maybeSingle();

    // Abort if user switched/logged out during async fetch
    if (!currentUser || currentUser.id !== uid) return;
    if (error) return;

    if (data) {
      // Trust server account data strictly (never copy another account's local profile!)
      const serverUnlocked = Array.from(new Set([
        'basic',
        ...(Array.isArray(data.unlocked_skins) ? data.unlocked_skins : [])
      ]));
      profile = {
        coins: Math.max(0, Math.floor(Number(data.coins) || 0)),
        unlocked: serverUnlocked,
        selected: serverUnlocked.includes(data.selected_skin) ? data.selected_skin : 'basic',
        customSkin: data.custom_skin || null
      };
    } else {
      // Brand-new account: load its own per-user local cache or clean default (NO cross-account copy!)
      profile = loadProfile(uid);
      await syncProfileToCloud(profile, user);
    }
    if (!currentUser || currentUser.id !== uid) return;
    loadCustomPixels();
    writeStorage(getProfileKey(uid), JSON.stringify(profile));
    if (profile.customSkin) writeStorage(getCustomSkinKey(uid), profile.customSkin);
    updateCoinUI();
    if (shopScreen && !shopScreen.classList.contains('hidden')) renderShop();
  }

  function updateAuthUI() {
    if (!btnGoogleLogin || !authUserRow) return;
    if (currentUser) {
      const label = (
        (currentUser.user_metadata && (currentUser.user_metadata.name || currentUser.user_metadata.full_name)) ||
        currentUser.email ||
        '구글 계정'
      );
      btnGoogleLogin.classList.add('hidden');
      authUserRow.classList.remove('hidden');
      authUserName.textContent = `☁ ${label} (동기화됨)`;
      if (guestNote) guestNote.classList.add('hidden');
      if (shopNote) shopNote.textContent = '☁ 구글 계정으로 코인·스킨이 실시간 클라우드 저장 중!';
      if (nicknameInput && !readStorage('slope_ski_last_nick')) {
        writeStorage('slope_ski_last_nick', normalizeNickname(label));
      }
      const btnAdminLogsEl = document.getElementById('btn-admin-logs');
      if (btnAdminLogsEl) btnAdminLogsEl.classList.toggle('hidden', !isAdminUser());
      const btnTestRunEl = document.getElementById('btn-test-run');
      if (btnTestRunEl) btnTestRunEl.classList.toggle('hidden', !isAdminUser());
    } else {
      btnGoogleLogin.classList.remove('hidden');
      authUserRow.classList.add('hidden');
      if (guestNote) guestNote.classList.remove('hidden');
      if (shopNote) shopNote.textContent = '점수의 10%가 코인으로 적립됩니다! (로그인하면 기기 간 자동 동기화)';
      const btnAdminLogsEl = document.getElementById('btn-admin-logs');
      if (btnAdminLogsEl) btnAdminLogsEl.classList.add('hidden');
      const btnTestRunEl = document.getElementById('btn-test-run');
      if (btnTestRunEl) btnTestRunEl.classList.add('hidden');
    }
  }

  function scheduleCloudProfileLoad(user) {
    if (!user || lastLoadedUserId === user.id) return;
    lastLoadedUserId = user.id;
    // Reset local state immediately to that user's isolated profile before async cloud fetch
    profile = loadProfile(user.id);
    loadCustomPixels();
    updateCoinUI();
    // Defer DB calls outside onAuthStateChange callback (avoids Supabase auth deadlock!)
    setTimeout(() => {
      if (currentUser && currentUser.id === user.id) {
        loadAndMergeCloudProfile(user).catch(() => {});
      }
    }, 0);
  }

  async function initAuth() {
    if (!sb) return;
    const { data } = await sb.auth.getSession();
    currentUser = data && data.session ? data.session.user : null;
    updateAuthUI();
    if (currentUser) {
      scheduleCloudProfileLoad(currentUser);
    }
    sb.auth.onAuthStateChange((_event, session) => {
      const nextUser = session && session.user ? session.user : null;
      const prevId = currentUser ? currentUser.id : null;
      currentUser = nextUser;
      updateAuthUI();
      if (nextUser) {
        if (nextUser.id !== prevId) scheduleCloudProfileLoad(nextUser);
      } else {
        lastLoadedUserId = null;
        profile = loadProfile(null);
        loadCustomPixels();
        updateCoinUI();
        if (shopScreen && !shopScreen.classList.contains('hidden')) renderShop();
      }
    });
  }

  if (btnGoogleLogin) {
    btnGoogleLogin.addEventListener('click', async () => {
      if (!sb) {
        alert('인증 모듈을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.');
        return;
      }
      const redirectTo = window.location.origin + window.location.pathname;
      const { error } = await sb.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo }
      });
      if (error) {
        alert('구글 로그인 설정이 아직 완료되지 않았습니다.\n(Supabase Dashboard → Authentication → Providers → Google 활성화 필요)');
      }
    });
  }

  if (btnLogout) {
    btnLogout.addEventListener('click', async () => {
      if (!sb) return;
      await sb.auth.signOut();
      currentUser = null;
      lastLoadedUserId = null;
      profile = loadProfile(null);
      loadCustomPixels();
      updateAuthUI();
      updateCoinUI();
      if (shopScreen && !shopScreen.classList.contains('hidden')) renderShop();
    });
  }

  initAuth();

  let profile = loadProfile(null);
  loadCustomPixels();
  initEditorUI();
  function getActiveSkin() {
    return SKINS.find((s) => s.id === profile.selected) || SKINS[0];
  }

  function updateCoinUI() {
    if (titleCoins) titleCoins.textContent = String(profile.coins);
    if (shopCoins) shopCoins.textContent = String(profile.coins);
  }
  updateCoinUI();

  function drawSkinCharacter(targetCtx, sk, flutter = 0) {
    // Custom 16x16 user-drawn pixel skin (board locked identical to all skins!)
    if (sk.extra === 'custom' && customPixels.slice(0, 14 * 16).some(Boolean)) {
      const px = 3.6;
      const ox = -8 * px;
      const oy = -15.5 * px;
      for (let y = 0; y < 14; y++) {
        for (let x = 0; x < 16; x++) {
          const col = customPixels[y * 16 + x];
          if (!col) continue;
          targetCtx.fillStyle = col;
          targetCtx.fillRect(ox + x * px, oy + y * px, px + 0.3, px + 0.3);
        }
      }
      // Identical fixed snowboard + bindings on every skin
      targetCtx.lineWidth = 2.2;
      targetCtx.strokeStyle = '#0f172a';
      targetCtx.fillStyle = '#ffd93d';
      targetCtx.fillRect(-26, -7, 52, 7);
      targetCtx.fillStyle = '#ff595e';
      targetCtx.fillRect(20, -11, 8, 7);
      targetCtx.fillRect(-28, -11, 7, 6);
      targetCtx.strokeRect(-26, -7, 52, 7);
      targetCtx.fillStyle = '#111827';
      targetCtx.fillRect(-12, -12, 8, 6);
      targetCtx.fillRect(5, -12, 8, 6);
      return;
    }

    // High-detail outlined pixel-art snowboarder (easy to see even zoomed out!)
    const ol = '#0f172a';
    targetCtx.lineWidth = 2.2;
    targetCtx.strokeStyle = ol;

    // 1. Dynamic flowing cape / scarf (behind body)
    targetCtx.fillStyle = sk.cape;
    targetCtx.fillRect(-30, -37 + flutter * 0.4, 20, 7);
    targetCtx.fillRect(-38, -35 + flutter, 10, 6);
    targetCtx.strokeRect(-30, -37 + flutter * 0.4, 20, 7);

    // 2. Back arm & glove (balancing pose)
    targetCtx.fillStyle = sk.jacket;
    targetCtx.fillRect(-19, -35, 10, 6);
    targetCtx.strokeRect(-19, -35, 10, 6);
    targetCtx.fillStyle = sk.pants;
    targetCtx.fillRect(-23, -36, 5, 7);

    // 3. Snowboard (thick outlined deck, curved nose & tail, center stripe)
    targetCtx.fillStyle = sk.board;
    targetCtx.fillRect(-26, -7, 52, 7);
    targetCtx.fillStyle = sk.tip;
    targetCtx.fillRect(20, -11, 8, 7);
    targetCtx.fillRect(-28, -11, 7, 6);
    targetCtx.strokeRect(-26, -7, 52, 7);
    // Bindings & snow boots
    targetCtx.fillStyle = '#111827';
    targetCtx.fillRect(-12, -12, 8, 6);
    targetCtx.fillRect(5, -12, 8, 6);

    // 4. Athletic bent snowboarding legs + knees
    targetCtx.fillStyle = sk.pants;
    targetCtx.fillRect(-11, -24, 8, 13);
    targetCtx.strokeRect(-11, -24, 8, 13);
    targetCtx.fillRect(4, -24, 8, 13);
    targetCtx.strokeRect(4, -24, 8, 13);

    // 5. Torso / Jacket with crisp outline & stripe
    targetCtx.fillStyle = sk.jacket;
    targetCtx.fillRect(-12, -41, 24, 19);
    targetCtx.strokeRect(-12, -41, 24, 19);
    targetCtx.fillStyle = sk.stripe;
    targetCtx.fillRect(-11, -31, 22, 4);

    // Extra job-skin pixel details
    if (sk.extra === 'worker') {
      targetCtx.fillStyle = '#e2e8f0';
      targetCtx.fillRect(-11, -26, 22, 3);
      targetCtx.fillRect(-8, -40, 4, 17);
      targetCtx.fillRect(4, -40, 4, 17);
    } else if (sk.extra === 'office') {
      targetCtx.fillStyle = '#f8fafc';
      targetCtx.fillRect(-4, -40, 8, 13);
      targetCtx.fillStyle = '#dc2626';
      targetCtx.fillRect(-1, -39, 3, 12);
    } else if (sk.extra === 'barista') {
      targetCtx.fillStyle = '#5c3416';
      targetCtx.fillRect(-8, -40, 4, 17);
      targetCtx.fillRect(4, -40, 4, 17);
      targetCtx.fillRect(-9, -29, 18, 11);
      // Little steaming coffee cup in front hand!
      targetCtx.fillStyle = '#fef3c7';
      targetCtx.fillRect(15, -36, 8, 9);
      targetCtx.strokeRect(15, -36, 8, 9);
      targetCtx.fillStyle = '#78350f';
      targetCtx.fillRect(16, -35, 6, 3);
      targetCtx.fillStyle = 'rgba(255,255,255,0.85)';
      targetCtx.fillRect(18, -42, 2, 4);
    }

    // 6. Front arm & glove
    targetCtx.fillStyle = sk.jacket;
    targetCtx.fillRect(9, -37, 10, 6);
    targetCtx.strokeRect(9, -37, 10, 6);
    targetCtx.fillStyle = sk.pants;
    targetCtx.fillRect(17, -38, 5, 7);

    // 7. Detailed Head, Face, Reflective Goggles & Helmet
    targetCtx.fillStyle = sk.skin;
    targetCtx.fillRect(-9, -56, 18, 15);
    targetCtx.strokeRect(-9, -56, 18, 15);
    // Reflective goggles with tiny white shine
    targetCtx.fillStyle = sk.goggle;
    targetCtx.fillRect(-1, -52, 12, 6);
    targetCtx.fillStyle = '#ffffff';
    targetCtx.fillRect(1, -51, 3, 2);
    // Helmet
    targetCtx.fillStyle = sk.helmet;
    targetCtx.fillRect(-11, -61, 22, 7);
    targetCtx.strokeRect(-11, -61, 22, 7);
    if (sk.extra === 'worker') {
      targetCtx.fillStyle = '#eab308';
      targetCtx.fillRect(-13, -55, 26, 3);
    } else if (sk.id === 'thunder_god') {
      // Little winged helmet highlight
      targetCtx.fillStyle = '#f8fafc';
      targetCtx.fillRect(-14, -64, 5, 5);
    } else if (sk.id === 'ice_queen') {
      // Little ice crown sparkle
      targetCtx.fillStyle = '#e0fbff';
      targetCtx.fillRect(-5, -65, 3, 4);
      targetCtx.fillRect(2, -65, 3, 4);
    }
  }

  function renderShop() {
    updateCoinUI();
    skinGrid.innerHTML = '';
    for (const sk of SKINS) {
      const owned = profile.unlocked.includes(sk.id);
      const equipped = profile.selected === sk.id;
      const card = document.createElement('div');
      card.className = 'skin-card' + (equipped ? ' equipped' : '');

      const btnLabel = equipped
        ? (sk.id === 'custom' ? '편집하기' : '장착 중')
        : owned ? '장착하기' : `${sk.price}C`;
      const btnCls = equipped ? 'skin-btn equipped' : owned ? 'skin-btn' : 'skin-btn buy';
      const disabledAttr = !owned && profile.coins < sk.price ? 'disabled' : '';

      card.innerHTML = `
        <div class="skin-swatch"><canvas class="skin-preview-canvas" width="78" height="68"></canvas></div>
        <div class="skin-name">${sk.name}</div>
        <div class="skin-desc">${sk.desc}</div>
        <button class="${btnCls}" type="button" ${disabledAttr}>${btnLabel}</button>
      `;

      // Render crisp live pixel preview of the character
      const pv = card.querySelector('canvas');
      if (pv) {
        const pctx = pv.getContext('2d');
        pctx.imageSmoothingEnabled = false;
        pctx.save();
        pctx.translate(42, 60);
        pctx.scale(0.84, 0.84);
        drawSkinCharacter(pctx, sk, 0);
        pctx.restore();
      }

      const btn = card.querySelector('button');
      btn.addEventListener('click', () => {
        if (sk.id === 'custom' && owned) {
          profile.selected = 'custom';
          saveProfile(profile);
          openSkinEditor();
          return;
        }
        if (owned) {
          profile.selected = sk.id;
          saveProfile(profile);
          sfxBonus();
          renderShop();
        } else if (profile.coins >= sk.price) {
          profile.coins -= sk.price;
          profile.unlocked.push(sk.id);
          profile.selected = sk.id;
          saveProfile(profile);
          sfxClear();
          renderShop();
          if (sk.id === 'custom') openSkinEditor();
        }
      });
      skinGrid.appendChild(card);
    }
  }

  // --- Optional Online Leaderboard Config (Supabase) ---
  const ONLINE_CONFIG = window.SLOPE_SKI_LEADERBOARD_CONFIG || {
    endpoint: 'https://yyrgitsttxfyvspmyxuq.supabase.co/rest/v1/scores',
    apiKey: 'sb_publishable_Nb6LGPF3jpfnhZgiklZJlw_35KeaEPj'
  };
  const STORAGE_KEY_PREFIX = 'slope_ski_lb_v2_';

  const DEFAULT_LEADERBOARD = {
    easy: [
      { name: '눈보라킹', score: 6450, ts: 1 },
      { name: '김민수', score: 5340, ts: 2 },
      { name: '서현', score: 4280, ts: 3 },
      { name: '보드초보', score: 3120, ts: 4 },
      { name: '지훈이', score: 2460, ts: 5 },
      { name: '설산러너', score: 1580, ts: 6 },
      { name: '스노우냥', score: 740, ts: 7 }
    ],
    normal: [
      { name: '트리플플립', score: 8650, ts: 1 },
      { name: '박수진', score: 6120, ts: 2 },
      { name: '도윤', score: 5090, ts: 3 },
      { name: '까마귀라이더', score: 4120, ts: 4 },
      { name: '하은이', score: 3240, ts: 5 },
      { name: '곰조심해', score: 1890, ts: 6 }
    ]
  };

  // --- State ---
  let dpr = 1;
  let viewW = window.innerWidth;
  let viewH = window.innerHeight;
  let state = 'title'; // title | playing | gameover
  let difficulty = 'easy';
  let soundOn = true;
  let audioCtx = null;

  const input = { left: false, center: false, right: false };
  const keyState = { left: false, right: false };
  const activePointers = new Map();

  let world = null;
  let player = null;
  let camera = { x: 0, y: 0, shake: 0, zoom: 1.0 };
  let particles = [];
  let popups = [];
  let snowFlakes = [];
  let stars = [];
  let birds = [];
  let elapsedTime = 0;
  let maxSpeedKmh = 0;
  let titleAnimTime = 0;
  let submittedEntryId = null;
  let feverTrail = [];
  let bgmTimer = null;
  let bgmStep = 0;
  let currentBgmTempo = 175;
  let paused = false;
  let bestScore = 0;
  let passedBest = false;
  let lbViewDiff = 'easy';
  const ALL_MAPS = ['snow', 'desert', 'volcano', 'neon', 'moon'];
  const MAP_META = {
    snow: { icon: '❄', label: '설원', gravMult: 1.0, jumpMult: 1.0, shieldName: '얼음 보호막!', rushName: '무지개 광속 질주!', ground: ['#2d3f5e', '#1c2a44'], top: ['#eef6ff', '#c4daf0'], band: ['#b9d8f2', '#8aa8c8'], flake: 'rgba(255,255,255,' },
    desert: { icon: '🏜', label: '사막', gravMult: 1.0, jumpMult: 1.0, shieldName: '생수 보호막!', rushName: '신기루 광속 질주!', ground: ['#b46f38', '#5c3c24'], top: ['#f6d28b', '#c29b61'], band: ['#dfb062', '#967140'], flake: 'rgba(246,210,139,' },
    volcano: { icon: '🌋', label: '화산', gravMult: 1.0, jumpMult: 1.0, shieldName: '냉각수 보호막!', rushName: '마그마 부스터!', ground: ['#3b1d1d', '#241111'], top: ['#6b4238', '#422822'], band: ['#ff5a1f', '#b91c1c'], flake: 'rgba(255,140,66,' },
    neon: { icon: '🌃', label: '네온', gravMult: 1.0, jumpMult: 1.0, shieldName: '네온 실드!', rushName: '하이퍼 질주!', ground: ['#1a1033', '#0f0a21'], top: ['#4c1d95', '#2e1065'], band: ['#22d3ee', '#06b6d4'], flake: 'rgba(92,225,230,' },
    moon: { icon: '🌕', label: '달', gravMult: 0.72, jumpMult: 0.85, shieldName: '산소통 보호막!', rushName: '워프 드라이브!', ground: ['#334155', '#1e293b'], top: ['#cbd5e1', '#94a3b8'], band: ['#94a3b8', '#64748b'], flake: 'rgba(226,232,240,' }
  };
  let selectedMapMode = readStorage('slope_ski_map_mode', 'random') || 'random';
  let currentMapTheme = 'snow';
  let mapDeck = [];
  function pickNextMap() {
    if (selectedMapMode !== 'random' && MAP_META[selectedMapMode]) return selectedMapMode;
    if (mapDeck.length === 0) {
      mapDeck = [...ALL_MAPS].sort(() => Math.random() - 0.5);
      if (mapDeck[mapDeck.length - 1] === currentMapTheme && mapDeck.length > 1) {
        mapDeck.unshift(mapDeck.pop());
      }
    }
    return mapDeck.pop();
  }
  function getMapGrav() {
    return GRAVITY * (MAP_META[currentMapTheme] ? MAP_META[currentMapTheme].gravMult : 1.0);
  }
  function getMapJumpScale() {
    return MAP_META[currentMapTheme] ? MAP_META[currentMapTheme].jumpMult : 1.0;
  }

  let ghostEnabled = readStorage('slope_ski_ghost') === '1';
  let finishSeq = null; // { timer, fireworkCooldown } for goal slow-mo + zoom + fireworks!
  let camFocusYSmooth = null;
  let testMode = false;
  let testInvuln = true;
  let tutActive = false;
  let tutAwaitJump = false;
  let tutOnJump = null;
  let tutSlowTimer = 0; // Slow-motion window so player times their own jump!
  let tutLiveTarget = null; // { x, y, r, endX, timer, isLanding } for non-blocking live tip!
  let tutFlags = { introDone: false, obsShown: false, r1Shown: false, r2Shown: false, gapShown: false, cliffShown: false, landShown: false, itemShown: false, roofShown: false, doneCardShown: false };
  const TUT_STORAGE_KEY = 'slope_ski_tutorial_done';
  let burnBorderEl = document.getElementById('burn-border');
  let ghostData = null; // { name, x, yOff, angle, hit, score, skinId, replay: [...] }
  let ghostFrames = []; // recorded [t_ms, x, dy, angle_cdeg, hit]
  let ghostRecordTimer = 0;
  let lastTime = 0;
  let animTick = 0;

  const SLIDER_MODES = ['random', 'snow', 'desert', 'volcano', 'neon', 'moon'];
  let runSeq = 0;
  let currentRunId = 0;
  let runEnded = false;
  let isTutorialRun = false;
  let selectedDiff = readStorage('slope_ski_sel_diff') === 'normal' ? 'normal' : 'easy';
  let registeredRunNick = null; // Must register on leaderboard first before posting in community!

  function updateDiffUI() {
    if (btnEasy) btnEasy.classList.toggle('selected', selectedDiff === 'easy');
    if (btnNormal) btnNormal.classList.toggle('selected', selectedDiff === 'normal');
  }
  updateDiffUI();

  function updateMapSliderUI() {
    const idx = Math.max(0, SLIDER_MODES.indexOf(selectedMapMode));
    if (mapSlider) mapSlider.value = String(idx);
    if (mapSliderName) {
      if (selectedMapMode === 'random') {
        mapSliderName.textContent = '🎲 랜덤';
      } else {
        const m = MAP_META[selectedMapMode] || MAP_META.snow;
        mapSliderName.textContent = `${m.icon} ${m.label}`;
      }
    }
    const ticks = document.querySelectorAll('.map-slider-ticks span');
    ticks.forEach((sp, i) => sp.classList.toggle('active', i === idx));
    // Live preview map theme right behind the title panel!
    if (selectedMapMode !== 'random' && MAP_META[selectedMapMode]) {
      currentMapTheme = selectedMapMode;
    } else {
      currentMapTheme = 'snow';
    }
  }
  updateMapSliderUI();

  if (mapSlider) {
    mapSlider.addEventListener('input', () => {
      const idx = Math.max(0, Math.min(SLIDER_MODES.length - 1, Number(mapSlider.value) || 0));
      selectedMapMode = SLIDER_MODES[idx];
      writeStorage('slope_ski_map_mode', selectedMapMode);
      updateMapSliderUI();
      if (soundOn && state === 'title') {
        ensureAudio();
        startBGM();
      }
    });
  }
  document.querySelectorAll('.map-slider-ticks span').forEach((sp) => {
    sp.addEventListener('click', () => {
      const idx = Number(sp.dataset.idx) || 0;
      selectedMapMode = SLIDER_MODES[idx] || 'random';
      writeStorage('slope_ski_map_mode', selectedMapMode);
      updateMapSliderUI();
    });
  });

  if (chkGhost) {
    chkGhost.checked = ghostEnabled;
    chkGhost.addEventListener('change', () => {
      ghostEnabled = chkGhost.checked;
      writeStorage('slope_ski_ghost', ghostEnabled ? '1' : '0');
    });
  }

  // --- Community Posts (Supabase public.community_posts) ---
  const COMMUNITY_ENDPOINT = 'https://yyrgitsttxfyvspmyxuq.supabase.co/rest/v1/community_posts';

  async function fetchCommunityPosts() {
    try {
      const res = await fetch(`${COMMUNITY_ENDPOINT}?order=created_at.desc&limit=40`, {
        headers: buildAuthHeaders()
      });
      if (res.ok) {
        const rows = await res.json();
        if (Array.isArray(rows)) return rows;
      }
    } catch (_) {}
    return [{ nickname: '운영자', message: '슬로프 스키 커뮤니티! 피드백을 남겨주세요.', created_at: new Date().toISOString() }];
  }

  async function postCommunityMessage(nickname, message) {
    try {
      const res = await fetch(COMMUNITY_ENDPOINT, {
        method: 'POST',
        headers: buildAuthHeaders({
          'Content-Type': 'application/json',
          Prefer: 'return=representation'
        }),
        body: JSON.stringify({ nickname: nickname.slice(0, 8), message: message.slice(0, 120) })
      });
      if (res.ok) return true;
    } catch (_) {}
    return false;
  }

  function formatPostTime(iso) {
    try {
      const d = new Date(iso);
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      const hh = String(d.getHours()).padStart(2, '0');
      const mi = String(d.getMinutes()).padStart(2, '0');
      return `${mm}/${dd} ${hh}:${mi}`;
    } catch (_) { return ''; }
  }

  function isAdminUser() {
    return !!(currentUser && currentUser.email && currentUser.email.toLowerCase() === 'hyt1218@gmail.com');
  }

  async function deleteCommunityPost(id) {
    if (!sb || !isAdminUser()) return false;
    const { error } = await sb.from('community_posts').delete().eq('id', id);
    return !error;
  }

  function renderCommunityPosts(rows) {
    if (!communityList) return;
    communityList.innerHTML = '';
    if (!rows.length) {
      communityList.innerHTML = '<li><div class="comm-meta"><span class="comm-name">안내</span></div><div class="comm-text">첫 한마디를 남겨보세요!</div></li>';
      return;
    }
    const admin = isAdminUser();
    for (const r of rows) {
      const li = document.createElement('li');
      const meta = document.createElement('div');
      meta.className = 'comm-meta';
      meta.innerHTML = `
        <span class="comm-name">${escapeHtml(r.nickname || 'USER')}</span>
        <span class="comm-time">${formatPostTime(r.created_at)}</span>
      `;
      if (admin && r.id) {
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'comm-del-btn';
        del.textContent = '삭제';
        del.addEventListener('click', async () => {
          if (await deleteCommunityPost(r.id)) {
            const refreshed = await fetchCommunityPosts();
            renderCommunityPosts(refreshed);
          }
        });
        meta.appendChild(del);
      }
      const txt = document.createElement('div');
      txt.className = 'comm-text';
      txt.textContent = r.message || '';
      li.appendChild(meta);
      li.appendChild(txt);
      communityList.appendChild(li);
    }
  }

  // Strengthened profanity / abuse filter (strips spaces, symbols & zero-width chars!)
  const BAD_WORDS = [
    '시발', '씨발', '씨팔', '시팔', 'ㅅㅂ', 'ㅆㅂ', 'ㅅㅍ', 'ㅆㅍ', '병신', 'ㅂㅅ',
    '개새끼', '개새', '새끼', 'ㅅㄲ', '지랄', 'ㅈㄹ', '존나', 'ㅈㄴ', '졸라',
    '꺼져', '닥쳐', '미친', '보지', '자지', '섹스', '섹쓰', 'ㅅㅅ', '야동', '야설',
    '창녀', '걸레', '느금', '엠창', '니애미', '애미', '애비', '좆', 'ㅈ같은', '씹',
    'fuck', 'shit', 'bitch', 'asshole', 'dick', 'pussy', 'porn', 'sex', 'nigger', 'slut', 'whore'
  ];
  function isBadNickname(raw) {
    const clean = String(raw || '')
      .normalize('NFC')
      .toLowerCase()
      .replace(/[\s._\-~`!@#$%^&*()+=[\]{}|;:'",<>?/\\0-9\u200B-\u200D\uFEFF]/g, '');
    return BAD_WORDS.some((w) => clean.includes(w));
  }

  // --- Audio (8-bit Web Audio SFX) ---
  function ensureAudio() {
    if (!soundOn) return null;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(freqStart, freqEnd, duration, type = 'square', gainVal = 0.08) {
    const ac = ensureAudio();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  function sfxJump() { playTone(260, 560, 0.14, 'square', 0.08); }
  function sfxRamp(tier = 1) {
    const end = tier === 3 ? 1120 : tier === 2 ? 980 : 840;
    playTone(280 + tier * 40, end, 0.20 + tier * 0.04, 'triangle', 0.11);
  }
  function sfxFlip(n) { playTone(440 + n * 110, 660 + n * 140, 0.12, 'square', 0.07); }
  function sfxLand() { playTone(160, 80, 0.08, 'triangle', 0.08); }
  function sfxEdgeLand() { playTone(220, 120, 0.16, 'sawtooth', 0.07); }
  function sfxBonus() {
    playTone(660, 660, 0.07, 'square', 0.07);
    setTimeout(() => playTone(880, 990, 0.12, 'square', 0.07), 70);
  }
  function sfxHit() { playTone(180, 55, 0.22, 'sawtooth', 0.11); }
  function sfxFall() { playTone(340, 75, 0.45, 'sawtooth', 0.1); }
  function sfxCoin() { playTone(880, 1320, 0.09, 'square', 0.05); }
  function sfxIce() { playTone(520, 980, 0.16, 'sine', 0.06); }
  function sfxClear() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((f, i) => {
      setTimeout(() => playTone(f, f, 0.14, 'square', 0.08), i * 95);
    });
  }

  // Mobile haptic feedback (silently no-ops on desktop / unsupported browsers)
  function haptic(pattern) {
    try {
      if (navigator && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch (_) {}
  }

  // --- Multi-Channel Dynamic Web Audio Soundtrack (v26) ---
  // Inspired by classic downhill/arcade games: warm filtered synths, chord pads,
  // driving bass, noise-based percussion, and subtle echo/delay for space & snow!
  let bgmBus = null;
  let bgmDelay = null;
  let bgmDelayGain = null;
  let bgmFilter = null;
  let noiseBuf = null;
  let currentBgmTrack = 'title';

  function getBgmBus(ac) {
    if (bgmBus && bgmBus.context === ac) return { bus: bgmBus, delay: bgmDelayGain, filter: bgmFilter };
    bgmFilter = ac.createBiquadFilter();
    bgmFilter.type = 'lowpass';
    bgmFilter.frequency.value = 3200;
    bgmFilter.Q.value = 0.7;

    bgmBus = ac.createGain();
    bgmBus.gain.value = 0.55;

    bgmDelay = ac.createDelay(0.5);
    bgmDelay.delayTime.value = 0.24;
    bgmDelayGain = ac.createGain();
    bgmDelayGain.gain.value = 0.22;
    const delayFb = ac.createGain();
    delayFb.gain.value = 0.32;
    bgmDelay.connect(delayFb);
    delayFb.connect(bgmDelay);
    bgmDelay.connect(bgmDelayGain);
    bgmDelayGain.connect(ac.destination);

    bgmBus.connect(bgmFilter);
    bgmFilter.connect(ac.destination);
    bgmFilter.connect(bgmDelay);

    // Reusable noise buffer for drums / shakers
    const len = Math.floor(ac.sampleRate * 0.25);
    noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    return { bus: bgmBus, delay: bgmDelayGain, filter: bgmFilter };
  }

  function synthNote(ac, dest, freq, type, dur, vol, when, filterFreq) {
    if (!freq || freq <= 0) return;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, when);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, when + dur);
    if (filterFreq) {
      const f = ac.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(filterFreq, when);
      osc.connect(f);
      f.connect(g);
    } else {
      osc.connect(g);
    }
    g.connect(dest);
    osc.start(when);
    osc.stop(when + dur + 0.02);
  }

  function synthPad(ac, dest, freqs, dur, vol, when) {
    for (const freq of freqs) {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, when);
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(vol, when + dur * 0.22);
      g.gain.exponentialRampToValueAtTime(0.0008, when + dur);
      osc.connect(g);
      g.connect(dest);
      osc.start(when);
      osc.stop(when + dur + 0.03);
    }
  }

  function synthKick(ac, dest, when, vol = 0.13) {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, when);
    osc.frequency.exponentialRampToValueAtTime(42, when + 0.11);
    g.gain.setValueAtTime(vol, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.15);
    osc.connect(g);
    g.connect(dest);
    osc.start(when);
    osc.stop(when + 0.17);
  }

  function synthSnare(ac, dest, when, vol = 0.06, cutoff = 1800) {
    if (!noiseBuf) return;
    const src = ac.createBufferSource();
    src.buffer = noiseBuf;
    const f = ac.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(cutoff, when);
    f.Q.value = 0.8;
    const g = ac.createGain();
    g.gain.setValueAtTime(vol, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.11);
    src.connect(f);
    f.connect(g);
    g.connect(dest);
    src.start(when);
    src.stop(when + 0.12);
  }

  function synthHat(ac, dest, when, vol = 0.028, dur = 0.045) {
    if (!noiseBuf) return;
    const src = ac.createBufferSource();
    src.buffer = noiseBuf;
    const f = ac.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.setValueAtTime(6200, when);
    const g = ac.createGain();
    g.gain.setValueAtTime(vol, when);
    g.gain.exponentialRampToValueAtTime(0.0008, when + dur);
    src.connect(f);
    f.connect(g);
    g.connect(dest);
    src.start(when);
    src.stop(when + dur + 0.01);
  }

  // Note frequency helper (MIDI -> Hz)
  const nz = (m) => (m ? 440 * Math.pow(2, (m - 69) / 12) : 0);

  // 7 distinct 16-step (or 32-step) tracks
  const BGM_TRACKS = {
    // Cozy winter arcade lounge for Title Screen
    title: {
      tempo: 205, cutoff: 2600, delay: 0.28, leadType: 'triangle', leadVol: 0.075, bassVol: 0.085,
      mel:  [72, 0, 76, 79, 0, 76, 74, 0, 71, 0, 74, 79, 0, 76, 72, 0, 69, 0, 72, 76, 0, 74, 72, 0, 71, 0, 74, 76, 79, 0, 76, 0],
      bass: [48, 0, 0, 0, 48, 0, 55, 0, 47, 0, 0, 0, 50, 0, 55, 0, 45, 0, 0, 0, 45, 0, 52, 0, 43, 0, 0, 0, 50, 0, 55, 0],
      chords: [[60, 64, 67, 71], [59, 62, 67, 71], [57, 60, 64, 67], [55, 59, 62, 67]],
      kick:  [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0],
      snare: [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,1,0],
      hat:   [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,1,0]
    },
    // Upbeat victory Rhodes-like groove for Leaderboard / Result Screen
    leaderboard: {
      tempo: 215, cutoff: 2800, delay: 0.24, leadType: 'sine', leadVol: 0.085, bassVol: 0.09,
      mel:  [76, 0, 79, 81, 0, 79, 76, 0, 74, 0, 76, 79, 0, 74, 72, 0, 72, 0, 76, 79, 0, 81, 84, 0, 83, 0, 79, 76, 74, 0, 72, 0],
      bass: [48, 0, 55, 0, 48, 0, 52, 0, 50, 0, 57, 0, 50, 0, 55, 0, 45, 0, 52, 0, 45, 0, 52, 0, 43, 0, 50, 0, 55, 0, 47, 0],
      chords: [[60, 64, 67, 71], [62, 65, 69, 72], [57, 60, 64, 67], [55, 59, 62, 65]],
      kick:  [1,0,0,0, 0,0,1,0, 1,0,0,0, 0,0,0,0],
      snare: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
      hat:   [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0]
    },
    // Snow: warm sparkling major downhill melody (gentle sleigh-bell hats)
    snow: {
      tempo: 165, cutoff: 3400, delay: 0.28, leadType: 'triangle', leadVol: 0.09, bassVol: 0.10,
      mel:  [72, 0, 76, 79, 84, 79, 76, 0, 74, 0, 77, 81, 79, 77, 74, 0, 76, 0, 79, 84, 86, 84, 79, 0, 77, 76, 74, 72, 74, 0, 76, 0],
      bass: [48, 0, 55, 0, 48, 0, 55, 0, 50, 0, 57, 0, 50, 0, 55, 0, 45, 0, 52, 0, 45, 0, 52, 0, 41, 0, 48, 0, 43, 0, 55, 0],
      chords: [[60, 64, 67, 71], [62, 65, 69, 72], [57, 60, 64, 67], [53, 57, 60, 64]],
      kick:  [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,1,0],
      snare: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
      hat:   [1,1,1,0, 1,1,1,0, 1,1,1,0, 1,1,1,1]
    },
    // Desert: dry sunlit Phrygian Dominant (Hijaz) oud-like pluck + conga/shaker rhythm
    desert: {
      tempo: 162, cutoff: 2500, delay: 0.18, leadType: 'sawtooth', leadVol: 0.052, bassVol: 0.105,
      mel:  [69, 0, 70, 73, 74, 73, 70, 0, 69, 70, 73, 76, 74, 73, 70, 69, 74, 0, 76, 77, 76, 74, 73, 0, 70, 0, 73, 74, 73, 70, 69, 0],
      bass: [45, 0, 45, 52, 45, 0, 45, 52, 46, 0, 46, 53, 45, 0, 52, 0, 50, 0, 50, 57, 45, 0, 52, 0, 46, 0, 46, 50, 45, 0, 45, 0],
      chords: [[57, 61, 64], [58, 62, 65], [62, 65, 69], [57, 61, 64]],
      kick:  [1,0,0,1, 0,0,1,0, 1,0,0,1, 0,0,1,0],
      snare: [0,0,1,0, 0,1,0,0, 0,0,1,0, 1,0,0,1],
      hat:   [1,1,0,1, 1,0,1,1, 1,1,0,1, 1,0,1,1]
    },
    // Volcano: high-energy magma rush (driving rock-synth minor riff + double kick!)
    volcano: {
      tempo: 142, cutoff: 3800, delay: 0.12, leadType: 'sawtooth', leadVol: 0.058, bassVol: 0.115,
      mel:  [64, 64, 67, 64, 71, 69, 67, 0, 64, 64, 67, 72, 71, 69, 66, 0, 60, 60, 64, 67, 71, 67, 64, 0, 62, 62, 66, 69, 74, 71, 69, 66],
      bass: [40, 40, 40, 40, 43, 43, 47, 47, 40, 40, 40, 40, 48, 48, 47, 45, 36, 36, 36, 36, 43, 43, 40, 40, 38, 38, 38, 38, 42, 42, 47, 47],
      chords: [[52, 55, 59], [52, 55, 59], [48, 52, 55], [50, 54, 57]],
      kick:  [1,0,1,0, 1,0,0,1, 1,0,1,0, 1,0,1,0],
      snare: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,1],
      hat:   [1,1,1,1, 1,1,1,1, 1,1,1,1, 1,1,1,1]
    },
    // Neon City: classic OutRun synthwave (punchy octave bass + lush gated groove)
    neon: {
      tempo: 148, cutoff: 4200, delay: 0.25, leadType: 'sawtooth', leadVol: 0.052, bassVol: 0.11,
      mel:  [72, 0, 75, 79, 84, 0, 82, 79, 77, 0, 79, 82, 84, 0, 79, 75, 74, 0, 77, 81, 86, 0, 84, 81, 79, 0, 82, 84, 87, 0, 84, 79],
      bass: [36, 48, 36, 48, 36, 48, 36, 48, 41, 53, 41, 53, 41, 53, 41, 53, 38, 50, 38, 50, 38, 50, 38, 50, 43, 55, 43, 55, 43, 55, 43, 55],
      chords: [[60, 63, 67, 70], [53, 56, 60, 63], [58, 62, 65, 69], [55, 58, 62, 65]],
      kick:  [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
      snare: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
      hat:   [0,1,1,0, 0,1,1,0, 0,1,1,0, 0,1,1,1]
    },
    // Moon / Space: weightless Lydian cosmic void with lush echo & crystalline arps
    moon: {
      tempo: 225, cutoff: 2100, delay: 0.42, leadType: 'sine', leadVol: 0.08, bassVol: 0.085,
      mel:  [72, 0, 0, 78, 0, 0, 79, 0, 83, 0, 0, 79, 0, 76, 0, 0, 74, 0, 0, 78, 0, 0, 81, 0, 84, 0, 0, 81, 0, 79, 0, 0],
      bass: [48, 0, 0, 0, 0, 0, 0, 0, 43, 0, 0, 0, 0, 0, 0, 0, 45, 0, 0, 0, 0, 0, 0, 0, 41, 0, 0, 0, 0, 0, 0, 0],
      chords: [[60, 64, 67, 74], [55, 59, 62, 69], [57, 60, 64, 71], [53, 57, 60, 66]],
      kick:  [1,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
      snare: [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
      hat:   [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0]
    }
  };

  function getActiveBgmTrack() {
    if (state === 'title') {
      return selectedMapMode && selectedMapMode !== 'random' ? selectedMapMode : 'title';
    }
    if (state === 'gameover') return 'leaderboard';
    return BGM_TRACKS[currentMapTheme] ? currentMapTheme : 'snow';
  }

  function startBGM(tempoOverrideMs) {
    const trackKey = getActiveBgmTrack();
    const tr = BGM_TRACKS[trackKey] || BGM_TRACKS.snow;
    const tempoMs = typeof tempoOverrideMs === 'number' && tempoOverrideMs < 150 ? tempoOverrideMs : tr.tempo;
    if (bgmTimer && currentBgmTrack === trackKey && currentBgmTempo === tempoMs) return;
    stopBGM();
    if (!soundOn) return;
    currentBgmTrack = trackKey;
    currentBgmTempo = tempoMs;

    bgmTimer = setInterval(() => {
      if (!soundOn || paused) return;
      const ac = ensureAudio();
      if (!ac || ac.state === 'suspended') return;
      const now = ac.currentTime;
      const { bus, delay, filter } = getBgmBus(ac);

      const liveKey = getActiveBgmTrack();
      const t = BGM_TRACKS[liveKey] || BGM_TRACKS.snow;
      const intense = state === 'playing' && ((bestScore > 0 && player && player.score >= bestScore * 0.8) || (player && player.rainbowTimer > 0));
      filter.frequency.setTargetAtTime(intense ? Math.min(5400, t.cutoff + 1200) : t.cutoff, now, 0.08);
      delay.gain.setTargetAtTime(t.delay, now, 0.08);

      const idx32 = bgmStep % 32;
      const idx16 = bgmStep % 16;

      // 1. Lead melody (warmly filtered so no harsh "삐끼삐끼"!)
      const mMidi = t.mel[idx32];
      if (mMidi > 0) {
        const leadDur = liveKey === 'moon' ? 0.55 : liveKey === 'title' ? 0.28 : 0.16;
        synthNote(ac, bus, nz(mMidi), t.leadType, leadDur, t.leadVol * (intense ? 1.12 : 1), now, t.cutoff * 1.1);
      }

      // 2. Warm chord pad every 8 steps
      if (idx32 % 8 === 0) {
        const ch = t.chords[Math.floor(idx32 / 8) % t.chords.length];
        synthPad(ac, bus, ch.map(nz), (tempoMs * 8) / 1000 * 0.96, liveKey === 'moon' ? 0.032 : 0.022, now);
      }

      // 3. Driving bassline
      const bMidi = t.bass[idx32];
      if (bMidi > 0) {
        const bDur = liveKey === 'moon' ? 0.95 : liveKey === 'volcano' ? 0.12 : 0.2;
        synthNote(ac, bus, nz(bMidi), liveKey === 'volcano' || liveKey === 'neon' ? 'sawtooth' : 'triangle', bDur, t.bassVol, now, 520);
      }

      // 4. Percussion groove (kick / snare / hi-hat)
      if (t.kick[idx16]) synthKick(ac, bus, now, liveKey === 'volcano' ? 0.15 : 0.12);
      if (t.snare[idx16]) synthSnare(ac, bus, now, liveKey === 'desert' ? 0.055 : 0.062, liveKey === 'desert' ? 950 : 1900);
      if (t.hat[idx16] || (intense && idx16 % 2 === 1)) synthHat(ac, bus, now, intense ? 0.034 : 0.024, 0.04);

      bgmStep++;
    }, tempoMs);
  }

  function stopBGM() {
    if (bgmTimer) {
      clearInterval(bgmTimer);
      bgmTimer = null;
    }
  }

  // Try starting BGM immediately on load, plus unlock on first touch/click/key (browser autoplay policy)
  try { startBGM(); } catch (_) {}
  const unlockBgmOnce = () => {
    if (!soundOn) return;
    ensureAudio();
    startBGM();
    window.removeEventListener('pointerdown', unlockBgmOnce);
    window.removeEventListener('touchstart', unlockBgmOnce);
    window.removeEventListener('keydown', unlockBgmOnce);
  };
  window.addEventListener('pointerdown', unlockBgmOnce, { passive: true });
  window.addEventListener('touchstart', unlockBgmOnce, { passive: true });
  window.addEventListener('keydown', unlockBgmOnce, { passive: true });

  // --- Resize ---
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const wrap = document.getElementById('game-wrapper');
    const rect = wrap ? wrap.getBoundingClientRect() : null;
    viewW = Math.max(rect && rect.width ? rect.width : 0, window.innerWidth, document.documentElement.clientWidth || 0);
    viewH = Math.max(rect && rect.height ? rect.height : 0, window.innerHeight, document.documentElement.clientHeight || 0);
    canvas.width = Math.floor(viewW * dpr);
    canvas.height = Math.floor(viewH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 150));
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', resize);
  }
  resize();

  // --- Atmosphere setup ---
  function createSnowflakes() {
    snowFlakes = [];
    for (let i = 0; i < 65; i++) {
      snowFlakes.push({
        x: Math.random() * viewW,
        y: Math.random() * viewH,
        size: Math.random() < 0.7 ? 2 : 4,
        speedX: -45 - Math.random() * 55,
        speedY: 45 + Math.random() * 75,
        alpha: 0.4 + Math.random() * 0.5
      });
    }
  }

  function createStars() {
    stars = [];
    for (let i = 0; i < 55; i++) {
      stars.push({
        x: Math.random(),
        y: Math.random() * 0.56,
        size: Math.random() < 0.75 ? 2 : 3,
        phase: Math.random() * Math.PI * 2
      });
    }
  }

  function spawnBirdFlock() {
    const isCrow = getNightFactor(state === 'playing' ? elapsedTime : titleAnimTime) > 0.35;
    const baseY = 40 + Math.random() * (viewH * 0.28);
    const count = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < count; i++) {
      birds.push({
        x: viewW + 40 + i * 34 + Math.random() * 20,
        y: baseY + (Math.random() - 0.5) * 28,
        speed: 85 + Math.random() * 55,
        flapPhase: Math.random() * Math.PI * 2,
        isCrow,
        size: isCrow ? 1.15 : 1.0
      });
    }
  }

  createSnowflakes();
  createStars();

  // --- Day / Night Color Helpers ---
  function lerp(a, b, t) { return a + (b - a) * t; }
  function lerpColor(c1, c2, t) {
    const r = Math.round(lerp(c1[0], c2[0], t));
    const g = Math.round(lerp(c1[1], c2[1], t));
    const b = Math.round(lerp(c1[2], c2[2], t));
    return `rgb(${r},${g},${b})`;
  }

  // cyclePos: 0..1 (0.0 day, 0.38 sunset, 0.55 night, 0.85 dawn, 1.0 day)
  const SKY_STOPS = [
    { at: 0.0, top: [74, 144, 226], mid: [130, 190, 240], low: [208, 232, 250], mtn: [95, 132, 178], snow: [238, 246, 255] },
    { at: 0.26, top: [64, 128, 212], mid: [138, 186, 232], low: [224, 236, 248], mtn: [88, 122, 168], snow: [238, 246, 255] },
    { at: 0.40, top: [62, 54, 118], mid: [196, 98, 92], low: [252, 190, 120], mtn: [78, 66, 112], snow: [248, 224, 210] },
    { at: 0.54, top: [12, 18, 42], mid: [22, 34, 68], low: [44, 64, 108], mtn: [28, 42, 74], snow: [176, 200, 228] },
    { at: 0.78, top: [16, 24, 52], mid: [30, 46, 86], low: [56, 78, 124], mtn: [32, 48, 82], snow: [182, 206, 232] },
    { at: 0.90, top: [76, 78, 146], mid: [196, 132, 138], low: [248, 208, 168], mtn: [84, 88, 138], snow: [244, 234, 236] },
    { at: 1.0, top: [74, 144, 226], mid: [130, 190, 240], low: [208, 232, 250], mtn: [95, 132, 178], snow: [238, 246, 255] }
  ];

  function getCyclePos(t) {
    return ((t % DAY_CYCLE_SEC) + DAY_CYCLE_SEC) % DAY_CYCLE_SEC / DAY_CYCLE_SEC;
  }

  function getNightFactor(t) {
    const p = getCyclePos(t);
    if (p >= 0.48 && p <= 0.80) return 1;
    if (p > 0.34 && p < 0.48) return (p - 0.34) / 0.14;
    if (p > 0.80 && p < 0.94) return 1 - (p - 0.80) / 0.14;
    return 0;
  }

  function getTodLabel(t) {
    const p = getCyclePos(t);
    const meta = MAP_META[currentMapTheme] || MAP_META.snow;
    if (currentMapTheme === 'neon') return `${meta.icon} ${meta.label}`;
    if (currentMapTheme === 'moon') return `${meta.icon} ${meta.label}`;
    if (p < 0.32) return `${meta.icon} 낮`;
    if (p < 0.47) return `${meta.icon} 노을`;
    if (p < 0.84) return `${meta.icon} 밤`;
    return `${meta.icon} 새벽`;
  }

  const DESERT_STOPS = [
    { at: 0.0, top: [56, 138, 214], mid: [186, 208, 224], low: [248, 218, 160], mtn: [194, 138, 78], snow: [246, 206, 132] },
    { at: 0.28, top: [72, 126, 198], mid: [228, 186, 136], low: [252, 206, 138], mtn: [184, 124, 68], snow: [244, 198, 120] },
    { at: 0.42, top: [88, 44, 96], mid: [216, 98, 62], low: [252, 178, 92], mtn: [122, 62, 54], snow: [232, 164, 108] },
    { at: 0.56, top: [18, 16, 46], mid: [38, 30, 68], low: [78, 56, 92], mtn: [58, 42, 64], snow: [168, 136, 104] },
    { at: 0.82, top: [24, 22, 54], mid: [52, 42, 82], low: [96, 68, 98], mtn: [66, 48, 72], snow: [178, 146, 112] },
    { at: 1.0, top: [56, 138, 214], mid: [186, 208, 224], low: [248, 218, 160], mtn: [194, 138, 78], snow: [246, 206, 132] }
  ];
  const VOLCANO_STOPS = [
    { at: 0.0, top: [46, 18, 22], mid: [122, 36, 26], low: [232, 102, 42], mtn: [62, 24, 24], snow: [255, 114, 52] },
    { at: 0.5, top: [24, 10, 14], mid: [82, 22, 20], low: [176, 58, 32], mtn: [40, 16, 18], snow: [224, 78, 38] },
    { at: 1.0, top: [46, 18, 22], mid: [122, 36, 26], low: [232, 102, 42], mtn: [62, 24, 24], snow: [255, 114, 52] }
  ];
  const NEON_STOPS = [
    { at: 0.0, top: [12, 8, 36], mid: [34, 14, 72], low: [76, 29, 149], mtn: [28, 16, 62], snow: [34, 211, 238] },
    { at: 1.0, top: [12, 8, 36], mid: [34, 14, 72], low: [76, 29, 149], mtn: [28, 16, 62], snow: [232, 121, 249] }
  ];
  const MOON_STOPS = [
    { at: 0.0, top: [4, 6, 16], mid: [12, 18, 36], low: [24, 34, 58], mtn: [51, 65, 85], snow: [148, 163, 184] },
    { at: 1.0, top: [4, 6, 16], mid: [12, 18, 36], low: [24, 34, 58], mtn: [51, 65, 85], snow: [148, 163, 184] }
  ];

  function getSkyPalette(t) {
    const p = getCyclePos(t);
    const stops = currentMapTheme === 'desert' ? DESERT_STOPS
      : currentMapTheme === 'volcano' ? VOLCANO_STOPS
      : currentMapTheme === 'neon' ? NEON_STOPS
      : currentMapTheme === 'moon' ? MOON_STOPS
      : SKY_STOPS;
    let a = stops[0];
    let b = stops[1];
    for (let i = 0; i < stops.length - 1; i++) {
      if (p >= stops[i].at && p <= stops[i + 1].at) {
        a = stops[i];
        b = stops[i + 1];
        break;
      }
    }
    const span = Math.max(0.0001, b.at - a.at);
    const k = (p - a.at) / span;
    return {
      top: lerpColor(a.top, b.top, k),
      mid: lerpColor(a.mid, b.mid, k),
      low: lerpColor(a.low, b.low, k),
      mtn: lerpColor(a.mtn, b.mtn, k),
      snow: lerpColor(a.snow, b.snow, k)
    };
  }

  // --- Leaderboard Service (Online-ready + Local fallback) ---
  function loadLocalLeaderboard(diff) {
    const key = STORAGE_KEY_PREFIX + diff;
    try {
      const raw = readStorage(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (_) {}
    return DEFAULT_LEADERBOARD[diff].map((item) => ({ ...item }));
  }

  function saveLocalLeaderboard(diff, list) {
    const key = STORAGE_KEY_PREFIX + diff;
    try {
      writeStorage(key, JSON.stringify(list.slice(0, 50)));
    } catch (_) {}
  }

  function buildAuthHeaders(extra = {}) {
    const headers = { ...extra };
    if (ONLINE_CONFIG && ONLINE_CONFIG.apiKey) {
      headers.apikey = ONLINE_CONFIG.apiKey;
      if (!ONLINE_CONFIG.apiKey.startsWith('sb_publishable_')) {
        headers.Authorization = `Bearer ${ONLINE_CONFIG.apiKey}`;
      }
    }
    return headers;
  }

  async function fetchLeaderboard(diff) {
    if (ONLINE_CONFIG && ONLINE_CONFIG.endpoint) {
      try {
        const url = `${ONLINE_CONFIG.endpoint}?difficulty=eq.${encodeURIComponent(diff)}&order=score.desc,created_at.asc&limit=30`;
        const res = await fetch(url, {
          headers: buildAuthHeaders()
        });
        if (res.ok) {
          const rows = await res.json();
          if (Array.isArray(rows)) {
            lbModeBadge.textContent = '온라인 랭킹';
            return rows.map((r) => ({
              id: r.id || `${r.name}_${r.score}_${r.created_at}`,
              name: r.name || 'PLAYER',
              score: Number(r.score) || 0,
              skinId: r.skin_id || 'basic',
              ghostReplay: r.ghost_replay || null,
              ts: r.created_at ? new Date(r.created_at).getTime() : Date.now()
            }));
          }
        }
      } catch (_) {}
    }
    lbModeBadge.textContent = '로컬 랭킹 (오프라인)';
    return loadLocalLeaderboard(diff);
  }

  async function submitLeaderboardEntry(diff, nick, score) {
    const cleanNick = normalizeNickname(nick);
    const entry = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanNick,
      score,
      ts: Date.now()
    };

    if (ONLINE_CONFIG && ONLINE_CONFIG.endpoint) {
      try {
        const res = await fetch(ONLINE_CONFIG.endpoint, {
          method: 'POST',
          headers: buildAuthHeaders({
            'Content-Type': 'application/json',
            Prefer: 'return=representation'
          }),
          body: JSON.stringify({
            difficulty: diff,
            name: entry.name,
            score: entry.score,
            skin_id: profile.selected || 'basic',
            ghost_replay: ghostFrames.length > 5 ? JSON.stringify(ghostFrames) : null
          })
        });
        if (res.ok) {
          const saved = await res.json();
          const savedId = Array.isArray(saved) && saved[0] ? saved[0].id : entry.id;
          const refreshed = await fetchLeaderboard(diff);
          return { list: refreshed, highlightId: savedId, onlineSaved: true };
        }
      } catch (_) {}
    }

    const list = loadLocalLeaderboard(diff);
    list.push(entry);
    list.sort((a, b) => b.score - a.score || a.ts - b.ts);
    saveLocalLeaderboard(diff, list);
    return { list, highlightId: entry.id, onlineSaved: false };
  }

  // --- Streaming Procedural World (O(1) memory even for hours!) ---
  function initWorld(diff) {
    world = {
      diff,
      slopeRate: diff === 'easy' ? 0.21 : 0.25,
      finishX: COURSE_LENGTH[diff],
      nextFeatureX: 8400,
      lastDropX: -99999,
      noGapUntilX: 0,
      nextBgX: -220,
      idCounter: 1,
      gaps: [],
      ramps: [],
      obstacles: [],
      coins: [],
      powerups: [], // ice_potion, rainbow
      hearts: [],
      dropOffset: 0,
      drops: [], // { startX, amount } massive cliff drop steps!
      heartTargets: [],
      heartSpawned: [],
      icePatches: [],
      bgProps: [] // tree, bgHouse, bear
    };

    // Identical handcrafted teaching course for BOTH Easy & Normal:
    // 1) Sample obstacle -> 2) 1x ramp -> 3) 2x ramp -> 4) Sinkhole -> 5) Giant cliff!
    const startSpd = BASE_SPEED[diff];
    world.obstacles.push({
      id: world.idCounter++,
      type: 'gift',
      x: 640,
      w: 38,
      h: 34,
      hit: false,
      cleared: false
    });

    const r1 = { id: world.idCounter++, x: 1320, w: 140, h: 42, tier: 1, boost: -520, speedBoost: 1.05, used: false };
    world.ramps.push(r1);
    placeRampCoinArc(r1, r1.x + r1.w, getBaseSlopeY(r1.x + r1.w) - r1.h, startSpd * r1.speedBoost, r1.boost * getMapJumpScale());

    const r2 = { id: world.idCounter++, x: 2220, w: 164, h: 58, tier: 2, boost: -980, speedBoost: 1.08, used: false };
    world.ramps.push(r2);
    placeRampCoinArc(r2, r2.x + r2.w, getBaseSlopeY(r2.x + r2.w) - r2.h, startSpd * 1.04 * r2.speedBoost, r2.boost * getMapJumpScale());

    world.gaps.push({
      id: world.idCounter++,
      x: 3820,
      w: 135,
      type: 'sinkhole',
      cleared: false
    });

    // Giant cliff teaching drop
    world.drops.push({ startX: 4780, amount: 460 });
    world.dropOffset += 460;

    // Friendly early Ice Shield well AFTER giant cliff landing slope
    world.powerups.push({
      id: world.idCounter++,
      type: 'ice_potion',
      x: 6700,
      y: getBaseSlopeY(6700) - 34,
      got: false
    });

    // Teaching rideable cabin roof with plenty of flat runway after cliff landing!
    world.obstacles.push({
      id: world.idCounter++,
      type: 'house',
      x: 7500,
      w: 96,
      h: 62,
      hit: false,
      cleared: false
    });

    streamWorldAhead(8200);
  }

  function isOverCliffDrop(x) {
    if (!world || !world.drops) return false;
    for (const d of world.drops) {
      if (x >= d.startX - 10 && x <= d.startX + 1150) return true;
    }
    return false;
  }

  function buildBallisticArcPoints(startX, startY, vx, vy, grav, maxT) {
    const pts = [];
    const step = 1 / 60;
    let x = startX;
    let y = startY;
    let curVy = vy;
    for (let t = 0; t <= maxT; t += step) {
      curVy += grav * step;
      x += vx * step;
      y += curVy * step;
      const gy = getBaseSlopeY(x);
      if (t > 0.12 && y >= gy) {
        pts.push({ x, y: gy });
        break;
      }
      pts.push({ x, y });
    }
    return pts;
  }

  function placeRampCoinArc(ramp, launchX, launchY, vx, vy) {
    if (!world || !ramp) return 600;
    const mGrav = getMapGrav();
    const maxT = Math.min(2.6, Math.max(1.2, (2.4 * Math.abs(vy)) / mGrav + 0.55));
    const arcPts = buildBallisticArcPoints(launchX, launchY, Math.max(180, vx), vy, mGrav, maxT);
    const coinCount = ramp.tier === 3 ? 6 : ramp.tier === 2 ? 5 : 3;
    const existing = world.coins.filter((c) => c.rampId === ramp.id && !c.got);

    if (existing.length > 0 && arcPts.length > 4) {
      for (let i = 0; i < existing.length; i++) {
        const frac = (i + 0.7) / (existing.length + 0.55);
        const idx = Math.min(arcPts.length - 1, Math.max(1, Math.floor(frac * (arcPts.length - 1))));
        existing[i].x = arcPts[idx].x;
        existing[i].y = arcPts[idx].y - 18;
      }
    } else if (arcPts.length > 4) {
      for (let i = 0; i < coinCount; i++) {
        const frac = (i + 0.7) / (coinCount + 0.55);
        const idx = Math.min(arcPts.length - 1, Math.max(1, Math.floor(frac * (arcPts.length - 1))));
        world.coins.push({ id: world.idCounter++, rampId: ramp.id, x: arcPts[idx].x, y: arcPts[idx].y - 18, got: false });
      }
    }
    return arcPts.length > 0 ? arcPts[arcPts.length - 1].x - launchX : 500;
  }

  function getBaseZoom() {
    if (viewH < 480) {
      // Short landscape phones (e.g. 844x390)
      return Math.max(0.46, Math.min(0.64, viewH / 640));
    }
    if (viewW < 640 && viewH > viewW * 1.2) {
      // Portrait phones (e.g. 390x844)
      return 0.62;
    }
    if (viewW < 1100) {
      // Foldables (4:3 / near-square) & tablets
      return Math.max(0.62, Math.min(0.78, Math.min(viewW / 1080, viewH / 760)));
    }
    // Desktop widescreen
    return 0.78;
  }

  function streamWorldAhead(targetX) {
    if (!world) return;
    const diff = world.diff;

    // Stream background scenery (trees, cabins, bears)
    while (world.nextBgX < targetX + 320) {
      const r = Math.random();
      let type = 'tree';
      if (r < 0.14) type = 'bgHouse';
      else if (r < 0.23) type = 'bear';

      world.bgProps.push({
        id: world.idCounter++,
        type,
        x: world.nextBgX,
        scale: 0.78 + Math.random() * 0.48,
        phase: Math.random() * Math.PI * 2
      });
      world.nextBgX += 155 + Math.random() * 145;
    }

    // Stream gameplay features with SPEED-SCALED SAFE LANDING SPACING!
    const endBuffer = world.finishX - 750;
    while (world.nextFeatureX < Math.min(targetX, endBuffer)) {
      const cursor = world.nextFeatureX;
      // True downhill flight time is MUCH longer than flat ground (ground falls away beneath you!).
      // Guarantee enough horizontal distance for a FULL downhill jump + comfortable recovery runway!
      const progress = Math.min(1, cursor / COURSE_LENGTH[diff]);
      const estMult = 1 + Math.min(diff === 'easy' ? 0.55 : 1.05, cursor / (COURSE_LENGTH[diff] * 0.88));
      const estVx = Math.max(BASE_SPEED[diff] * estMult, player ? player.vx : BASE_SPEED[diff]);
      const safeRunway = Math.max(760, estVx * (diff === 'easy' ? 2.25 : 2.02));
      const roll = Math.random();

      if (roll < 0.30) {
        // Tiered jump ramps: mostly normal (1 flip), some double (2 flips), rare triple (3 flips!)
        const tierRoll = Math.random();
        let tier = 1;
        let rampW = diff === 'easy' ? 136 : 124;
        let rampH = diff === 'easy' ? 40 : 44;
        let boost = -520;
        let speedBoost = 1.04;
        if (tierRoll > 0.88) {
          tier = 3;
          rampW = diff === 'easy' ? 190 : 176;
          rampH = diff === 'easy' ? 76 : 82;
          boost = -1080;
          speedBoost = 1.14;
        } else if (tierRoll > 0.58) {
          tier = 2;
          rampW = diff === 'easy' ? 162 : 150;
          rampH = diff === 'easy' ? 58 : 64;
          boost = -950;
          speedBoost = 1.09;
        }
        const rampObj = { id: world.idCounter++, x: cursor, w: rampW, h: rampH, tier, boost, speedBoost, used: false };
        world.ramps.push(rampObj);

        // Exact physics-matched coin arc simulated step-by-step along the real slope & map gravity!
        const mBoost = boost * getMapJumpScale();
        const rampVx = estVx * speedBoost;
        const launchX = cursor + rampW;
        const launchY = getBaseSlopeY(launchX) - rampH;
        const landingDist = placeRampCoinArc(rampObj, launchX, launchY, rampVx, mBoost);

        // (1-heart one-coin mode: mid-course heart pickups removed)

        if (cursor >= (world.noGapUntilX || 0) && Math.random() < (diff === 'easy' ? 0.44 : 0.66)) {
          const gapW = (diff === 'easy' ? 110 : 140) + tier * 38 + Math.random() * 35;
          const gapTypes = ['crevasse', 'sinkhole', 'hotspring', 'icelake'];
          const gType = gapTypes[Math.floor(Math.random() * gapTypes.length)];
          world.gaps.push({ id: world.idCounter++, x: cursor + rampW + 12, w: gapW, type: gType, cleared: false });
          // Guarantee generous clear snow AFTER the ballistic downhill landing spot!
          world.nextFeatureX = launchX + Math.max(landingDist * 1.25, gapW + 80) + safeRunway * 0.85 + Math.random() * 180;
        } else {
          world.nextFeatureX = launchX + landingDist * 1.25 + safeRunway * 0.80 + Math.random() * 180;
        }
      } else if (roll < 0.42) {
        const canBigCliff = (cursor - (world.lastDropX || -99999)) > Math.max(3600, estVx * 7.0);
        const isBigCliff = canBigCliff && Math.random() < 0.36;
        if (isBigCliff) {
          // Massive alpine cliff drop (~980-1260px drop, 2-3s floaty fall with full wide-angle zoom!)
          const amount = 980 + Math.random() * 280;
          const dropX = cursor + 60;
          world.drops.push({ startX: dropX, amount });
          world.lastDropX = dropX;
          // Guide coins down the epic drop so player feels the scale
          for (let ci = 1; ci <= 5; ci++) {
            const cx = dropX + ci * 130;
            const cy = getBaseSlopeY(dropX - 10) + ci * 110;
            world.coins.push({ id: world.idCounter++, x: cx, y: cy, got: false });
          }
          // Huge guaranteed clear flat landing slope after a giant cliff drop (no back-to-back cliffs or landing pits!)
          const fallDist = Math.max(1850, estVx * (diff === 'easy' ? 4.4 : 4.2));
          world.nextFeatureX = dropX + fallDist + safeRunway * 0.65;
          world.noGapUntilX = world.nextFeatureX + Math.max(1400, estVx * 2.8);
        } else if (cursor >= (world.noGapUntilX || 0)) {
          const gapW = diff === 'easy'
            ? 92 + Math.random() * 34
            : 118 + Math.random() * 46;
          const gapTypes = ['crevasse', 'sinkhole', 'hotspring', 'icelake'];
          const gType = gapTypes[Math.floor(Math.random() * gapTypes.length)];
          world.gaps.push({ id: world.idCounter++, x: cursor, w: gapW, type: gType, cleared: false });
          world.nextFeatureX = cursor + gapW + safeRunway + Math.random() * 180;
        } else {
          // Safe recovery zone after giant cliff: skip gap and place a simple coin line instead
          for (let ci = 0; ci < 3; ci++) {
            const cx = cursor + ci * 72;
            world.coins.push({ id: world.idCounter++, x: cx, y: getBaseSlopeY(cx) - 34, got: false });
          }
          world.nextFeatureX = cursor + Math.max(420, estVx * 1.1);
        }
      } else {
        // Varied obstacle roster: rudolph sled, gift stack, snowman, tree, car, rideable house!
        const types = diff === 'easy'
          ? ['gift', 'snowman', 'tree', 'rudolph', 'car', 'house']
          : ['rudolph', 'gift', 'snowman', 'tree', 'car', 'house', 'house'];
        const type = types[Math.floor(Math.random() * types.length)];
        let w = 48;
        let h = 40;
        if (type === 'gift') { w = 46; h = 34; }
        if (type === 'snowman') { w = 36; h = 44; }
        if (type === 'tree') { w = 38; h = 56; }
        if (type === 'rudolph') { w = 78; h = 38; }
        if (type === 'car') { w = 78; h = 36; }
        if (type === 'house') { w = 96; h = 62; }

        world.obstacles.push({
          id: world.idCounter++,
          type,
          x: cursor,
          w,
          h,
          hit: false,
          cleared: false
        });
        // Add a guiding coin above obstacle so jumping feels rewarding
        world.coins.push({
          id: world.idCounter++,
          x: cursor + w * 0.5,
          y: getBaseSlopeY(cursor + w * 0.5) - h - 56,
          got: false
        });

        // Late-game rooftop parkour chains (2-3 houses spaced so you bounce roof-to-roof!)
        let extraClusterW = 0;
        if (type === 'house' && progress > 0.45 && Math.random() < (0.35 + progress * 0.42)) {
          const chainCount = progress > 0.70 && Math.random() < 0.55 ? 3 : 2;
          let prevEnd = cursor + w;
          const roofStepGap = Math.max(150, Math.min(280, Math.round(estVx * 0.42)));
          for (let hc = 1; hc < chainCount; hc++) {
            const hx = prevEnd + roofStepGap;
            world.obstacles.push({
              id: world.idCounter++,
              type: 'house',
              x: hx,
              w: 96,
              h: 62,
              hit: false,
              cleared: false
            });
            // Guiding coin arc between roofs
            const midX = (prevEnd + hx) * 0.5;
            world.coins.push({
              id: world.idCounter++,
              x: midX,
              y: getBaseSlopeY(midX) - 120,
              got: false
            });
            prevEnd = hx + 96;
          }
          extraClusterW = prevEnd - (cursor + w);
        } else if (type !== 'house' && progress > 0.22 && Math.random() < (0.28 + progress * 0.34)) {
          // Double stacked/tight obstacle pair — rewards sharp timing instead of jumping way too early!
          const t2Pool = ['gift', 'snowman', 'tree'];
          const t2 = t2Pool[Math.floor(Math.random() * t2Pool.length)];
          const w2 = t2 === 'gift' ? 44 : t2 === 'snowman' ? 36 : 38;
          const h2 = t2 === 'gift' ? 34 : t2 === 'snowman' ? 44 : 52;
          const pairGap = 48 + Math.floor(Math.random() * 24);
          const x2 = cursor + w + pairGap;
          world.obstacles.push({
            id: world.idCounter++,
            type: t2,
            x: x2,
            w: w2,
            h: h2,
            hit: false,
            cleared: false
          });
          world.coins.push({
            id: world.idCounter++,
            x: x2 + w2 * 0.5,
            y: getBaseSlopeY(x2 + w2 * 0.5) - h2 - 58,
            got: false
          });
          extraClusterW = pairGap + w2;
        }

        // Escalating ice boost strips as progress increases (blazing fast late game!)
        const iceChance = Math.min(0.72, 0.28 + progress * 0.48);
        if (Math.random() < iceChance && safeRunway > 460) {
          world.icePatches.push({
            id: world.idCounter++,
            x: cursor + w + extraClusterW + 140,
            w: 145 + progress * 90 + Math.random() * 50
          });
        }
        // Occasional powerup: Ice Potion (1-hit shield) or Rainbow (10s 2x speed + invincible!)
        if (Math.random() < 0.22) {
          const pType = Math.random() < 0.55 ? 'ice_potion' : 'rainbow';
          const px = cursor + w + 240;
          world.powerups.push({
            id: world.idCounter++,
            type: pType,
            x: px,
            y: getBaseSlopeY(px) - 34,
            got: false
          });
        }
        // Generous downhill-safe spacing after single, paired, or rooftop-chain obstacles (no cheap hits!)
        const extraAir = type === 'house' ? estVx * 0.65 : 0;
        world.nextFeatureX = cursor + w + extraClusterW + extraAir + safeRunway + Math.random() * 220;
      }
    }

    // Prune passed entities behind camera for zero memory growth
    const pruneX = camera.x - 700;
    if (world.gaps.length > 24) world.gaps = world.gaps.filter((g) => g.x + g.w > pruneX);
    if (world.ramps.length > 24) world.ramps = world.ramps.filter((r) => r.x + r.w > pruneX);
    if (world.obstacles.length > 32) world.obstacles = world.obstacles.filter((o) => o.x + o.w > pruneX);
    if (world.coins.length > 64) world.coins = world.coins.filter((c) => !c.got && c.x > pruneX);
    if (world.powerups.length > 24) world.powerups = world.powerups.filter((pw) => !pw.got && pw.x > pruneX);
    if (world.icePatches.length > 24) world.icePatches = world.icePatches.filter((ic) => ic.x + ic.w > pruneX);
    if (world.bgProps.length > 48) world.bgProps = world.bgProps.filter((b) => b.x > pruneX - 180);
  }

  // Smooth undulating rolling-hill slope + massive cliff drop steps!
  function getBaseSlopeY(x) {
    let y = 180 + x * world.slopeRate
      + Math.sin(x * 0.00145) * 95
      + Math.sin(x * 0.00055 + 1.3) * 140
      + Math.cos(x * 0.0029) * 38;
    if (world.drops) {
      for (const d of world.drops) {
        if (x >= d.startX) y += d.amount;
      }
    }
    return y;
  }

  function getSlopeAngle(x) {
    const dx = 8;
    // Never sample across a vertical cliff drop step!
    if (world.drops) {
      for (const d of world.drops) {
        if (x - dx < d.startX && x + dx >= d.startX) {
          const left = x < d.startX;
          const x1 = left ? d.startX - 16 : d.startX + 2;
          const x2 = left ? d.startX - 2 : d.startX + 16;
          return Math.atan2(getBaseSlopeY(x2) - getBaseSlopeY(x1), x2 - x1);
        }
      }
    }
    return Math.atan2(getBaseSlopeY(x + dx) - getBaseSlopeY(x - dx), dx * 2);
  }

  function isInGap(x) {
    for (const g of world.gaps) {
      if (x > g.x && x < g.x + g.w) return g;
    }
    return null;
  }

  function getRampAt(x) {
    for (const r of world.ramps) {
      if (x >= r.x && x <= r.x + r.w) return r;
    }
    return null;
  }

  function getGroundY(x) {
    if (isInGap(x)) return Infinity;
    const base = getBaseSlopeY(x);
    const ramp = getRampAt(x);
    if (ramp) {
      const t = (x - ramp.x) / ramp.w;
      return base - ramp.h * t;
    }
    return base;
  }

  // Flip scoring: Backflip 50/rot + combo, Frontflip 100/rot + combo (harder!)
  function calcFlipScore(rotations, dir = 1) {
    if (rotations <= 0) return 0;
    const basePer = dir < 0 ? 50 : 100;
    return rotations * basePer + (rotations - 1) * 50;
  }

  // Speed multiplier grows over survival time (Normal gets blazingly fast late-game!)
  function getSpeedMultiplier(t) {
    const maxExtra = difficulty === 'easy' ? 0.55 : 1.05;
    const rampSec = difficulty === 'easy' ? 600 : 880;
    return 1 + Math.min(maxExtra, (t / rampSec) * maxExtra);
  }

  // Riding score per second:
  // Start (~2 pts/s, tiny vs +50 obstacle), by 5 min (300s) reaches ~20 pts/s (matching jumping obstacles regularly!)
  function getRideScoreRate(t) {
    const ramp = Math.pow(Math.min(1, t / 300), 1.8);
    const post = Math.max(0, t - 300) * 0.025;
    return 2.0 + 18.0 * ramp + post;
  }

  function formatTime(sec) {
    const total = Math.max(0, Math.floor(sec));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  // --- Start / End ---
  // Keep screen awake during gameplay (Screen Wake Lock API)
  let wakeLockSentinel = null;
  let wakeLockRequesting = false;
  function shouldWake() {
    return state === 'playing' && !paused && document.visibilityState === 'visible';
  }
  async function requestWakeLock() {
    if (!('wakeLock' in navigator) || !shouldWake()) return;
    if (wakeLockSentinel || wakeLockRequesting) return;
    wakeLockRequesting = true;
    try {
      const s = await navigator.wakeLock.request('screen');
      if (!shouldWake()) {
        try { Promise.resolve(s.release()).catch(() => {}); } catch (_) {}
        return;
      }
      wakeLockSentinel = s;
      s.addEventListener('release', () => {
        if (wakeLockSentinel === s) wakeLockSentinel = null;
      });
    } catch (_) {
      // Ignore permission or low-power denials silently
    } finally {
      wakeLockRequesting = false;
    }
  }
  function releaseWakeLock() {
    const s = wakeLockSentinel;
    wakeLockSentinel = null;
    if (s) {
      try { Promise.resolve(s.release()).catch(() => {}); } catch (_) {}
    }
  }
  function syncWakeLock() {
    if (shouldWake()) requestWakeLock();
    else releaseWakeLock();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') syncWakeLock();
    else wakeLockSentinel = null;
  });
  window.addEventListener('pointerdown', () => {
    if (shouldWake()) requestWakeLock();
  }, { passive: true });

  function resetTutorialState() {
    dismissLiveTutorialTip();
    tutSlowTimer = 0;
    const ov = document.getElementById('tutorial-overlay');
    if (ov) {
      ov.onclick = null;
      ov.classList.add('hidden');
      ov.classList.remove('nonblocking');
    }
  }

  function finishTutorial() {
    resetTutorialState();
    writeStorage(TUT_STORAGE_KEY, '1');
    testMode = false;
    isTutorialRun = false;
    startGame(difficulty, currentMapTheme);
  }

  function startGame(diff, forcedMapTheme) {
    ensureAudio();
    resetTutorialState();
    currentRunId = ++runSeq;
    runEnded = false;
    difficulty = diff;
    // Pick next map from shuffled 5-map deck (or keep tutorial's exact map when transitioning!)
    currentMapTheme = (forcedMapTheme && MAP_META[forcedMapTheme]) ? forcedMapTheme : pickNextMap();
    elapsedTime = 0;
    maxSpeedKmh = 0;
    particles = [];
    popups = [];
    birds = [];
    submittedEntryId = null;
    registeredRunNick = null;

    camera.x = -120;
    camera.y = 0;
    camera.shake = 0;
    finishSeq = null;
    camFocusYSmooth = null;
    if (burnBorderEl) {
      burnBorderEl.style.opacity = '0';
      burnBorderEl.classList.remove('hot', 'blazing');
    }

    initWorld(diff);

    player = {
      x: 120,
      y: getBaseSlopeY(120),
      vx: BASE_SPEED[diff],
      vy: 0,
      onGround: true,
      angle: Math.atan(world.slopeRate),
      angVel: 0,
      airAccumAngle: 0,
      airFlipsCount: 0,
      airFlipDir: 0,
      hp: MAX_HP,
      invuln: 0,
      slowTimer: 0,
      score: 0,
      rideScoreFloat: 0,
      rideScoreTotal: 0,
      flipScoreTotal: 0,
      bonusScoreTotal: 0,
      combo: 0,
      iceBoostTimer: 0,
      iceStacks: 0, // Permanent cumulative speed bonus from each ice patch (+8% each)!
      iceShield: false,
      iceShieldTimer: 0,
      rainbowTimer: 0,
      dead: false,
      cleared: false
    };
    feverTrail = [];
    ghostFrames = [];
    ghostRecordTimer = 0;
    paused = false;
    passedBest = false;
    if (pauseScreen) pauseScreen.classList.add('hidden');
    if (btnPause) btnPause.textContent = '❚❚';
    bgmStep = 0;
    startBGM();

    // Fetch current #1 high score + REAL Ghost Replay if recorded!
    ghostData = null;
    fetchLeaderboard(diff).then((list) => {
      if (Array.isArray(list) && list.length > 0) {
        const sorted = [...list].sort((a, b) => b.score - a.score || a.ts - b.ts);
        const top = sorted[0];
        bestScore = Number(top.score) || 0;
        let parsedReplay = null;
        if (top.ghostReplay) {
          try {
            const arr = typeof top.ghostReplay === 'string' ? JSON.parse(top.ghostReplay) : top.ghostReplay;
            if (Array.isArray(arr) && arr.length > 2) parsedReplay = arr;
          } catch (_) {}
        }
        ghostData = {
          name: top.name || '1등',
          score: bestScore,
          skinId: top.skinId || 'basic',
          x: 120,
          dy: 0,
          angle: 0,
          hit: false,
          replay: parsedReplay
        };
      } else {
        bestScore = 0;
      }
      if (hudBestScore) hudBestScore.textContent = String(bestScore);
    if (testMode) {
      const sl = document.getElementById('test-score-slider');
      const sv = document.getElementById('test-score-val');
      if (sl) {
        const maxS = Math.max(15000, Math.round((bestScore || 10000) * 1.5));
        sl.max = String(maxS);
        sl.value = String(Math.min(maxS, Math.floor(player.score || 0)));
      }
      if (sv) sv.textContent = String(Math.floor(player.score || 0));
    }
    }).catch(() => {});

    // Start with a wider perspective adapted to portrait, landscape, foldable & desktop screens
    camera.zoom = getBaseZoom();
    camera.x = player.x - (viewW * 0.16) / camera.zoom;
    camera.y = player.y - (viewH * (viewH < 480 ? 0.52 : 0.48)) / camera.zoom;

    // Show/hide admin Test Run HUD controls & enable progress bar scrubbing
    const testHudBar = document.getElementById('test-hud-bar');
    const progTrackEl = document.querySelector('.prog-track');
    if (testHudBar) testHudBar.classList.toggle('hidden', !testMode);
    if (progTrackEl) progTrackEl.classList.toggle('scrubbable', testMode);
    if (testMode) {
      const chkInv = document.getElementById('chk-test-invuln');
      if (chkInv) testInvuln = chkInv.checked;
    }

    state = 'playing';
    requestWakeLock();
    titleScreen.classList.add('hidden');
    gameoverScreen.classList.add('hidden');
    hud.classList.remove('hidden');
    airStatus.classList.add('hidden');

    hudDiff.textContent = diff === 'easy' ? 'EASY' : 'NORMAL';
    hudDiff.className = diff === 'easy' ? 'hud-badge' : 'hud-badge normal';
    updateHUD();

      // First-time interactive tutorial (center jump -> left backflip -> right frontflip)
    if (!testMode && readStorage(TUT_STORAGE_KEY) !== '1') {
      isTutorialRun = true;
      tutFlags = { introDone: false, obsShown: false, r1Shown: false, r2Shown: false, gapShown: false, cliffShown: false, landShown: false, itemShown: false, roofShown: false, doneCardShown: false };
      startTutorialIntro();
    } else {
      isTutorialRun = false;
      tutFlags = { introDone: true, obsShown: true, r1Shown: true, r2Shown: true, gapShown: true, cliffShown: true, landShown: true, itemShown: true, roofShown: true, doneCardShown: true };
    }
  }

  function worldToScreen(wx, wy) {
    return {
      x: (wx - camera.x) * camera.zoom,
      y: (wy - camera.y) * camera.zoom
    };
  }

  function dismissLiveTutorialTip() {
    const ov = document.getElementById('tutorial-overlay');
    const circleEl = document.getElementById('tut-circle');
    if (ov) {
      ov.classList.add('hidden');
      ov.classList.remove('nonblocking');
    }
    if (circleEl) circleEl.classList.add('hidden');
    tutActive = false;
    tutAwaitJump = false;
    tutOnJump = null;
    tutLiveTarget = null;
  }

  function showLiveTutorialTip(badge, title, desc, circleTarget, stopX, isLanding, waitForAngle) {
    const ov = document.getElementById('tutorial-overlay');
    if (!ov) return;
    tutActive = true;
    paused = false; // Slow-mo flow — freezes ONLY at stopX (or landing angle check) if needed!
    tutSlowTimer = isLanding && !waitForAngle ? 2.8 : 99;
    tutLiveTarget = {
      x: circleTarget.x,
      y: circleTarget.y,
      r: circleTarget.r || 68,
      stopX: stopX || (circleTarget.x - 42),
      waiting: false,
      waitForAngle: !!waitForAngle,
      timer: isLanding && !waitForAngle ? 2.6 : 99,
      isLanding: !!isLanding
    };
    document.getElementById('tut-badge').textContent = badge;
    document.getElementById('tut-title').textContent = title;
    document.getElementById('tut-desc').textContent = desc;
    document.getElementById('tut-spot-left').classList.add('hidden');
    document.getElementById('tut-spot-center').classList.add('hidden');
    document.getElementById('tut-spot-right').classList.add('hidden');
    ov.classList.add('nonblocking');
    ov.classList.remove('hidden');

    const btnSkip = document.getElementById('btn-tut-skip');
    btnSkip.onclick = (e) => {
      e.stopPropagation();
      finishTutorial();
    };
    updateLiveTutorialCircle();
  }

  function updateLiveTutorialCircle() {
    if (!tutLiveTarget) return;
    const circleEl = document.getElementById('tut-circle');
    if (!circleEl) return;
    const wx = tutLiveTarget.isLanding ? player.x : tutLiveTarget.x;
    const wy = tutLiveTarget.isLanding ? player.y - 22 : tutLiveTarget.y;
    const sp = worldToScreen(wx, wy);
    const size = Math.max(78, Math.min(180, tutLiveTarget.r * 2 * camera.zoom));
    circleEl.style.left = `${Math.max(size / 2 + 8, Math.min(viewW - size / 2 - 8, sp.x))}px`;
    circleEl.style.top = `${Math.max(size / 2 + 8, Math.min(viewH - size / 2 - 8, sp.y))}px`;
    circleEl.style.width = `${size}px`;
    circleEl.style.height = `${size}px`;
    circleEl.classList.remove('hidden');
  }

  function showTutorialStep(badge, title, desc, spot, onNext, circleTarget, requireJump, overrideStopX) {
    if (circleTarget) {
      const safeStopX = typeof overrideStopX === 'number'
        ? overrideStopX
        : Math.max(player.x + 10, circleTarget.x - Math.max(46, circleTarget.r || 56) - 18);
      showLiveTutorialTip(badge, title, desc, circleTarget, safeStopX, !requireJump, false);
      return;
    }
    const ov = document.getElementById('tutorial-overlay');
    if (!ov) { if (onNext) onNext(); return; }
    ov.classList.remove('nonblocking');
    tutActive = true;
    paused = true;
    tutAwaitJump = false;
    tutOnJump = null;
    document.getElementById('tut-badge').textContent = badge;
    document.getElementById('tut-title').textContent = title;
    document.getElementById('tut-desc').textContent = desc;
    document.getElementById('tut-spot-left').classList.toggle('hidden', spot !== 'left');
    document.getElementById('tut-spot-center').classList.toggle('hidden', spot !== 'center');
    document.getElementById('tut-spot-right').classList.toggle('hidden', spot !== 'right');
    const circleEl = document.getElementById('tut-circle');
    if (circleEl) circleEl.classList.add('hidden');
    const btnSkip = document.getElementById('btn-tut-skip');
    const tapHint = document.getElementById('tut-tap-hint');
    if (tapHint) tapHint.textContent = '화면을 눌러 다음으로 넘어가세요';
    ov.classList.remove('hidden');

    ov.onclick = (e) => {
      if (e.target === btnSkip) return;
      ov.onclick = null;
      ov.classList.add('hidden');
      tutActive = false;
      paused = false;
      if (onNext) onNext();
    };
    btnSkip.onclick = (e) => {
      e.stopPropagation();
      finishTutorial();
    };
  }

  function startTutorialIntro() {
    showTutorialStep(
      '튜토리얼 1/3',
      '가운데: 제자리 점프',
      '화면 가운데 점선 영역을 누르면 제자리 점프를 합니다. 장애물이나 구멍을 가볍게 넘을 수 있어요!',
      'center',
      () => {
        showTutorialStep(
          '튜토리얼 2/3',
          '왼쪽: 백플립 (+50점)',
          '왼쪽을 꾹 누르면 점프 후 백플립으로 회전합니다. 연속으로 여러 바퀴 돌면 추가 보너스 점수를 받아요!',
          'left',
          () => {
            showTutorialStep(
              '튜토리얼 3/3',
              '오른쪽: 프런트플립 (+100점)',
              '오른쪽을 꾹 누르면 프런트플립으로 회전합니다. 백플립보다 조금 느리지만 성공 시 100점을 받아요!',
              'right',
              () => {
                tutFlags.introDone = true;
              }
            );
          }
        );
      }
    );
  }

  async function endGame(cleared) {
    if (runEnded) return;
    runEnded = true;
    resetTutorialState();
    paused = false;
    state = 'gameover';
    releaseWakeLock();
    bgmStep = 0;
    if (soundOn) startBGM();
    else stopBGM();
    player.cleared = cleared;
    player.dead = !cleared;
    const statsEl = gameoverScreen.querySelector('.result-stats');
    gameoverScreen.classList.remove('lb-full'); // Compact leaderboard so Retry fits on one screen!
    if (statsEl) statsEl.classList.remove('hidden');
    const skipSave = testMode || isTutorialRun;
    if (scoreForm) scoreForm.classList.toggle('hidden', skipSave);
    if (coinRewardEl) coinRewardEl.classList.remove('hidden');
    if (resultMeta) resultMeta.classList.remove('hidden');
    if (btnShareCard) btnShareCard.classList.toggle('hidden', skipSave);
    const testHudBarEnd = document.getElementById('test-hud-bar');
    if (testHudBarEnd) testHudBarEnd.classList.add('hidden');
    const progTrackEnd = document.querySelector('.prog-track');
    if (progTrackEnd) progTrackEnd.classList.remove('scrubbable');
    if (!skipSave) {
      logPlaySession(cleared);
    }

    if (cleared) {
      player.score += 500;
      const notes = [523, 659, 784, 1046];
      notes.forEach((f, i) => setTimeout(() => playTone(f, f, 0.14, 'square', 0.08), i * 95));
      resultBadge.textContent = testMode ? 'TEST CLEAR (기록 미저장)' : 'RUN CLEAR!';
      resultBadge.className = 'result-badge';
      resultTitle.textContent = '완주 성공!';
    } else {
      resultBadge.textContent = testMode ? 'TEST END (기록 미저장)' : 'WIPEOUT';
      resultBadge.className = 'result-badge fail';
      resultTitle.textContent = '넘어졌습니다!';
    }

    // Earn 10% of final score as coins! (Skipped in admin test mode & tutorial!)
    const earnedCoins = skipSave ? 0 : Math.floor(player.score * 0.10);
    if (!skipSave) {
      profile.coins += earnedCoins;
      saveProfile(profile);
      updateCoinUI();
    }
    if (coinRewardEl) {
      coinRewardEl.textContent = skipSave
        ? (testMode ? '🧪 테스트 주행: 코인·랭킹·이력 미저장' : '🎓 튜토리얼: 기록 미저장')
        : `🪙 +${earnedCoins} 코인 적립! (총 ${profile.coins}C)`;
    }

    const pct = Math.min(100, (player.x / world.finishX) * 100);
    resultMeta.textContent = `주행 시간 ${formatTime(elapsedTime)} · 최고 ${maxSpeedKmh} km/h · 진행 ${pct.toFixed(2)}%`;

    // Personal best chase feedback ("내 최고기록까지 ○○점!" / "신기록 달성!")
    const pbKey = `slope_ski_pb_${difficulty}`;
    const prevPb = Number(readStorage(pbKey, '0') || 0) || 0;
    const pbBanner = document.getElementById('result-pb-banner');
    if (pbBanner) {
      if (skipSave) {
        pbBanner.textContent = testMode ? '🧪 테스트 모드 결과는 저장되지 않습니다.' : '🎓 튜토리얼 결과는 저장되지 않습니다.';
        pbBanner.className = 'result-pb-banner';
      } else if (player.score > prevPb) {
        writeStorage(pbKey, String(player.score));
        pbBanner.textContent = prevPb > 0
          ? `🔥 개인 신기록! (+${player.score - prevPb}점 경신)`
          : `✨ 첫 기록 달성! ${player.score}점`;
        pbBanner.className = 'result-pb-banner new-best';
      } else {
        const diffToPb = prevPb - player.score;
        pbBanner.textContent = diffToPb <= 150
          ? `아깝다! 내 최고기록(${prevPb}점)까지 단 ${diffToPb}점!`
          : `내 최고기록(${prevPb}점)까지 ${diffToPb}점`;
        pbBanner.className = 'result-pb-banner';
      }
    }

    finalScoreEl.textContent = String(player.score);
    finalRideEl.textContent = String(player.rideScoreTotal);
    finalFlipEl.textContent = String(player.flipScoreTotal);
    finalBonusEl.textContent = String(player.bonusScoreTotal);

    if (scoreForm) scoreForm.classList.toggle('hidden', skipSave);
    if (btnSubmitScore) btnSubmitScore.disabled = skipSave;
    nicknameInput.value = normalizeNickname(readStorage('slope_ski_last_nick', ''));
    lbViewDiff = difficulty;
    if (lbTabEasy) lbTabEasy.classList.toggle('active', lbViewDiff === 'easy');
    if (lbTabNormal) lbTabNormal.classList.toggle('active', lbViewDiff === 'normal');
    if (lbTabCommunity) lbTabCommunity.classList.remove('active');
    if (lbRankingPane) lbRankingPane.classList.remove('hidden');
    if (lbCommunityPane) lbCommunityPane.classList.add('hidden');
    if (commLockedMsg) commLockedMsg.classList.toggle('hidden', !!registeredRunNick);
    if (communityForm) communityForm.classList.toggle('hidden', !registeredRunNick);
    if (nickError) nickError.classList.add('hidden');
    lbTitle.textContent = `랭킹 (${lbViewDiff === 'easy' ? '이지' : '노말'})`;
    lbMyRank.textContent = '';

    hud.classList.add('hidden');
    airStatus.classList.add('hidden');
    if (pauseScreen) pauseScreen.classList.add('hidden');
    gameoverScreen.classList.remove('hidden');

    const list = await fetchLeaderboard(lbViewDiff);
    renderLeaderboard(list, null);
  }

  async function deleteLeaderboardScore(id) {
    if (!sb || !isAdminUser() || !id) return false;
    const { error } = await sb.from('scores').delete().eq('id', id);
    return !error;
  }

  async function logPlaySession(cleared) {
    if (!sb) return;
    try {
      const pct = Math.min(100, Math.max(0, ((player.x - 180) / Math.max(1, world.finishX - 180)) * 100));
      const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent || '');
      const payload = {
        user_id: currentUser ? currentUser.id : null,
        user_email: currentUser ? currentUser.email : null,
        nickname: readStorage('slope_ski_last_nick', null) || null,
        difficulty,
        map_theme: currentMapTheme,
        score: Math.floor(player.score || 0),
        duration_sec: Math.floor(elapsedTime || 0),
        progress_pct: Number(pct.toFixed(1)),
        cleared: !!cleared,
        device_type: `${isMobile ? 'mobile' : 'desktop'} ${Math.round(viewW)}x${Math.round(viewH)}`
      };
      await sb.from('play_logs').insert(payload);
    } catch (_) {}
  }

  async function loadAdminPlayLogs() {
    const listEl = document.getElementById('admin-logs-list');
    if (!listEl) return;
    if (!sb || !isAdminUser()) {
      listEl.innerHTML = '<li><div class="admin-log-meta">관리자 계정(hyt1218@gmail.com) 로그인이 필요합니다.</div></li>';
      return;
    }
    listEl.innerHTML = '<li><div class="admin-log-meta">불러오는 중...</div></li>';
    const { data, error } = await sb
      .from('play_logs')
      .select('id, user_email, nickname, difficulty, map_theme, score, duration_sec, progress_pct, cleared, device_type, created_at')
      .order('created_at', { ascending: false })
      .limit(50);
    if (error || !data) {
      const msg = error && error.message ? ` (${escapeHtml(error.message)})` : '';
      listEl.innerHTML = `<li><div class="admin-log-meta">불러오기 실패${msg} — 새로고침 또는 재로그인해 주세요.</div></li>`;
      return;
    }
    if (!data.length) {
      listEl.innerHTML = '<li><div class="admin-log-meta">아직 기록된 플레이 이력이 없습니다.</div></li>';
      return;
    }
    listEl.innerHTML = '';
    for (const r of data) {
      const li = document.createElement('li');
      const who = r.nickname || r.user_email || '비로그인 게스트';
      const emailTag = r.user_email ? ` (${escapeHtml(r.user_email)})` : '';
      const when = (() => {
        try {
          const d = new Date(r.created_at);
          if (Number.isNaN(d.getTime())) return '';
          const mm = String(d.getMonth() + 1).padStart(2, '0');
          const dd = String(d.getDate()).padStart(2, '0');
          const hh = String(d.getHours()).padStart(2, '0');
          const mi = String(d.getMinutes()).padStart(2, '0');
          return `${mm}/${dd} ${hh}:${mi}`;
        } catch (_) { return ''; }
      })();
      const mins = Math.floor((r.duration_sec || 0) / 60);
      const secs = String((r.duration_sec || 0) % 60).padStart(2, '0');
      li.innerHTML = `
        <div class="admin-log-top">
          <span>${escapeHtml(who)}${emailTag}</span>
          <span>${r.score}점 ${r.cleared ? '🏁' : ''}</span>
        </div>
        <div class="admin-log-meta">${when} · ${r.difficulty === 'easy' ? '이지' : '노말'} · ${escapeHtml(r.map_theme)} · ${mins}:${secs} · ${r.progress_pct}% · ${escapeHtml(r.device_type || '')}</div>
      `;
      listEl.appendChild(li);
    }
  }

  function renderLeaderboard(list, highlightId) {
    const sorted = [...list].sort((a, b) => b.score - a.score || a.ts - b.ts);
    leaderboardList.innerHTML = '';
    const admin = isAdminUser();

    let myRank = -1;
    sorted.forEach((entry, idx) => {
      if (highlightId && entry.id === highlightId) {
        myRank = idx + 1;
      }
      if (idx < 10 || (highlightId && entry.id === highlightId)) {
        const li = document.createElement('li');
        if (highlightId && entry.id === highlightId) li.classList.add('me');
        let rankHtml = `<span class="lb-rank">${idx + 1}등</span>`;
        if (idx === 0) rankHtml = `<span class="lb-medal gold">1등</span>`;
        else if (idx === 1) rankHtml = `<span class="lb-medal silver">2등</span>`;
        else if (idx === 2) rankHtml = `<span class="lb-medal bronze">3등</span>`;
        li.innerHTML = `
          ${rankHtml}
          <span class="lb-name">${escapeHtml(entry.name)}</span>
          <span class="lb-score">${entry.score}점</span>
        `;
        if (admin && entry.id && Number.isFinite(Number(entry.id))) {
          const del = document.createElement('button');
          del.type = 'button';
          del.className = 'lb-del-btn';
          del.textContent = '×';
          del.title = '관리자 삭제';
          del.addEventListener('click', async () => {
            if (!confirm(`"${entry.name}" (${entry.score}점) 기록을 삭제할까요?`)) return;
            const ok = await deleteLeaderboardScore(entry.id);
            if (ok) {
              const curTab = lbTabNormal && lbTabNormal.classList.contains('active') ? 'normal' : 'easy';
              const updated = await fetchLeaderboard(curTab);
              renderLeaderboard(updated, highlightId);
            }
          });
          li.querySelector('.lb-score').appendChild(del);
        }
        leaderboardList.appendChild(li);
      }
    });

    if (myRank > 0) {
      lbMyRank.textContent = `내 순위: ${myRank}등 / ${sorted.length}명`;
    }
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch]));
  }

  function getComboMult() {
    if (!player) return 1.0;
    if (player.combo >= 3) return 2.0;
    if (player.combo >= 2) return 1.5;
    return 1.0;
  }

  function updateHUD() {
    if (!player || !world) return;
    hudScore.textContent = String(player.score);

    if (hudCombo) {
      if (player.combo >= 2) {
        const mult = getComboMult();
        hudCombo.textContent = player.combo >= 3 ? `FEVER x${mult.toFixed(1)}!` : `COMBO x${mult.toFixed(1)}`;
        hudCombo.className = player.combo >= 3 ? 'hud-combo fever' : 'hud-combo';
      } else {
        hudCombo.className = 'hud-combo hidden';
      }
    }

    const pct = Math.min(100, Math.max(0, (player.x / world.finishX) * 100));
    progFill.style.width = `${pct.toFixed(2)}%`;
    progMarker.style.left = `${pct.toFixed(2)}%`;

    const kmh = Math.round(player.vx * 0.11);
    if (kmh > maxSpeedKmh) maxSpeedKmh = kmh;
    hudSpeed.textContent = `${kmh} km/h · ${formatTime(elapsedTime)}`;
    hudTod.textContent = getTodLabel(elapsedTime);
    if (hudHp) hudHp.textContent = '♥'.repeat(Math.max(0, player.hp)) + '♡'.repeat(Math.max(0, MAX_HP - player.hp));

    if (hudBestBar && hudBestScore) {
      hudBestScore.textContent = String(bestScore);
      if (bestScore > 0 && player.score >= bestScore) {
        hudBestBar.className = 'hud-best-bar beaten';
        if (!passedBest) {
          passedBest = true;
          addPopup(player.x, player.y - 70, '신기록 돌파!!', '#ffd93d');
          sfxClear();
        }
        startBGM(118);
      } else if (bestScore > 0 && player.score >= bestScore * 0.8) {
        hudBestBar.className = 'hud-best-bar near';
        startBGM(138);
      } else {
        hudBestBar.className = 'hud-best-bar';
      }
    }

    if (pwShield) {
      const shActive = !!player.iceShield && player.iceShieldTimer > 0;
      pwShield.classList.toggle('hidden', !shActive);
      if (shActive) {
        if (pwShieldSec) pwShieldSec.textContent = String(Math.ceil(player.iceShieldTimer));
        if (player.iceShieldTimer <= 10) {
          const blinkHz = 2.0 + (10 - player.iceShieldTimer) * 0.9; // faster & faster as it nears 0s!
          const show = Math.floor(animTick * blinkHz * 2) % 2 === 0;
          pwShield.style.opacity = show ? '1' : '0.28';
        } else {
          pwShield.style.opacity = '1';
        }
      } else {
        pwShield.style.opacity = '1';
      }
    }
    if (pwRainbow && pwRainbowSec) {
      pwRainbow.classList.toggle('hidden', player.rainbowTimer <= 0);
      if (player.rainbowTimer > 0) pwRainbowSec.textContent = String(Math.ceil(player.rainbowTimer));
    }
  }

  function addPopup(x, y, text, color = '#ffd93d') {
    popups.push({ x, y, text, color, life: 1.1, vy: -58 });
  }

  function spawnParticles(x, y, count, color, speed = 120) {
    for (let i = 0; i < count; i++) {
      particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * speed * 1.4,
        vy: -Math.random() * speed - 20,
        size: Math.random() < 0.5 ? 4 : 6,
        color,
        life: 0.4 + Math.random() * 0.35
      });
    }
  }

  // --- Controls (3-zone: Left Backflip / Center Jump / Right Frontflip) ---
  function syncInputHints() {
    hintLeft.classList.toggle('active', input.left);
    if (hintCenter) hintCenter.classList.toggle('active', input.center);
    hintRight.classList.toggle('active', input.right);
  }

  function recalcPointerInputs() {
    let l = false;
    let c = false;
    let r = false;
    for (const side of activePointers.values()) {
      if (side === 'left') l = true;
      else if (side === 'center') c = true;
      else if (side === 'right') r = true;
    }
    input.left = l || keyState.left;
    input.center = c;
    input.right = r || keyState.right;
    syncInputHints();
  }

  function launchFromRamp(ramp) {
    ramp.used = true;
    player.vy = (ramp.boost || RAMP_BOOST) * getMapJumpScale();
    player.vx = Math.max(player.vx, BASE_SPEED[difficulty] * getSpeedMultiplier(elapsedTime)) * (ramp.speedBoost || 1.05);
    // Keep coins fixed along the canonical ramp trajectory (no mid-jump coin teleport/stutter!)
    player.onGround = false;
    player.angVel = 0;
    player.airAccumAngle = 0;
    player.airFlipsCount = 0;
    player.airFlipDir = 0;
    sfxRamp(ramp.tier || 1);
    const label = ramp.tier === 3 ? 'SUPER AIR x3!' : ramp.tier === 2 ? 'BIG AIR x2!' : 'JUMP RAMP!';
    const color = ramp.tier === 3 ? '#ff6bff' : ramp.tier === 2 ? '#ffd93d' : '#5ce1e6';
    addPopup(player.x, player.y - 52, label, color);
    spawnParticles(player.x, player.y, ramp.tier === 3 ? 18 : 12, color, 160);
  }

  function triggerJump() {
    if (tutActive && !tutLiveTarget) return; // Ignore accidental taps during intro cards!
    if (tutLiveTarget && tutLiveTarget.waitForAngle) return; // Wait for level angle during landing tip!
    if (!testMode && !tutFlags.obsShown && player && player.x < 500) return; // Prevent premature jump before 1st tutorial obstacle!
    if (tutLiveTarget && tutLiveTarget.waiting) {
      // Player jumped while waiting right at the safe takeoff spot — resume & jump!
      paused = false;
      dismissLiveTutorialTip();
      tutSlowTimer = 0.45;
    } else if (tutLiveTarget && !tutLiveTarget.isLanding) {
      dismissLiveTutorialTip(); // Pressing jump clears the live tip seamlessly!
    }
    if (state !== 'playing' || !player || !player.onGround) return;
    if (tutSlowTimer > 0.45) tutSlowTimer = 0.45; // Smooth return after player times jump!
    const ramp = getRampAt(player.x);
    if (ramp) {
      launchFromRamp(ramp);
      return;
    }
    // Preserve horizontal momentum (inertia!) when jumping (scaled safely for Moon low-gravity!)
    player.vy = JUMP_VEL * getMapJumpScale();
    player.onGround = false;
    player.angVel = 0;
    player.airAccumAngle = 0;
    player.airFlipsCount = 0;
    player.airFlipDir = 0;
    spawnParticles(player.x, player.y, 8, '#ffffff', 130);
    sfxJump();
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (state !== 'playing') return;
    ensureAudio();
    const frac = e.clientX / viewW;
    const side = frac < 0.33 ? 'left' : frac > 0.67 ? 'right' : 'center';
    activePointers.set(e.pointerId, side);
    recalcPointerInputs();
    triggerJump();
  });

  function releasePointer(e) {
    if (activePointers.has(e.pointerId)) {
      activePointers.delete(e.pointerId);
      recalcPointerInputs();
    }
  }
  window.addEventListener('pointerup', releasePointer);
  window.addEventListener('pointercancel', releasePointer);

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (state === 'gameover') {
      const tag = (document.activeElement && document.activeElement.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        startGame(difficulty);
      }
      return;
    }
    if (state !== 'playing') return;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (tutLiveTarget && (tutLiveTarget.waiting || tutLiveTarget.waitForAngle)) return;
      setPaused(!paused);
      return;
    }
    const tutWaitingInput = !!(tutLiveTarget && (tutLiveTarget.waiting || tutLiveTarget.waitForAngle));
    if (paused && !tutWaitingInput) return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      keyState.left = true;
      recalcPointerInputs();
      triggerJump();
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      keyState.right = true;
      recalcPointerInputs();
      triggerJump();
    } else if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      e.preventDefault();
      triggerJump();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      keyState.left = false;
      recalcPointerInputs();
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      keyState.right = false;
      recalcPointerInputs();
    }
  });

  // --- Result Share Card Generator (PNG download or Web Share API!) ---
  async function shareResultCard() {
    if (!player || !world) return;
    const card = document.createElement('canvas');
    card.width = 640;
    card.height = 380;
    const c = card.getContext('2d');
    c.imageSmoothingEnabled = false;

    // Background gradient
    const g = c.createLinearGradient(0, 0, 0, 380);
    g.addColorStop(0, '#131c31');
    g.addColorStop(0.65, '#253c6b');
    g.addColorStop(1, '#eef6ff');
    c.fillStyle = g;
    c.fillRect(0, 0, 640, 380);

    // Outer pixel border
    c.strokeStyle = '#ffd93d';
    c.lineWidth = 8;
    c.strokeRect(10, 10, 620, 360);

    // Title & status
    c.fillStyle = '#ffd93d';
    c.font = 'bold 34px Galmuri11, monospace';
    c.fillText('슬로프 스키', 36, 68);
    c.fillStyle = player.cleared ? '#6bcb77' : '#ff595e';
    c.font = 'bold 18px Galmuri11, monospace';
    c.fillText(player.cleared ? 'RUN CLEAR!' : 'WIPEOUT', 36, 98);

    const diffLabel = difficulty === 'easy' ? '이지' : '노말';
    const nick = normalizeNickname(readStorage('slope_ski_last_nick', 'PLAYER')) || 'PLAYER';
    c.fillStyle = '#5ce1e6';
    c.font = 'bold 18px Galmuri11, monospace';
    c.fillText(`${nick} · ${diffLabel}`, 36, 134);

    // Big Score
    c.fillStyle = '#ffffff';
    c.font = 'bold 48px Galmuri11, monospace';
    c.fillText(`${player.score}점`, 36, 200);

    // Stats breakdown
    c.fillStyle = '#e2e8f0';
    c.font = '16px Galmuri11, monospace';
    const pct = Math.min(100, (player.x / world.finishX) * 100);
    c.fillText(`주행 ${player.rideScoreTotal} · 플립 ${player.flipScoreTotal} · 보너스 ${player.bonusScoreTotal}`, 36, 240);
    c.fillText(`시간 ${formatTime(elapsedTime)} · 최고 ${maxSpeedKmh} km/h · 진행 ${pct.toFixed(1)}%`, 36, 268);

    // Draw player's equipped skin (including custom 16x16 pixel skin!)
    c.save();
    c.translate(515, 290);
    c.scale(2.1, 2.1);
    drawSkinCharacter(c, getActiveSkin(), 0);
    c.restore();

    // Footer URL
    c.fillStyle = '#1e293b';
    c.font = 'bold 14px Galmuri11, monospace';
    c.fillText('https://slope-ski-ruddy.vercel.app/', 36, 344);

    card.toBlob(async (blob) => {
      if (!blob) return;
      const file = new File([blob], 'slope-ski-record.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            title: '슬로프 스키 기록',
            text: `슬로프 스키(${diffLabel}) ${player.score}점 달성!`,
            files: [file]
          });
          return;
        } catch (_) {}
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'slope-ski-record.png';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    }, 'image/png');
  }

  if (btnShareCard) btnShareCard.addEventListener('click', shareResultCard);

  btnEasy.addEventListener('click', () => {
    selectedDiff = 'easy';
    writeStorage('slope_ski_sel_diff', 'easy');
    updateDiffUI();
  });
  btnNormal.addEventListener('click', () => {
    selectedDiff = 'normal';
    writeStorage('slope_ski_sel_diff', 'normal');
    updateDiffUI();
  });
  if (btnPlay) {
    btnPlay.addEventListener('click', () => {
      testMode = false;
      startGame(selectedDiff);
    });
  }
  btnRetry.addEventListener('click', () => startGame(difficulty));

  // Admin Test Run button & interactive controls (hyt1218@gmail.com only)
  const btnTestRun = document.getElementById('btn-test-run');
  if (btnTestRun) {
    btnTestRun.addEventListener('click', () => {
      if (!isAdminUser()) return;
      testMode = true;
      testInvuln = true;
      const chkInv = document.getElementById('chk-test-invuln');
      if (chkInv) chkInv.checked = true;
      startGame(selectedDiff);
    });
  }
  const chkTestInvuln = document.getElementById('chk-test-invuln');
  if (chkTestInvuln) {
    chkTestInvuln.addEventListener('change', () => {
      testInvuln = chkTestInvuln.checked;
    });
  }
  const testScoreSlider = document.getElementById('test-score-slider');
  const testScoreVal = document.getElementById('test-score-val');
  if (testScoreSlider) {
    testScoreSlider.addEventListener('pointerdown', (e) => e.stopPropagation());
    testScoreSlider.addEventListener('input', (e) => {
      e.stopPropagation();
      if (!testMode || !player) return;
      const maxS = Math.max(15000, Math.round((bestScore || 10000) * 1.5));
      testScoreSlider.max = String(maxS);
      const val = Math.max(0, Number(testScoreSlider.value) || 0);
      player.score = val;
      if (testScoreVal) testScoreVal.textContent = String(val);
      updateHUD();
    });
  }

  // Interactive progress bar scrubbing during Admin Test Run
  const progTrackInteractive = document.querySelector('.prog-track');
  if (progTrackInteractive) {
    let scrubbingProg = false;
    const scrubTo = (clientX) => {
      if (!testMode || state !== 'playing' || !player || !world) return;
      const rect = progTrackInteractive.getBoundingClientRect();
      const frac = Math.max(0, Math.min(0.995, (clientX - rect.left) / Math.max(1, rect.width)));
      const targetX = 180 + frac * (world.finishX - 180);
      player.x = targetX;
      player.vy = 0;
      player.onGround = true;
      player.angle = getSlopeAngle(targetX);
      player.angVel = 0;
      finishSeq = null;
      streamWorldAhead(targetX + 2600);
      const gy = getBaseSlopeY(targetX);
      player.y = gy;
      camFocusYSmooth = gy;
      camera.x = targetX - (viewW * 0.16) / camera.zoom;
      camera.y = gy - (viewH * (viewH < 480 ? 0.52 : 0.48)) / camera.zoom;
      updateHUD();
    };
    progTrackInteractive.addEventListener('pointerdown', (e) => {
      if (!testMode || state !== 'playing') return;
      e.stopPropagation();
      scrubbingProg = true;
      if (progTrackInteractive.setPointerCapture) progTrackInteractive.setPointerCapture(e.pointerId);
      scrubTo(e.clientX);
    });
    progTrackInteractive.addEventListener('pointermove', (e) => {
      if (!scrubbingProg) return;
      e.stopPropagation();
      scrubTo(e.clientX);
    });
    progTrackInteractive.addEventListener('pointerup', () => { scrubbingProg = false; });
    progTrackInteractive.addEventListener('pointercancel', () => { scrubbingProg = false; });
  }
  btnHome.addEventListener('click', () => {
    state = 'title';
    releaseWakeLock();
    testMode = false;
    finishSeq = null;
    gameoverScreen.classList.add('hidden');
    hud.classList.add('hidden');
    titleScreen.classList.remove('hidden');
    bgmStep = 0;
    if (soundOn) startBGM();
  });

  // Title bottom-right Help / Replay Tutorial button
  const btnHelp = document.getElementById('btn-help');
  if (btnHelp) {
    btnHelp.addEventListener('click', () => {
      removeStorage(TUT_STORAGE_KEY);
      testMode = false;
      startGame(selectedDiff);
    });
  }

  // Title bottom-right Leaderboard & Community button
  const btnTitleLb = document.getElementById('btn-title-lb');
  if (btnTitleLb) {
    btnTitleLb.addEventListener('click', async () => {
      state = 'gameover';
      titleScreen.classList.add('hidden');
      gameoverScreen.classList.add('lb-full'); // Tall 10-row view when opened from Title!
      gameoverScreen.classList.remove('hidden');
      resultBadge.textContent = 'RANKING & TALK';
      resultBadge.className = 'result-badge';
      resultTitle.textContent = '랭킹 / 커뮤니티';
      const pbBanner = document.getElementById('result-pb-banner');
      if (pbBanner) pbBanner.classList.add('hidden');
      const statsEl = gameoverScreen.querySelector('.result-stats');
      if (statsEl) statsEl.classList.add('hidden');
      if (scoreForm) scoreForm.classList.add('hidden');
      if (coinRewardEl) coinRewardEl.classList.add('hidden');
      if (resultMeta) resultMeta.classList.add('hidden');
      if (btnShareCard) btnShareCard.classList.add('hidden');
      bgmStep = 0;
      if (soundOn) startBGM();
      if (lbTabEasy) lbTabEasy.classList.toggle('active', selectedDiff === 'easy');
      if (lbTabNormal) lbTabNormal.classList.toggle('active', selectedDiff === 'normal');
      if (lbTabCommunity) lbTabCommunity.classList.remove('active');
      if (lbRankingPane) lbRankingPane.classList.remove('hidden');
      if (lbCommunityPane) lbCommunityPane.classList.add('hidden');
      if (lbTitle) lbTitle.textContent = selectedDiff === 'easy' ? '랭킹 (이지)' : '랭킹 (노말)';
      if (lbMyRank) lbMyRank.textContent = '';
      if (leaderboardList) leaderboardList.innerHTML = '<li><span class="lb-rank">...</span><span class="lb-name">불러오는 중</span><span class="lb-score"></span></li>';
      const list = await fetchLeaderboard(selectedDiff);
      renderLeaderboard(list, null);
    });
  }

  // Admin Play History button & modal (visible only to hyt1218@gmail.com)
  const btnAdminLogs = document.getElementById('btn-admin-logs');
  const adminLogsScreen = document.getElementById('admin-logs-screen');
  const btnCloseAdminLogs = document.getElementById('btn-close-admin-logs');
  const btnAdminLogsRefresh = document.getElementById('btn-admin-logs-refresh');
  if (btnAdminLogs && adminLogsScreen) {
    btnAdminLogs.addEventListener('click', () => {
      if (!isAdminUser()) return;
      adminLogsScreen.classList.remove('hidden');
      loadAdminPlayLogs();
    });
  }
  if (btnCloseAdminLogs && adminLogsScreen) {
    btnCloseAdminLogs.addEventListener('click', () => adminLogsScreen.classList.add('hidden'));
  }
  if (btnAdminLogsRefresh) {
    btnAdminLogsRefresh.addEventListener('click', () => loadAdminPlayLogs());
  }

  function toggleSound() {
    soundOn = !soundOn;
    const lbl = document.getElementById('btn-sound-label');
    if (lbl) lbl.textContent = soundOn ? '사운드 ON' : '사운드 OFF';
    document.querySelectorAll('.px-snd-on').forEach((el) => el.classList.toggle('hidden', !soundOn));
    document.querySelectorAll('.px-snd-off').forEach((el) => el.classList.toggle('hidden', soundOn));
    if (soundOn) startBGM();
    else stopBGM();
  }

  btnSound.addEventListener('click', toggleSound);
  if (hudSoundBtn) hudSoundBtn.addEventListener('click', toggleSound);
  if (btnShop) {
    btnShop.addEventListener('click', () => {
      renderShop();
      shopScreen.classList.remove('hidden');
    });
  }
  if (btnCloseShop) {
    btnCloseShop.addEventListener('click', () => {
      shopScreen.classList.add('hidden');
    });
  }

  function setPaused(val) {
    if (state !== 'playing') return;
    paused = val;
    if (paused) releaseWakeLock();
    else if (state === 'playing') requestWakeLock();
    if (pauseScreen) pauseScreen.classList.toggle('hidden', !paused);
    if (btnPause) btnPause.textContent = paused ? '▶' : '❚❚';
  }

  if (btnPause) btnPause.addEventListener('click', () => setPaused(!paused));
  if (btnResume) btnResume.addEventListener('click', () => setPaused(false));
  if (btnQuit) {
    btnQuit.addEventListener('click', () => {
      resetTutorialState();
      paused = false;
      testMode = false;
      isTutorialRun = false;
      finishSeq = null;
      state = 'title';
      releaseWakeLock();
      pauseScreen.classList.add('hidden');
      hud.classList.add('hidden');
      titleScreen.classList.remove('hidden');
      if (soundOn) startBGM();
      else stopBGM();
    });
  }

  if (lbTabEasy && lbTabNormal) {
    const switchLbTab = async (tab) => {
      lbTabEasy.classList.toggle('active', tab === 'easy');
      lbTabNormal.classList.toggle('active', tab === 'normal');
      if (lbTabCommunity) lbTabCommunity.classList.toggle('active', tab === 'community');

      if (tab === 'community') {
        if (lbRankingPane) lbRankingPane.classList.add('hidden');
        if (lbCommunityPane) lbCommunityPane.classList.remove('hidden');
        const unlocked = !!(registeredRunNick && registeredRunNick.length > 0);
        if (commLockedMsg) commLockedMsg.classList.toggle('hidden', unlocked);
        if (communityForm) communityForm.classList.toggle('hidden', !unlocked);
        if (commAuthorName && unlocked) commAuthorName.textContent = registeredRunNick;
        const rows = await fetchCommunityPosts();
        renderCommunityPosts(rows);
        return;
      }
      if (lbRankingPane) lbRankingPane.classList.remove('hidden');
      if (lbCommunityPane) lbCommunityPane.classList.add('hidden');
      lbViewDiff = tab;
      lbTitle.textContent = `랭킹 (${tab === 'easy' ? '이지' : '노말'})`;
      const list = await fetchLeaderboard(tab);
      renderLeaderboard(list, submittedEntryId && tab === difficulty ? submittedEntryId : null);
    };
    lbTabEasy.addEventListener('click', () => switchLbTab('easy'));
    lbTabNormal.addEventListener('click', () => switchLbTab('normal'));
    if (lbTabCommunity) lbTabCommunity.addEventListener('click', () => switchLbTab('community'));
  }

  if (communityForm) {
    communityForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!registeredRunNick) {
        if (commError) {
          commError.textContent = '리더보드에 먼저 등록해 주세요!';
          commError.classList.remove('hidden');
        }
        return;
      }
      const nick = registeredRunNick;
      const msg = (commMsg.value || '').trim().slice(0, 120);
      if (!msg) return;
      if (isBadNickname(msg)) {
        if (commError) {
          commError.textContent = '부적절한 표현은 등록할 수 없습니다.';
          commError.classList.remove('hidden');
        }
        return;
      }
      if (commError) commError.classList.add('hidden');
      await postCommunityMessage(nick, msg);
      commMsg.value = '';
      const rows = await fetchCommunityPosts();
      renderCommunityPosts(rows);
    });
  }

  scoreForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (testMode || isTutorialRun || state !== 'gameover') return;
    const submitRunId = currentRunId;
    const nick = normalizeNickname(nicknameInput.value);
    if (!nick) return;
    if (isBadNickname(nick)) {
      if (nickError) {
        nickError.textContent = '부적절한 닉네임은 사용할 수 없습니다.';
        nickError.classList.remove('hidden');
      }
      return;
    }
    if (nickError) nickError.classList.add('hidden');
    writeStorage('slope_ski_last_nick', nick);

    btnSubmitScore.disabled = true;
    const { list, highlightId, onlineSaved } = await submitLeaderboardEntry(difficulty, nick, player.score);
    if (submitRunId !== currentRunId) return; // Ignore stale response after starting a new run!
    submittedEntryId = highlightId;
    if (onlineSaved) {
      registeredRunNick = nick;
      if (commAuthorName) commAuthorName.textContent = nick;
      if (commLockedMsg) commLockedMsg.classList.add('hidden');
      if (communityForm) communityForm.classList.remove('hidden');
    } else if (nickError) {
      nickError.textContent = '오프라인 상태라 로컬에만 저장됐습니다. (커뮤니티 작성은 온라인 등록 필요)';
      nickError.classList.remove('hidden');
    }
    lbViewDiff = difficulty;
    if (lbTabEasy) lbTabEasy.classList.toggle('active', difficulty === 'easy');
    if (lbTabNormal) lbTabNormal.classList.toggle('active', difficulty === 'normal');
    lbTitle.textContent = `랭킹 (${difficulty === 'easy' ? '이지' : '노말'})`;
    scoreForm.classList.add('hidden');
    renderLeaderboard(list, submittedEntryId);
  });

  // --- Update Loop ---
  function update(dt) {
    animTick += dt;
    if (state === 'title') titleAnimTime += dt;

    // Snow always animates
    for (const s of snowFlakes) {
      s.x += s.speedX * dt;
      s.y += s.speedY * dt;
      if (s.x < -10) s.x = viewW + 10;
      if (s.y > viewH + 10) s.y = -10;
    }

    // Birds / crows fly across sky
    if (Math.random() < dt * 0.28 && birds.length < 7) {
      spawnBirdFlock();
    }
    for (let i = birds.length - 1; i >= 0; i--) {
      const b = birds[i];
      b.x -= b.speed * dt;
      b.flapPhase += dt * 11;
      if (b.x < -60) birds.splice(i, 1);
    }

    if (state !== 'playing' || paused || !player || !world) return;

    elapsedTime += dt;

    if (player.invuln > 0) player.invuln = Math.max(0, player.invuln - dt);
    if (player.slowTimer > 0) player.slowTimer = Math.max(0, player.slowTimer - dt);
    if (player.iceBoostTimer > 0) player.iceBoostTimer = Math.max(0, player.iceBoostTimer - dt);
    if (player.rainbowTimer > 0) player.rainbowTimer = Math.max(0, player.rainbowTimer - dt);
    if (player.iceShield && player.iceShieldTimer > 0) {
      player.iceShieldTimer = Math.max(0, player.iceShieldTimer - dt);
      if (player.iceShieldTimer <= 0) {
        player.iceShield = false;
        addPopup(player.x, player.y - 46, '보호막 종료', '#94a3b8');
      }
    }
    if (camera.shake > 0) camera.shake = Math.max(0, camera.shake - dt * 28);

    // Check ice boost strips when on ground — each strip PERMANENTLY boosts run speed (+8%, max 18 stacks)!
    // Early game: step on ice for big speed-score gains. Late game: jump over ice to avoid uncontrollable speed!
    let onIce = false;
    if (player.onGround) {
      for (const ic of world.icePatches) {
        if (player.x >= ic.x && player.x <= ic.x + ic.w) {
          onIce = true;
          if (!ic.boosted) {
            ic.boosted = true;
            player.iceStacks = Math.min(18, (player.iceStacks || 0) + 1);
            player.iceBoostTimer = 0.75;
            sfxIce();
            haptic([20]);
            const pct = player.iceStacks * 8;
            addPopup(player.x, player.y - 54, `얼음 가속 +${pct}%`, player.iceStacks >= 7 ? '#ff8c42' : '#5ce1e6');
          }
          break;
        }
      }
    }

    // Progressive speed + permanent ice stacks + slowdown/rainbow (preserve full momentum while airborne!)
    const speedMult = getSpeedMultiplier(elapsedTime);
    const fullTargetSpeed = BASE_SPEED[difficulty] * speedMult;
    if (player.onGround) {
      const permIceMult = 1 + (player.iceStacks || 0) * 0.08;
      const slowMult = player.slowTimer > 0 && player.rainbowTimer <= 0 ? 0.50 : 1.0;
      const rainbowMult = player.rainbowTimer > 0 ? 2.0 : 1.0;
      const targetSpeed = fullTargetSpeed * slowMult * permIceMult * rainbowMult;
      player.vx += (targetSpeed - player.vx) * Math.min(1, dt * 6.0);
      if (onIce && Math.random() < 0.7) {
        particles.push({ x: player.x - 14, y: player.y - 2, vx: -60, vy: -30, size: 4, color: '#8be9fd', life: 0.3 });
      }
    }
    // In mid-air, keep exact horizontal inertia (player.vx unchanged!)
    const prevX = player.x;
    const prevInGap = isInGap(prevX);
    player.x += player.vx * dt;

    // Record player's own ghost replay frame every 0.12s (capped at 1400 frames)
    ghostRecordTimer += dt;
    if (ghostRecordTimer >= 0.12 && ghostFrames.length < 1400) {
      ghostRecordTimer = 0;
      const dy = Math.round(getBaseSlopeY(player.x) - player.y);
      const aDeg = Math.round(player.angle * 100);
      ghostFrames.push([
        Math.round(elapsedTime * 1000),
        Math.round(player.x),
        dy,
        aDeg,
        player.invuln > 0.2 ? 1 : 0
      ]);
    }

    // Update Rival Ghost (경쟁자 모드: weaves gently ahead/behind so you overtake & battle!)
    // Strictly enforces the REAL player BACKFLIP_SPEED / FRONTFLIP_SPEED (no impossible fast flips!)
    if (ghostData) {
      const rivalWave = Math.sin(elapsedTime * 0.45) * 135 + 35; // -100px behind .. +170px ahead!
      const targetLeadX = player.x + rivalWave;
      const gap = targetLeadX - ghostData.x;
      const desiredVx = Math.max(player.vx * 0.82, Math.min(player.vx * 1.16, player.vx + gap * 1.1));
      ghostData.x += desiredVx * dt;
      const gx = ghostData.x;
      const baseSlopeA = getSlopeAngle(gx);
      let gDy = 0;
      let gAngle = baseSlopeA;
      let gLabel = '';
      let rampActive = false;

      // 1. Climb jump ramps pixel-for-pixel & spin ONLY as fast as the REAL player flip speed allows!
      for (const r of world.ramps) {
        const launchX = r.x + r.w;
        if (gx >= r.x && gx <= launchX) {
          const t = (gx - r.x) / r.w;
          gDy = r.h * t;
          gAngle = baseSlopeA - Math.atan2(r.h, r.w);
          rampActive = true;
        } else if (gx > launchX) {
          const mGrav = getMapGrav();
          const mBoost = (r.boost || RAMP_BOOST) * getMapJumpScale();
          const rvx = Math.max(200, BASE_SPEED[difficulty] * getSpeedMultiplier(elapsedTime) * (r.speedBoost || 1.05));
          const ft = (gx - launchX) / rvx;
          const totalT = (2 * Math.abs(mBoost)) / mGrav;
          if (ft < totalT * 1.08) {
            const arc = r.h - (mBoost * ft + 0.5 * mGrav * ft * ft);
            if (arc > gDy) {
              gDy = arc;
              rampActive = true;
              const u = Math.min(1, ft / Math.max(0.1, totalT));
              const maxFrontFlips = Math.floor((totalT * FRONTFLIP_SPEED) / (Math.PI * 2.0));
              const maxBackFlips = Math.floor((totalT * BACKFLIP_SPEED) / (Math.PI * 2.0));
              if (maxFrontFlips >= 1) {
                const flips = Math.min(r.tier || 1, maxFrontFlips);
                gAngle = baseSlopeA + u * Math.PI * 2 * flips;
                gLabel = `프런트 x${flips}`;
              } else if (maxBackFlips >= 1) {
                gAngle = baseSlopeA - u * Math.PI * 2;
                gLabel = '백플립';
              } else {
                gAngle = baseSlopeA;
              }
            }
          }
        }
      }

      // 2. Smooth cliff glide using real FRONTFLIP_SPEED cap!
      if (!rampActive && world.drops) {
        const refVxCliff = Math.max(200, BASE_SPEED[difficulty] * getSpeedMultiplier(elapsedTime));
        for (const d of world.drops) {
          if (gx >= d.startX && gx <= d.startX + 760) {
            const u = (gx - d.startX) / 760;
            const dropArc = d.amount * (1 - u * u);
            if (dropArc > gDy) {
              gDy = dropArc;
              rampActive = true;
              const estCliffT = 760 / refVxCliff;
              const safeFrontFlips = Math.max(0, Math.floor((estCliffT * FRONTFLIP_SPEED) / (Math.PI * 2.0)));
              if (safeFrontFlips >= 1) {
                gAngle = baseSlopeA + u * Math.PI * 2 * Math.min(2, safeFrontFlips);
                gLabel = safeFrontFlips >= 2 ? '프런트 x2' : '프런트';
              } else {
                gAngle = baseSlopeA;
              }
            }
          }
        }
      }

      // 3. Clean REAL-PHYSICS jump over obstacles & gaps (exact player JUMP_VEL & gravity, no early hop / fast drop!)
      if (!rampActive) {
        const mGrav = getMapGrav();
        const jScale = getMapJumpScale();
        const jVy = JUMP_VEL * jScale; // negative upward velocity matching real player jump
        const refVx = Math.max(200, BASE_SPEED[difficulty] * getSpeedMultiplier(elapsedTime));
        const gYNow = getBaseSlopeY(gx);
        const flatAirT = (2 * Math.abs(jVy)) / mGrav;
        const maxJumpDist = refVx * (flatAirT * 1.45); // allows extra airtime downhill

        for (const o of world.obstacles) {
          const isTall = o.type === 'house' || o.type === 'tree';
          const lead = Math.min(58, Math.max(24, refVx * (isTall ? 0.16 : 0.13)));
          const takeoffX = o.x - lead;
          if (gx > takeoffX && gx < takeoffX + maxJumpDist) {
            const ft = (gx - takeoffX) / refVx;
            const takeoffY = getBaseSlopeY(takeoffX);
            const airY = takeoffY + jVy * ft + 0.5 * mGrav * ft * ft;
            const hop = gYNow - airY;
            if (hop > gDy) {
              gDy = hop;
              if (o.type === 'house' && flatAirT * BACKFLIP_SPEED >= Math.PI * 2.15 && ft > 0.08 && ft < flatAirT * 0.92) {
                const spinP = (ft - 0.08) / Math.max(0.2, flatAirT * 0.84);
                gAngle = baseSlopeA - Math.min(1, spinP) * Math.PI * 2;
                gLabel = '백플립';
              } else {
                gAngle = baseSlopeA; // Clean upright jump matching real player airtime!
              }
            }
          }
        }
        for (const gp of world.gaps) {
          const lead = Math.min(44, Math.max(18, refVx * 0.08));
          const takeoffX = gp.x - lead;
          if (gx > takeoffX && gx < takeoffX + maxJumpDist) {
            const ft = (gx - takeoffX) / refVx;
            const takeoffY = getBaseSlopeY(takeoffX);
            const airY = takeoffY + jVy * ft + 0.5 * mGrav * ft * ft;
            const hop = gYNow - airY;
            if (hop > gDy) {
              gDy = hop;
              gAngle = baseSlopeA;
            }
          }
        }
      }

      ghostData.dy = gDy;
      ghostData.angle = gAngle;
      ghostData.hit = false;
      ghostData.tip = gDy > 24 ? gLabel : '';
    }

    // Track rainbow/skin trail
    const sk = getActiveSkin();
    if (player.combo >= 2 || player.iceBoostTimer > 0 || sk.id !== 'basic') {
      feverTrail.push({ x: player.x, y: player.y - 10, life: 0.36, color: sk.trail });
      if (feverTrail.length > 26) feverTrail.shift();
    }
    for (let i = feverTrail.length - 1; i >= 0; i--) {
      feverTrail[i].life -= dt;
      if (feverTrail[i].life <= 0) feverTrail.splice(i, 1);
    }

    // Stream terrain ahead of zoomed-out camera
    streamWorldAhead(player.x + viewW / Math.max(0.55, camera.zoom) + 1400);

    // Distance/time-based riding score (starts tiny, matches obstacle clearing at ~5 min!)
    const speedRatio = Math.max(0.25, player.vx / fullTargetSpeed);
    const rideRate = getRideScoreRate(elapsedTime) * speedRatio;
    player.rideScoreFloat += rideRate * dt;
    if (player.rideScoreFloat >= 1) {
      const addPts = Math.floor(player.rideScoreFloat);
      player.rideScoreFloat -= addPts;
      player.score += addPts;
      player.rideScoreTotal += addPts;
    }

    // Ground & Gravity (follows undulating slope angle!)
    const groundY = getGroundY(player.x);
    const slopeAngle = getSlopeAngle(player.x);

    if (player.onGround) {
      // Detach cleanly into free-fall on BOTH gaps AND giant cliff drop-offs!
      if (groundY === Infinity || groundY - player.y > 36) {
        player.onGround = false;
        player.vy = Math.max(player.vy, 10);
      } else {
        const ramp = getRampAt(player.x);
        player.y = groundY;
        const targetAngle = ramp ? slopeAngle - Math.atan2(ramp.h, ramp.w) : slopeAngle;
        player.angle += (targetAngle - player.angle) * Math.min(1, dt * 14);
        player.angVel = 0;
        if (Math.random() < 0.42) {
          particles.push({
            x: player.x - 16,
            y: player.y - 2,
            vx: -40 - Math.random() * 55,
            vy: -16 - Math.random() * 30,
            size: 3,
            color: '#e8f4ff',
            life: 0.28
          });
        }
        // No auto-jump on ramps! Player must time jump manually; otherwise naturally drops off the lip.
      }
    } else {
      const groundBelowNow = getBaseSlopeY(player.x);
      const heightBelowNow = groundBelowNow - player.y;
      // Only apply gentler cliff-glide gravity on REAL giant cliff drops (never on normal 2x/3x jump ramps!)
      const isDeepDrop = heightBelowNow > 180 && isOverCliffDrop(player.x);
      const baseMapGrav = getMapGrav();
      const effGrav = isDeepDrop ? baseMapGrav * 0.48 : baseMapGrav;
      player.vy += effGrav * dt;
      if (isDeepDrop && player.vy > 480) player.vy = 480;
      player.y += player.vy * dt;

      // Swept gap exit check: exiting a gap below its far edge means you fell into it!
      const nowInGap = isInGap(player.x);
      if (prevInGap && !nowInGap && !finishSeq) {
        const farEdgeY = getBaseSlopeY(prevInGap.x + prevInGap.w);
        if (player.y > farEdgeY + 8) {
          sfxFall();
          endGame(false);
          return;
        }
      }

      let spin = 0;
      if (input.left && !input.right) spin = -1;
      else if (input.right && !input.left) spin = 1;

      if (spin !== 0) {
        const flipSpeed = spin < 0 ? BACKFLIP_SPEED : FRONTFLIP_SPEED;
        const targetAngVel = spin * flipSpeed;
        player.angVel += (targetAngVel - player.angVel) * Math.min(1, dt * 11.0);
        if (player.airFlipsCount === 0) player.airFlipDir = spin;
      } else {
        player.angVel *= Math.max(0, 1 - FLIP_DAMPING * dt);
      }

      if (Math.abs(player.angVel) > 0.01) {
        const dAngle = player.angVel * dt;
        player.angle += dAngle;
        player.airAccumAngle += dAngle;

        const completedFlips = Math.floor(Math.abs(player.airAccumAngle) / (Math.PI * 2.0));
        if (completedFlips > player.airFlipsCount) {
          player.airFlipsCount = completedFlips;
          // Lock flip direction from actual accumulated rotation (no last-second opposite tap cheat!)
          player.airFlipDir = player.airAccumAngle < 0 ? -1 : 1;
          sfxFlip(completedFlips);
          spawnParticles(player.x, player.y - 18, 10, '#ffd93d', 150);
        }
      }

      if (player.airFlipsCount > 0) {
        const label = player.airFlipDir < 0 ? 'BACKFLIP' : 'FRONTFLIP';
        const pts = calcFlipScore(player.airFlipsCount, player.airFlipDir);
        airFlipText.textContent = `${label} x${player.airFlipsCount} (+${pts})`;
        airStatus.classList.remove('hidden');
      }

      // Check landing (3-tier precision judgment)
      if (groundY !== Infinity && player.y >= groundY && player.vy > 0) {
        player.y = groundY;
        player.vy = 0;
        player.onGround = true;

        let rel = (player.angle - slopeAngle) % (Math.PI * 2);
        if (rel > Math.PI) rel -= Math.PI * 2;
        if (rel < -Math.PI) rel += Math.PI * 2;
        const absRel = Math.abs(rel);

        if (absRel > CLEAN_LAND_RAD) {
          // 거꾸로 착지 -> 하트 -1 (중간 감속 제거: 절반은 정상 착지, 절반은 HP 감소!)
          if (!finishSeq) {
            takeDamage('거꾸로 착지!');
            if (runEnded) return;
          }
        } else if (player.airFlipsCount > 0 && !finishSeq) {
          // 제대로 착지 -> 콤보 증가 + 백(50)/프런트(100) 배율 적용 점수 획득!
          player.combo += 1;
          const mult = getComboMult();
          const pts = Math.round(calcFlipScore(player.airFlipsCount, player.airFlipDir) * mult);
          player.score += pts;
          player.flipScoreTotal += pts;
          const dirName = player.airFlipDir < 0 ? '백플립' : '프런트플립';
          const comboTag = mult > 1 ? ` x${mult.toFixed(1)}` : '';
          addPopup(player.x, player.y - 58, `${dirName} ${player.airFlipsCount}바퀴 +${pts}${comboTag}`, '#ffd93d');
          spawnParticles(player.x, player.y, 16, '#ffd93d', 180);
          sfxBonus();
          haptic([18, 25, 18]);
        } else {
          sfxLand();
          spawnParticles(player.x, player.y, 7, '#ffffff', 95);
        }

        player.airFlipsCount = 0;
        player.airAccumAngle = 0;
        player.angle = slopeAngle;
        airStatus.classList.add('hidden');
      }

      // Fell into cliff gap
      const baseAtPlayer = getBaseSlopeY(player.x);
      if (player.y > baseAtPlayer + 270) {
        sfxFall();
        endGame(false);
        return;
      }
    }

    // Check obstacles (houses allow ROOF RIDING from above!)
    for (const obs of world.obstacles) {
      const obsBaseY = getBaseSlopeY(obs.x + obs.w * 0.5);
      const px = player.x;
      const py = player.y;

      if (!obs.hit && !obs.cleared) {
        // Swept horizontal overlap so fast speeds (e.g. 18 ice stacks) never tunnel through obstacles at 30fps!
        const minX = Math.min(prevX, px);
        const maxX = Math.max(prevX, px);
        const horizOverlap = maxX > obs.x + 4 && minX < obs.x + obs.w - 4;
        if (obs.type === 'house' && horizOverlap) {
          const roofTopY = obsBaseY - obs.h;
          if (py >= roofTopY - 12 && py <= roofTopY + 18 && player.vy >= -40) {
            obs.cleared = true;
            player.vy = -590;
            player.vx *= 1.07;
            player.onGround = false;
            player.score += 60;
            player.bonusScoreTotal += 60;
            sfxRamp(2);
            addPopup(player.x, player.y - 54, '지붕 라이딩! +60', '#ffd93d');
            spawnParticles(player.x, player.y, 12, '#ffd93d', 150);
            continue;
          }
        }
        if (obs.type !== 'house' && horizOverlap && !player.onGround) {
          const clearance = (obsBaseY - obs.h) - py;
          if (clearance >= -6 && (obs.minClearance === undefined || clearance < obs.minClearance)) {
            obs.minClearance = clearance;
          }
        }
        if (horizOverlap && py > obsBaseY - obs.h + 16 && !finishSeq) {
          obs.hit = true;
          const names = {
            house: '집 충돌!',
            snowman: '눈사람 충돌!',
            rudolph: '루돌프 썰매!',
            gift: '선물 꾸러미!',
            tree: '나무 충돌!',
            car: '차량 충돌!'
          };
          takeDamage(names[obs.type] || '장애물 충돌!');
          if (runEnded) return;
        } else if (px > obs.x + obs.w + 14) {
          obs.cleared = true;
          if (!player.onGround || py < obsBaseY - 12) {
            const isNearMiss = obs.minClearance !== undefined && obs.minClearance <= 48;
            const bonus = isNearMiss ? 80 : 50;
            player.score += bonus;
            player.bonusScoreTotal += bonus;
            if (isNearMiss) {
              addPopup(player.x, player.y - 52, '아슬아슬! +80', '#ffd93d');
              spawnParticles(player.x, player.y - 12, 12, '#ffd93d', 150);
              haptic([18]);
              sfxCoin();
            } else {
              addPopup(player.x, player.y - 46, '장애물 점프! +50', '#5ce1e6');
            }
            sfxBonus();
          }
        }
      }
    }

    // (1-heart one-coin mode: heart pickup collection removed)

    // Collect plump round coins (+5 base, with floating popup!)
    for (const c of world.coins) {
      if (c.got) continue;
      const dx = player.x - c.x;
      const dy = (player.y - 24) - c.y;
      if (dx * dx + dy * dy < 42 * 42) {
        c.got = true;
        const pts = Math.round(5 * getComboMult());
        player.score += pts;
        player.bonusScoreTotal += pts;
        sfxCoin();
        addPopup(c.x, c.y - 16, `+${pts}`, '#ffe46b');
        spawnParticles(c.x, c.y, 6, '#ffe46b', 90);
      }
    }

    // Collect powerups: Ice Potion (30s 1-hit shield, blinks last 10s) & Rainbow (5s 2x speed + invincible!)
    for (const pw of world.powerups) {
      if (pw.got) continue;
      const dx = player.x - pw.x;
      const dy = (player.y - 24) - pw.y;
      if (dx * dx + dy * dy < 42 * 42) {
        pw.got = true;
        if (pw.type === 'ice_potion') {
          player.iceShield = true;
          player.iceShieldTimer = 30.0;
          sfxIce();
          haptic([30, 20, 40]);
          const meta = MAP_META[currentMapTheme] || MAP_META.snow;
          addPopup(pw.x, pw.y - 26, `${meta.shieldName} 30초!`, '#8be9fd');
          spawnParticles(pw.x, pw.y, 14, '#8be9fd', 150);
        } else {
          player.rainbowTimer = 5.0;
          player.vx = Math.max(player.vx, BASE_SPEED[difficulty] * getSpeedMultiplier(elapsedTime) * 2.0);
          sfxClear();
          haptic([40, 20, 40, 20, 70]);
          const meta = MAP_META[currentMapTheme] || MAP_META.snow;
          addPopup(pw.x, pw.y - 28, `${meta.rushName} 5초 무적`, '#ffd93d');
          spawnParticles(pw.x, pw.y, 20, '#ff6bff', 200);
        }
      }
    }

    // Check gap bonus
    for (const gap of world.gaps) {
      if (!gap.cleared && player.x > gap.x + gap.w + 10) {
        gap.cleared = true;
        player.score += 50;
        player.bonusScoreTotal += 50;
        addPopup(player.x, player.y - 46, '낭떠러지 돌파! +50', '#6bcb77');
        sfxBonus();
      }
    }

    // Update particles & popups
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 420 * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
    for (let i = popups.length - 1; i >= 0; i--) {
      const pop = popups[i];
      pop.y += pop.vy * dt;
      pop.life -= dt;
      if (pop.life <= 0) popups.splice(i, 1);
    }

    // Two-stage ultra-smooth camera & perspective zoom (silky glide on slopes, ramps & cliffs!)
    const baseAtP = getBaseSlopeY(player.x);
    const heightAbove = Math.max(0, baseAtP - player.y);
    const defaultZoom = getBaseZoom();
    const speedRatioZoom = Math.max(0, (player.vx - BASE_SPEED.easy) / 480);
    const airRatio = Math.min(1, heightAbove / 980);
    const airSmooth = airRatio * airRatio * (3 - 2 * airRatio);
    const airZoom = airSmooth * 0.44;
    let targetZoom = Math.max(0.32, Math.min(defaultZoom, defaultZoom - speedRatioZoom * 0.14 - airZoom));

    // Dramatic zoom-in right on the rider during the GOAL slow-motion finish!
    if (finishSeq) {
      targetZoom = Math.max(1.12, defaultZoom * 1.48);
    }

    const zoomK = finishSeq ? 2.2 : (targetZoom < camera.zoom ? 2.1 : 1.4);
    camera.zoom += (targetZoom - camera.zoom) * (1 - Math.exp(-zoomK * dt));

    const lookAhead = finishSeq ? 0.42 : (viewW < 640 ? 0.16 : 0.18);
    const fRatio = Math.min(1, Math.max(0, (heightAbove - 60) / 420));
    const fSmooth = fRatio * fRatio * (3 - 2 * fRatio);
    const rawFocusY = player.y + (baseAtP - player.y) * (0.44 * fSmooth);
    if (camFocusYSmooth === null) camFocusYSmooth = rawFocusY;
    camFocusYSmooth += (rawFocusY - camFocusYSmooth) * (1 - Math.exp(-6.5 * dt));

    const playerYFrac = finishSeq ? 0.54 : (viewH < 480 ? 0.52 : 0.48);
    const targetCamX = player.x - (viewW * lookAhead) / camera.zoom;
    const targetCamY = camFocusYSmooth - (viewH * playerYFrac) / camera.zoom;
    camera.x += (targetCamX - camera.x) * (1 - Math.exp(-5.8 * dt));
    camera.y += (targetCamY - camera.y) * (1 - Math.exp(-4.2 * dt));

    // Burning fire border intensity as player approaches / beats #1 high score!
    if (burnBorderEl) {
      if (bestScore > 0 && player && player.score >= bestScore * 0.70) {
        const ratio = player.score / bestScore;
        const opacity = Math.min(1, Math.max(0.18, (ratio - 0.68) / 0.32));
        burnBorderEl.style.opacity = opacity.toFixed(2);
        burnBorderEl.classList.toggle('blazing', ratio >= 1.0);
        burnBorderEl.classList.toggle('hot', ratio < 1.0);
      } else {
        burnBorderEl.style.opacity = '0';
        burnBorderEl.classList.remove('hot', 'blazing');
      }
    }

    updateHUD();

    // Start dramatic GOAL slow-motion + zoom + fireworks sequence!
    if (!finishSeq && player.x >= world.finishX) {
      finishSeq = { timer: 0, fireworkCooldown: 0 };
      sfxClear();
      haptic([40, 30, 60, 30, 100]);
      addPopup(player.x, player.y - 68, '🏁 GOAL!! 완주!!', '#ffd93d');
    }
    // Contextual first-time tutorial pauses with world-space circle spotlights!
    if (!tutActive && tutFlags.introDone && !testMode) {
      if (!tutFlags.obsShown) {
        const no = world.obstacles.find((o) => o.x > player.x && o.x - player.x < 175);
        if (no) {
          tutFlags.obsShown = true;
          showTutorialStep(
            '실전 1/8 · 장애물',
            '타이밍 맞춰 점프!',
            '장애물이에요! 점프 버튼을 눌러 뛰어넘으세요. 원코인이라 박으면 바로 게임이 끝납니다!',
            null,
            null,
            { x: no.x + no.w * 0.5, y: getBaseSlopeY(no.x + no.w * 0.5) - no.h * 0.5, r: 58 },
            true,
            no.x - 38
          );
        }
      } else if (!tutFlags.r1Shown) {
        const nr1 = world.ramps.find((r) => r.tier === 1 && r.x > player.x - 40 && r.x - player.x < 140);
        if (nr1) {
          tutFlags.r1Shown = true;
          showTutorialStep(
            '실전 2/8 · 1배 경사대',
            '경사대 끝에서 점프!',
            '자동 점프가 아니에요! 경사대 끝(오른쪽 끝)까지 올라가서 점프하면 코인과 추가 점수를 얻습니다.',
            null,
            null,
            { x: nr1.x + nr1.w * 0.85, y: getBaseSlopeY(nr1.x + nr1.w) - nr1.h * 0.75, r: 72 },
            true,
            nr1.x + nr1.w - 18
          );
        }
      } else if (!tutFlags.r2Shown) {
        const nr2 = world.ramps.find((r) => r.tier === 2 && r.x > player.x - 40 && r.x - player.x < 140);
        if (nr2) {
          tutFlags.r2Shown = true;
          showTutorialStep(
            '실전 3/8 · 2배 경사대',
            '이건 2배 경사대예요!',
            '끝에서 점프하면 훨씬 높게 뛰어오릅니다! 공중에서 좌/우를 꾹 눌러 2바퀴 플립에 도전해 보세요!',
            null,
            null,
            { x: nr2.x + nr2.w * 0.85, y: getBaseSlopeY(nr2.x + nr2.w) - nr2.h * 0.75, r: 84 },
            true,
            nr2.x + nr2.w - 18
          );
        }
      } else if (!tutFlags.gapShown) {
        const ng = world.gaps.find((g) => g.x > player.x && g.x - player.x < 185);
        if (ng) {
          tutFlags.gapShown = true;
          showTutorialStep(
            '실전 4/8 · 싱크홀 / 구멍',
            '입구에서 점프!',
            '싱크홀·얼음 호수·크레바스에 빠지면 바로 종료됩니다. 미리 점프해서 넘어가세요!',
            null,
            null,
            { x: ng.x + ng.w * 0.5, y: getBaseSlopeY(ng.x + ng.w * 0.5) + 12, r: 88 },
            true,
            ng.x - 24
          );
        }
      } else if (!tutFlags.cliffShown && world.drops) {
        const nd = world.drops.find((d) => d.startX > player.x && d.startX - player.x < 170);
        if (nd) {
          tutFlags.cliffShown = true;
          showTutorialStep(
            '실전 5/8 · 거대 절벽',
            '거대 절벽 도약!',
            '떨어지는 시간이 길어 여러 번 회전할 수 있어요! 끝에서 점프해 멋지게 도약해 보세요!',
            null,
            null,
            { x: nd.startX, y: getBaseSlopeY(nd.startX - 4), r: 76 },
            true,
            nd.startX - 24
          );
        }
      } else if (tutFlags.cliffShown && !tutFlags.landShown && !player.onGround && player.vy > 80) {
        const hBelow = getBaseSlopeY(player.x) - player.y;
        if (hBelow > 30 && hBelow < 210) {
          tutFlags.landShown = true;
          showLiveTutorialTip(
            '실전 6/8 · 착지 각도!',
            '좌우로 보드 각도 맞추기!',
            '거꾸로 착지하면 게임 끝! 왼쪽/오른쪽을 눌러 보드가 슬로프와 평행해지면 착지가 진행됩니다.',
            { x: player.x, y: player.y - 20, r: 68 },
            player.x,
            true,
            true
          );
        }
      } else {
        if (tutFlags.landShown && !tutFlags.itemShown) {
          const npw = world.powerups.find((pw) => !pw.got && pw.x > player.x && pw.x - player.x < 210);
          if (npw) {
            tutFlags.itemShown = true;
            showLiveTutorialTip(
              '실전 7/8 · 아이템',
              '보호막 & 무지개 대시!',
              '파란 보호막 물약은 30초간 1회 무적! 무지개 아이템은 5초 동안 2배 광속 질주 + 무적입니다!',
              { x: npw.x, y: npw.y, r: 62 },
              npw.x + 120,
              true,
              false
            );
          }
        }
        if (tutFlags.landShown && !tutFlags.roofShown && player.onGround) {
          const nh = world.obstacles.find((o) => o.type === 'house' && o.x > player.x && o.x - player.x < 280);
          if (nh) {
            tutFlags.roofShown = true;
            showLiveTutorialTip(
              '실전 8/8 · 집 지붕',
              '지붕은 자동 점프!',
              '집 지붕 위를 밟으면 자동으로 크게 다시 점프됩니다! 후반 연속 집 지붕을 밟아 날아보세요!',
              { x: nh.x + nh.w * 0.5, y: getBaseSlopeY(nh.x + nh.w * 0.5) - nh.h, r: 78 },
              nh.x - 115,
              false,
              false
            );
          }
        }
        // Only show "이제 직접 해 보세요!" completion card during an ACTIVE tutorial (never in a real game!)
        if (isTutorialRun && readStorage(TUT_STORAGE_KEY) !== '1' && tutFlags.roofShown && !tutFlags.doneCardShown && !tutActive) {
          const hPassed = world.obstacles.find((o) => o.type === 'house' && o.x + o.w + 180 < player.x);
          if (hPassed) {
            tutFlags.doneCardShown = true;
            showTutorialStep(
              '튜토리얼 완료!',
              '이제 직접 해 보세요!',
              '모든 조작을 익혔어요! 화면을 누르면 처음부터 실전 주행을 시작합니다.',
              null,
              () => {
                finishTutorial();
              },
              null,
              false
            );
          }
        }
      }
    }
  }

  function takeDamage(label) {
    if (testMode && testInvuln) return;
    if (player.invuln > 0) return;
    if (player.rainbowTimer > 0) return; // Rainbow 10s invincible!
    if (player.iceShield) {
      // Ice potion absorbs 1 hit!
      player.iceShield = false;
      player.iceShieldTimer = 0;
      player.invuln = 1.0;
      sfxIce();
      haptic([30, 20, 40]);
      spawnParticles(player.x, player.y - 22, 18, '#8be9fd', 190);
      addPopup(player.x, player.y - 52, '얼음 보호막 발동!', '#8be9fd');
      return;
    }
    player.combo = 0;
    player.hp -= 1;
    player.invuln = 1.0;
    player.slowTimer = 1.1;
    camera.shake = 10;
    sfxHit();
    haptic([65, 30, 85]);
    spawnParticles(player.x, player.y - 16, 14, '#ff595e', 170);
    addPopup(player.x, player.y - 50, label, '#ff595e');
    updateHUD();
    if (player.hp <= 0) {
      endGame(false);
    }
  }

  // --- Rendering (8-bit pixel style) ---
  let lastBgGroundColor = '';
  function drawBackground(timeVal) {
    const pal = getSkyPalette(timeVal);
    const night = getNightFactor(timeVal);
    const mmBg = MAP_META[currentMapTheme] || MAP_META.snow;
    const gColor = mmBg.ground[night > 0.5 ? 1 : 0];
    if (gColor !== lastBgGroundColor) {
      lastBgGroundColor = gColor;
      document.documentElement.style.backgroundColor = gColor;
      document.body.style.backgroundColor = gColor;
    }

    // Banded retro sky
    const grad = ctx.createLinearGradient(0, 0, 0, viewH);
    grad.addColorStop(0, pal.top);
    grad.addColorStop(0.48, pal.mid);
    grad.addColorStop(1, pal.low);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, viewW, viewH);

    // Stars at dusk/night
    if (night > 0.08) {
      for (const st of stars) {
        const twinkle = 0.55 + 0.45 * Math.sin(animTick * 3 + st.phase);
        ctx.fillStyle = `rgba(255, 252, 224, ${night * twinkle})`;
        ctx.fillRect(Math.floor(st.x * viewW), Math.floor(st.y * viewH), st.size, st.size);
      }
    }

    // Sun / Moon arc (kept clear of mobile status bar / HUD in both portrait & landscape)
    const isTallMobile = viewH > viewW * 1.2;
    const skyObjBaseY = viewH < 480 ? 96 : isTallMobile ? Math.max(195, viewH * 0.23) : Math.max(135, viewH * 0.18);
    const p = getCyclePos(timeVal);
    if (night < 0.7) {
      // Sun
      const sunX = viewW * 0.85 - (p < 0.5 ? p : 0) * viewW * 0.7;
      const sunY = skyObjBaseY + Math.sin(p * Math.PI * 2) * 26;
      ctx.globalAlpha = Math.max(0, 1 - night * 1.3);
      ctx.fillStyle = '#fff5c2';
      ctx.fillRect(sunX - 24, sunY - 24, 48, 48);
      ctx.fillStyle = '#ffd93d';
      ctx.fillRect(sunX - 16, sunY - 16, 32, 32);
      ctx.globalAlpha = 1;
    }
    if (night > 0.15) {
      // Moon
      const moonX = viewW * 0.76;
      const moonY = skyObjBaseY + 4;
      ctx.globalAlpha = Math.min(1, night * 1.15);
      ctx.fillStyle = '#eef6ff';
      ctx.fillRect(moonX - 20, moonY - 20, 40, 40);
      ctx.fillStyle = pal.top;
      ctx.fillRect(moonX - 6, moonY - 16, 18, 22);
      ctx.globalAlpha = 1;
    }

    // Flying Birds / Crows
    for (const b of birds) {
      const wingUp = Math.sin(b.flapPhase) > 0;
      ctx.fillStyle = b.isCrow || night > 0.45 ? '#1b1d2b' : '#f4f9ff';
      const s = Math.round(4 * b.size);
      const bx = Math.round(b.x);
      const by = Math.round(b.y);
      ctx.fillRect(bx, by, s * 2, s);
      if (wingUp) {
        ctx.fillRect(bx - s, by - s, s, s);
        ctx.fillRect(bx + s * 2, by - s, s, s);
      } else {
        ctx.fillRect(bx - s, by + s, s, s);
        ctx.fillRect(bx + s * 2, by + s, s, s);
      }
    }

    // Distant blocky mountains (parallax)
    const paraX = -((state === 'playing' ? camera.x : animTick * 40) * 0.12) % 280;
    for (let x = paraX - 280; x < viewW + 280; x += 280) {
      ctx.fillStyle = pal.mtn;
      ctx.beginPath();
      ctx.moveTo(x, viewH);
      ctx.lineTo(x + 120, viewH * 0.40);
      ctx.lineTo(x + 250, viewH);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = pal.snow;
      ctx.beginPath();
      ctx.moveTo(x + 120, viewH * 0.40);
      ctx.lineTo(x + 86, viewH * 0.54);
      ctx.lineTo(x + 120, viewH * 0.50);
      ctx.lineTo(x + 156, viewH * 0.54);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawTree(screenX, screenY, scale) {
    const w = Math.floor(26 * scale);
    const h = Math.floor(46 * scale);
    // Muted distant pine so it never competes with foreground obstacles
    ctx.fillStyle = '#4c5966';
    ctx.fillRect(screenX - Math.floor(w * 0.16), screenY - Math.floor(h * 0.25), Math.floor(w * 0.32), Math.floor(h * 0.28) + 12);
    ctx.fillStyle = '#4d7370';
    ctx.fillRect(screenX - w * 0.6, screenY - h * 0.48, w * 1.2, h * 0.26);
    ctx.fillRect(screenX - w * 0.45, screenY - h * 0.72, w * 0.9, h * 0.28);
    ctx.fillRect(screenX - w * 0.28, screenY - h * 0.95, w * 0.56, h * 0.26);
    ctx.fillStyle = '#d4e2ee';
    ctx.fillRect(screenX - w * 0.28, screenY - h * 0.98, w * 0.56, h * 0.08);
    ctx.fillRect(screenX - w * 0.45, screenY - h * 0.74, w * 0.9, h * 0.06);
  }

  function drawBgHouse(x, y, scale, night, slopeAngle) {
    // Distinct muted silhouette cabin so it cannot be confused with obstacle houses
    const w = Math.floor(46 * scale);
    const h = Math.floor(26 * scale);
    ctx.save();
    ctx.translate(x, y + 3);
    ctx.rotate(slopeAngle);
    const ox = -w * 0.5;
    // Chimney
    ctx.fillStyle = '#5c6673';
    ctx.fillRect(ox + w * 0.7, -h - 14 * scale, 8 * scale, 16 * scale);
    // Smoke puffs
    const smokeOff = (animTick * 20) % 24;
    ctx.fillStyle = 'rgba(220, 230, 242, 0.35)';
    ctx.fillRect(ox + w * 0.72 - smokeOff * 0.4, -h - 18 * scale - smokeOff, 6 * scale, 6 * scale);

    // Muted body
    ctx.fillStyle = '#6d7580';
    ctx.fillRect(ox, -h, w, h + 6);
    // Muted slate roof (not bright red!)
    ctx.fillStyle = '#4e5866';
    ctx.beginPath();
    ctx.moveTo(ox - 4, -h);
    ctx.lineTo(ox + w * 0.5, -h - 18 * scale);
    ctx.lineTo(ox + w + 4, -h);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#d4e2ee';
    ctx.beginPath();
    ctx.moveTo(ox - 4, -h);
    ctx.lineTo(ox + w * 0.5, -h - 18 * scale);
    ctx.lineTo(ox + w * 0.5, -h - 12 * scale);
    ctx.lineTo(ox + 3, -h);
    ctx.closePath();
    ctx.fill();
    // Soft distant window
    ctx.fillStyle = night > 0.25 ? '#c7b87a' : '#8ea4b8';
    ctx.fillRect(ox + w * 0.18, -h * 0.65, 9 * scale, 9 * scale);
    ctx.fillRect(ox + w * 0.62, -h * 0.65, 9 * scale, 9 * scale);
    ctx.restore();
  }

  function drawBgBear(x, y, scale, phase, slopeAngle) {
    const s = Math.max(2, Math.round(3.5 * scale));
    const bob = Math.sin(animTick * 3 + phase) > 0 ? 0 : -s;
    ctx.save();
    ctx.translate(x, y + 3);
    ctx.rotate(slopeAngle);
    // Softer muted brown bear so it clearly reads as background scenery
    ctx.fillStyle = '#6c625e';
    ctx.fillRect(-s * 2, -s * 7, s * 5, s * 5);
    ctx.fillRect(-s * 2, -s * 2, s * 2, s * 2 + 4);
    ctx.fillRect(s, -s * 2, s * 2, s * 2 + 4);
    ctx.fillRect(-s * 1.5, -s * 10, s * 4, s * 3);
    ctx.fillRect(-s * 2, -s * 11, s, s);
    ctx.fillRect(s * 2, -s * 11, s, s);
    ctx.fillRect(s * 3, -s * 7 + bob, s * 1.5, s * 3);
    ctx.fillStyle = '#9b918c';
    ctx.fillRect(-s * 0.5, -s * 8.8, s * 2, s * 1.5);
    ctx.fillStyle = '#333';
    ctx.fillRect(-s, -s * 9.5, Math.max(2, s * 0.5), Math.max(2, s * 0.5));
    ctx.fillRect(s * 1.2, -s * 9.5, Math.max(2, s * 0.5), Math.max(2, s * 0.5));
    ctx.restore();
  }

  function drawTerrain(night) {
    const startX = Math.floor(camera.x - 220);
    const endX = Math.floor(camera.x + viewW / Math.max(0.32, camera.zoom) + 320);
    const slopeAngle = getSlopeAngle(camera.x + viewW * 0.3);

    // Background props rendered softly with atmospheric fade so foreground pops!
    ctx.save();
    ctx.globalAlpha = night > 0.45 ? 0.52 : 0.44;
    for (const bp of world.bgProps) {
      if (bp.x < startX - 100 || bp.x > endX + 100) continue;
      if (isInGap(bp.x)) continue;
      const by = getBaseSlopeY(bp.x) - 4;
      if (bp.type === 'tree') drawTree(bp.x, by, bp.scale);
      else if (bp.type === 'bgHouse') drawBgHouse(bp.x, by, bp.scale, night, slopeAngle);
      else if (bp.type === 'bear') drawBgBear(bp.x, by, bp.scale, bp.phase, slopeAngle);
    }
    ctx.restore();

    // Split solid slope segments at BOTH gaps AND giant cliff drop steps (fixes seam glitches!)
    let segStart = startX;
    const sortedGaps = world.gaps
      .filter((g) => g.x + g.w > startX && g.x < endX)
      .sort((a, b) => a.x - b.x);
    const activeDrops = (world.drops || [])
      .filter((d) => d.startX > startX && d.startX < endX)
      .sort((a, b) => a.startX - b.startX);

    const segments = [];
    for (const g of sortedGaps) {
      if (g.x > segStart) segments.push([segStart, g.x]);
      segStart = Math.max(segStart, g.x + g.w);
    }
    if (segStart < endX) segments.push([segStart, endX]);

    // Split any segment crossed by a big drop into clean left-cliff and right-terrace sub-segments
    const cleanSegments = [];
    for (const [a, b] of segments) {
      let cur = a;
      for (const d of activeDrops) {
        if (d.startX > cur + 1 && d.startX < b - 1) {
          cleanSegments.push([cur, d.startX - 0.5, true]);
          cur = d.startX + 0.5;
        }
      }
      cleanSegments.push([cur, b, false]);
    }

    for (const [x1, x2, hasCliffRight] of cleanSegments) {
      const step = 28;
      const pts = [];
      for (let sx = x1; sx < x2; sx += step) pts.push([sx, getBaseSlopeY(sx)]);
      pts.push([x2, getBaseSlopeY(x2)]);

      // Theme-aware ground/surface/shadow band across all 5 maps!
      const mm = MAP_META[currentMapTheme] || MAP_META.snow;
      const ni = night > 0.5 ? 1 : 0;
      ctx.fillStyle = mm.ground[ni];
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1] + 26);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1] + 26);
      ctx.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1] + 4200);
      ctx.lineTo(pts[0][0], pts[0][1] + 4200);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = mm.top[ni];
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      for (let i = pts.length - 1; i >= 0; i--) ctx.lineTo(pts[i][0], pts[i][1] + 26);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = mm.band[ni];
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1] + 18);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1] + 18);
      for (let i = pts.length - 1; i >= 0; i--) ctx.lineTo(pts[i][0], pts[i][1] + 28);
      ctx.closePath();
      ctx.fill();

      // Clean dramatic warning stake on cliff lip
      if (hasCliffRight) {
        const last = pts[pts.length - 1];
        ctx.fillStyle = '#ff2e43';
        ctx.fillRect(last[0] - 10, last[1] - 32, 8, 34);
        ctx.fillStyle = '#ffd93d';
        ctx.fillRect(last[0] - 14, last[1] - 42, 16, 12);
      }
    }

    // Gap visuals by type: crevasse, sinkhole, hotspring, icelake
    // All gaps align strictly to the diagonal slope surface AND fill all the way down (+1800px)!
    for (const g of sortedGaps) {
      const ly = getBaseSlopeY(g.x);
      const ry = getBaseSlopeY(g.x + g.w);
      const deepBottom = 4200;
      const gt = g.type || 'crevasse';
      if (gt === 'hotspring') {
        const wGrad = ctx.createLinearGradient(0, Math.min(ly, ry), 0, Math.max(ly, ry) + 520);
        wGrad.addColorStop(0, '#2dd4bf');
        wGrad.addColorStop(0.18, '#0f766e');
        wGrad.addColorStop(0.55, '#115e59');
        wGrad.addColorStop(1, '#042f2e');
        ctx.fillStyle = wGrad;
        ctx.beginPath();
        ctx.moveTo(g.x, ly + 8);
        ctx.lineTo(g.x + g.w, ry + 8);
        ctx.lineTo(g.x + g.w, ry + deepBottom);
        ctx.lineTo(g.x, ly + deepBottom);
        ctx.closePath();
        ctx.fill();

        // Slope-aligned surface foam & ripple band
        ctx.fillStyle = '#99f6e4';
        ctx.beginPath();
        ctx.moveTo(g.x + 6, ly + 8);
        ctx.lineTo(g.x + g.w - 6, ry + 8);
        ctx.lineTo(g.x + g.w - 6, ry + 16);
        ctx.lineTo(g.x + 6, ly + 16);
        ctx.closePath();
        ctx.fill();

        // Rising steam puffs
        const steam = (animTick * 28) % 34;
        ctx.fillStyle = 'rgba(255,255,255,0.48)';
        for (let sx = g.x + 20; sx < g.x + g.w - 20; sx += 36) {
          ctx.fillRect(sx, getBaseSlopeY(sx) - steam, 12, 10);
        }
      } else if (gt === 'icelake') {
        // Deep icy lake aligned to the exact slope angle and extending all the way down
        const iGrad = ctx.createLinearGradient(0, Math.min(ly, ry), 0, Math.max(ly, ry) + 560);
        iGrad.addColorStop(0, '#38bdf8');
        iGrad.addColorStop(0.15, '#2563eb');
        iGrad.addColorStop(0.5, '#1e3a8a');
        iGrad.addColorStop(1, '#0c1938');
        ctx.fillStyle = iGrad;
        ctx.beginPath();
        ctx.moveTo(g.x, ly + 8);
        ctx.lineTo(g.x + g.w, ry + 8);
        ctx.lineTo(g.x + g.w, ry + deepBottom);
        ctx.lineTo(g.x, ly + deepBottom);
        ctx.closePath();
        ctx.fill();

        // Slope-aligned water surface sheen
        ctx.fillStyle = '#7dd3fc';
        ctx.beginPath();
        ctx.moveTo(g.x, ly + 8);
        ctx.lineTo(g.x + g.w, ry + 8);
        ctx.lineTo(g.x + g.w, ry + 15);
        ctx.lineTo(g.x, ly + 15);
        ctx.closePath();
        ctx.fill();

        // Floating broken ice chunks strictly aligned to the slope line!
        const drawSlopeIce = (t0, t1, thick) => {
          const ix0 = g.x + g.w * t0;
          const ix1 = g.x + g.w * t1;
          const iy0 = getBaseSlopeY(ix0) + 6;
          const iy1 = getBaseSlopeY(ix1) + 6;
          ctx.fillStyle = '#e0f2fe';
          ctx.beginPath();
          ctx.moveTo(ix0, iy0);
          ctx.lineTo(ix1, iy1);
          ctx.lineTo(ix1, iy1 + thick);
          ctx.lineTo(ix0, iy0 + thick);
          ctx.closePath();
          ctx.fill();
        };
        drawSlopeIce(0.05, 0.28, 10);
        drawSlopeIce(0.42, 0.56, 8);
        drawSlopeIce(0.70, 0.94, 10);
      } else if (gt === 'sinkhole') {
        const sGrad = ctx.createLinearGradient(0, Math.min(ly, ry), 0, Math.max(ly, ry) + 460);
        sGrad.addColorStop(0, '#44403c');
        sGrad.addColorStop(0.25, '#292524');
        sGrad.addColorStop(1, '#0c0a09');
        ctx.fillStyle = sGrad;
        ctx.beginPath();
        ctx.moveTo(g.x, ly + 4);
        ctx.lineTo(g.x + g.w, ry + 4);
        ctx.lineTo(g.x + g.w, ry + deepBottom);
        ctx.lineTo(g.x, ly + deepBottom);
        ctx.closePath();
        ctx.fill();
      } else {
        // Deep blue ice crevasse extending all the way down
        const cGrad = ctx.createLinearGradient(0, Math.min(ly, ry), 0, Math.max(ly, ry) + 520);
        cGrad.addColorStop(0, '#1e40af');
        cGrad.addColorStop(0.28, '#0c2d5c');
        cGrad.addColorStop(1, '#051026');
        ctx.fillStyle = cGrad;
        ctx.beginPath();
        ctx.moveTo(g.x, ly + 4);
        ctx.lineTo(g.x + g.w, ry + 4);
        ctx.lineTo(g.x + g.w, ry + deepBottom);
        ctx.lineTo(g.x, ly + deepBottom);
        ctx.closePath();
        ctx.fill();
      }
      // Warning stake on left edge
      ctx.fillStyle = '#ff595e';
      ctx.fillRect(g.x - 10, ly - 22, 6, 24);
      ctx.fillStyle = '#ffd93d';
      ctx.fillRect(g.x - 12, ly - 28, 10, 8);
    }

    // Ice boost strips right on the slope surface
    for (const ic of world.icePatches) {
      if (ic.x + ic.w < startX || ic.x > endX) continue;
      const iy1 = getBaseSlopeY(ic.x);
      const iy2 = getBaseSlopeY(ic.x + ic.w);
      ctx.fillStyle = '#5ce1e6';
      ctx.beginPath();
      ctx.moveTo(ic.x, iy1 - 2);
      ctx.lineTo(ic.x + ic.w, iy2 - 2);
      ctx.lineTo(ic.x + ic.w, iy2 + 12);
      ctx.lineTo(ic.x, iy1 + 12);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ic.x + 8, iy1 + 1);
      ctx.lineTo(ic.x + ic.w - 8, iy2 + 1);
      ctx.stroke();
    }

    // Jump ramps with 3 distinct theme-integrated styles + crisp floating x2 / x3 badge!
    const mmRamp = MAP_META[currentMapTheme] || MAP_META.snow;
    const niRamp = night > 0.5 ? 1 : 0;
    for (const r of world.ramps) {
      if (r.x + r.w < startX || r.x > endX) continue;
      const yL = getBaseSlopeY(r.x);
      const yR = getBaseSlopeY(r.x + r.w);
      const tier = r.tier || 1;
      const railColor = tier === 3 ? '#ff6bff' : tier === 2 ? '#ffd93d' : '#5ce1e6';
      const styleIdx = (r.id || 0) % 3; // 0: terrain mound, 1: buried house roof, 2: classic wedge

      if (styleIdx === 0) {
        // Natural rising terrain jump mound matching current map theme!
        ctx.fillStyle = mmRamp.ground[niRamp];
        ctx.beginPath();
        ctx.moveTo(r.x, yL + 10);
        ctx.lineTo(r.x, yL);
        ctx.quadraticCurveTo(r.x + r.w * 0.55, yL * 0.45 + (yR - r.h) * 0.55 + 14, r.x + r.w, yR - r.h);
        ctx.lineTo(r.x + r.w, yR + 10);
        ctx.closePath();
        ctx.fill();

        // Top snow/sand/rock cap band
        ctx.fillStyle = mmRamp.top[niRamp];
        ctx.beginPath();
        ctx.moveTo(r.x, yL);
        ctx.quadraticCurveTo(r.x + r.w * 0.55, yL * 0.45 + (yR - r.h) * 0.55 + 14, r.x + r.w, yR - r.h);
        ctx.lineTo(r.x + r.w, yR - r.h + 14);
        ctx.lineTo(r.x, yL + 14);
        ctx.closePath();
        ctx.fill();
      } else if (styleIdx === 1) {
        // Buried cabin/shelter emerging out of the slope — roof acts as the jump ramp!
        const wallColor = currentMapTheme === 'desert' ? '#c28d57'
          : currentMapTheme === 'volcano' ? '#3f3f46'
          : currentMapTheme === 'neon' ? '#312e81'
          : currentMapTheme === 'moon' ? '#64748b'
          : '#7c4a2d';
        const roofColor = currentMapTheme === 'desert' ? '#e7c697'
          : currentMapTheme === 'volcano' ? '#7f1d1d'
          : currentMapTheme === 'neon' ? '#7e22ce'
          : currentMapTheme === 'moon' ? '#cbd5e1'
          : '#eef6ff';
        ctx.fillStyle = wallColor;
        ctx.beginPath();
        ctx.moveTo(r.x + 8, yL + 2);
        ctx.lineTo(r.x + r.w - 4, yR - r.h + 12);
        ctx.lineTo(r.x + r.w - 4, yR + 6);
        ctx.lineTo(r.x + 8, yL + 6);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#111625';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Cozy glowing window buried halfway in the slope
        ctx.fillStyle = currentMapTheme === 'neon' ? '#22d3ee' : '#ffd93d';
        ctx.fillRect(r.x + r.w * 0.62, yR - r.h * 0.55, 16, 14);
        ctx.strokeStyle = '#111625';
        ctx.strokeRect(r.x + r.w * 0.62, yR - r.h * 0.55, 16, 14);

        // Thick slanted roof forming the launch ramp
        ctx.fillStyle = roofColor;
        ctx.beginPath();
        ctx.moveTo(r.x - 4, yL + 2);
        ctx.lineTo(r.x + r.w + 4, yR - r.h);
        ctx.lineTo(r.x + r.w + 4, yR - r.h + 13);
        ctx.lineTo(r.x - 4, yL + 13);
        ctx.closePath();
        ctx.fill();
      } else {
        // Classic tiered wedge ramp
        const bodyColor = tier === 3 ? '#5a2468' : tier === 2 ? '#7a4d1e' : '#6e4926';
        ctx.fillStyle = bodyColor;
        ctx.beginPath();
        ctx.moveTo(r.x, yL);
        ctx.lineTo(r.x + r.w, yR - r.h);
        ctx.lineTo(r.x + r.w, yR);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#111625';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      // Bright glowing launch lip strip
      ctx.strokeStyle = railColor;
      ctx.lineWidth = tier === 3 ? 6 : 4;
      ctx.beginPath();
      ctx.moveTo(r.x, yL - 2);
      ctx.lineTo(r.x + r.w, yR - r.h - 2);
      ctx.stroke();

      // Clean floating x2 / x3 pixel badge above the ramp lip!
      if (tier >= 2) {
        const bx = r.x + r.w * 0.72;
        const by = yR - r.h - 32 + Math.sin(animTick * 5 + r.id) * 3;
        ctx.fillStyle = '#0c1322';
        ctx.fillRect(bx - 19, by - 13, 38, 22);
        ctx.strokeStyle = railColor;
        ctx.lineWidth = 2;
        ctx.strokeRect(bx - 19, by - 13, 38, 22);
        ctx.fillStyle = railColor;
        ctx.font = 'bold 13px Galmuri11, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`x${tier}`, bx, by + 3);
        ctx.textAlign = 'left';
      }
    }

    // Finish gate
    const fx = world.finishX;
    if (fx > startX - 120 && fx < endX + 120) {
      const fy = getBaseSlopeY(fx);
      ctx.fillStyle = '#ff595e';
      ctx.fillRect(fx, fy - 128, 10, 128);
      ctx.fillStyle = '#ffd93d';
      ctx.fillRect(fx + 10, fy - 124, 52, 30);
      ctx.fillStyle = '#111';
      ctx.font = 'bold 12px Galmuri11, monospace';
      ctx.fillText('GOAL', fx + 16, fy - 104);
    }
  }

  function drawObstacle(obs, night) {
    const cx = obs.x + obs.w * 0.5;
    const baseY = getBaseSlopeY(cx);
    const slopeAngle = getSlopeAngle(cx);

    ctx.save();
    ctx.translate(cx, baseY + 3);
    ctx.rotate(slopeAngle);
    const ox = -obs.w * 0.5;

    // Ground contact shadow
    ctx.fillStyle = 'rgba(15, 22, 40, 0.42)';
    ctx.fillRect(ox - 5, -3, obs.w + 10, 7);

    ctx.strokeStyle = '#111625';
    ctx.lineWidth = 3;

    if (obs.type === 'gift') {
      // Stacked colorful gift boxes
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(ox, -20, 26, 22);
      ctx.strokeRect(ox, -20, 26, 22);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(ox + 22, -18, 24, 20);
      ctx.strokeRect(ox + 22, -18, 24, 20);
      ctx.fillStyle = '#ffd93d';
      ctx.fillRect(ox + 11, -20, 5, 22);
      ctx.fillRect(ox + 32, -18, 5, 20);
      ctx.fillStyle = '#3b82f6';
      ctx.fillRect(ox + 12, -34, 22, 16);
      ctx.strokeRect(ox + 12, -34, 22, 16);
      ctx.fillStyle = '#ffd93d';
      ctx.fillRect(ox + 21, -34, 4, 16);
    } else if (obs.type === 'tree') {
      if (currentMapTheme === 'desert') {
        // Desert saguaro cactus with crisp dark outline!
        ctx.fillStyle = '#2f855a';
        ctx.fillRect(-7, -54, 14, 57);
        ctx.strokeRect(-7, -54, 14, 57);
        ctx.fillRect(-21, -38, 14, 9);
        ctx.fillRect(-21, -50, 9, 20);
        ctx.fillRect(7, -34, 14, 9);
        ctx.fillRect(12, -46, 9, 20);
        ctx.strokeRect(-21, -50, 9, 20);
        ctx.strokeRect(12, -46, 9, 20);
      } else {
        // Foreground hazard pine with crisp dark outline
        ctx.fillStyle = '#5c3a21';
        ctx.fillRect(-6, -14, 12, 17);
        ctx.fillStyle = '#15803d';
        ctx.fillRect(-20, -28, 40, 16);
        ctx.strokeRect(-20, -28, 40, 16);
        ctx.fillRect(-15, -42, 30, 16);
        ctx.strokeRect(-15, -42, 30, 16);
        ctx.fillRect(-9, -56, 18, 16);
        ctx.strokeRect(-9, -56, 18, 16);
      }
    } else if (obs.type === 'rudolph') {
      // Rudolph + sleigh!
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(ox, -22, 36, 18);
      ctx.strokeRect(ox, -22, 36, 18);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(ox - 2, -6, 42, 4);
      // Reindeer
      ctx.fillStyle = '#92400e';
      ctx.fillRect(ox + 44, -22, 24, 14);
      ctx.strokeRect(ox + 44, -22, 24, 14);
      ctx.fillRect(ox + 60, -34, 14, 14);
      ctx.strokeRect(ox + 60, -34, 14, 14);
      // Bright red Rudolph nose
      ctx.fillStyle = '#ff2e43';
      ctx.fillRect(ox + 72, -29, 7, 7);
      // Antlers
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(ox + 62, -43, 3, 10);
      ctx.fillRect(ox + 68, -43, 3, 10);
    } else if (obs.type === 'car') {
      // Cute 8-bit snow-topped car
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(ox, -22, obs.w, 18);
      ctx.strokeRect(ox, -22, obs.w, 18);
      ctx.fillRect(ox + 14, -36, obs.w - 28, 16);
      ctx.strokeRect(ox + 14, -36, obs.w - 28, 16);
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(ox + 20, -33, 16, 10);
      ctx.fillRect(ox + 42, -33, 16, 10);
      // Wheels
      ctx.fillStyle = '#111827';
      ctx.fillRect(ox + 10, -8, 14, 11);
      ctx.fillRect(ox + obs.w - 24, -8, 14, 11);
      // Headlight
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(ox + 2, -17, 6, 6);
    } else if (obs.type === 'snowman') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ox + 4, -22, 28, 24);
      ctx.strokeRect(ox + 4, -22, 28, 24);
      ctx.fillRect(ox + 8, -40, 20, 18);
      ctx.strokeRect(ox + 8, -40, 20, 18);
      ctx.fillStyle = '#ff2e43';
      ctx.fillRect(ox + 5, -25, 26, 6);
      ctx.fillStyle = '#111111';
      ctx.fillRect(ox + 13, -34, 3, 3);
      ctx.fillRect(ox + 20, -34, 3, 3);
      ctx.fillStyle = '#ff7b00';
      ctx.fillRect(ox + 16, -31, 10, 4);
      ctx.fillStyle = '#151b2e';
      ctx.fillRect(ox + 5, -45, 26, 5);
      ctx.fillRect(ox + 9, -56, 18, 11);
      ctx.fillStyle = '#ff2e43';
      ctx.fillRect(ox + 9, -48, 18, 3);
    } else {
      // Rideable obstacle house (sand-house in desert, red cabin in snow!)
      const isDesert = currentMapTheme === 'desert';
      ctx.fillStyle = isDesert ? '#d4a373' : '#9e5420';
      ctx.fillRect(ox, -36, obs.w, 42);
      ctx.strokeRect(ox, -36, obs.w, 42);
      ctx.fillStyle = isDesert ? '#7f5539' : '#4a2912';
      ctx.fillRect(ox + 14, -22, 16, 24);
      ctx.fillStyle = night > 0.2 ? '#ffe46b' : '#ffd93d';
      ctx.fillRect(ox + 48, -26, 22, 16);
      ctx.strokeStyle = '#111625';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(ox + 48, -26, 22, 16);
      // Bold roof with rideable cyan edge glow
      ctx.fillStyle = isDesert ? '#b07d62' : '#e02f36';
      ctx.beginPath();
      ctx.moveTo(ox - 8, -36);
      ctx.lineTo(0, -64);
      ctx.lineTo(obs.w * 0.5 + 8, -36);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#111625';
      ctx.lineWidth = 3;
      ctx.stroke();
      // Rideable cyan snow rail across top
      ctx.strokeStyle = '#5ce1e6';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(ox - 6, -38);
      ctx.lineTo(0, -65);
      ctx.lineTo(obs.w * 0.5 + 6, -38);
      ctx.stroke();
      // Warning bumper on front wall
      ctx.fillStyle = '#ffd93d';
      ctx.fillRect(ox - 3, -12, 10, 12);
      ctx.fillStyle = '#111625';
      ctx.fillRect(ox - 3, -12, 10, 4);
      ctx.fillRect(ox - 3, -4, 10, 4);
    }

    // Subtle pulsing "!" warning marker when obstacle approaches
    const distToPlayer = obs.x - player.x;
    if (!obs.hit && distToPlayer > -10 && distToPlayer < 460) {
      const topY = obs.type === 'house' ? -84 : obs.type === 'snowman' ? -72 : -58;
      const bounce = Math.sin(animTick * 12) * 3;
      ctx.fillStyle = '#ff2e43';
      ctx.fillRect(-9, topY - 14 + bounce, 18, 18);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.strokeRect(-9, topY - 14 + bounce, 18, 18);
      ctx.fillStyle = '#ffd93d';
      ctx.fillRect(-2, topY - 11 + bounce, 4, 8);
      ctx.fillRect(-2, topY - 1 + bounce, 4, 3);
    }

    ctx.restore();
  }

  function drawCoins() {
    for (const c of world.coins) {
      if (c.got || c.x < camera.x - 160 || c.x > camera.x + viewW / camera.zoom + 160) continue;
      const bob = Math.sin(animTick * 6 + c.id) * 4;
      const cy = c.y + bob;
      // Plump round golden pixel coin
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(c.x, cy, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#111625';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(c.x, cy, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff9c4';
      ctx.fillRect(c.x - 4, cy - 6, 4, 8);
    }
    // Draw powerups: Ice Potion & Rainbow
    for (const pw of world.powerups) {
      if (pw.got || pw.x < camera.x - 160 || pw.x > camera.x + viewW / camera.zoom + 160) continue;
      const bob = Math.sin(animTick * 5 + pw.id) * 5;
      const py = pw.y + bob;
      if (pw.type === 'ice_potion') {
        ctx.fillStyle = '#7dd3fc';
        ctx.beginPath();
        ctx.arc(pw.x, py + 2, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(pw.x - 5, py - 15, 10, 8);
        ctx.strokeRect(pw.x - 5, py - 15, 10, 8);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(pw.x - 6, py - 2, 4, 5);
      } else {
        const rbColors = ['#ff595e', '#ff8c42', '#ffd93d', '#6bcb77', '#5ce1e6', '#a78bfa'];
        const col = rbColors[Math.floor(animTick * 12) % rbColors.length];
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(pw.x, py, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(pw.x - 3, py - 8, 6, 16);
        ctx.fillRect(pw.x - 8, py - 3, 16, 6);
      }
    }
    // (1-heart one-coin mode: heart pickup rendering removed)
  }

  function drawSnowboarder() {
    if (!player) return;
    if (player.invuln > 0 && Math.floor(player.invuln * 16) % 2 === 0) return;
    const sk = getActiveSkin();

    // Draw rainbow fever trail or skin trail
    const rainbow = ['#ff595e', '#ff8c42', '#ffd93d', '#6bcb77', '#5ce1e6', '#a78bfa'];
    for (let i = 0; i < feverTrail.length; i++) {
      const tr = feverTrail[i];
      ctx.globalAlpha = Math.max(0, tr.life * 1.4);
      ctx.fillStyle = (player.combo >= 3 || player.rainbowTimer > 0) ? rainbow[i % rainbow.length] : tr.color;
      ctx.fillRect(tr.x - 10, tr.y - 4, 14, 8);
    }
    ctx.globalAlpha = 1;

    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.angle);
    ctx.scale(1.16, 1.16);
    const flutter = Math.sin(animTick * 18) * 3;
    drawSkinCharacter(ctx, sk, flutter);

    // Ice Shield Bubble when ice potion is active (blinks faster & faster during last 10s!)
    if (player.iceShield && player.iceShieldTimer > 0) {
      const shouldBlink = player.iceShieldTimer <= 10;
      const blinkHz = shouldBlink ? 2.0 + (10 - player.iceShieldTimer) * 0.9 : 0;
      const visibleBubble = !shouldBlink || (Math.floor(animTick * blinkHz * 2) % 2 === 0);
      if (visibleBubble) {
        ctx.strokeStyle = shouldBlink && player.iceShieldTimer < 3 ? '#fda4af' : '#bae6fd';
        ctx.fillStyle = shouldBlink && player.iceShieldTimer < 3 ? 'rgba(253, 164, 175, 0.25)' : 'rgba(125, 211, 252, 0.25)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, -30, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    // Rainbow Aura ring when rainbow rush is active!
    if (player.rainbowTimer > 0) {
      ctx.strokeStyle = rainbow[Math.floor(animTick * 16) % rainbow.length];
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, -30, 36, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function draw() {
    const timeVal = state === 'playing' ? elapsedTime : titleAnimTime;
    const night = getNightFactor(timeVal);
    drawBackground(timeVal);

    if (world && player) {
      const shakeX = camera.shake > 0 ? (Math.random() - 0.5) * camera.shake : 0;
      const shakeY = camera.shake > 0 ? (Math.random() - 0.5) * camera.shake : 0;

      ctx.save();
      ctx.scale(camera.zoom, camera.zoom);
      ctx.translate(-Math.floor(camera.x + shakeX), -Math.floor(camera.y + shakeY));

      drawTerrain(night);
      drawCoins();

      // Render ACTUAL #1 Ghost Rider (real jumps/flips/hit flashes if replay exists!)
      if (ghostEnabled && ghostData && state === 'playing') {
        const gx = ghostData.x;
        const gy = getBaseSlopeY(gx) - (ghostData.dy || 0);
        const ga = ghostData.angle !== undefined ? ghostData.angle : getSlopeAngle(gx);
        const ghostSkin = SKINS.find((s) => s.id === ghostData.skinId) || SKINS[0];
        ctx.save();
        ctx.globalAlpha = ghostData.hit ? (Math.floor(animTick * 16) % 2 === 0 ? 0.15 : 0.65) : 0.48;
        ctx.translate(gx, gy);
        ctx.rotate(ga);
        ctx.scale(1.12, 1.12);
        drawSkinCharacter(ctx, ghostSkin, Math.sin(animTick * 14) * 2);
        ctx.restore();
        // Floating crown & label above Rival Ghost!
        const tag = ghostData.tip ? `👑 경쟁자 (${ghostData.tip})` : `👑 경쟁자`;
        ctx.save();
        ctx.globalAlpha = 0.9;
        ctx.font = 'bold 12px Galmuri11, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#000';
        ctx.fillText(tag, gx + 1, gy - 78);
        ctx.fillStyle = ghostData.hit ? '#ff595e' : '#ffd93d';
        ctx.fillText(tag, gx, gy - 79);
        ctx.textAlign = 'left';
        ctx.restore();
      }

      for (const obs of world.obstacles) {
        if (obs.x + obs.w < camera.x - 160 || obs.x > camera.x + viewW / camera.zoom + 180) continue;
        drawObstacle(obs, night);
      }

      drawSnowboarder();

      for (const p of particles) {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = Math.max(0, p.life * 2);
        ctx.fillRect(p.x, p.y, p.size, p.size);
      }
      ctx.globalAlpha = 1;

      ctx.font = 'bold 15px Galmuri11, monospace';
      ctx.textAlign = 'center';
      for (const pop of popups) {
        ctx.globalAlpha = Math.max(0, pop.life);
        ctx.fillStyle = '#000';
        ctx.fillText(pop.text, pop.x + 2, pop.y + 2);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = 'left';

      ctx.restore();
    } else {
      // Animated title preview slope
      const slopeY1 = viewH * 0.48;
      const slopeY2 = viewH * 0.78;
      ctx.fillStyle = night > 0.5 ? '#c4daf0' : '#eef6ff';
      ctx.beginPath();
      ctx.moveTo(0, slopeY1);
      ctx.lineTo(viewW, slopeY2);
      ctx.lineTo(viewW, viewH);
      ctx.lineTo(0, viewH);
      ctx.closePath();
      ctx.fill();
    }

    // Foreground ambient particles (theme-aware across all 5 maps!)
    const fMeta = MAP_META[currentMapTheme] || MAP_META.snow;
    for (const s of snowFlakes) {
      ctx.fillStyle = `${fMeta.flake}${(s.alpha * 0.78).toFixed(2)})`;
      ctx.fillRect(s.x, s.y, s.size, s.size);
    }

    // High-speed immersion lines during Rainbow Rush!
    if (player && state === 'playing' && player.rainbowTimer > 0) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 12; i++) {
        const sy = ((i * 87 + animTick * 420) % viewH);
        const sx = viewW - ((animTick * 1800 + i * 211) % (viewW + 220));
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + 130, sy);
        ctx.stroke();
      }
    }
    // Dramatic GOAL celebration banner during slow-motion finish
    if (finishSeq) {
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.font = 'bold 42px Galmuri11, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('GOAL!!', viewW / 2 + 4, viewH * 0.32 + 4);
      ctx.fillStyle = '#ffd93d';
      ctx.fillText('GOAL!!', viewW / 2, viewH * 0.32);
      ctx.font = 'bold 18px Galmuri11, monospace';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('완주 축하합니다!', viewW / 2, viewH * 0.32 + 34);
      ctx.textAlign = 'left';
      ctx.restore();
    }
  }

  function spawnFinishFirework(side) {
    if (!player) return;
    const colors = ['#ffd93d', '#ff595e', '#5ce1e6', '#6bcb77', '#ff6bff', '#ffffff'];
    const fx = player.x + side * (110 + Math.random() * 140);
    const fy = player.y - (80 + Math.random() * 140);
    const col = colors[Math.floor(Math.random() * colors.length)];
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2 + Math.random() * 0.2;
      const sp = 110 + Math.random() * 170;
      particles.push({
        x: fx,
        y: fy,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 40,
        size: 5,
        color: i % 3 === 0 ? '#ffffff' : col,
        life: 0.95 + Math.random() * 0.45
      });
    }
  }

  function loop(ts) {
    if (!lastTime) lastTime = ts;
    const rawDt = Math.min(0.033, Math.max(0.001, (ts - lastTime) / 1000));
    lastTime = ts;

    if (finishSeq && state === 'playing' && !paused) {
      finishSeq.timer += rawDt;
      finishSeq.fireworkCooldown -= rawDt;
      if (finishSeq.fireworkCooldown <= 0) {
        finishSeq.fireworkCooldown = 0.28;
        spawnFinishFirework(-1);
        spawnFinishFirework(1);
        playTone(580 + Math.random() * 360, 880, 0.14, 'triangle', 0.05);
      }
      // Smooth slow-motion factor down to 0.24x!
      const slowFactor = Math.max(0.24, 1 - finishSeq.timer * 0.95);
      update(rawDt * slowFactor);
      if (finishSeq.timer >= 2.3) {
        finishSeq = null;
        if (burnBorderEl) {
          burnBorderEl.style.opacity = '0';
          burnBorderEl.classList.remove('hot', 'blazing');
        }
        endGame(true);
      }
    } else if (tutLiveTarget && tutLiveTarget.waitForAngle && state === 'playing' && player) {
      // Hold rider safely in mid-air before cliff landing until board angle is level!
      const slopeA = getSlopeAngle(player.x);
      let rel = (player.angle - slopeA) % (Math.PI * 2);
      if (rel > Math.PI) rel -= Math.PI * 2;
      if (rel < -Math.PI) rel += Math.PI * 2;
      if (input.left && !input.right) player.angle -= BACKFLIP_SPEED * rawDt * 0.85;
      else if (input.right && !input.left) player.angle += FRONTFLIP_SPEED * rawDt * 0.85;
      // Check updated angle
      let rel2 = (player.angle - slopeA) % (Math.PI * 2);
      if (rel2 > Math.PI) rel2 -= Math.PI * 2;
      if (rel2 < -Math.PI) rel2 += Math.PI * 2;
      if (Math.abs(rel2) <= CLEAN_LAND_RAD * 0.72) {
        player.angVel = 0;
        dismissLiveTutorialTip();
        paused = false;
        tutSlowTimer = 0.5;
      } else {
        paused = true;
        updateLiveTutorialCircle();
        draw();
        requestAnimationFrame(loop);
        return;
      }
    } else if (tutSlowTimer > 0 && state === 'playing' && !paused) {
      if (tutLiveTarget && !tutLiveTarget.isLanding) {
        updateLiveTutorialCircle();
        // If player still hasn't jumped by stopX, freeze safely RIGHT BEFORE the hazard and wait for Jump!
        if (player && player.x >= tutLiveTarget.stopX && !tutLiveTarget.waiting) {
          player.x = tutLiveTarget.stopX;
          player.y = Math.min(player.y, getBaseSlopeY(player.x));
          tutLiveTarget.waiting = true;
          paused = true;
          updateLiveTutorialCircle();
          draw();
          requestAnimationFrame(loop);
          return;
        }
        update(rawDt * 0.28);
      } else {
        tutSlowTimer = Math.max(0, tutSlowTimer - rawDt);
        if (tutLiveTarget) {
          tutLiveTarget.timer -= rawDt;
          updateLiveTutorialCircle();
          if (tutLiveTarget.timer <= 0) dismissLiveTutorialTip();
        }
        update(rawDt * 0.28);
      }
    } else if (tutLiveTarget && tutLiveTarget.waiting && state === 'playing') {
      updateLiveTutorialCircle();
    } else {
      if (tutLiveTarget && state === 'playing' && !paused) {
        dismissLiveTutorialTip();
      }
      update(rawDt);
    }
    draw();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
