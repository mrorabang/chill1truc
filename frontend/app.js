(() => {
  'use strict';

  // =========================================================================
  // Application State
  // =========================================================================
  const DEFAULT_LAYOUT = {
    youtube_16_9: {
      title: { enabled: true, x: 0.5, y: 0.43, font: 'dancing_script', fontSize: 96, color: '#FFFFFF', opacity: 1.0, shadow: true, align: 'center' },
      lyrics: { enabled: false, x: 0.5, y: 0.62, font: 'lora_italic', fontSize: 34, color: '#F5EEDB', opacity: 0.92, shadow: true, align: 'center', maxWidth: 0.78, bgOpacity: 0, bgStyle: 'soft', globalText: '' },
      tracklist: { enabled: true, x: 0.5, y: 0.87, font: 'playfair_italic', fontSize: 26, color: '#FFFFFF', opacity: 0.92, shadow: true, highlightActive: false },
      channelName: { enabled: false, x: 0.12, y: 0.09, font: 'be_vietnam', fontSize: 28, color: '#FFFFFF', opacity: 0.88, shadow: true, text: '@chill1truc' },
      logo: { enabled: false, fileName: null, originalName: null, url: null, x: 0.90, y: 0.11, size: 120, opacity: 0.9, shadow: false },
    },
    tiktok_9_16: {
      title: { enabled: true, x: 0.5, y: 0.36, font: 'dancing_script', fontSize: 88, color: '#FFFFFF', opacity: 1.0, shadow: true, align: 'center' },
      lyrics: { enabled: false, x: 0.5, y: 0.54, font: 'lora_italic', fontSize: 36, color: '#F5EEDB', opacity: 0.94, shadow: true, align: 'center', maxWidth: 0.82, bgOpacity: 0, bgStyle: 'soft', globalText: '' },
      tracklist: { enabled: true, x: 0.5, y: 0.80, font: 'playfair_italic', fontSize: 28, color: '#FFFFFF', opacity: 0.92, shadow: true, highlightActive: false },
      channelName: { enabled: false, x: 0.24, y: 0.09, font: 'be_vietnam', fontSize: 30, color: '#FFFFFF', opacity: 0.88, shadow: true, text: '@chill1truc' },
      logo: { enabled: false, fileName: null, originalName: null, url: null, x: 0.82, y: 0.09, size: 110, opacity: 0.9, shadow: false },
    },
  };

  const SESSION_STORAGE_KEY = 'chill_1_truc_session_v1';
  let saveSessionTimer = null;
  let isRestoringSession = false;

  const state = {
    fonts: [],
    effects: [],
    motionEffects: [],
    nvenc: false,
    format: 'youtube_16_9',
    resolution: '1080p',
    fps: 30,
    quality: 'high',
    outputName: 'chill_1_truc_mix',
    background: null, // { fileName, originalName, mediaType: 'image'|'video', url, duration }
    effect: 'vintage_film',
    effectIntensity: 0.45,
    motionEffect: 'none',
    motionIntensity: 0.6,
    backgroundBlur: 0,
    backgroundDim: 0,
    audioEffect: 'none',
    videoFadeSeconds: 2,
    crossfadeSeconds: 0,
    normalizeAudio: true,
    lyricsScope: 'track', // 'track' | 'global'
    selectedLayer: 'title', // 'title' | 'lyrics' | 'tracklist'
    activeTrackIndex: 0,
    hashtagMood: 'dem_khuya',
    hashtagDensity: 'optimal',
    hashtagContext: '',
    songHistory: [],
    layers: structuredClone(DEFAULT_LAYOUT.youtube_16_9),
    tracks: [
      { id: cryptoId(), title: 'Tìm Em', fileName: null, originalName: null, url: null, duration: 0, lyrics: '', isSample: true },
      { id: cryptoId(), title: 'Không Buông', fileName: null, originalName: null, url: null, duration: 0, lyrics: '', isSample: true },
      { id: cryptoId(), title: 'Người Đầu Tiên', fileName: null, originalName: null, url: null, duration: 0, lyrics: '', isSample: true },
      { id: cryptoId(), title: 'Đêm Mưa Hiền Hòa', fileName: null, originalName: null, url: null, duration: 0, lyrics: '', isSample: true },
    ],
    activeJobId: null,
    pollTimer: null,
  };

  function cryptoId() {
    return Math.random().toString(36).slice(2, 10);
  }

  // =========================================================================
  // DOM References
  // =========================================================================
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const dom = {
    resolutionSelect: $('#resolutionSelect'),
    fpsSelect: $('#fpsSelect'),
    qualitySelect: $('#qualitySelect'),
    exportSettingsBtn: $('#exportSettingsBtn'),
    exportSettingsLabel: $('#exportSettingsLabel'),
    exportSettingsPopover: $('#exportSettingsPopover'),
    exportSettingsWrap: $('#exportSettingsWrap'),
    layerMenuBtn: $('#layerMenuBtn'),
    layerMenuCurrent: $('#layerMenuCurrent'),
    layerMenuPopover: $('#layerMenuPopover'),
    layerMenuWrap: $('#layerMenuWrap'),
    encoderBadge: $('#encoderBadge'),
    exportBtn: $('#exportBtn'),
    bgDropzone: $('#bgDropzone'),
    bgFileInput: $('#bgFileInput'),
    bgStatusTag: $('#bgStatusTag'),
    bgDropTitle: $('#bgDropTitle'),
    bgDropHint: $('#bgDropHint'),
    effectGrid: $('#effectGrid'),
    effectIntensity: $('#effectIntensity'),
    effectIntensityVal: $('#effectIntensityVal'),
    motionEffectGrid: $('#motionEffectGrid'),
    motionIntensity: $('#motionIntensity'),
    motionIntensityVal: $('#motionIntensityVal'),
    fxPaneColor: $('#fxPaneColor'),
    fxPaneMotion: $('#fxPaneMotion'),
    motionActiveDot: $('#motionActiveDot'),
    bgBlurSlider: $('#bgBlurSlider'),
    bgBlurVal: $('#bgBlurVal'),
    bgDimSlider: $('#bgDimSlider'),
    bgDimVal: $('#bgDimVal'),
    audioEffectSelect: $('#audioEffectSelect'),
    videoFadeSelect: $('#videoFadeSelect'),
    lyricsToggle: $('#lyricsToggle'),
    lyricsControls: $('#lyricsControls'),
    lyricsTextarea: $('#lyricsTextarea'),
    lyricsBgStyleSelect: $('#lyricsBgStyleSelect'),
    lyricsBgSlider: $('#lyricsBgSlider'),
    lyricsBgVal: $('#lyricsBgVal'),
    applyDarkMoodLyricsBtn: $('#applyDarkMoodLyricsBtn'),
    openCreateColorFxBtn: $('#openCreateColorFxBtn'),
    openCreateMotionFxBtn: $('#openCreateMotionFxBtn'),
    customEffectModal: $('#customEffectModal'),
    closeCustomFxModalBtn: $('#closeCustomFxModalBtn'),
    cancelCustomFxBtn: $('#cancelCustomFxBtn'),
    saveCustomFxBtn: $('#saveCustomFxBtn'),
    customFxName: $('#customFxName'),
    customFxDesc: $('#customFxDesc'),
    customFxColorPane: $('#customFxColorPane'),
    customFxMotionPane: $('#customFxMotionPane'),
    cfxDim: $('#cfxDim'),
    cfxDimVal: $('#cfxDimVal'),
    cfxBrightness: $('#cfxBrightness'),
    cfxBrightnessVal: $('#cfxBrightnessVal'),
    cfxContrast: $('#cfxContrast'),
    cfxContrastVal: $('#cfxContrastVal'),
    cfxSaturation: $('#cfxSaturation'),
    cfxSaturationVal: $('#cfxSaturationVal'),
    cfxWarmth: $('#cfxWarmth'),
    cfxWarmthVal: $('#cfxWarmthVal'),
    cfxVignette: $('#cfxVignette'),
    cfxVignetteVal: $('#cfxVignetteVal'),
    cfxBlur: $('#cfxBlur'),
    cfxBlurVal: $('#cfxBlurVal'),
    cfxGrain: $('#cfxGrain'),
    cfxGrainVal: $('#cfxGrainVal'),
    cfxShape: $('#cfxShape'),
    cfxDirection: $('#cfxDirection'),
    cfxColor: $('#cfxColor'),
    cfxColorVal: $('#cfxColorVal'),
    cfxSpeed: $('#cfxSpeed'),
    cfxSpeedVal: $('#cfxSpeedVal'),
    cfxSize: $('#cfxSize'),
    cfxSizeVal: $('#cfxSizeVal'),
    cfxWind: $('#cfxWind'),
    cfxWindVal: $('#cfxWindVal'),
    cfxOpacity: $('#cfxOpacity'),
    cfxOpacityVal: $('#cfxOpacityVal'),
    playlistSummary: $('#playlistSummary'),
    bulkAudioInput: $('#bulkAudioInput'),
    ytUrlInput: $('#ytUrlInput'),
    ytSearchBtn: $('#ytSearchBtn'),
    ytImportBtn: $('#ytImportBtn'),
    ytSearchPanel: $('#ytSearchPanel'),
    ytSearchStatus: $('#ytSearchStatus'),
    ytSearchResults: $('#ytSearchResults'),
    ytCloseSearchBtn: $('#ytCloseSearchBtn'),
    addRowBtn: $('#addRowBtn'),
    tracksTbody: $('#tracksTbody'),
    trimModal: $('#trimModal'),
    closeTrimModalBtn: $('#closeTrimModalBtn'),
    trimTrackName: $('#trimTrackName'),
    trimSelectedSummary: $('#trimSelectedSummary'),
    trimAudio: $('#trimAudio'),
    trimRangeHighlight: $('#trimRangeHighlight'),
    trimPlayhead: $('#trimPlayhead'),
    trimSetStartNowBtn: $('#trimSetStartNowBtn'),
    trimSetEndNowBtn: $('#trimSetEndNowBtn'),
    trimStartRange: $('#trimStartRange'),
    trimStartInput: $('#trimStartInput'),
    trimStartFmt: $('#trimStartFmt'),
    trimEndRange: $('#trimEndRange'),
    trimEndInput: $('#trimEndInput'),
    trimEndFmt: $('#trimEndFmt'),
    trimPreviewBtn: $('#trimPreviewBtn'),
    trimCancelBtn: $('#trimCancelBtn'),
    trimApplyBtn: $('#trimApplyBtn'),
    crossfadeSelect: $('#crossfadeSelect'),
    outputNameInput: $('#outputNameInput'),
    normalizeAudioToggle: $('#normalizeAudioToggle'),
    tracklistToggle: $('#tracklistToggle'),
    stageViewport: $('#stageViewport'),
    videoFrame: $('#videoFrame'),
    stageDimLabel: $('#stageDimLabel'),
    resetLayoutBtn: $('#resetLayoutBtn'),
    newSessionBtn: $('#newSessionBtn'),
    bgMediaLayer: $('#bgMediaLayer'),
    defaultAmbientBg: $('#defaultAmbientBg'),
    previewBgImage: $('#previewBgImage'),
    previewBgVideo: $('#previewBgVideo'),
    fxLayer: $('#fxLayer'),
    fxMotionCanvas: $('#fxMotionCanvas'),
    fxGrain: $('.fx-grain'),
    fxScanlines: $('.fx-scanlines'),
    fxVignette: $('.fx-vignette'),
    fxBottomGrad: $('#fxBottomGrad'),
    fxCamcorder: $('#fxCamcorder'),
    camTimer: $('#camTimer'),
    snapGuideX: $('#snapGuideX'),
    snapGuideY: $('#snapGuideY'),
    elTitle: $('#elTitle'),
    elLyrics: $('#elLyrics'),
    elTracklist: $('#elTracklist'),
    elChannelName: $('#elChannelName'),
    elLogo: $('#elLogo'),
    previewTitleText: $('#previewTitleText'),
    previewLyricsText: $('#previewLyricsText'),
    previewTracklistRows: $('#previewTracklistRows'),
    previewChannelText: $('#previewChannelText'),
    previewLogoImg: $('#previewLogoImg'),
    previewLogoPlaceholder: $('#previewLogoPlaceholder'),
    inspectorTargetName: $('#inspectorTargetName'),
    attrChannelText: $('#attrChannelText'),
    attrLogoUploadWrap: $('#attrLogoUploadWrap'),
    attrLogoUploadLabel: $('#attrLogoUploadLabel'),
    logoFileInput: $('#logoFileInput'),
    attrFont: $('#attrFont'),
    attrSizeLabel: $('#attrSizeLabel'),
    attrSize: $('#attrSize'),
    attrSizeVal: $('#attrSizeVal'),
    attrColorGroup: $('#attrColorGroup'),
    attrColor: $('#attrColor'),
    attrOpacity: $('#attrOpacity'),
    attrLayerEnableBtn: $('#attrLayerEnableBtn'),
    attrShadowBtn: $('#attrShadowBtn'),
    attrAlignBtn: $('#attrAlignBtn'),
    attrHighlightBtn: $('#attrHighlightBtn'),
    attrRemoveLogoBtn: $('#attrRemoveLogoBtn'),
    attrCenterXBtn: $('#attrCenterXBtn'),
    prevTrackBtn: $('#prevTrackBtn'),
    playDemoBtn: $('#playDemoBtn'),
    playIcon: $('#playIcon'),
    pauseIcon: $('#pauseIcon'),
    nextTrackBtn: $('#nextTrackBtn'),
    demoTrackIndicator: $('#demoTrackIndicator'),
    demoCurrentTime: $('#demoCurrentTime'),
    demoScrubber: $('#demoScrubber'),
    demoTotalTime: $('#demoTotalTime'),
    demoAudio: $('#demoAudio'),
    renderModal: $('#renderModal'),
    renderModalTitle: $('#renderModalTitle'),
    closeModalBtn: $('#closeModalBtn'),
    renderProgressFill: $('#renderProgressFill'),
    renderStatusMsg: $('#renderStatusMsg'),
    renderPercentLabel: $('#renderPercentLabel'),
    renderEtaLabel: $('#renderEtaLabel'),
    renderResultBox: $('#renderResultBox'),
    resultVideoPlayer: $('#resultVideoPlayer'),
    downloadVideoLink: $('#downloadVideoLink'),
    sendToTiktokBtn: $('#sendToTiktokBtn'),
    copyTimestampsBtn: $('#copyTimestampsBtn'),
    timestampsOutput: $('#timestampsOutput'),
    renderErrorBox: $('#renderErrorBox'),
    renderRunningFoot: $('#renderRunningFoot'),
    cancelRenderBtn: $('#cancelRenderBtn'),
    tiktokModalBtn: $('#tiktokModalBtn'),
    tiktokStatusDot: $('#tiktokStatusDot'),
    tiktokModal: $('#tiktokModal'),
    closeTiktokModalBtn: $('#closeTiktokModalBtn'),
    tiktokConnBadge: $('#tiktokConnBadge'),
    tiktokDisconnectBtn: $('#tiktokDisconnectBtn'),
    tiktokClientKey: $('#tiktokClientKey'),
    tiktokClientSecret: $('#tiktokClientSecret'),
    tiktokRedirectUri: $('#tiktokRedirectUri'),
    copyTiktokRedirectBtn: $('#copyTiktokRedirectBtn'),
    tiktokSaveConfigBtn: $('#tiktokSaveConfigBtn'),
    tiktokConnectBtn: $('#tiktokConnectBtn'),
    tiktokManualCode: $('#tiktokManualCode'),
    tiktokExchangeCodeBtn: $('#tiktokExchangeCodeBtn'),
    tiktokRefreshVideosBtn: $('#tiktokRefreshVideosBtn'),
    tiktokVideoSelect: $('#tiktokVideoSelect'),
    tiktokUploadProgressWrap: $('#tiktokUploadProgressWrap'),
    tiktokProgressFill: $('#tiktokProgressFill'),
    tiktokUploadStatusMsg: $('#tiktokUploadStatusMsg'),
    tiktokUploadPercent: $('#tiktokUploadPercent'),
    tiktokUploadError: $('#tiktokUploadError'),
    tiktokUploadSuccess: $('#tiktokUploadSuccess'),
    tiktokStartUploadBtn: $('#tiktokStartUploadBtn'),
    hashtagCountBadge: $('#hashtagCountBadge'),
    hashtagMoodSelect: $('#hashtagMoodSelect'),
    hashtagDensitySelect: $('#hashtagDensitySelect'),
    hashtagContextInput: $('#hashtagContextInput'),
    shuffleHashtagBtn: $('#shuffleHashtagBtn'),
    hashtagCaptionOut: $('#hashtagCaptionOut'),
    hashtagChips: $('#hashtagChips'),
    hashtagRawOut: $('#hashtagRawOut'),
    copyHashtagsOnlyBtn: $('#copyHashtagsOnlyBtn'),
    copyCaptionHashtagBtn: $('#copyCaptionHashtagBtn'),
    historyCountBadge: $('#historyCountBadge'),
    historySearchInput: $('#historySearchInput'),
    historyRefreshBtn: $('#historyRefreshBtn'),
    historyList: $('#historyList'),
    historyClearBtn: $('#historyClearBtn'),
    toast: $('#toast'),
  };

  // =========================================================================
  // Utilities
  // =========================================================================
  let toastTimer = null;
  function showToast(msg, isError = false) {
    dom.toast.textContent = msg;
    dom.toast.classList.toggle('is-error', isError);
    dom.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => dom.toast.classList.add('hidden'), 3200);
  }

  function formatTime(sec) {
    const total = Math.max(0, Math.floor(sec || 0));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  }

  function getFontCss(fontId) {
    const f = state.fonts.find((x) => x.id === fontId);
    return f ? f.cssFamily : 'ChillDancingScript';
  }

  function getActiveTrack() {
    if (!state.tracks.length) return null;
    if (state.activeTrackIndex >= state.tracks.length) {
      state.activeTrackIndex = 0;
    }
    return state.tracks[state.activeTrackIndex];
  }

  function parseLrcLineAt(lyricsText, currentSec) {
    if (!lyricsText || !lyricsText.includes('[')) return lyricsText;
    const re = /^\s*\[(\d{1,2}):(\d{2})(?:[\.:](\d{1,3}))?\]\s*(.*)$/;
    const entries = [];
    for (const raw of lyricsText.split(/\r?\n/)) {
      const m = raw.match(re);
      if (!m) continue;
      const mins = parseInt(m[1], 10);
      const secs = parseInt(m[2], 10);
      const frac = m[3] ? parseInt(m[3], 10) / Math.pow(10, m[3].length) : 0;
      entries.push({ t: mins * 60 + secs + frac, text: m[4].trim() });
    }
    if (entries.length < 2) return lyricsText;
    entries.sort((a, b) => a.t - b.t);
    let current = entries[0].text;
    for (const item of entries) {
      if (currentSec >= item.t) current = item.text;
      else break;
    }
    return current;
  }

  // =========================================================================
  // Initialization
  // =========================================================================
  async function init() {
    try {
      const res = await fetch('/api/config');
      const cfg = await res.json();
      state.fonts = cfg.fonts || [];
      state.effects = cfg.effects || [];
      state.motionEffects = cfg.motionEffects || [];
      state.nvenc = Boolean(cfg.nvenc);
      state.encoderLabel = cfg.encoderLabel || (state.nvenc ? 'GPU sẵn sàng' : 'CPU x264');
      if (cfg.ffmpegInstalled === false) {
        showToast('Máy chưa cài FFmpeg (chưa đọc/xuất được nhạc và video). Cài bằng: winget install Gyan.FFmpeg', true);
      }
    } catch (err) {
      showToast('Không kết nối được backend API.', true);
    }

    // Encoder badge
    dom.encoderBadge.textContent = state.encoderLabel || 'CPU x264';
    dom.encoderBadge.classList.toggle('is-gpu', state.nvenc);

    // Populate font select
    dom.attrFont.innerHTML = state.fonts
      .map((f) => `<option value="${f.id}">${f.label} (${f.category})</option>`)
      .join('');

    // Populate effects grid
    await restoreSession();
    renderEffectGrid();
    renderMotionEffectGrid();
    renderTracksTable();
    bindEvents();
    syncLyricsTextarea();
    syncInspectorToSelected();
    updateFrameSize();
    updatePreviewAll();
    rebuildMotionParticles();
    startMotionCanvasLoop();
    loadTikTokStatus();
    loadSongHistory();
    generateTikTokHashtags(false);
    updateExportSettingsLabel();

    // Observe viewport resizes for accurate 16:9 / 9:16 scaling
    const ro = new ResizeObserver(() => {
      updateFrameSize();
      updatePreviewTypography();
    });
    ro.observe(dom.stageViewport);

    // Live ticking camcorder counter (HH:MM:SS)
    let idleSec = 0;
    const formatHMS = (totalSec) => {
      const s = Math.max(0, Math.floor(totalSec || 0));
      const hh = String(Math.floor(s / 3600)).padStart(2, '0');
      const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
      const ss = String(s % 60).padStart(2, '0');
      return `${hh}:${mm}:${ss}`;
    };
    setInterval(() => {
      if (!dom.camTimer || state.effect !== 'camcorder_hud') return;
      if (!dom.demoAudio.paused && dom.demoAudio.src) {
        dom.camTimer.textContent = formatHMS(dom.demoAudio.currentTime);
      } else {
        idleSec = (idleSec + 1) % 360000;
        dom.camTimer.textContent = formatHMS(idleSec);
      }
    }, 1000);
  }

  // =========================================================================
  // Render UI Controls
  // =========================================================================
  function renderEffectGrid() {
    dom.effectGrid.innerHTML = state.effects
      .map(
        (fx) => `
      <button type="button" class="effect-option ${state.effect === fx.id ? 'is-selected' : ''}" data-effect="${fx.id}">
        ${fx.isCustom ? `<span class="custom-fx-del" data-del-custom-fx="${fx.id}" title="Xóa hiệu ứng tự tạo">×</span>` : ''}
        <strong>${escapeHtml(fx.label)}</strong>
        <span>${escapeHtml(fx.description || '')}</span>
      </button>`
      )
      .join('');
  }

  function renderMotionEffectGrid() {
    if (!dom.motionEffectGrid) return;
    dom.motionEffectGrid.innerHTML = state.motionEffects
      .map(
        (fx) => `
      <button type="button" class="effect-option ${state.motionEffect === fx.id ? 'is-selected' : ''}" data-motion-effect="${fx.id}">
        ${fx.isCustom ? `<span class="custom-fx-del" data-del-custom-fx="${fx.id}" title="Xóa hiệu ứng tự tạo">×</span>` : ''}
        <strong>${escapeHtml(fx.label)}</strong>
        <span>${escapeHtml(fx.description || '')}</span>
      </button>`
      )
      .join('');
  }

  // =========================================================================
  // Live Canvas Particle Preview (Snow, Rain, Sakura, Fireflies, etc.)
  // =========================================================================
  let motionParticles = [];
  let motionLoopStarted = false;

  function rebuildMotionParticles() {
    motionParticles = [];
    const eff = state.motionEffect || 'none';
    const dens = Math.max(0.1, Math.min(1.0, state.motionIntensity || 0.6));
    if (dom.motionActiveDot) {
      dom.motionActiveDot.classList.toggle('hidden', eff === 'none');
    }
    if (eff === 'none') return;

    const countMap = {
      snow_fall: Math.round(30 + 95 * dens),
      rain_fall: Math.round(40 + 120 * dens),
      sakura_petals: Math.round(18 + 52 * dens),
      fireflies: Math.round(16 + 44 * dens),
      autumn_leaves: Math.round(18 + 48 * dens),
      bokeh_lights: Math.round(10 + 28 * dens),
      starlight_twinkle: Math.round(28 + 75 * dens),
      floating_dust: Math.round(30 + 90 * dens),
      warm_embers: Math.round(24 + 75 * dens),
      rose_petals: Math.round(18 + 48 * dens),
      heart_bokeh: Math.round(14 + 38 * dens),
    };
    const customMotion = state.motionEffects.find((m) => m.id === eff && m.isCustom);
    if (customMotion && customMotion.params) {
      const cp = customMotion.params;
      const nCustom = Math.round(24 + 78 * dens);
      for (let i = 0; i < nCustom; i++) {
        motionParticles.push({
          x: Math.random(),
          y: Math.random(),
          size: (0.55 + Math.random() * 0.85) * (Number(cp.size) || 1),
          phase: Math.random() * Math.PI * 2,
          speed: (0.65 + Math.random() * 0.7) * (Number(cp.speed) || 1),
          sway: 0.015 + Math.random() * 0.035,
          rot: Math.random() * Math.PI * 2,
          rotSpeed: (Math.random() - 0.5) * 2.0,
          alpha: (0.5 + Math.random() * 0.5) * (Number(cp.opacity) || 0.85),
          color: cp.color || '#FFFFFF',
          customShape: cp.shape || 'disc',
          customDir: cp.direction || 'down',
          customWind: Number(cp.wind) || 0,
        });
      }
      return;
    }

    const n = countMap[eff] || 50;
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

    for (let i = 0; i < n; i++) {
      const p = {
        x: Math.random(),
        y: Math.random(),
        size: 0.5 + Math.random(),
        phase: Math.random() * Math.PI * 2,
        speed: 0.6 + Math.random() * 0.9,
        sway: 0.015 + Math.random() * 0.04,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 2.2,
        alpha: 0.45 + Math.random() * 0.5,
      };
      if (eff === 'sakura_petals') p.color = pick(['#FFB7CE', '#FF96BC', '#FFD2E0', '#F882AC']);
      else if (eff === 'autumn_leaves') p.color = pick(['#E8762D', '#D6482A', '#F2A838', '#BA3626']);
      else if (eff === 'rose_petals') p.color = pick(['#D22044', '#EB4066', '#B01634', '#F56987']);
      else if (eff === 'fireflies') p.color = pick(['#FFEB82', '#FFD25F', '#E6FF91']);
      else if (eff === 'bokeh_lights') {
        p.color = pick(['#FFE0AF', '#FFBED7', '#BEE1FF', '#FFF0D2']);
        p.alpha = 0.14 + Math.random() * 0.24;
      } else if (eff === 'warm_embers') p.color = pick(['#FF9128', '#FFC346', '#FF5F23', '#FFE17D']);
      else if (eff === 'heart_bokeh') p.color = pick(['#FF5A9B', '#FF91BE', '#FF377D', '#FFB9D7']);
      else if (eff === 'floating_dust') p.color = pick(['#FFF2D2', '#FFE6B4', '#F5F5FF']);
      else if (eff === 'starlight_twinkle') {
        p.color = pick(['#FFFFFF', '#E1F0FF', '#FFECC8']);
        p.y = Math.random() * 0.78;
      }
      motionParticles.push(p);
    }
  }

  function startMotionCanvasLoop() {
    if (motionLoopStarted || !dom.fxMotionCanvas) return;
    motionLoopStarted = true;
    const ctx = dom.fxMotionCanvas.getContext('2d');
    let lastTs = performance.now();

    const drawHeart = (c, x, y, r) => {
      c.beginPath();
      c.moveTo(x, y + r * 0.35);
      c.bezierCurveTo(x, y - r * 0.4, x - r, y - r * 0.4, x - r, y + r * 0.2);
      c.bezierCurveTo(x - r, y + r * 0.75, x, y + r * 1.15, x, y + r * 1.35);
      c.bezierCurveTo(x, y + r * 1.15, x + r, y + r * 0.75, x + r, y + r * 0.2);
      c.bezierCurveTo(x + r, y - r * 0.4, x, y - r * 0.4, x, y + r * 0.35);
      c.fill();
    };

    const tick = (now) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const t = now / 1000;

      const cw = dom.fxMotionCanvas.clientWidth || 0;
      const ch = dom.fxMotionCanvas.clientHeight || 0;
      if (cw > 0 && ch > 0) {
        if (dom.fxMotionCanvas.width !== cw || dom.fxMotionCanvas.height !== ch) {
          dom.fxMotionCanvas.width = cw;
          dom.fxMotionCanvas.height = ch;
        }
        ctx.clearRect(0, 0, cw, ch);

        const eff = state.motionEffect || 'none';
        if (eff !== 'none' && motionParticles.length) {
          const sc = Math.min(cw, ch) / 540;
          const densAlpha = 0.55 + 0.45 * (state.motionIntensity || 0.6);

          for (const p of motionParticles) {
            ctx.save();
            if (eff === 'snow_fall') {
              p.y = (p.y + dt * 0.11 * p.speed) % 1;
              const px = ((p.x + Math.sin(t * 1.1 + p.phase) * p.sway) % 1 + 1) % 1;
              const r = (2 + p.size * 3.2) * sc;
              ctx.globalAlpha = p.alpha * densAlpha;
              ctx.fillStyle = '#F5FAFF';
              ctx.shadowColor = 'rgba(255,255,255,0.65)';
              ctx.shadowBlur = r * 1.2;
              ctx.beginPath();
              ctx.arc(px * cw, p.y * ch, r, 0, Math.PI * 2);
              ctx.fill();
            } else if (eff === 'rain_fall') {
              p.y = (p.y + dt * 0.72 * p.speed) % 1;
              p.x = (p.x - dt * 0.16 * p.speed + 1) % 1;
              const len = (14 + p.size * 18) * sc;
              ctx.globalAlpha = p.alpha * 0.75 * densAlpha;
              ctx.strokeStyle = '#D7E8FF';
              ctx.lineWidth = Math.max(1, p.size * 1.1 * sc);
              ctx.beginPath();
              ctx.moveTo(p.x * cw, p.y * ch);
              ctx.lineTo(p.x * cw - len * 0.24, p.y * ch + len);
              ctx.stroke();
            } else if (eff === 'sakura_petals' || eff === 'autumn_leaves' || eff === 'rose_petals') {
              p.y = (p.y + dt * 0.12 * p.speed) % 1;
              p.x = (p.x + dt * 0.045 * p.speed) % 1;
              p.rot += dt * p.rotSpeed;
              const px = ((p.x + Math.sin(t * 1.2 + p.phase) * p.sway) % 1 + 1) % 1;
              ctx.translate(px * cw, p.y * ch);
              ctx.rotate(p.rot);
              ctx.globalAlpha = p.alpha * densAlpha;
              ctx.fillStyle = p.color;
              const rx = (3.5 + p.size * 3.5) * sc;
              const ry = rx * 1.55;
              ctx.beginPath();
              ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
              ctx.fill();
            } else if (eff === 'fireflies') {
              const px = ((p.x + Math.sin(t * 0.7 * p.speed + p.phase) * p.sway * 1.6) % 1 + 1) % 1;
              const py = ((p.y + Math.cos(t * 0.55 * p.speed + p.phase) * p.sway * 1.3) % 1 + 1) % 1;
              const pulse = 0.2 + 0.8 * (0.5 + 0.5 * Math.sin(t * 2.2 * p.speed + p.phase));
              const r = (2.5 + p.size * 3.2) * sc;
              ctx.globalAlpha = pulse * densAlpha;
              ctx.fillStyle = p.color;
              ctx.shadowColor = p.color;
              ctx.shadowBlur = r * 3.5;
              ctx.beginPath();
              ctx.arc(px * cw, py * ch, r, 0, Math.PI * 2);
              ctx.fill();
            } else if (eff === 'bokeh_lights') {
              p.y = (p.y - dt * 0.045 * p.speed + 1) % 1;
              const px = ((p.x + Math.sin(t * 0.5 + p.phase) * p.sway) % 1 + 1) % 1;
              const pulse = 0.65 + 0.35 * Math.sin(t * 1.1 + p.phase);
              const r = (12 + p.size * 22) * sc;
              ctx.globalAlpha = p.alpha * pulse * densAlpha;
              ctx.fillStyle = p.color;
              ctx.shadowColor = p.color;
              ctx.shadowBlur = r * 0.7;
              ctx.beginPath();
              ctx.arc(px * cw, p.y * ch, r, 0, Math.PI * 2);
              ctx.fill();
            } else if (eff === 'starlight_twinkle') {
              const pulse = Math.pow(0.5 + 0.5 * Math.sin(t * 2.4 * p.speed + p.phase), 2.2);
              const r = (1.6 + p.size * 3.2) * sc;
              ctx.globalAlpha = pulse * densAlpha;
              ctx.fillStyle = p.color;
              ctx.shadowColor = p.color;
              ctx.shadowBlur = r * 2.5;
              ctx.beginPath();
              ctx.moveTo(p.x * cw, p.y * ch - r * 1.5);
              ctx.lineTo(p.x * cw + r * 0.35, p.y * ch - r * 0.35);
              ctx.lineTo(p.x * cw + r * 1.5, p.y * ch);
              ctx.lineTo(p.x * cw + r * 0.35, p.y * ch + r * 0.35);
              ctx.lineTo(p.x * cw, p.y * ch + r * 1.5);
              ctx.lineTo(p.x * cw - r * 0.35, p.y * ch + r * 0.35);
              ctx.lineTo(p.x * cw - r * 1.5, p.y * ch);
              ctx.lineTo(p.x * cw - r * 0.35, p.y * ch - r * 0.35);
              ctx.closePath();
              ctx.fill();
            } else if (eff === 'floating_dust') {
              p.x = (p.x + dt * 0.025 * p.speed) % 1;
              p.y = (p.y - dt * 0.018 * p.speed + 1) % 1;
              const pulse = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * 1.5 + p.phase));
              const r = (1.2 + p.size * 2.0) * sc;
              ctx.globalAlpha = p.alpha * 0.7 * pulse * densAlpha;
              ctx.fillStyle = p.color;
              ctx.beginPath();
              ctx.arc(p.x * cw, p.y * ch, r, 0, Math.PI * 2);
              ctx.fill();
            } else if (eff === 'warm_embers') {
              p.y = (p.y - dt * 0.16 * p.speed + 1) % 1;
              const px = ((p.x + Math.sin(t * 1.6 + p.phase) * p.sway) % 1 + 1) % 1;
              const flick = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 4.5 + p.phase));
              const r = (1.8 + p.size * 2.6) * sc;
              ctx.globalAlpha = flick * densAlpha;
              ctx.fillStyle = p.color;
              ctx.shadowColor = '#FF7A20';
              ctx.shadowBlur = r * 3.0;
              ctx.beginPath();
              ctx.arc(px * cw, p.y * ch, r, 0, Math.PI * 2);
              ctx.fill();
            } else if (eff === 'heart_bokeh') {
              p.y = (p.y - dt * 0.09 * p.speed + 1) % 1;
              const px = ((p.x + Math.sin(t * 1.0 + p.phase) * p.sway) % 1 + 1) % 1;
              const r = (5 + p.size * 8) * sc;
              ctx.globalAlpha = p.alpha * 0.72 * densAlpha;
              ctx.fillStyle = p.color;
              ctx.shadowColor = p.color;
              ctx.shadowBlur = r * 1.1;
              drawHeart(ctx, px * cw, p.y * ch, r);
            } else if (p.customShape) {
              const dir = p.customDir || 'down';
              if (dir === 'down') {
                p.y = (p.y + dt * (p.customShape === 'rain' ? 0.6 : 0.12) * p.speed) % 1;
              } else if (dir === 'up') {
                p.y = (p.y - dt * 0.12 * p.speed + 1) % 1;
              }
              p.x = ((p.x + dt * 0.08 * p.customWind * p.speed) % 1 + 1) % 1;
              const px =
                p.customShape === 'rain'
                  ? p.x
                  : ((p.x + Math.sin(t * 1.1 + p.phase) * p.sway) % 1 + 1) % 1;
              const py =
                dir === 'float'
                  ? ((p.y + Math.cos(t * 0.75 + p.phase) * p.sway * 1.4) % 1 + 1) % 1
                  : p.y;
              const pulse = dir === 'float' ? 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.0 + p.phase)) : 1;
              ctx.globalAlpha = p.alpha * pulse * densAlpha;
              ctx.fillStyle = p.color;
              ctx.strokeStyle = p.color;
              if (p.customShape === 'rain') {
                const len = (14 + p.size * 16) * sc;
                ctx.lineWidth = Math.max(1, p.size * 1.1 * sc);
                ctx.beginPath();
                ctx.moveTo(px * cw, py * ch);
                ctx.lineTo(px * cw + len * 0.25 * (p.customWind || -0.24), py * ch + len);
                ctx.stroke();
              } else if (p.customShape === 'heart') {
                const r = (4.5 + p.size * 6.5) * sc;
                drawHeart(ctx, px * cw, py * ch, r);
              } else if (p.customShape === 'star') {
                const r = (2 + p.size * 3.5) * sc;
                ctx.shadowColor = p.color;
                ctx.shadowBlur = r * 2;
                ctx.beginPath();
                ctx.moveTo(px * cw, py * ch - r * 1.5);
                ctx.lineTo(px * cw + r * 0.35, py * ch - r * 0.35);
                ctx.lineTo(px * cw + r * 1.5, py * ch);
                ctx.lineTo(px * cw + r * 0.35, py * ch + r * 0.35);
                ctx.lineTo(px * cw, py * ch + r * 1.5);
                ctx.lineTo(px * cw - r * 0.35, py * ch + r * 0.35);
                ctx.lineTo(px * cw - r * 1.5, py * ch);
                ctx.lineTo(px * cw - r * 0.35, py * ch - r * 0.35);
                ctx.closePath();
                ctx.fill();
              } else if (p.customShape === 'petal' || p.customShape === 'leaf') {
                p.rot += dt * p.rotSpeed;
                ctx.translate(px * cw, py * ch);
                ctx.rotate(p.rot);
                const rx = (3.2 + p.size * 3.2) * sc;
                ctx.beginPath();
                ctx.ellipse(0, 0, rx, rx * 1.55, 0, 0, Math.PI * 2);
                ctx.fill();
              } else {
                const r = (2.2 + p.size * 3.2) * sc;
                ctx.shadowColor = p.color;
                ctx.shadowBlur = r * 1.5;
                ctx.beginPath();
                ctx.arc(px * cw, py * ch, r, 0, Math.PI * 2);
                ctx.fill();
              }
            }
            ctx.restore();
          }

          // Subtle shooting star for starlight_twinkle
          if (eff === 'starlight_twinkle') {
            const cyc = (t % 5.5) / 5.5;
            if (cyc < 0.18) {
              const prog = cyc / 0.18;
              const sx = (0.12 + prog * 0.45) * cw;
              const sy = (0.08 + prog * 0.24) * ch;
              const tail = 65 * sc;
              const grad = ctx.createLinearGradient(sx, sy, sx - tail, sy - tail * 0.48);
              grad.addColorStop(0, 'rgba(255,255,255,0.92)');
              grad.addColorStop(1, 'rgba(220,238,255,0)');
              ctx.save();
              ctx.strokeStyle = grad;
              ctx.lineWidth = Math.max(1.5, 2.2 * sc);
              ctx.beginPath();
              ctx.moveTo(sx, sy);
              ctx.lineTo(sx - tail, sy - tail * 0.48);
              ctx.stroke();
              ctx.restore();
            }
          }
        }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  function renderTracksTable() {
    const uploadedTracks = state.tracks.filter((t) => Boolean(t.fileName));
    const totalDur = uploadedTracks.reduce((sum, t) => sum + (t.duration || 0), 0);
    dom.playlistSummary.textContent = uploadedTracks.length
      ? `${uploadedTracks.length} bài · ${formatTime(totalDur)}`
      : `${state.tracks.length} dòng mẫu`;
    dom.playlistSummary.classList.toggle('is-ready', uploadedTracks.length > 0);

    dom.tracksTbody.innerHTML = state.tracks
      .map((t, idx) => {
        const isActive = idx === state.activeTrackIndex;
        const hasFile = Boolean(t.fileName);
        const fileLabel = hasFile ? t.originalName : 'Chọn file nhạc';
        const durLabel = hasFile && t.duration ? formatTime(t.duration) : '';
        const dupEntry = !t.isSample ? findDuplicateInHistory(t.title) : null;
        return `
        <tr class="${isActive ? 'is-active-row' : ''}" data-idx="${idx}">
          <td class="col-idx">
            <button type="button" class="row-num-btn" data-action="select" title="Xem thử bài này">${idx + 1}</button>
          </td>
          <td class="col-title">
            <input type="text" class="track-title-input" data-action="title" value="${escapeHtml(t.title)}" placeholder="Nhập tên hiển thị..." />
            ${dupEntry ? `<span class="dup-song-badge" title="Đã xuất ngày ${escapeHtml(dupEntry.date)} lúc ${escapeHtml(dupEntry.time)}">⚠ Đã làm ${escapeHtml(dupEntry.date)}</span>` : ''}
          </td>
          <td class="col-file">
            <label class="file-cell-btn ${hasFile ? 'has-file' : ''}" title="${escapeHtml(fileLabel)}">
              <span class="file-cell-name">${escapeHtml(fileLabel)}</span>
              ${durLabel ? `<span class="file-cell-dur">${durLabel}</span>` : ''}
              <input type="file" accept="audio/*" data-action="upload-row" hidden />
            </label>
          </td>
          <td class="col-ops">
            <div class="row-ops">
              <button type="button" class="op-btn is-trim" data-action="trim" title="Cắt đoạn MP3" ${hasFile ? '' : 'disabled'}>✂</button>
              <button type="button" class="op-btn" data-action="up" title="Đưa lên" ${idx === 0 ? 'disabled' : ''}>↑</button>
              <button type="button" class="op-btn" data-action="down" title="Đưa xuống" ${idx === state.tracks.length - 1 ? 'disabled' : ''}>↓</button>
              <button type="button" class="op-btn is-del" data-action="delete" title="Xóa bài">×</button>
            </div>
          </td>
        </tr>`;
      })
      .join('');
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // =========================================================================
  // Preview Stage Scaling & Rendering
  // =========================================================================
  function updateFrameSize() {
    const rect = dom.stageViewport.getBoundingClientRect();
    const availW = Math.max(240, rect.width - 48);
    const availH = Math.max(200, rect.height - 40);
    const ratio = state.format === 'tiktok_9_16' ? 9 / 16 : 16 / 9;

    let w = availW;
    let h = w / ratio;
    if (h > availH) {
      h = availH;
      w = h * ratio;
    }

    dom.videoFrame.style.width = `${Math.floor(w)}px`;
    dom.videoFrame.style.height = `${Math.floor(h)}px`;

    const dimMap = {
      youtube_16_9: {
        '720p': '1280 × 720',
        '1080p': '1920 × 1080',
        '1440p': '2560 × 1440 (2K)',
        '2160p': '3840 × 2160 (4K)',
      },
      tiktok_9_16: {
        '720p': '720 × 1280',
        '1080p': '1080 × 1920',
        '1440p': '1440 × 2560 (2K)',
        '2160p': '2160 × 3840 (4K)',
      },
    };
    const fmtDims = dimMap[state.format] || dimMap.youtube_16_9;
    dom.stageDimLabel.textContent = fmtDims[state.resolution] || fmtDims['1080p'];
  }

  function getPreviewScale() {
    const w = dom.videoFrame.clientWidth || 960;
    const h = dom.videoFrame.clientHeight || 540;
    return Math.min(w, h) / 1080;
  }

  function updatePreviewAll() {
    updatePreviewEffect();
    updatePreviewContent();
    updatePreviewPositions();
    updatePreviewTypography();
    updateTransportInfo();
    scheduleSaveSession();
  }

  function updatePreviewEffect() {
    const i = state.effectIntensity;
    const fx = state.effect;

    // Reset media filter
    let cssFilter = 'none';
    let grainOpacity = 0;
    let scanOpacity = 0;
    let vigOpacity = 0;
    let camOpacity = 0;

    if (fx === 'vintage_film') {
      cssFilter = `contrast(${1 + 0.08 * i}) saturate(${1 - 0.25 * i}) sepia(${0.22 * i}) brightness(${1 - 0.04 * i})`;
      grainOpacity = 0.55 * i;
      vigOpacity = 0.72 * i;
    } else if (fx === 'retro_vhs') {
      cssFilter = `contrast(${1 + 0.12 * i}) saturate(${1 - 0.16 * i}) hue-rotate(${-6 * i}deg)`;
      grainOpacity = 0.65 * i;
      scanOpacity = 0.75 * i;
      vigOpacity = 0.68 * i;
    } else if (fx === 'camcorder_hud') {
      cssFilter = `contrast(${1 + 0.07 * i}) saturate(${1 - 0.22 * i}) brightness(${1 - 0.05 * i})`;
      grainOpacity = 0.45 * i;
      vigOpacity = 0.62 * i;
      camOpacity = Math.max(0.18, i);
    } else if (fx === 'warm_nostalgia') {
      cssFilter = `sepia(${0.38 * i}) saturate(${1 - 0.1 * i}) brightness(${1 - 0.03 * i})`;
      vigOpacity = 0.6 * i;
    } else if (fx === 'rainy_vignette') {
      cssFilter = `saturate(${1 - 0.3 * i}) contrast(${1 + 0.1 * i}) brightness(${1 - 0.08 * i}) hue-rotate(${12 * i}deg)`;
      vigOpacity = 0.85 * i;
    } else if (fx === 'lofi_grain') {
      cssFilter = `saturate(${1 - 0.15 * i}) brightness(${1 - 0.03 * i})`;
      grainOpacity = 0.48 * i;
      vigOpacity = 0.42 * i;
    } else if (fx === 'soft_blur') {
      const autoBlur = 2 + 16 * i;
      cssFilter = `blur(${autoBlur.toFixed(1)}px) brightness(${1 - 0.06 * i}) saturate(${1 - 0.1 * i})`;
      vigOpacity = 0.5 * i;
    } else if (fx === 'black_white') {
      cssFilter = `grayscale(${i}) contrast(${1 + 0.24 * i}) brightness(${1 - 0.03 * i})`;
      vigOpacity = 0.72 * i;
    } else if (fx === 'sepia_old') {
      cssFilter = `sepia(${0.92 * i}) contrast(${1 + 0.05 * i}) saturate(${1 - 0.25 * i})`;
      vigOpacity = 0.75 * i;
    } else if (fx === 'cyber_night') {
      cssFilter = `contrast(${1 + 0.14 * i}) saturate(${1 + 0.22 * i}) hue-rotate(${-18 * i}deg) brightness(${1 - 0.06 * i})`;
      vigOpacity = 0.75 * i;
    } else if (fx === 'golden_hour') {
      cssFilter = `sepia(${0.42 * i}) saturate(${1 + 0.18 * i}) brightness(${1 + 0.03 * i})`;
      vigOpacity = 0.48 * i;
    } else if (fx === 'faded_matte') {
      cssFilter = `contrast(${1 - 0.18 * i}) saturate(${1 - 0.22 * i}) brightness(${1 + 0.06 * i})`;
      vigOpacity = 0.25 * i;
    } else if (fx === 'dark_mood_quote') {
      const br = Math.max(0.18, 1 - 0.62 * i);
      cssFilter = `brightness(${br.toFixed(3)}) saturate(${Math.max(0.2, 1 - 0.35 * i).toFixed(3)}) contrast(${(1 + 0.14 * i).toFixed(3)})`;
      vigOpacity = Math.min(1, 0.55 + 0.45 * i);
    } else {
      const customFx = state.effects.find((e) => e.id === fx && e.isCustom);
      if (customFx && customFx.params) {
        const p = customFx.params;
        const parts = [];
        const blurV = (Number(p.blur) || 0) * i;
        if (blurV > 0.1) parts.push(`blur(${blurV.toFixed(1)}px)`);
        const dimV = (Number(p.dim) || 0) * i;
        const brV = Math.max(0.08, (1 + (Number(p.brightness) || 0) * i) * (1 - 0.9 * Math.min(0.95, dimV)));
        const conV = 1 + ((Number(p.contrast) || 1) - 1) * i;
        const satV = 1 + ((Number(p.saturation) || 1) - 1) * i;
        parts.push(`brightness(${brV.toFixed(3)}) contrast(${conV.toFixed(3)}) saturate(${satV.toFixed(3)})`);
        const warmV = (Number(p.warmth) || 0) * i;
        if (warmV > 0.01) parts.push(`sepia(${Math.min(0.6, warmV * 1.8).toFixed(3)})`);
        else if (warmV < -0.01) parts.push(`hue-rotate(${Math.round(warmV * 90)}deg)`);
        cssFilter = parts.join(' ');
        vigOpacity = Math.min(1, (Number(p.vignette) || 0) * i);
        grainOpacity = Math.min(0.45, ((Number(p.grain) || 0) / 25) * 0.4 * i);
      }
    }

    const extraFilters = [];
    if (state.backgroundBlur > 0.1) {
      extraFilters.push(`blur(${state.backgroundBlur.toFixed(1)}px)`);
    }
    if (state.backgroundDim > 0.01) {
      extraFilters.push(`brightness(${Math.max(0.05, 1 - 0.92 * state.backgroundDim).toFixed(3)})`);
    }
    const baseFilter = cssFilter === 'none' ? '' : cssFilter;
    const finalFilter = [baseFilter, ...extraFilters].filter(Boolean).join(' ') || 'none';

    dom.bgMediaLayer.style.filter = finalFilter;
    dom.fxGrain.style.opacity = String(grainOpacity);
    dom.fxScanlines.style.opacity = String(scanOpacity);
    dom.fxVignette.style.opacity = String(vigOpacity);
    dom.fxCamcorder.style.opacity = String(camOpacity);
    dom.fxBottomGrad.classList.toggle('hidden', !state.layers.tracklist.enabled);
  }

  function updatePreviewContent() {
    const active = getActiveTrack();
    dom.elTitle.classList.toggle('hidden', !state.layers.title.enabled);
    dom.previewTitleText.textContent = active ? active.title || 'Chưa đặt tên bài' : 'Chill 1 Trúc';

    // Lyrics
    const lyrCfg = state.layers.lyrics;
    dom.elLyrics.classList.toggle('hidden', !lyrCfg.enabled);
    const rawLyrics = (active && active.lyrics) || lyrCfg.globalText || '';
    const displayLyrics = rawLyrics.trim()
      ? parseLrcLineAt(rawLyrics, dom.demoAudio.currentTime || 0)
      : 'Gió đêm thổi nhẹ qua hiên trúc\nDán lời bài hát ở cột bên trái';
    dom.previewLyricsText.textContent = displayLyrics;

    // Tracklist
    const tlCfg = state.layers.tracklist;
    dom.elTracklist.classList.toggle('hidden', !tlCfg.enabled);

    const isPortrait = state.format === 'tiktok_9_16';
    const n = state.tracks.length;
    const rows = [];
    if (n > 0) {
      if (isPortrait) {
        const perRow = n > 2 ? 2 : n;
        for (let i = 0; i < n; i += perRow) rows.push(state.tracks.slice(i, i + perRow));
      } else {
        const numRows = n <= 4 ? 1 : n <= 10 ? 2 : 3;
        const perRow = Math.ceil(n / numRows);
        for (let i = 0; i < n; i += perRow) rows.push(state.tracks.slice(i, i + perRow));
      }
    }

    let globalIdx = 0;
    dom.previewTracklistRows.innerHTML = rows
      .map((row) => {
        const itemsHtml = row
          .map((t) => {
            const idx = globalIdx++;
            const isAct = idx === state.activeTrackIndex;
            const cls = tlCfg.highlightActive
              ? isAct
                ? 'tl-item is-highlighted'
                : 'tl-item is-dimmed'
              : 'tl-item';
            return `<span class="${cls}">${idx + 1}. ${escapeHtml(t.title || 'Chưa đặt tên')}</span>`;
          })
          .join('');
        return `<div class="tl-row">${itemsHtml}</div>`;
      })
      .join('');

    // Channel Name
    const chCfg = state.layers.channelName;
    dom.elChannelName.classList.toggle('hidden', !chCfg.enabled);
    dom.previewChannelText.textContent = (chCfg.text || '').trim() || '@chill1truc';

    // Logo PNG
    const logoCfg = state.layers.logo;
    dom.elLogo.classList.toggle('hidden', !logoCfg.enabled);
    if (logoCfg.url) {
      if (dom.previewLogoImg.src !== new URL(logoCfg.url, window.location.origin).href) {
        dom.previewLogoImg.src = logoCfg.url;
      }
      dom.previewLogoImg.classList.remove('hidden');
      dom.previewLogoPlaceholder.classList.add('hidden');
    } else {
      dom.previewLogoImg.removeAttribute('src');
      dom.previewLogoImg.classList.add('hidden');
      dom.previewLogoPlaceholder.classList.remove('hidden');
    }
    scheduleSaveSession();
  }

  function updatePreviewPositions() {
    const { title, lyrics, tracklist, channelName, logo } = state.layers;
    dom.elTitle.style.left = `${title.x * 100}%`;
    dom.elTitle.style.top = `${title.y * 100}%`;

    dom.elLyrics.style.left = `${lyrics.x * 100}%`;
    dom.elLyrics.style.top = `${lyrics.y * 100}%`;
    dom.elLyrics.style.width = `${(lyrics.maxWidth || 0.78) * 100}%`;

    dom.elTracklist.style.left = `${tracklist.x * 100}%`;
    dom.elTracklist.style.top = `${tracklist.y * 100}%`;

    dom.elChannelName.style.left = `${channelName.x * 100}%`;
    dom.elChannelName.style.top = `${channelName.y * 100}%`;

    dom.elLogo.style.left = `${logo.x * 100}%`;
    dom.elLogo.style.top = `${logo.y * 100}%`;
  }

  function updatePreviewTypography() {
    const scale = getPreviewScale();
    const { title, lyrics, tracklist, channelName, logo } = state.layers;

    // Title
    dom.previewTitleText.style.fontFamily = getFontCss(title.font);
    dom.previewTitleText.style.fontSize = `${Math.max(12, title.fontSize * scale)}px`;
    dom.previewTitleText.style.color = title.color;
    dom.previewTitleText.style.opacity = String(title.opacity);
    dom.previewTitleText.style.textShadow = title.shadow
      ? `0 ${Math.max(2, 4 * scale)}px ${Math.max(6, 16 * scale)}px rgba(0,0,0,0.68)`
      : 'none';

    // Lyrics
    dom.previewLyricsText.style.fontFamily = getFontCss(lyrics.font);
    dom.previewLyricsText.style.fontSize = `${Math.max(10, lyrics.fontSize * scale)}px`;
    dom.previewLyricsText.style.color = lyrics.color;
    dom.previewLyricsText.style.opacity = String(lyrics.opacity);
    dom.previewLyricsText.style.textAlign = lyrics.align || 'center';
    dom.previewLyricsText.style.textShadow = lyrics.shadow
      ? `0 ${Math.max(1, 3 * scale)}px ${Math.max(4, 12 * scale)}px rgba(0,0,0,0.72)`
      : 'none';
    const lyrBgOp = Math.max(0, Math.min(1, Number(lyrics.bgOpacity) || 0));
    const lyrBgStyle = lyrics.bgStyle || 'soft';
    if (lyrBgOp > 0.01) {
      const padV = Math.max(6, Math.round(14 * scale));
      const padH = Math.max(10, Math.round(20 * scale));
      dom.previewLyricsText.style.padding = `${padV}px ${padH}px`;
      if (lyrBgStyle === 'box') {
        dom.previewLyricsText.style.background = `rgba(6, 6, 8, ${(0.85 * lyrBgOp).toFixed(3)})`;
        dom.previewLyricsText.style.boxShadow = 'none';
      } else {
        dom.previewLyricsText.style.background = `rgba(6, 6, 8, ${(0.55 * lyrBgOp).toFixed(3)})`;
        dom.previewLyricsText.style.boxShadow = `0 0 ${Math.max(18, Math.round(38 * scale))}px ${Math.max(10, Math.round(22 * scale))}px rgba(6, 6, 8, ${(0.72 * lyrBgOp).toFixed(3)})`;
      }
    } else {
      dom.previewLyricsText.style.padding = '0';
      dom.previewLyricsText.style.background = 'transparent';
      dom.previewLyricsText.style.boxShadow = 'none';
    }

    // Tracklist
    dom.previewTracklistRows.style.fontFamily = getFontCss(tracklist.font);
    dom.previewTracklistRows.style.fontSize = `${Math.max(9, tracklist.fontSize * scale)}px`;
    dom.previewTracklistRows.style.color = tracklist.color;
    dom.previewTracklistRows.style.opacity = String(tracklist.opacity);
    dom.previewTracklistRows.style.textShadow = tracklist.shadow
      ? `0 ${Math.max(1, 2 * scale)}px ${Math.max(4, 10 * scale)}px rgba(0,0,0,0.75)`
      : 'none';

    // Channel Name
    dom.previewChannelText.style.fontFamily = getFontCss(channelName.font);
    dom.previewChannelText.style.fontSize = `${Math.max(9, channelName.fontSize * scale)}px`;
    dom.previewChannelText.style.color = channelName.color;
    dom.previewChannelText.style.opacity = String(channelName.opacity);
    dom.previewChannelText.style.textShadow = channelName.shadow
      ? `0 ${Math.max(1, 2 * scale)}px ${Math.max(4, 10 * scale)}px rgba(0,0,0,0.75)`
      : 'none';

    // Logo PNG
    const logoH = Math.max(16, (logo.size || 120) * scale);
    dom.previewLogoImg.style.height = `${logoH}px`;
    dom.previewLogoImg.style.opacity = String(logo.opacity);
    dom.previewLogoImg.style.filter = logo.shadow
      ? `drop-shadow(0 ${Math.max(1, 3 * scale)}px ${Math.max(3, 8 * scale)}px rgba(0,0,0,0.65))`
      : 'none';
  }

  // =========================================================================
  // Inspector & Layer Selection
  // =========================================================================
  const LAYER_LABELS = {
    title: 'Tiêu đề bài',
    lyrics: 'Lời bài hát',
    tracklist: 'Danh sách bài',
    channelName: 'Tên kênh',
    logo: 'Logo PNG',
  };

  function selectLayer(layerName) {
    state.selectedLayer = layerName;
    $$('.layer-pill').forEach((btn) =>
      btn.classList.toggle('is-selected', btn.dataset.selectLayer === layerName)
    );
    if (dom.layerMenuCurrent) {
      dom.layerMenuCurrent.textContent = LAYER_LABELS[layerName] || layerName;
    }
    if (dom.layerMenuPopover) {
      dom.layerMenuPopover.classList.add('hidden');
      if (dom.layerMenuBtn) dom.layerMenuBtn.setAttribute('aria-expanded', 'false');
    }
    [dom.elTitle, dom.elLyrics, dom.elTracklist, dom.elChannelName, dom.elLogo].forEach((el) =>
      el.classList.toggle('is-selected', el.dataset.layer === layerName)
    );
    syncInspectorToSelected();
  }

  function updateExportSettingsLabel() {
    if (!dom.exportSettingsLabel) return;
    const resMap = { '2160p': '4K', '1440p': '2K', '1080p': '1080p', '720p': '720p' };
    const qMap = { balanced: 'Nhanh', high: 'Cao', ultra: 'Siêu nét' };
    const r = resMap[state.resolution] || state.resolution;
    const f = `${state.fps || 30}fps`;
    const q = qMap[state.quality] || 'Cao';
    dom.exportSettingsLabel.textContent = `${r} · ${f} · ${q}`;
  }

  function syncInspectorToSelected() {
    const key = state.selectedLayer;
    const cfg = state.layers[key];
    const isLogo = key === 'logo';
    const isChannel = key === 'channelName';
    dom.inspectorTargetName.textContent = LAYER_LABELS[key] || key;

    // Layer-specific inputs
    dom.attrChannelText.classList.toggle('hidden', !isChannel);
    if (isChannel) {
      dom.attrChannelText.value = cfg.text || '';
    }
    dom.attrLogoUploadWrap.classList.toggle('hidden', !isLogo);
    if (isLogo) {
      dom.attrLogoUploadLabel.textContent = cfg.originalName ? 'Đổi logo PNG' : 'Chọn Logo PNG';
    }
    dom.attrFont.classList.toggle('hidden', isLogo);
    dom.attrColorGroup.classList.toggle('hidden', isLogo);
    dom.attrRemoveLogoBtn.classList.toggle('hidden', !(isLogo && cfg.fileName));

    // Toggleable show/hide button for optional overlays
    const canToggle = isChannel || isLogo;
    dom.attrLayerEnableBtn.classList.toggle('hidden', !canToggle);
    if (canToggle) {
      dom.attrLayerEnableBtn.classList.toggle('is-on', Boolean(cfg.enabled));
      dom.attrLayerEnableBtn.textContent = cfg.enabled ? 'Đang hiện' : 'Đang ẩn';
    }

    if (!isLogo) {
      dom.attrFont.value = cfg.font;
      dom.attrColor.value = cfg.color;
    }

    if (isLogo) {
      dom.attrSizeLabel.textContent = 'Cỡ logo';
      dom.attrSize.min = '40';
      dom.attrSize.max = '320';
      dom.attrSize.value = String(cfg.size || 120);
      dom.attrSizeVal.textContent = String(cfg.size || 120);
    } else {
      dom.attrSizeLabel.textContent = 'Cỡ chữ';
      if (key === 'title') {
        dom.attrSize.min = '36';
        dom.attrSize.max = '150';
      } else if (key === 'lyrics') {
        dom.attrSize.min = '18';
        dom.attrSize.max = '72';
      } else if (isChannel) {
        dom.attrSize.min = '14';
        dom.attrSize.max = '72';
      } else {
        dom.attrSize.min = '14';
        dom.attrSize.max = '48';
      }
      dom.attrSize.value = String(cfg.fontSize);
      dom.attrSizeVal.textContent = String(cfg.fontSize);
    }
    dom.attrOpacity.value = String(Math.round(cfg.opacity * 100));
    dom.attrShadowBtn.classList.toggle('is-on', Boolean(cfg.shadow));

    dom.attrAlignBtn.classList.toggle('hidden', key !== 'lyrics');
    if (key === 'lyrics') {
      const alignMap = { left: 'Căn trái', center: 'Căn giữa', right: 'Căn phải' };
      dom.attrAlignBtn.textContent = alignMap[cfg.align || 'center'];
    }

    dom.attrHighlightBtn.classList.toggle('hidden', key !== 'tracklist');
    dom.attrHighlightBtn.classList.toggle('is-on', Boolean(cfg.highlightActive));
  }

  function syncLyricsTextarea() {
    const active = getActiveTrack();
    if (state.lyricsScope === 'global') {
      dom.lyricsTextarea.value = state.layers.lyrics.globalText || '';
    } else {
      dom.lyricsTextarea.value = active ? active.lyrics || '' : '';
    }
  }

  // =========================================================================
  // Interactive Drag & Drop on Preview Stage
  // =========================================================================
  function setupDraggable(el) {
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let origX = 0;
    let origY = 0;

    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.el-close-btn')) return;
      e.preventDefault();
      const layer = el.dataset.layer;
      selectLayer(layer);
      dragging = true;
      el.classList.add('is-dragging');
      el.setPointerCapture(e.pointerId);
      startX = e.clientX;
      startY = e.clientY;
      origX = state.layers[layer].x;
      origY = state.layers[layer].y;
    });

    el.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const layer = el.dataset.layer;
      const rect = dom.videoFrame.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      let nx = origX + (e.clientX - startX) / rect.width;
      let ny = origY + (e.clientY - startY) / rect.height;

      nx = Math.max(0.06, Math.min(0.94, nx));
      ny = Math.max(0.06, Math.min(0.94, ny));

      // Magnetic snap to horizontal/vertical center
      const snapX = Math.abs(nx - 0.5) < 0.016;
      const snapY = Math.abs(ny - 0.5) < 0.016;
      if (snapX) nx = 0.5;
      if (snapY) ny = 0.5;

      dom.snapGuideX.classList.toggle('is-visible', snapX);
      dom.snapGuideY.classList.toggle('is-visible', snapY);

      state.layers[layer].x = Number(nx.toFixed(4));
      state.layers[layer].y = Number(ny.toFixed(4));
      updatePreviewPositions();
    });

    const endDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      el.classList.remove('is-dragging');
      dom.snapGuideX.classList.remove('is-visible');
      dom.snapGuideY.classList.remove('is-visible');
      try { el.releasePointerCapture(e.pointerId); } catch (_) {}
      scheduleSaveSession();
    };

    el.addEventListener('pointerup', endDrag);
    el.addEventListener('pointercancel', endDrag);

    // Keyboard nudging
    el.addEventListener('keydown', (e) => {
      const step = e.shiftKey ? 0.02 : 0.005;
      const layer = el.dataset.layer;
      if (e.key === 'ArrowLeft') { state.layers[layer].x = Math.max(0.05, state.layers[layer].x - step); }
      else if (e.key === 'ArrowRight') { state.layers[layer].x = Math.min(0.95, state.layers[layer].x + step); }
      else if (e.key === 'ArrowUp') { state.layers[layer].y = Math.max(0.05, state.layers[layer].y - step); }
      else if (e.key === 'ArrowDown') { state.layers[layer].y = Math.min(0.95, state.layers[layer].y + step); }
      else return;
      e.preventDefault();
      updatePreviewPositions();
    });
  }

  // =========================================================================
  // Session Auto-Save & Restore (localStorage)
  // =========================================================================
  function scheduleSaveSession() {
    if (isRestoringSession) return;
    clearTimeout(saveSessionTimer);
    saveSessionTimer = setTimeout(saveSession, 350);
  }

  function buildSessionSnapshot() {
    return {
      v: 1,
      savedAt: Date.now(),
      format: state.format,
      resolution: state.resolution,
      fps: state.fps,
      quality: state.quality,
      outputName: dom.outputNameInput ? dom.outputNameInput.value : state.outputName,
      background: state.background,
      effect: state.effect,
      effectIntensity: state.effectIntensity,
      motionEffect: state.motionEffect,
      motionIntensity: state.motionIntensity,
      backgroundBlur: state.backgroundBlur,
      backgroundDim: state.backgroundDim,
      audioEffect: state.audioEffect,
      videoFadeSeconds: state.videoFadeSeconds,
      crossfadeSeconds: state.crossfadeSeconds,
      normalizeAudio: state.normalizeAudio,
      lyricsScope: state.lyricsScope,
      selectedLayer: state.selectedLayer,
      activeTrackIndex: state.activeTrackIndex,
      hashtagMood: state.hashtagMood,
      hashtagDensity: state.hashtagDensity,
      hashtagContext: state.hashtagContext,
      layers: state.layers,
      tracks: state.tracks,
    };
  }

  function saveSession(useKeepalive = false) {
    if (isRestoringSession) return;
    const snapshot = buildSessionSnapshot();
    const body = JSON.stringify(snapshot);
    try {
      localStorage.setItem(SESSION_STORAGE_KEY, body);
    } catch {
      // Ignore quota / private browsing errors
    }
    try {
      fetch('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: Boolean(useKeepalive),
      }).catch(() => {});
    } catch {
      // ignore
    }
  }

  async function checkAssetExists(url) {
    if (!url) return false;
    try {
      const res = await fetch(url, { method: 'HEAD' });
      if (res.status === 404) return false;
      return true;
    } catch {
      return true;
    }
  }

  function applyBackgroundUI(data) {
    if (!data) {
      dom.bgStatusTag.textContent = 'Chưa tải nền';
      dom.bgStatusTag.classList.remove('is-ready');
      dom.bgDropTitle.textContent = 'Kéo thả hoặc chọn ảnh chill / video nền';
      dom.bgDropHint.textContent = 'Hỗ trợ JPG, PNG, WebP hoặc MP4, WebM, MOV';
      dom.previewBgVideo.pause();
      dom.previewBgVideo.classList.add('hidden');
      dom.previewBgImage.classList.add('hidden');
      dom.defaultAmbientBg.classList.remove('hidden');
      return;
    }
    dom.bgDropTitle.textContent = data.originalName || data.fileName || 'Nền đã lưu';
    if (data.mediaType === 'video') {
      dom.bgStatusTag.textContent = `Clip lặp${data.duration ? ' · ' + formatTime(data.duration) : ''}`;
      dom.bgDropHint.textContent = 'Clip sẽ tự động lặp mượt xuyên suốt video';
      dom.previewBgImage.classList.add('hidden');
      dom.defaultAmbientBg.classList.add('hidden');
      dom.previewBgVideo.src = data.url;
      dom.previewBgVideo.classList.remove('hidden');
      dom.previewBgVideo.play().catch(() => {});
    } else {
      dom.bgStatusTag.textContent = 'Ảnh tĩnh';
      dom.bgDropHint.textContent = 'Đã sẵn sàng — bấm lại để đổi ảnh hoặc clip';
      dom.previewBgVideo.pause();
      dom.previewBgVideo.classList.add('hidden');
      dom.defaultAmbientBg.classList.add('hidden');
      dom.previewBgImage.src = data.url;
      dom.previewBgImage.classList.remove('hidden');
    }
    dom.bgStatusTag.classList.add('is-ready');
  }

  async function restoreSession() {
    let localSaved = null;
    try {
      const raw = localStorage.getItem(SESSION_STORAGE_KEY);
      if (raw) localSaved = JSON.parse(raw);
    } catch {
      localSaved = null;
    }

    let serverSaved = null;
    try {
      const res = await fetch('/api/session');
      if (res.ok) {
        const data = await res.json();
        if (data && data.session && typeof data.session === 'object') {
          serverSaved = data.session;
        }
      }
    } catch {
      serverSaved = null;
    }

    let saved = null;
    if (serverSaved && localSaved) {
      saved = (serverSaved.savedAt || 0) >= (localSaved.savedAt || 0) ? serverSaved : localSaved;
    } else {
      saved = serverSaved || localSaved;
    }
    if (!saved || typeof saved !== 'object') return;

    isRestoringSession = true;
    try {
      if (saved.format === 'youtube_16_9' || saved.format === 'tiktok_9_16') {
        state.format = saved.format;
      }
      if (['720p', '1080p', '1440p', '2160p'].includes(saved.resolution)) {
        state.resolution = saved.resolution;
      }
      if ([24, 30, 60].includes(Number(saved.fps))) {
        state.fps = Number(saved.fps);
      }
      if (['balanced', 'high', 'ultra'].includes(saved.quality)) {
        state.quality = saved.quality;
      }
      if (typeof saved.outputName === 'string' && saved.outputName.trim()) {
        state.outputName = saved.outputName;
      }
      if (typeof saved.effect === 'string') state.effect = saved.effect;
      if (typeof saved.effectIntensity === 'number') state.effectIntensity = saved.effectIntensity;
      if (typeof saved.motionEffect === 'string') state.motionEffect = saved.motionEffect;
      if (typeof saved.motionIntensity === 'number') state.motionIntensity = saved.motionIntensity;
      if (typeof saved.backgroundBlur === 'number') state.backgroundBlur = saved.backgroundBlur;
      if (typeof saved.backgroundDim === 'number') state.backgroundDim = saved.backgroundDim;
      if (typeof saved.audioEffect === 'string') state.audioEffect = saved.audioEffect;
      if (typeof saved.videoFadeSeconds === 'number') state.videoFadeSeconds = saved.videoFadeSeconds;
      if (typeof saved.crossfadeSeconds === 'number') state.crossfadeSeconds = saved.crossfadeSeconds;
      if (typeof saved.normalizeAudio === 'boolean') state.normalizeAudio = saved.normalizeAudio;
      if (saved.lyricsScope === 'track' || saved.lyricsScope === 'global') state.lyricsScope = saved.lyricsScope;
      if (typeof saved.selectedLayer === 'string') state.selectedLayer = saved.selectedLayer;
      if (typeof saved.hashtagMood === 'string') state.hashtagMood = saved.hashtagMood;
      if (typeof saved.hashtagDensity === 'string') state.hashtagDensity = saved.hashtagDensity;
      if (typeof saved.hashtagContext === 'string') state.hashtagContext = saved.hashtagContext;

      if (saved.layers && typeof saved.layers === 'object') {
        const base = structuredClone(DEFAULT_LAYOUT[state.format]);
        Object.keys(base).forEach((k) => {
          if (saved.layers[k] && typeof saved.layers[k] === 'object') {
            base[k] = { ...base[k], ...saved.layers[k] };
          }
        });
        state.layers = base;
      }

      if (Array.isArray(saved.tracks) && saved.tracks.length > 0) {
        state.tracks = saved.tracks.map((t) => ({
          id: t.id || cryptoId(),
          title: typeof t.title === 'string' ? t.title : '',
          fileName: t.fileName || null,
          originalName: t.originalName || null,
          url: t.url || null,
          duration: Number(t.duration) || 0,
          lyrics: typeof t.lyrics === 'string' ? t.lyrics : '',
          isSample: Boolean(t.isSample),
        }));
      }

      // Verify server uploads still exist
      let droppedAny = false;
      const checks = [];
      if (saved.background && saved.background.url) {
        checks.push(
          checkAssetExists(saved.background.url).then((ok) => {
            if (ok) state.background = saved.background;
            else droppedAny = true;
          })
        );
      }
      if (state.layers.logo && state.layers.logo.url) {
        checks.push(
          checkAssetExists(state.layers.logo.url).then((ok) => {
            if (!ok) {
              state.layers.logo.fileName = null;
              state.layers.logo.originalName = null;
              state.layers.logo.url = null;
              state.layers.logo.enabled = false;
              droppedAny = true;
            }
          })
        );
      }
      state.tracks.forEach((t) => {
        if (t.url) {
          checks.push(
            checkAssetExists(t.url).then((ok) => {
              if (!ok) {
                t.fileName = null;
                t.originalName = null;
                t.url = null;
                t.duration = 0;
                droppedAny = true;
              }
            })
          );
        }
      });
      if (checks.length) await Promise.all(checks);

      if (typeof saved.activeTrackIndex === 'number') {
        state.activeTrackIndex = Math.max(0, Math.min(state.tracks.length - 1, saved.activeTrackIndex));
      }

      // Sync UI controls
      $$('.seg-btn[data-format]').forEach((b) =>
        b.classList.toggle('is-active', b.dataset.format === state.format)
      );
      dom.resolutionSelect.value = state.resolution;
      if (dom.fpsSelect) dom.fpsSelect.value = String(state.fps);
      if (dom.qualitySelect) dom.qualitySelect.value = state.quality;
      dom.outputNameInput.value = state.outputName;
      dom.effectIntensity.value = String(Math.round(state.effectIntensity * 100));
      dom.effectIntensityVal.textContent = `${Math.round(state.effectIntensity * 100)}%`;
      if (dom.motionIntensity) {
        dom.motionIntensity.value = String(Math.round(state.motionIntensity * 100));
      }
      if (dom.motionIntensityVal) {
        dom.motionIntensityVal.textContent = `${Math.round(state.motionIntensity * 100)}%`;
      }
      dom.bgBlurSlider.value = String(state.backgroundBlur);
      dom.bgBlurVal.textContent = state.backgroundBlur > 0 ? `${state.backgroundBlur}` : 'Tắt';
      dom.bgDimSlider.value = String(Math.round(state.backgroundDim * 100));
      dom.bgDimVal.textContent = `${Math.round(state.backgroundDim * 100)}%`;
      dom.audioEffectSelect.value = state.audioEffect;
      dom.videoFadeSelect.value = String(state.videoFadeSeconds);
      dom.crossfadeSelect.value = String(state.crossfadeSeconds);
      dom.normalizeAudioToggle.checked = state.normalizeAudio;
      dom.tracklistToggle.checked = Boolean(state.layers.tracklist.enabled);
      dom.lyricsToggle.checked = Boolean(state.layers.lyrics.enabled);
      if (dom.lyricsBgSlider) {
        const bgPct = Math.round((Number(state.layers.lyrics.bgOpacity) || 0) * 100);
        dom.lyricsBgSlider.value = String(bgPct);
        if (dom.lyricsBgVal) dom.lyricsBgVal.textContent = `${bgPct}%`;
      }
      if (dom.lyricsBgStyleSelect) {
        dom.lyricsBgStyleSelect.value = state.layers.lyrics.bgStyle || 'soft';
      }
      $$('[data-lyrics-align]').forEach((b) =>
        b.classList.toggle('is-active', b.dataset.lyricsAlign === (state.layers.lyrics.align || 'center'))
      );
      if (dom.hashtagMoodSelect) dom.hashtagMoodSelect.value = state.hashtagMood;
      if (dom.hashtagDensitySelect) dom.hashtagDensitySelect.value = state.hashtagDensity;
      if (dom.hashtagContextInput) dom.hashtagContextInput.value = state.hashtagContext;

      applyBackgroundUI(state.background);
      loadActiveTrackAudio(false);

      showToast(
        droppedAny
          ? 'Đã khôi phục phiên cũ (một vài file đã bị xóa trên server).'
          : 'Đã khôi phục phiên làm việc gần nhất.'
      );
    } finally {
      isRestoringSession = false;
    }
  }

  // =========================================================================
  // Upload Handlers
  // =========================================================================
  async function handleBackgroundUpload(file) {
    if (!file) return;
    dom.bgStatusTag.textContent = 'Đang tải lên...';
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await fetch('/api/upload/background', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Tải nền thất bại.');

      state.background = data;
      applyBackgroundUI(data);
      scheduleSaveSession();
      showToast('Đã cập nhật nền video.');
    } catch (err) {
      dom.bgStatusTag.textContent = 'Lỗi tải nền';
      dom.bgStatusTag.classList.remove('is-ready');
      showToast(err.message, true);
    }
  }

  async function uploadSingleAudioFile(file) {
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch('/api/upload/audio', { method: 'POST', body: fd });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || `Lỗi tải file ${file.name}`);
    return data;
  }

  async function handleBulkAudioUpload(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;

    // If all current tracks are untouched sample rows, clear them first
    if (state.tracks.every((t) => t.isSample && !t.fileName)) {
      state.tracks = [];
      state.activeTrackIndex = 0;
    }

    showToast(`Đang tải lên ${files.length} tệp nhạc...`);
    let added = 0;
    for (const file of files) {
      try {
        const data = await uploadSingleAudioFile(file);
        state.tracks.push({
          id: cryptoId(),
          title: data.cleanTitle,
          fileName: data.fileName,
          originalName: data.originalName,
          url: data.url,
          duration: data.duration,
          lyrics: '',
          isSample: false,
        });
        added++;
      } catch (err) {
        showToast(err.message, true);
      }
    }

    if (added > 0) {
      renderTracksTable();
      loadActiveTrackAudio(false);
      updatePreviewAll();
      showToast(`Đã thêm ${added} bài nhạc.`);
    }
  }

  // =========================================================================
  // Demo Audio Playback
  // =========================================================================
  function loadActiveTrackAudio(autoPlay = false) {
    const t = getActiveTrack();
    dom.demoAudio.pause();
    updatePlayIcon(false);
    dom.demoScrubber.value = '0';
    dom.demoCurrentTime.textContent = '00:00';

    if (t && t.url) {
      dom.demoAudio.src = t.url;
      dom.demoTotalTime.textContent = formatTime(t.duration);
      if (autoPlay) {
        dom.demoAudio.play().then(() => updatePlayIcon(true)).catch(() => {});
      }
    } else {
      dom.demoAudio.removeAttribute('src');
      dom.demoTotalTime.textContent = '00:00';
    }
    updateTransportInfo();
  }

  function updateTransportInfo() {
    const t = getActiveTrack();
    if (!t) {
      dom.demoTrackIndicator.textContent = 'Chưa có bài nhạc nào';
      return;
    }
    const prefix = `Bài ${state.activeTrackIndex + 1}/${state.tracks.length}: ${t.title}`;
    dom.demoTrackIndicator.textContent = t.url ? prefix : `${prefix} (chưa tải file âm thanh)`;
  }

  function updatePlayIcon(isPlaying) {
    dom.playIcon.classList.toggle('hidden', isPlaying);
    dom.pauseIcon.classList.toggle('hidden', !isPlaying);
  }

  // =========================================================================
  // Render Job Execution
  // =========================================================================
  async function startRenderJob() {
    if (!state.background) {
      showToast('Hãy tải lên ảnh chill hoặc clip nền trước khi xuất video.', true);
      return;
    }
    const readyTracks = state.tracks.filter((t) => Boolean(t.fileName));
    if (!readyTracks.length) {
      showToast('Hãy tải lên ít nhất 1 tệp âm thanh ở cột Danh sách nhạc.', true);
      return;
    }

    const payload = {
      outputName: dom.outputNameInput.value.trim() || 'chill_1_truc_mix',
      format: state.format,
      resolution: state.resolution,
      fps: Number(state.fps) || 30,
      quality: state.quality || 'high',
      backgroundFileName: state.background.fileName,
      backgroundType: state.background.mediaType,
      effect: state.effect,
      effectIntensity: state.effectIntensity,
      motionEffect: state.motionEffect,
      motionIntensity: state.motionIntensity,
      backgroundBlur: state.backgroundBlur,
      backgroundDim: state.backgroundDim,
      audioEffect: state.audioEffect,
      videoFadeSeconds: state.videoFadeSeconds,
      crossfadeSeconds: state.crossfadeSeconds,
      normalizeAudio: state.normalizeAudio,
      title: state.layers.title,
      lyrics: state.layers.lyrics,
      tracklist: state.layers.tracklist,
      channelName: state.layers.channelName,
      logo: {
        enabled: Boolean(state.layers.logo.enabled && state.layers.logo.fileName),
        fileName: state.layers.logo.fileName,
        x: state.layers.logo.x,
        y: state.layers.logo.y,
        size: state.layers.logo.size,
        opacity: state.layers.logo.opacity,
        shadow: Boolean(state.layers.logo.shadow),
      },
      tracks: readyTracks.map((t) => ({
        fileName: t.fileName,
        title: t.title.trim() || 'Không tiêu đề',
        lyrics: t.lyrics || '',
      })),
    };

    openRenderModal();

    try {
      const res = await fetch('/api/render', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Không khởi tạo được tiến trình render.');

      state.activeJobId = data.jobId;
      pollRenderJob();
    } catch (err) {
      showRenderError(err.message);
    }
  }

  function openRenderModal() {
    dom.renderModal.classList.remove('hidden');
    dom.renderModalTitle.textContent = 'Đang xuất video';
    dom.closeModalBtn.classList.add('hidden');
    dom.renderRunningFoot.classList.remove('hidden');
    dom.renderResultBox.classList.add('hidden');
    dom.renderErrorBox.classList.add('hidden');
    dom.renderProgressFill.style.width = '2%';
    dom.renderPercentLabel.textContent = '2%';
    dom.renderStatusMsg.textContent = 'Đang chuẩn bị tiến trình...';
    dom.renderEtaLabel.textContent = '';
  }

  function showRenderError(msg) {
    clearInterval(state.pollTimer);
    dom.renderModalTitle.textContent = 'Xuất video thất bại';
    dom.closeModalBtn.classList.remove('hidden');
    dom.renderRunningFoot.classList.add('hidden');
    dom.renderErrorBox.textContent = msg;
    dom.renderErrorBox.classList.remove('hidden');
  }

  function pollRenderJob() {
    clearInterval(state.pollTimer);
    state.pollTimer = setInterval(async () => {
      if (!state.activeJobId) return;
      try {
        const res = await fetch(`/api/render/${state.activeJobId}`);
        const job = await res.json();
        if (!res.ok) throw new Error(job.detail || 'Lỗi kiểm tra tiến độ.');

        dom.renderProgressFill.style.width = `${job.percent}%`;
        dom.renderPercentLabel.textContent = `${Math.round(job.percent)}%`;
        dom.renderStatusMsg.textContent = job.message || '';
        dom.renderEtaLabel.textContent =
          job.etaSeconds && job.status === 'running'
            ? `Còn khoảng ${formatTime(job.etaSeconds)}`
            : '';

        if (job.status === 'completed') {
          clearInterval(state.pollTimer);
          dom.renderModalTitle.textContent = 'Video đã sẵn sàng';
          dom.closeModalBtn.classList.remove('hidden');
          dom.renderRunningFoot.classList.add('hidden');
          dom.renderResultBox.classList.remove('hidden');
          dom.resultVideoPlayer.src = job.outputVideoUrl;
          dom.downloadVideoLink.href = job.outputVideoUrl;
          dom.downloadVideoLink.download = job.outputFileName || 'chill_1_truc.mp4';
          state.lastOutputFileName = job.outputFileName || null;
          dom.timestampsOutput.value = job.timestampsText || '';
          loadSongHistory();
        } else if (job.status === 'failed') {
          showRenderError(job.error || job.message || 'Lỗi không xác định.');
        } else if (job.status === 'cancelled') {
          clearInterval(state.pollTimer);
          dom.renderModalTitle.textContent = 'Đã hủy xuất video';
          dom.closeModalBtn.classList.remove('hidden');
          dom.renderRunningFoot.classList.add('hidden');
          dom.renderEtaLabel.textContent = '';
        }
      } catch (err) {
        showRenderError(err.message);
      }
    }, 650);
  }

  // =========================================================================
  // Event Binding
  // =========================================================================
  function bindEvents() {
    // Format switcher (YouTube 16:9 / TikTok 9:16)
    $$('.seg-btn[data-format]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fmt = btn.dataset.format;
        if (state.format === fmt) return;
        state.format = fmt;
        $$('.seg-btn[data-format]').forEach((b) => b.classList.toggle('is-active', b === btn));
        // Adjust default positions smoothly if user hasn't customized heavily
        const preset = DEFAULT_LAYOUT[fmt];
        state.layers.title.y = preset.title.y;
        state.layers.lyrics.y = preset.lyrics.y;
        state.layers.tracklist.y = preset.tracklist.y;
        state.layers.channelName.x = preset.channelName.x;
        state.layers.channelName.y = preset.channelName.y;
        state.layers.logo.x = preset.logo.x;
        state.layers.logo.y = preset.logo.y;
        updateFrameSize();
        updatePreviewAll();
      });
    });

    dom.resolutionSelect.addEventListener('change', (e) => {
      state.resolution = e.target.value;
      updateFrameSize();
      updateExportSettingsLabel();
      scheduleSaveSession();
    });

    if (dom.fpsSelect) {
      dom.fpsSelect.addEventListener('change', (e) => {
        state.fps = Number(e.target.value) || 30;
        updateExportSettingsLabel();
        scheduleSaveSession();
      });
    }

    if (dom.qualitySelect) {
      dom.qualitySelect.addEventListener('change', (e) => {
        state.quality = e.target.value;
        updateExportSettingsLabel();
        scheduleSaveSession();
      });
    }

    if (dom.exportSettingsBtn && dom.exportSettingsPopover) {
      dom.exportSettingsBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = !dom.exportSettingsPopover.classList.contains('hidden');
        dom.exportSettingsPopover.classList.toggle('hidden', isOpen);
        dom.exportSettingsBtn.setAttribute('aria-expanded', isOpen ? 'false' : 'true');
        if (dom.layerMenuPopover) dom.layerMenuPopover.classList.add('hidden');
      });
    }

    if (dom.layerMenuBtn && dom.layerMenuPopover) {
      dom.layerMenuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = !dom.layerMenuPopover.classList.contains('hidden');
        dom.layerMenuPopover.classList.toggle('hidden', isOpen);
        dom.layerMenuBtn.setAttribute('aria-expanded', isOpen ? 'false' : 'true');
        if (dom.exportSettingsPopover) dom.exportSettingsPopover.classList.add('hidden');
      });
    }

    document.addEventListener('click', (e) => {
      if (dom.exportSettingsPopover && dom.exportSettingsWrap && !dom.exportSettingsWrap.contains(e.target)) {
        dom.exportSettingsPopover.classList.add('hidden');
        if (dom.exportSettingsBtn) dom.exportSettingsBtn.setAttribute('aria-expanded', 'false');
      }
      if (dom.layerMenuPopover && dom.layerMenuWrap && !dom.layerMenuWrap.contains(e.target)) {
        dom.layerMenuPopover.classList.add('hidden');
        if (dom.layerMenuBtn) dom.layerMenuBtn.setAttribute('aria-expanded', 'false');
      }
    });

    if (dom.newSessionBtn) {
      dom.newSessionBtn.addEventListener('click', async () => {
        if (!window.confirm('Xóa phiên đang làm dở và bắt đầu lại từ đầu?')) return;
        isRestoringSession = true;
        clearTimeout(saveSessionTimer);
        try {
          localStorage.removeItem(SESSION_STORAGE_KEY);
        } catch {
          // ignore
        }
        try {
          await fetch('/api/session', { method: 'DELETE' });
        } catch {
          // ignore
        }
        window.location.reload();
      });
    }

    window.addEventListener('pagehide', () => {
      if (saveSessionTimer) {
        clearTimeout(saveSessionTimer);
        saveSessionTimer = null;
        saveSession(true);
      }
    });

    // Background upload & drag/drop
    dom.bgFileInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        handleBackgroundUpload(e.target.files[0]);
      }
    });
    ['dragenter', 'dragover'].forEach((ev) => {
      dom.bgDropzone.addEventListener(ev, (e) => {
        e.preventDefault();
        dom.bgDropzone.classList.add('is-dragover');
      });
    });
    ['dragleave', 'drop'].forEach((ev) => {
      dom.bgDropzone.addEventListener(ev, (e) => {
        e.preventDefault();
        dom.bgDropzone.classList.remove('is-dragover');
      });
    });
    dom.bgDropzone.addEventListener('drop', (e) => {
      const f = e.dataTransfer?.files?.[0];
      if (f) handleBackgroundUpload(f);
    });

    // Effects
    async function deleteCustomEffectById(fxId) {
      if (!fxId || !window.confirm('Xóa hiệu ứng tự tạo này?')) return;
      try {
        const res = await fetch(`/api/custom-effects/${encodeURIComponent(fxId)}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Không xóa được hiệu ứng.');
        state.effects = state.effects.filter((x) => x.id !== fxId);
        state.motionEffects = state.motionEffects.filter((x) => x.id !== fxId);
        if (state.effect === fxId) state.effect = 'none';
        if (state.motionEffect === fxId) state.motionEffect = 'none';
        renderEffectGrid();
        renderMotionEffectGrid();
        updatePreviewEffect();
        rebuildMotionParticles();
        scheduleSaveSession();
        showToast('Đã xóa hiệu ứng tùy chỉnh.');
      } catch (err) {
        showToast(err.message, true);
      }
    }

    dom.effectGrid.addEventListener('click', async (e) => {
      const delBtn = e.target.closest('[data-del-custom-fx]');
      if (delBtn) {
        e.stopPropagation();
        await deleteCustomEffectById(delBtn.dataset.delCustomFx);
        return;
      }
      const btn = e.target.closest('.effect-option');
      if (!btn) return;
      state.effect = btn.dataset.effect;
      renderEffectGrid();
      updatePreviewEffect();
      scheduleSaveSession();
    });

    dom.effectIntensity.addEventListener('input', (e) => {
      const v = Number(e.target.value);
      state.effectIntensity = v / 100;
      dom.effectIntensityVal.textContent = `${v}%`;
      updatePreviewEffect();
    });

    if (dom.motionEffectGrid) {
      dom.motionEffectGrid.addEventListener('click', async (e) => {
        const delBtn = e.target.closest('[data-del-custom-fx]');
        if (delBtn) {
          e.stopPropagation();
          await deleteCustomEffectById(delBtn.dataset.delCustomFx);
          return;
        }
        const btn = e.target.closest('[data-motion-effect]');
        if (!btn) return;
        state.motionEffect = btn.dataset.motionEffect;
        $$('[data-motion-effect]').forEach((b) => b.classList.toggle('is-selected', b === btn));
        rebuildMotionParticles();
        scheduleSaveSession();
      });
    }

    if (dom.motionIntensity) {
      dom.motionIntensity.addEventListener('input', (e) => {
        const v = Number(e.target.value);
        state.motionIntensity = v / 100;
        if (dom.motionIntensityVal) dom.motionIntensityVal.textContent = `${v}%`;
        rebuildMotionParticles();
        scheduleSaveSession();
      });
    }

    // Horizontal FX Nav Tabs (Bộ lọc màu | Hiệu ứng động)
    $$('[data-fx-tab]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const tab = tabBtn.dataset.fxTab;
        $$('[data-fx-tab]').forEach((b) => {
          const active = b === tabBtn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        if (dom.fxPaneColor) dom.fxPaneColor.classList.toggle('hidden', tab !== 'color');
        if (dom.fxPaneMotion) dom.fxPaneMotion.classList.toggle('hidden', tab !== 'motion');
        // Ensure FX section is expanded when switching tabs
        setSectionCollapsed('fxCollapseBody', false);
      });
    });

    // Collapsible Accordion Sections (Arrow toggle)
    function setSectionCollapsed(targetId, collapsed) {
      const body = document.getElementById(targetId);
      if (!body) return;
      body.classList.toggle('is-collapsed', collapsed);
      const arrowBtn = document.querySelector(`[data-collapse-btn="${targetId}"]`);
      if (arrowBtn) {
        arrowBtn.classList.toggle('is-collapsed', collapsed);
        arrowBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      }
    }

    $$('[data-collapse-trigger]').forEach((header) => {
      header.addEventListener('click', (e) => {
        if (e.target.closest('[data-stop-collapse]') || e.target.closest('[data-fx-tab]')) return;
        const targetId = header.dataset.collapseTrigger;
        const body = document.getElementById(targetId);
        if (!body) return;
        const willCollapse = !body.classList.contains('is-collapsed');
        setSectionCollapsed(targetId, willCollapse);
      });
    });

    dom.bgBlurSlider.addEventListener('input', (e) => {
      const v = Number(e.target.value);
      state.backgroundBlur = v;
      dom.bgBlurVal.textContent = v.toFixed(v % 1 === 0 ? 0 : 1);
      updatePreviewEffect();
    });

    dom.bgDimSlider.addEventListener('input', (e) => {
      const v = Number(e.target.value);
      state.backgroundDim = v / 100;
      dom.bgDimVal.textContent = `${v}%`;
      updatePreviewEffect();
    });

    dom.audioEffectSelect.addEventListener('change', (e) => {
      state.audioEffect = e.target.value;
      scheduleSaveSession();
    });

    dom.videoFadeSelect.addEventListener('change', (e) => {
      state.videoFadeSeconds = Number(e.target.value);
      scheduleSaveSession();
    });

    // Red X close/remove button on every draggable layer
    $$('.el-close-btn').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
      });
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const layer = btn.dataset.removeLayer;
        if (!layer || !state.layers[layer]) return;
        state.layers[layer].enabled = false;
        if (layer === 'lyrics') {
          dom.lyricsToggle.checked = false;
        } else if (layer === 'tracklist') {
          dom.tracklistToggle.checked = false;
        } else if (layer === 'logo') {
          state.layers.logo.fileName = null;
          state.layers.logo.originalName = null;
          state.layers.logo.url = null;
        }
        syncInspectorToSelected();
        updatePreviewEffect();
        updatePreviewContent();
        showToast(`Đã ẩn ${LAYER_LABELS[layer] || layer}. Bấm lại tab ở trên để hiện lại.`);
      });
    });

    // Lyrics toggle & paste
    dom.lyricsToggle.addEventListener('change', (e) => {
      const on = e.target.checked;
      state.layers.lyrics.enabled = on;
      if (on) selectLayer('lyrics');
      updatePreviewContent();
    });

    $$('.mini-tab[data-lyrics-scope]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.lyricsScope = btn.dataset.lyricsScope;
        $$('.mini-tab[data-lyrics-scope]').forEach((b) => b.classList.toggle('is-active', b === btn));
        syncLyricsTextarea();
      });
    });

    dom.lyricsTextarea.addEventListener('input', (e) => {
      const val = e.target.value;
      if (state.lyricsScope === 'global') {
        state.layers.lyrics.globalText = val;
      } else {
        const active = getActiveTrack();
        if (active) active.lyrics = val;
      }
      updatePreviewContent();
    });

    // Playlist table controls
    dom.bulkAudioInput.addEventListener('change', (e) => {
      handleBulkAudioUpload(e.target.files);
      e.target.value = '';
    });

    dom.addRowBtn.addEventListener('click', () => {
      state.tracks.push({
        id: cryptoId(),
        title: `Bài hát ${state.tracks.length + 1}`,
        fileName: null,
        originalName: null,
        url: null,
        duration: 0,
        lyrics: '',
        isSample: false,
      });
      renderTracksTable();
      updatePreviewContent();
    });

    dom.tracksTbody.addEventListener('input', (e) => {
      const tr = e.target.closest('tr');
      if (!tr) return;
      const idx = Number(tr.dataset.idx);
      if (e.target.dataset.action === 'title') {
        state.tracks[idx].title = e.target.value;
        state.tracks[idx].isSample = false;
        updatePreviewContent();
        updateTransportInfo();
      }
    });

    dom.tracksTbody.addEventListener('change', async (e) => {
      if (e.target.dataset.action !== 'upload-row') return;
      const tr = e.target.closest('tr');
      const idx = Number(tr.dataset.idx);
      const file = e.target.files?.[0];
      if (!file) return;

      try {
        showToast(`Đang tải ${file.name}...`);
        const data = await uploadSingleAudioFile(file);
        const row = state.tracks[idx];
        row.fileName = data.fileName;
        row.originalName = data.originalName;
        row.url = data.url;
        row.duration = data.duration;
        if (!row.title.trim() || row.isSample || row.title.startsWith('Bài hát ')) {
          row.title = data.cleanTitle;
        }
        row.isSample = false;
        state.activeTrackIndex = idx;
        renderTracksTable();
        loadActiveTrackAudio(false);
        updatePreviewAll();
        showToast(`Đã gắn nhạc cho "${row.title}".`);
      } catch (err) {
        showToast(err.message, true);
      }
    });

    dom.tracksTbody.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      if (action === 'title' || action === 'upload-row') return;
      const tr = btn.closest('tr');
      const idx = Number(tr.dataset.idx);

      if (action === 'select') {
        state.activeTrackIndex = idx;
        renderTracksTable();
        syncLyricsTextarea();
        loadActiveTrackAudio(false);
        updatePreviewContent();
      } else if (action === 'trim') {
        openTrimModal(idx);
      } else if (action === 'up' && idx > 0) {
        [state.tracks[idx - 1], state.tracks[idx]] = [state.tracks[idx], state.tracks[idx - 1]];
        if (state.activeTrackIndex === idx) state.activeTrackIndex = idx - 1;
        else if (state.activeTrackIndex === idx - 1) state.activeTrackIndex = idx;
        renderTracksTable();
        updatePreviewContent();
      } else if (action === 'down' && idx < state.tracks.length - 1) {
        [state.tracks[idx + 1], state.tracks[idx]] = [state.tracks[idx], state.tracks[idx + 1]];
        if (state.activeTrackIndex === idx) state.activeTrackIndex = idx + 1;
        else if (state.activeTrackIndex === idx + 1) state.activeTrackIndex = idx;
        renderTracksTable();
        updatePreviewContent();
      } else if (action === 'delete') {
        state.tracks.splice(idx, 1);
        if (state.activeTrackIndex >= state.tracks.length) {
          state.activeTrackIndex = Math.max(0, state.tracks.length - 1);
        }
        renderTracksTable();
        syncLyricsTextarea();
        loadActiveTrackAudio(false);
        updatePreviewContent();
      }
    });

    // Audio & Tracklist options
    dom.crossfadeSelect.addEventListener('change', (e) => {
      state.crossfadeSeconds = Number(e.target.value);
      scheduleSaveSession();
    });
    dom.normalizeAudioToggle.addEventListener('change', (e) => {
      state.normalizeAudio = e.target.checked;
      scheduleSaveSession();
    });
    dom.outputNameInput.addEventListener('input', (e) => {
      state.outputName = e.target.value;
      scheduleSaveSession();
    });
    dom.tracklistToggle.addEventListener('change', (e) => {
      state.layers.tracklist.enabled = e.target.checked;
      updatePreviewEffect();
      updatePreviewContent();
    });

    // Stage layer pills & reset
    $$('.layer-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        const layer = btn.dataset.selectLayer;
        if (layer === 'title' && !state.layers.title.enabled) {
          state.layers.title.enabled = true;
          updatePreviewContent();
        }
        if (layer === 'lyrics' && !state.layers.lyrics.enabled) {
          dom.lyricsToggle.checked = true;
          state.layers.lyrics.enabled = true;
          dom.lyricsControls.classList.remove('is-collapsed');
          updatePreviewContent();
        }
        if (layer === 'tracklist' && !state.layers.tracklist.enabled) {
          dom.tracklistToggle.checked = true;
          state.layers.tracklist.enabled = true;
          updatePreviewEffect();
          updatePreviewContent();
        }
        if (layer === 'channelName' && !state.layers.channelName.enabled) {
          state.layers.channelName.enabled = true;
          updatePreviewContent();
        }
        if (layer === 'logo' && !state.layers.logo.enabled) {
          state.layers.logo.enabled = true;
          updatePreviewContent();
        }
        selectLayer(layer);
      });
    });

    dom.resetLayoutBtn.addEventListener('click', () => {
      const keepLyricsOn = state.layers.lyrics.enabled;
      const keepGlobalText = state.layers.lyrics.globalText;
      const keepTlOn = state.layers.tracklist.enabled;
      const keepChOn = state.layers.channelName.enabled;
      const keepChText = state.layers.channelName.text;
      const keepLogo = { ...state.layers.logo };
      state.layers = structuredClone(DEFAULT_LAYOUT[state.format]);
      state.layers.lyrics.enabled = keepLyricsOn;
      state.layers.lyrics.globalText = keepGlobalText;
      state.layers.tracklist.enabled = keepTlOn;
      state.layers.channelName.enabled = keepChOn;
      state.layers.channelName.text = keepChText;
      state.layers.logo.enabled = keepLogo.enabled;
      state.layers.logo.fileName = keepLogo.fileName;
      state.layers.logo.originalName = keepLogo.originalName;
      state.layers.logo.url = keepLogo.url;
      syncInspectorToSelected();
      updatePreviewAll();
      showToast('Đã đặt lại vị trí và cỡ chữ mặc định.');
    });

    // Draggable elements
    setupDraggable(dom.elTitle);
    setupDraggable(dom.elLyrics);
    setupDraggable(dom.elTracklist);
    setupDraggable(dom.elChannelName);
    setupDraggable(dom.elLogo);

    // Inspector Dock Controls
    dom.attrChannelText.addEventListener('input', (e) => {
      state.layers.channelName.text = e.target.value;
      updatePreviewContent();
    });

    dom.logoFileInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const fd = new FormData();
      fd.append('file', file);
      try {
        showToast(`Đang tải logo ${file.name}...`);
        const res = await fetch('/api/upload/logo', { method: 'POST', body: fd });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Tải logo thất bại.');
        state.layers.logo.fileName = data.fileName;
        state.layers.logo.originalName = data.originalName;
        state.layers.logo.url = data.url;
        state.layers.logo.enabled = true;
        syncInspectorToSelected();
        updatePreviewAll();
        showToast('Đã tải logo PNG.');
      } catch (err) {
        showToast(err.message, true);
      } finally {
        e.target.value = '';
      }
    });

    dom.attrRemoveLogoBtn.addEventListener('click', () => {
      state.layers.logo.fileName = null;
      state.layers.logo.originalName = null;
      state.layers.logo.url = null;
      state.layers.logo.enabled = false;
      syncInspectorToSelected();
      updatePreviewAll();
      showToast('Đã xóa logo.');
    });

    dom.attrLayerEnableBtn.addEventListener('click', () => {
      const key = state.selectedLayer;
      if (key !== 'channelName' && key !== 'logo') return;
      state.layers[key].enabled = !state.layers[key].enabled;
      syncInspectorToSelected();
      updatePreviewContent();
    });

    dom.attrFont.addEventListener('change', (e) => {
      if (state.selectedLayer === 'logo') return;
      state.layers[state.selectedLayer].font = e.target.value;
      updatePreviewTypography();
    });

    dom.attrSize.addEventListener('input', (e) => {
      const val = Number(e.target.value);
      if (state.selectedLayer === 'logo') {
        state.layers.logo.size = val;
      } else {
        state.layers[state.selectedLayer].fontSize = val;
      }
      dom.attrSizeVal.textContent = String(val);
      updatePreviewTypography();
    });

    dom.attrColor.addEventListener('input', (e) => {
      state.layers[state.selectedLayer].color = e.target.value;
      updatePreviewTypography();
    });

    $$('.swatch-dot').forEach((dot) => {
      dot.addEventListener('click', () => {
        const col = dot.dataset.color;
        state.layers[state.selectedLayer].color = col;
        dom.attrColor.value = col;
        updatePreviewTypography();
      });
    });

    dom.attrOpacity.addEventListener('input', (e) => {
      state.layers[state.selectedLayer].opacity = Number(e.target.value) / 100;
      updatePreviewTypography();
    });

    dom.attrShadowBtn.addEventListener('click', () => {
      const cfg = state.layers[state.selectedLayer];
      cfg.shadow = !cfg.shadow;
      dom.attrShadowBtn.classList.toggle('is-on', cfg.shadow);
      updatePreviewTypography();
    });

    dom.attrAlignBtn.addEventListener('click', () => {
      const cfg = state.layers.lyrics;
      const order = ['center', 'left', 'right'];
      cfg.align = order[(order.indexOf(cfg.align || 'center') + 1) % order.length];
      syncInspectorToSelected();
      updatePreviewTypography();
    });

    dom.attrHighlightBtn.addEventListener('click', () => {
      const cfg = state.layers.tracklist;
      cfg.highlightActive = !cfg.highlightActive;
      dom.attrHighlightBtn.classList.toggle('is-on', cfg.highlightActive);
      updatePreviewContent();
    });

    dom.attrCenterXBtn.addEventListener('click', () => {
      state.layers[state.selectedLayer].x = 0.5;
      updatePreviewPositions();
    });

    // Transport Demo Playback
    dom.playDemoBtn.addEventListener('click', () => {
      const active = getActiveTrack();
      if (!active || !active.url) {
        showToast('Bài đang chọn chưa có tệp nhạc để phát thử.', true);
        return;
      }
      if (!dom.demoAudio.src || !dom.demoAudio.src.endsWith(active.url)) {
        dom.demoAudio.src = active.url;
      }
      if (dom.demoAudio.paused) {
        dom.demoAudio.play().then(() => updatePlayIcon(true)).catch(() => {});
      } else {
        dom.demoAudio.pause();
        updatePlayIcon(false);
      }
    });

    dom.prevTrackBtn.addEventListener('click', () => {
      if (!state.tracks.length) return;
      state.activeTrackIndex = (state.activeTrackIndex - 1 + state.tracks.length) % state.tracks.length;
      renderTracksTable();
      syncLyricsTextarea();
      loadActiveTrackAudio(!dom.demoAudio.paused);
      updatePreviewContent();
    });

    dom.nextTrackBtn.addEventListener('click', () => {
      if (!state.tracks.length) return;
      state.activeTrackIndex = (state.activeTrackIndex + 1) % state.tracks.length;
      renderTracksTable();
      syncLyricsTextarea();
      loadActiveTrackAudio(!dom.demoAudio.paused);
      updatePreviewContent();
    });

    dom.demoAudio.addEventListener('timeupdate', () => {
      const dur = dom.demoAudio.duration || 0;
      const cur = dom.demoAudio.currentTime || 0;
      dom.demoCurrentTime.textContent = formatTime(cur);
      if (dur > 0) {
        dom.demoScrubber.value = String((cur / dur) * 100);
        dom.demoTotalTime.textContent = formatTime(dur);
      }
      if (state.layers.lyrics.enabled) {
        updatePreviewContent();
      }
    });

    dom.demoAudio.addEventListener('ended', () => {
      if (state.activeTrackIndex < state.tracks.length - 1) {
        state.activeTrackIndex++;
        renderTracksTable();
        syncLyricsTextarea();
        loadActiveTrackAudio(true);
        updatePreviewContent();
      } else {
        updatePlayIcon(false);
      }
    });

    dom.demoScrubber.addEventListener('input', (e) => {
      const dur = dom.demoAudio.duration || 0;
      if (dur > 0) {
        dom.demoAudio.currentTime = (Number(e.target.value) / 100) * dur;
      }
    });

    // Export & Modal Controls
    dom.exportBtn.addEventListener('click', startRenderJob);

    dom.cancelRenderBtn.addEventListener('click', async () => {
      if (!state.activeJobId) return;
      await fetch(`/api/render/${state.activeJobId}/cancel`, { method: 'POST' });
    });

    dom.closeModalBtn.addEventListener('click', () => {
      dom.renderModal.classList.add('hidden');
      dom.resultVideoPlayer.pause();
    });

    dom.copyTimestampsBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(dom.timestampsOutput.value);
        showToast('Đã sao chép danh sách Timestamps.');
      } catch (_) {
        dom.timestampsOutput.select();
        document.execCommand('copy');
        showToast('Đã sao chép Timestamps.');
      }
    });

    // YouTube Search & Import (yt-dlp)
    const appendImportedTracks = (incoming) => {
      if (!incoming.length) return;
      if (state.tracks.every((t) => t.isSample && !t.fileName)) {
        state.tracks = [];
        state.activeTrackIndex = 0;
      }
      for (const item of incoming) {
        state.tracks.push({
          id: cryptoId(),
          title: item.cleanTitle,
          fileName: item.fileName,
          originalName: item.originalName,
          url: item.url,
          duration: item.duration,
          lyrics: '',
          isSample: false,
        });
      }
      renderTracksTable();
      loadActiveTrackAudio(false);
      updatePreviewAll();
    };

    const downloadYouTubeUrl = async (url, btnEl = null) => {
      const targetUrl = (url || '').trim();
      if (!targetUrl) return;
      const oldLabel = btnEl ? btnEl.textContent : '';
      if (btnEl) {
        btnEl.disabled = true;
        btnEl.textContent = 'Đang tải...';
      }
      showToast('Đang tải nhạc từ YouTube bằng yt-dlp...');
      try {
        const res = await fetch('/api/upload/youtube', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: targetUrl }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Tải nhạc từ YouTube thất bại.');

        const incoming = data.tracks || [];
        appendImportedTracks(incoming);
        if (btnEl === dom.ytImportBtn) dom.ytUrlInput.value = '';
        else if (btnEl) btnEl.textContent = 'Đã thêm';
        showToast(`Đã tải xong ${incoming.length} bài từ YouTube!`);
      } catch (err) {
        showToast(err.message, true);
        if (btnEl) btnEl.textContent = oldLabel;
      } finally {
        if (btnEl) {
          btnEl.disabled = btnEl.textContent === 'Đã thêm';
          if (btnEl === dom.ytImportBtn) {
            btnEl.disabled = false;
            btnEl.textContent = oldLabel;
          }
        }
      }
    };

    const runYouTubeSearch = async () => {
      const query = (dom.ytUrlInput.value || '').trim();
      if (!query) {
        showToast('Hãy gõ tên bài hát cần tìm.', true);
        return;
      }
      dom.ytSearchBtn.disabled = true;
      dom.ytSearchPanel.classList.remove('hidden');
      dom.ytSearchStatus.textContent = `Đang tìm "${query}"...`;
      dom.ytSearchResults.innerHTML = '';

      try {
        const res = await fetch(`/api/youtube/search?q=${encodeURIComponent(query)}&limit=6`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Tìm kiếm YouTube thất bại.');

        const list = data.results || [];
        if (!list.length) {
          dom.ytSearchStatus.textContent = 'Không tìm thấy bài phù hợp.';
          return;
        }
        dom.ytSearchStatus.textContent = `${list.length} kết quả từ YouTube`;
        dom.ytSearchResults.innerHTML = list
          .map(
            (item) => `
          <div class="yt-result-row">
            <img class="yt-result-thumb" src="${escapeHtml(item.thumbnail)}" alt="" loading="lazy" />
            <div class="yt-result-meta">
              <div class="yt-result-title" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</div>
              <div class="yt-result-sub">${escapeHtml(item.channel || 'YouTube')}${item.duration ? ' · ' + formatTime(item.duration) : ''}</div>
            </div>
            <button type="button" class="btn-primary btn-sm yt-add-btn" data-yt-url="${escapeHtml(item.url)}">+ Thêm</button>
          </div>`
          )
          .join('');
      } catch (err) {
        dom.ytSearchStatus.textContent = err.message;
        showToast(err.message, true);
      } finally {
        dom.ytSearchBtn.disabled = false;
      }
    };

    const runYouTubeImport = () => {
      const val = (dom.ytUrlInput.value || '').trim();
      if (!val) {
        showToast('Hãy gõ tên bài hoặc dán link YouTube.', true);
        return;
      }
      if (/^https?:\/\//i.test(val)) {
        downloadYouTubeUrl(val, dom.ytImportBtn);
      } else {
        runYouTubeSearch();
      }
    };

    dom.ytSearchBtn.addEventListener('click', runYouTubeSearch);
    dom.ytImportBtn.addEventListener('click', runYouTubeImport);
    dom.ytCloseSearchBtn.addEventListener('click', () => {
      dom.ytSearchPanel.classList.add('hidden');
    });
    dom.ytSearchResults.addEventListener('click', (e) => {
      const btn = e.target.closest('.yt-add-btn');
      if (!btn || btn.disabled) return;
      downloadYouTubeUrl(btn.dataset.ytUrl, btn);
    });
    dom.ytUrlInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        runYouTubeImport();
      }
    });

    // MP3 Trimmer Modal Logic
    const trimState = {
      trackIndex: -1,
      duration: 0,
      start: 0,
      end: 0,
      previewing: false,
    };

    const fmtSecPrecise = (s) => {
      const val = Math.max(0, Number(s) || 0);
      const mins = Math.floor(val / 60);
      const secs = Math.floor(val % 60);
      const tenths = Math.floor((val - Math.floor(val)) * 10);
      return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
    };

    const updateTrimUI = () => {
      const dur = Math.max(0.5, trimState.duration || 0.5);
      trimState.start = Math.max(0, Math.min(trimState.start, dur - 0.5));
      trimState.end = Math.max(trimState.start + 0.5, Math.min(trimState.end, dur));

      dom.trimStartRange.value = String(trimState.start);
      dom.trimStartInput.value = trimState.start.toFixed(1);
      dom.trimStartFmt.textContent = fmtSecPrecise(trimState.start);

      dom.trimEndRange.value = String(trimState.end);
      dom.trimEndInput.value = trimState.end.toFixed(1);
      dom.trimEndFmt.textContent = fmtSecPrecise(trimState.end);

      const leftPct = (trimState.start / dur) * 100;
      const widthPct = Math.max(1, ((trimState.end - trimState.start) / dur) * 100);
      dom.trimRangeHighlight.style.left = `${leftPct}%`;
      dom.trimRangeHighlight.style.width = `${widthPct}%`;

      const segLen = Math.max(0, trimState.end - trimState.start);
      dom.trimSelectedSummary.textContent = `${formatTime(trimState.start)} → ${formatTime(trimState.end)} (${segLen.toFixed(1)}s)`;
    };

    window.openTrimModal = (idx) => {
      const t = state.tracks[idx];
      if (!t || !t.fileName || !t.url) {
        showToast('Bài này chưa có file âm thanh để cắt.', true);
        return;
      }
      trimState.trackIndex = idx;
      trimState.duration = Number(t.duration) || 1;
      trimState.start = 0;
      trimState.end = trimState.duration;
      trimState.previewing = false;

      dom.trimTrackName.textContent = t.title || t.originalName;
      dom.trimStartRange.max = String(trimState.duration);
      dom.trimEndRange.max = String(trimState.duration);
      dom.trimStartInput.max = String(trimState.duration);
      dom.trimEndInput.max = String(trimState.duration);
      dom.trimAudio.src = t.url;
      dom.trimPlayhead.style.left = '0%';
      updateTrimUI();
      dom.trimModal.classList.remove('hidden');
    };

    const closeTrimModal = () => {
      trimState.previewing = false;
      dom.trimAudio.pause();
      dom.trimModal.classList.add('hidden');
    };

    dom.closeTrimModalBtn.addEventListener('click', closeTrimModal);
    dom.trimCancelBtn.addEventListener('click', closeTrimModal);

    dom.trimAudio.addEventListener('timeupdate', () => {
      const dur = trimState.duration || dom.trimAudio.duration || 1;
      const cur = dom.trimAudio.currentTime || 0;
      dom.trimPlayhead.style.left = `${Math.max(0, Math.min(100, (cur / dur) * 100))}%`;
      if (trimState.previewing && cur >= trimState.end) {
        dom.trimAudio.pause();
        trimState.previewing = false;
      }
    });

    dom.trimStartRange.addEventListener('input', (e) => {
      trimState.start = Number(e.target.value);
      updateTrimUI();
    });
    dom.trimStartInput.addEventListener('change', (e) => {
      trimState.start = Number(e.target.value) || 0;
      updateTrimUI();
    });
    dom.trimEndRange.addEventListener('input', (e) => {
      trimState.end = Number(e.target.value);
      updateTrimUI();
    });
    dom.trimEndInput.addEventListener('change', (e) => {
      trimState.end = Number(e.target.value) || trimState.duration;
      updateTrimUI();
    });

    dom.trimSetStartNowBtn.addEventListener('click', () => {
      trimState.start = Number(dom.trimAudio.currentTime || 0);
      updateTrimUI();
    });
    dom.trimSetEndNowBtn.addEventListener('click', () => {
      trimState.end = Number(dom.trimAudio.currentTime || trimState.duration);
      updateTrimUI();
    });

    dom.trimPreviewBtn.addEventListener('click', () => {
      trimState.previewing = true;
      dom.trimAudio.currentTime = trimState.start;
      dom.trimAudio.play().catch(() => {});
    });

    dom.trimApplyBtn.addEventListener('click', async () => {
      const idx = trimState.trackIndex;
      const t = state.tracks[idx];
      if (!t || !t.fileName) return;

      dom.trimApplyBtn.disabled = true;
      const oldText = dom.trimApplyBtn.textContent;
      dom.trimApplyBtn.textContent = 'Đang cắt...';
      try {
        const res = await fetch('/api/audio/trim', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileName: t.fileName,
            startSec: Number(trimState.start.toFixed(3)),
            endSec: Number(trimState.end.toFixed(3)),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Lỗi cắt MP3.');

        t.fileName = data.fileName;
        t.url = data.url;
        t.duration = data.duration;
        if (state.activeTrackIndex === idx) {
          loadActiveTrackAudio(false);
        }
        renderTracksTable();
        closeTrimModal();
        showToast(`Đã cắt "${t.title}" còn ${formatTime(data.duration)}.`);
      } catch (err) {
        showToast(err.message, true);
      } finally {
        dom.trimApplyBtn.disabled = false;
        dom.trimApplyBtn.textContent = oldText;
      }
    });

    // =========================================================================
    // TikTok Developer & Inbox Upload Modal Events
    // =========================================================================
    if (dom.tiktokModalBtn) {
      dom.tiktokModalBtn.addEventListener('click', () => openTikTokModal());
    }
    if (dom.sendToTiktokBtn) {
      dom.sendToTiktokBtn.addEventListener('click', async () => {
        dom.renderModal.classList.add('hidden');
        await openTikTokModal(state.lastOutputFileName);
        if (state.tiktokConnected && state.lastOutputFileName) {
          startTikTokInboxUpload();
        }
      });
    }
    if (dom.closeTiktokModalBtn) {
      dom.closeTiktokModalBtn.addEventListener('click', () => {
        dom.tiktokModal.classList.add('hidden');
      });
    }
    if (dom.tiktokModal) {
      dom.tiktokModal.addEventListener('click', (e) => {
        if (e.target === dom.tiktokModal) dom.tiktokModal.classList.add('hidden');
      });
    }
    if (dom.copyTiktokRedirectBtn) {
      dom.copyTiktokRedirectBtn.addEventListener('click', async () => {
        const val = dom.tiktokRedirectUri.value.trim();
        if (!val) return;
        try {
          await navigator.clipboard.writeText(val);
          showToast('Đã sao chép Redirect URI.');
        } catch {
          showToast('Không thể sao chép tự động.', true);
        }
      });
    }
    if (dom.tiktokSaveConfigBtn) {
      dom.tiktokSaveConfigBtn.addEventListener('click', async () => {
        await saveTikTokConfig(true);
      });
    }
    if (dom.tiktokConnectBtn) {
      dom.tiktokConnectBtn.addEventListener('click', async () => {
        const ok = await saveTikTokConfig(false);
        if (!ok) return;
        try {
          const res = await fetch('/api/tiktok/auth-url', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ redirectUri: dom.tiktokRedirectUri.value.trim() }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.detail || 'Không tạo được link đăng nhập TikTok.');
          window.open(data.authUrl, 'tiktok_oauth_popup', 'width=560,height=720');
          showToast('Đã mở cửa sổ đăng nhập TikTok. Hãy xác nhận quyền video.upload.');
        } catch (err) {
          showToast(err.message, true);
        }
      });
    }
    if (dom.tiktokExchangeCodeBtn) {
      dom.tiktokExchangeCodeBtn.addEventListener('click', async () => {
        const codeOrUrl = dom.tiktokManualCode.value.trim();
        if (!codeOrUrl) {
          showToast('Hãy dán link callback hoặc mã code.', true);
          return;
        }
        try {
          const res = await fetch('/api/tiktok/exchange', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ codeOrUrl }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.detail || 'Đổi token thất bại.');
          dom.tiktokManualCode.value = '';
          applyTikTokStatusUI(data);
          showToast('Đã kết nối tài khoản TikTok thành công!');
        } catch (err) {
          showToast(err.message, true);
        }
      });
    }
    if (dom.tiktokDisconnectBtn) {
      dom.tiktokDisconnectBtn.addEventListener('click', async () => {
        try {
          const res = await fetch('/api/tiktok/disconnect', { method: 'POST' });
          const data = await res.json();
          applyTikTokStatusUI(data);
          showToast('Đã ngắt kết nối tài khoản TikTok.');
        } catch (err) {
          showToast(err.message, true);
        }
      });
    }
    if (dom.tiktokRefreshVideosBtn) {
      dom.tiktokRefreshVideosBtn.addEventListener('click', () => loadTikTokStatus());
    }
    if (dom.tiktokStartUploadBtn) {
      dom.tiktokStartUploadBtn.addEventListener('click', startTikTokInboxUpload);
    }

    // TikTok Hashtag & Caption Generator Events
    if (dom.hashtagMoodSelect) {
      dom.hashtagMoodSelect.addEventListener('change', (e) => {
        state.hashtagMood = e.target.value;
        generateTikTokHashtags(false);
        scheduleSaveSession();
      });
    }
    if (dom.hashtagDensitySelect) {
      dom.hashtagDensitySelect.addEventListener('change', (e) => {
        state.hashtagDensity = e.target.value;
        generateTikTokHashtags(false);
        scheduleSaveSession();
      });
    }
    if (dom.hashtagContextInput) {
      dom.hashtagContextInput.addEventListener('input', (e) => {
        state.hashtagContext = e.target.value;
        generateTikTokHashtags(false);
        scheduleSaveSession();
      });
    }
    if (dom.shuffleHashtagBtn) {
      dom.shuffleHashtagBtn.addEventListener('click', () => {
        generateTikTokHashtags(true);
      });
    }
    if (dom.hashtagChips) {
      dom.hashtagChips.addEventListener('click', (e) => {
        const chip = e.target.closest('[data-tag-idx]');
        if (!chip) return;
        const idx = Number(chip.dataset.tagIdx);
        if (generatedHashtags[idx]) {
          generatedHashtags[idx].active = !generatedHashtags[idx].active;
          renderHashtagChips();
        }
      });
    }
    if (dom.copyHashtagsOnlyBtn) {
      dom.copyHashtagsOnlyBtn.addEventListener('click', async () => {
        const txt = dom.hashtagRawOut ? dom.hashtagRawOut.value.trim() : '';
        if (!txt) return;
        try {
          await navigator.clipboard.writeText(txt);
          showToast('Đã sao chép bộ Hashtag TikTok!');
        } catch {
          showToast('Không sao chép tự động được.', true);
        }
      });
    }
    if (dom.copyCaptionHashtagBtn) {
      dom.copyCaptionHashtagBtn.addEventListener('click', async () => {
        const cap = dom.hashtagCaptionOut ? dom.hashtagCaptionOut.value.trim() : '';
        const tags = dom.hashtagRawOut ? dom.hashtagRawOut.value.trim() : '';
        const combined = [cap, tags].filter(Boolean).join('\n\n');
        if (!combined) return;
        try {
          await navigator.clipboard.writeText(combined);
          showToast('Đã sao chép Caption + Hashtag TikTok!');
        } catch {
          showToast('Không sao chép tự động được.', true);
        }
      });
    }

    // Lyrics Alignment, Backdrop & 1-Click Dark Mood Quote Preset
    $$('[data-lyrics-align]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.layers.lyrics.align = btn.dataset.lyricsAlign || 'center';
        $$('[data-lyrics-align]').forEach((b) => b.classList.toggle('is-active', b === btn));
        updatePreviewTypography();
        scheduleSaveSession();
      });
    });

    if (dom.lyricsBgSlider) {
      dom.lyricsBgSlider.addEventListener('input', (e) => {
        const v = Number(e.target.value);
        state.layers.lyrics.bgOpacity = v / 100;
        if (dom.lyricsBgVal) dom.lyricsBgVal.textContent = `${v}%`;
        updatePreviewTypography();
        scheduleSaveSession();
      });
    }

    if (dom.lyricsBgStyleSelect) {
      dom.lyricsBgStyleSelect.addEventListener('change', (e) => {
        state.layers.lyrics.bgStyle = e.target.value;
        updatePreviewTypography();
        scheduleSaveSession();
      });
    }

    if (dom.applyDarkMoodLyricsBtn) {
      dom.applyDarkMoodLyricsBtn.addEventListener('click', () => {
        state.effect = 'dark_mood_quote';
        state.effectIntensity = 0.7;
        state.backgroundBlur = 2.0;
        state.backgroundDim = 0.45;
        state.layers.lyrics.enabled = true;
        state.layers.lyrics.font = 'typewriter_mono';
        state.layers.lyrics.fontSize = 26;
        state.layers.lyrics.color = '#F5F5F5';
        state.layers.lyrics.align = 'left';
        state.layers.lyrics.bgOpacity = 0.35;
        state.layers.lyrics.bgStyle = 'soft';

        dom.effectIntensity.value = '70';
        dom.effectIntensityVal.textContent = '70%';
        dom.bgBlurSlider.value = '2';
        dom.bgBlurVal.textContent = '2';
        dom.bgDimSlider.value = '45';
        dom.bgDimVal.textContent = '45%';
        dom.lyricsToggle.checked = true;
        if (dom.lyricsBgSlider) dom.lyricsBgSlider.value = '35';
        if (dom.lyricsBgVal) dom.lyricsBgVal.textContent = '35%';
        if (dom.lyricsBgStyleSelect) dom.lyricsBgStyleSelect.value = 'soft';
        $$('[data-lyrics-align]').forEach((b) => b.classList.toggle('is-active', b.dataset.lyricsAlign === 'left'));

        renderEffectGrid();
        selectLayer('lyrics');
        updatePreviewAll();
        showToast('Đã áp dụng Mood Tối + Chữ Typewriter giống ảnh mẫu!');
      });
    }

    // Custom Effect Creator Modal
    let customFxKind = 'color';
    const setCustomFxKind = (kind) => {
      customFxKind = kind;
      $$('[data-customfx-kind]').forEach((b) => b.classList.toggle('is-active', b.dataset.customfxKind === kind));
      if (dom.customFxColorPane) dom.customFxColorPane.classList.toggle('hidden', kind !== 'color');
      if (dom.customFxMotionPane) dom.customFxMotionPane.classList.toggle('hidden', kind !== 'motion');
    };
    const openCustomFxModal = (kind) => {
      setCustomFxKind(kind);
      if (dom.customFxName) dom.customFxName.value = '';
      if (dom.customFxDesc) dom.customFxDesc.value = '';
      if (dom.customEffectModal) dom.customEffectModal.classList.remove('hidden');
      if (dom.customFxName) dom.customFxName.focus();
    };
    const closeCustomFxModal = () => {
      if (dom.customEffectModal) dom.customEffectModal.classList.add('hidden');
    };

    if (dom.openCreateColorFxBtn) dom.openCreateColorFxBtn.addEventListener('click', () => openCustomFxModal('color'));
    if (dom.openCreateMotionFxBtn) dom.openCreateMotionFxBtn.addEventListener('click', () => openCustomFxModal('motion'));
    if (dom.closeCustomFxModalBtn) dom.closeCustomFxModalBtn.addEventListener('click', closeCustomFxModal);
    if (dom.cancelCustomFxBtn) dom.cancelCustomFxBtn.addEventListener('click', closeCustomFxModal);
    if (dom.customEffectModal) {
      dom.customEffectModal.addEventListener('click', (e) => {
        if (e.target === dom.customEffectModal) closeCustomFxModal();
      });
    }
    $$('[data-customfx-kind]').forEach((b) => {
      b.addEventListener('click', () => setCustomFxKind(b.dataset.customfxKind));
    });

    const bindReadout = (input, out, fmt) => {
      if (!input || !out) return;
      input.addEventListener('input', () => {
        out.textContent = fmt(input.value);
      });
    };
    bindReadout(dom.cfxDim, dom.cfxDimVal, (v) => `${v}%`);
    bindReadout(dom.cfxBrightness, dom.cfxBrightnessVal, (v) => (Number(v) > 0 ? `+${v}` : String(v)));
    bindReadout(dom.cfxContrast, dom.cfxContrastVal, (v) => (Number(v) / 100).toFixed(2));
    bindReadout(dom.cfxSaturation, dom.cfxSaturationVal, (v) => (Number(v) / 100).toFixed(2));
    bindReadout(dom.cfxWarmth, dom.cfxWarmthVal, (v) => (Number(v) > 0 ? `+${v}` : String(v)));
    bindReadout(dom.cfxVignette, dom.cfxVignetteVal, (v) => `${v}%`);
    bindReadout(dom.cfxBlur, dom.cfxBlurVal, (v) => String(v));
    bindReadout(dom.cfxGrain, dom.cfxGrainVal, (v) => String(v));
    bindReadout(dom.cfxColor, dom.cfxColorVal, (v) => String(v).toUpperCase());
    bindReadout(dom.cfxSpeed, dom.cfxSpeedVal, (v) => `${(Number(v) / 100).toFixed(1)}x`);
    bindReadout(dom.cfxSize, dom.cfxSizeVal, (v) => `${(Number(v) / 100).toFixed(1)}x`);
    bindReadout(dom.cfxWind, dom.cfxWindVal, (v) => {
      const n = Number(v) / 100;
      return n > 0 ? `+${n.toFixed(1)}` : n.toFixed(1);
    });
    bindReadout(dom.cfxOpacity, dom.cfxOpacityVal, (v) => `${v}%`);

    if (dom.saveCustomFxBtn) {
      dom.saveCustomFxBtn.addEventListener('click', async () => {
        const label = dom.customFxName ? dom.customFxName.value.trim() : '';
        const description = dom.customFxDesc ? dom.customFxDesc.value.trim() : '';
        if (!label) {
          showToast('Hãy nhập tên hiệu ứng mới.', true);
          return;
        }
        const params =
          customFxKind === 'color'
            ? {
                dim: Number(dom.cfxDim.value) / 100,
                brightness: Number(dom.cfxBrightness.value) / 100,
                contrast: Number(dom.cfxContrast.value) / 100,
                saturation: Number(dom.cfxSaturation.value) / 100,
                warmth: Number(dom.cfxWarmth.value) / 100,
                vignette: Number(dom.cfxVignette.value) / 100,
                blur: Number(dom.cfxBlur.value),
                grain: Number(dom.cfxGrain.value),
              }
            : {
                shape: dom.cfxShape.value,
                direction: dom.cfxDirection.value,
                color: dom.cfxColor.value,
                speed: Number(dom.cfxSpeed.value) / 100,
                size: Number(dom.cfxSize.value) / 100,
                wind: Number(dom.cfxWind.value) / 100,
                opacity: Number(dom.cfxOpacity.value) / 100,
              };

        try {
          const res = await fetch('/api/custom-effects', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ kind: customFxKind, label, description, params }),
          });
          const item = await res.json();
          if (!res.ok) throw new Error(item.detail || 'Không lưu được hiệu ứng mới.');

          if (customFxKind === 'color') {
            state.effects.push(item);
            state.effect = item.id;
            renderEffectGrid();
            updatePreviewEffect();
          } else {
            state.motionEffects.push(item);
            state.motionEffect = item.id;
            renderMotionEffectGrid();
            rebuildMotionParticles();
          }
          scheduleSaveSession();
          closeCustomFxModal();
          showToast(`Đã tạo hiệu ứng "${item.label}"!`);
        } catch (err) {
          showToast(err.message, true);
        }
      });
    }

    // Rendered Song History Events
    if (dom.historySearchInput) {
      dom.historySearchInput.addEventListener('input', renderSongHistoryList);
    }
    if (dom.historyRefreshBtn) {
      dom.historyRefreshBtn.addEventListener('click', () => loadSongHistory(true));
    }
    if (dom.historyClearBtn) {
      dom.historyClearBtn.addEventListener('click', async () => {
        if (!window.confirm('Xóa toàn bộ lịch sử bài hát đã làm?')) return;
        try {
          await fetch('/api/history', { method: 'DELETE' });
          state.songHistory = [];
          renderSongHistoryList();
          renderTracksTable();
          showToast('Đã xóa lịch sử bài hát.');
        } catch {
          showToast('Không xóa được lịch sử.', true);
        }
      });
    }
    if (dom.historyList) {
      dom.historyList.addEventListener('click', async (e) => {
        const delBtn = e.target.closest('[data-del-history]');
        if (!delBtn) return;
        const id = delBtn.dataset.delHistory;
        try {
          const res = await fetch(`/api/history/${encodeURIComponent(id)}`, { method: 'DELETE' });
          if (res.ok) {
            state.songHistory = state.songHistory.filter((it) => it.id !== id);
            renderSongHistoryList();
            renderTracksTable();
          }
        } catch {
          // ignore
        }
      });
    }

    window.addEventListener('message', (ev) => {
      const msg = ev.data;
      if (!msg || msg.type !== 'tiktok_auth_done') return;
      if (msg.ok) {
        if (msg.status) applyTikTokStatusUI(msg.status);
        else loadTikTokStatus();
        showToast('Đã kết nối tài khoản TikTok thành công!');
      } else {
        showToast(msg.error || 'Kết nối TikTok thất bại.', true);
      }
    });
  }

  let tiktokUploadPollTimer = null;

  function applyTikTokStatusUI(data, preselectFileName = null) {
    if (!data) return;
    const connected = Boolean(data.connected);
    state.tiktokConnected = connected;
    if (dom.tiktokStatusDot) dom.tiktokStatusDot.classList.toggle('is-connected', connected);
    if (dom.tiktokConnBadge) {
      dom.tiktokConnBadge.classList.toggle('is-connected', connected);
      const label = connected
        ? data.displayName
          ? `Đã kết nối · ${data.displayName}`
          : 'Đã kết nối TikTok'
        : 'Chưa kết nối';
      dom.tiktokConnBadge.textContent = label;
    }
    if (dom.tiktokDisconnectBtn) {
      dom.tiktokDisconnectBtn.classList.toggle('hidden', !connected);
    }
    if (dom.tiktokClientKey && data.clientKey && !dom.tiktokClientKey.value) {
      dom.tiktokClientKey.value = data.clientKey;
    }
    if (dom.tiktokClientSecret) {
      dom.tiktokClientSecret.placeholder = data.hasSecret
        ? 'Đã lưu Client Secret (để trống nếu không đổi)'
        : 'Nhập Client Secret từ TikTok Dev Portal';
    }
    if (dom.tiktokRedirectUri) {
      if (data.redirectUri) {
        dom.tiktokRedirectUri.value = data.redirectUri;
      } else if (!dom.tiktokRedirectUri.value) {
        dom.tiktokRedirectUri.value = `${window.location.origin}/api/tiktok/callback`;
      }
    }
    if (dom.tiktokVideoSelect && Array.isArray(data.outputs)) {
      const prev = preselectFileName || dom.tiktokVideoSelect.value;
      if (!data.outputs.length) {
        dom.tiktokVideoSelect.innerHTML = '<option value="">-- Chưa có video MP4 nào trong outputs --</option>';
      } else {
        dom.tiktokVideoSelect.innerHTML = data.outputs
          .map((item) => `<option value="${escapeHtml(item.fileName)}">${escapeHtml(item.fileName)} (${item.sizeMB} MB)</option>`)
          .join('');
        if (prev && data.outputs.some((o) => o.fileName === prev)) {
          dom.tiktokVideoSelect.value = prev;
        }
      }
    }
  }

  async function loadTikTokStatus(preselectFileName = null) {
    try {
      const res = await fetch('/api/tiktok/status');
      if (!res.ok) return;
      const data = await res.json();
      applyTikTokStatusUI(data, preselectFileName);
    } catch {
      // ignore
    }
  }

  async function openTikTokModal(preselectFileName = null) {
    if (!dom.tiktokModal) return;
    dom.tiktokUploadError.classList.add('hidden');
    dom.tiktokUploadSuccess.classList.add('hidden');
    dom.tiktokModal.classList.remove('hidden');
    await loadTikTokStatus(preselectFileName);
  }

  async function saveTikTokConfig(showNotify = true) {
    const clientKey = dom.tiktokClientKey.value.trim();
    const clientSecret = dom.tiktokClientSecret.value.trim();
    const redirectUri = dom.tiktokRedirectUri.value.trim();
    if (!clientKey) {
      showToast('Hãy nhập Client Key trước.', true);
      return false;
    }
    try {
      const res = await fetch('/api/tiktok/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientKey, clientSecret, redirectUri }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Lưu cấu hình thất bại.');
      dom.tiktokClientSecret.value = '';
      applyTikTokStatusUI(data);
      if (showNotify) showToast('Đã lưu cấu hình TikTok Developer.');
      return true;
    } catch (err) {
      showToast(err.message, true);
      return false;
    }
  }

  async function startTikTokInboxUpload() {
    const fileName = dom.tiktokVideoSelect ? dom.tiktokVideoSelect.value : '';
    if (!fileName) {
      showToast('Hãy chọn 1 video MP4 đã xuất trước khi gửi.', true);
      return;
    }
    dom.tiktokUploadError.classList.add('hidden');
    dom.tiktokUploadSuccess.classList.add('hidden');
    dom.tiktokUploadProgressWrap.classList.remove('hidden');
    dom.tiktokProgressFill.style.width = '5%';
    dom.tiktokUploadPercent.textContent = '5%';
    dom.tiktokUploadStatusMsg.textContent = 'Đang khởi tạo gửi lên TikTok Inbox...';
    dom.tiktokStartUploadBtn.disabled = true;

    try {
      const res = await fetch('/api/tiktok/upload-inbox', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Không khởi tạo được tiến trình gửi TikTok.');

      const uploadId = data.uploadId;
      clearInterval(tiktokUploadPollTimer);
      tiktokUploadPollTimer = setInterval(async () => {
        try {
          const stRes = await fetch(`/api/tiktok/upload/${uploadId}`);
          const st = await stRes.json();
          if (!stRes.ok) throw new Error(st.detail || 'Lỗi kiểm tra tiến trình.');

          dom.tiktokProgressFill.style.width = `${st.percent || 0}%`;
          dom.tiktokUploadPercent.textContent = `${Math.round(st.percent || 0)}%`;
          dom.tiktokUploadStatusMsg.textContent = st.message || '';

          if (st.status === 'completed') {
            clearInterval(tiktokUploadPollTimer);
            dom.tiktokStartUploadBtn.disabled = false;
            dom.tiktokUploadSuccess.textContent = st.message;
            dom.tiktokUploadSuccess.classList.remove('hidden');
            loadSongHistory();
            showToast('Đã gửi video vào Hộp thư đến TikTok!');
          } else if (st.status === 'failed') {
            clearInterval(tiktokUploadPollTimer);
            dom.tiktokStartUploadBtn.disabled = false;
            dom.tiktokUploadError.textContent = st.error || st.message || 'Gửi thất bại.';
            dom.tiktokUploadError.classList.remove('hidden');
          }
        } catch (pollErr) {
          clearInterval(tiktokUploadPollTimer);
          dom.tiktokStartUploadBtn.disabled = false;
          dom.tiktokUploadError.textContent = pollErr.message;
          dom.tiktokUploadError.classList.remove('hidden');
        }
      }, 900);
    } catch (err) {
      dom.tiktokStartUploadBtn.disabled = false;
      dom.tiktokUploadError.textContent = err.message;
      dom.tiktokUploadError.classList.remove('hidden');
    }
  }

  // =========================================================================
  // TikTok Viral Hashtag & Caption Generator
  // =========================================================================
  const HASHTAG_BANK = {
    buon_suy: {
      tags: ['#nhacbuon', '#tamtrang', '#suy', '#nhacthattinh', '#buon', '#nhacbuondemkhuya', '#chualanh', '#nhacchillbuon'],
      captions: [
        'Có những đêm chỉ muốn đeo tai nghe, nghe "{song}" rồi im lặng một mình...',
        'Người không còn ở lại, nhưng giai điệu "{song}" vẫn vang mãi trong lòng.',
        'Dành cho những trái tim đang suy lúc nửa đêm. Nghe hết bài này rồi đi ngủ nhé.',
        'Không khóc nữa, chỉ bật "{song}" lên và để cảm xúc trôi qua nhẹ nhàng.',
      ],
    },
    dem_khuya: {
      tags: ['#nhacdemkhuya', '#chilldemkhuya', '#2hsang', '#matngu', '#nhacchill', '#nhacngungon', '#demkhuya', '#lofi'],
      captions: [
        'Ai còn thức giờ này? Đeo tai nghe lên và chill cùng "{song}" nhé.',
        'Đêm khuya yên tĩnh nhất là lúc nghe "{song}" một mình.',
        'Gửi bạn một chút dịu dàng lúc nửa đêm với "{song}". Chúc ngủ ngon.',
        'Tắt đèn, bật "{song}" và thả lỏng mọi suy nghĩ sau một ngày dài.',
      ],
    },
    mua_lanh: {
      tags: ['#nhactroimua', '#muadem', '#chillngaymua', '#nhacmua', '#codon', '#nhacchill', '#tamtrang', '#muaroi'],
      captions: [
        'Ngoài trời đang mưa, trong tai nghe là "{song}" — vừa đủ buồn, vừa đủ chill.',
        'Trời mưa nghe "{song}" sao mà thấm đến thế...',
        'Mưa rơi tí tách bên cửa sổ, pha một tách trà ấm và nghe hết bản nhạc này nhé.',
        'Những ngày mưa lạnh luôn cần một giai điệu thật dịu như "{song}".',
      ],
    },
    yeu_thuong: {
      tags: ['#nhactinhyeu', '#nhacngotngao', '#tinhyeu', '#crush', '#nhaclangman', '#yeudoi', '#nhacchill', '#couple'],
      captions: [
        'Gửi "{song}" đến người khiến tim bạn rung động mỗi ngày.',
        'Nghe "{song}" là tự nhiên nhớ đến một người...',
        'Nếu có ai đó gửi bạn bản nhạc này, nghĩa là họ đang rất nhớ bạn đó.',
        'Một chút ngọt ngào cho ngày hôm nay cùng giai điệu "{song}".',
      ],
    },
    chua_lanh: {
      tags: ['#chualanh', '#binhyen', '#nhacthugian', '#healing', '#songcham', '#nhacchill', '#thugian', '#anNhien'],
      captions: [
        'Hôm nay bạn đã vất vả rồi. Ngồi xuống, hít thở sâu và nghe "{song}" nhé.',
        'Bình yên đôi khi chỉ là một góc nhỏ yên tĩnh và giai điệu "{song}".',
        'Để mọi áp lực ngoài cửa, dành vài phút chữa lành cùng bản nhạc này.',
        'Mọi chuyện rồi sẽ ổn thôi — hãy dịu dàng với chính mình hơn một chút nhé.',
      ],
    },
    hoai_niem: {
      tags: ['#hoainiem', '#thanhxuan', '#nhacxua', '#kyuc', '#nhactre8x9x', '#retro', '#nhacchill', '#tuoitho'],
      captions: [
        'Nghe lại "{song}" mà bao nhiêu ký ức thanh xuân ùa về...',
        'Có những giai điệu chỉ cần vang lên 3 giây là nhớ cả một bầu trời kỷ niệm.',
        'Tuổi trẻ năm ấy chúng ta từng nghe nhạc này cùng ai?',
        'Một chút hoài niệm cũ kỹ dành cho những người thích sống chậm.',
      ],
    },
    hoc_tap_lam_viec: {
      tags: ['#nhachocbai', '#lofichill', '#studywithme', '#nhaclamviec', '#focus', '#nhacchill', '#lofihiphop', '#chillbeats'],
      captions: [
        'Bật "{song}" lên, tắt thông báo và tập trung làm việc hết năng suất nào!',
        'Playlist chill nhẹ giúp tập trung học bài và chạy deadline không bị mệt.',
        'Một góc bàn gọn gàng + "{song}" = combo học bài siêu vào đầu.',
        'Lưu lại bản nhạc này để bật mỗi khi cần tập trung làm việc nhé!',
      ],
    },
    lai_xe_du_lich: {
      tags: ['#nhaclaixe', '#nhacchayxe', '#roadtrip', '#chillcungxe', '#dulich', '#nhacchill', '#laixedem', '#phuot'],
      captions: [
        'Lên xe, hạ kính xuống và bật "{song}" chạy dọc phố đêm — hết nước chấm!',
        'Những cung đường đẹp nhất luôn đi kèm một bản nhạc chill thật hợp vibe.',
        'Lưu ngay "{song}" vào playlist đi đường dài cuối tuần này nhé!',
        'Cảm giác chạy xe đêm nghe giai điệu này thật sự rất tự do.',
      ],
    },
    acoustic_ballad: {
      tags: ['#acoustic', '#nhacballad', '#guitarcover', '#nhacviet', '#balladbuon', '#nhacchill', '#nhachay', '#vocal'],
      captions: [
        'Tiếng guitar mộc mạc cùng giai điệu "{song}" — nghe một lần là dính.',
        'Chỉ cần một cây đàn và giọng hát nhẹ nhàng thế này là đủ chill cả tối.',
        'Ai mê dòng nhạc Acoustic / Ballad nhẹ nhàng thì lưu ngay bản này nhé!',
        'Giai điệu mộc mạc chạm thẳng vào cảm xúc — "{song}".',
      ],
    },
    remix_vinahouse: {
      tags: ['#nhacremix', '#nhactiktok', '#basscang', '#nhacsoidong', '#nhacchillremix', '#remix', '#nhachaymoingay', '#xuhuong'],
      captions: [
        'Lên nhạc căng đét với "{song}" — bật loa hết cỡ luôn anh em ơi!',
        'Đoạn drop của "{song}" nghe cuốn không dứt ra được!',
        'Ai đang tìm bản remix cực cuốn để nghe lúc lái xe / tập gym thì lưu ngay!',
        'Nhịp bass này mà nghe buổi tối thì chỉ có mê chữ ê kéo dài!',
      ],
    },
  };

  const BROAD_VIRAL_TAGS = ['#xuhuong', '#fyp', '#nhachaymoingay', '#nhacchill', '#tiktokmusic'];
  const MOTION_TAG_MAP = {
    snow_fall: '#tuyetroi',
    rain_fall: '#muaroi',
    sakura_petals: '#hoaanhdao',
    fireflies: '#domdom',
    autumn_leaves: '#lathuroi',
    bokeh_lights: '#bokeh',
    starlight_twinkle: '#saodem',
    floating_dust: '#lofi',
    warm_embers: '#chilldem',
    rose_petals: '#hoahong',
    heart_bokeh: '#tinhyeu',
  };
  const AUDIO_TAG_MAP = {
    lofi_muffled: '#lofichill',
    chill_reverb: '#reverb',
    slowed_chill: '#slowedandreverb',
  };

  let generatedHashtags = []; // [{ tag: '#...', active: true }]
  let captionShuffleIdx = 0;

  function toSlugTag(raw) {
    if (!raw) return '';
    const cleaned = String(raw)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
      .trim();
    if (cleaned.length < 2 || cleaned.length > 28) return '';
    return `#${cleaned}`;
  }

  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function generateTikTokHashtags(shouldShuffle = false) {
    if (!dom.hashtagChips) return;
    const moodKey = state.hashtagMood || 'dem_khuya';
    const density = state.hashtagDensity || 'optimal';
    const bank = HASHTAG_BANK[moodKey] || HASHTAG_BANK.dem_khuya;
    const activeTrack = getActiveTrack();
    const songTitle = (activeTrack && activeTrack.title ? activeTrack.title.trim() : '') || 'bản nhạc này';

    // 1. Caption suggestion
    if (shouldShuffle) captionShuffleIdx = (captionShuffleIdx + 1) % bank.captions.length;
    else captionShuffleIdx = captionShuffleIdx % bank.captions.length;
    const captionTemplate = bank.captions[captionShuffleIdx] || bank.captions[0];
    if (dom.hashtagCaptionOut) {
      dom.hashtagCaptionOut.value = captionTemplate.replace(/\{song\}/g, songTitle);
    }

    // 2. Build balanced multi-tier hashtag list
    const targetCount = density === 'minimal' ? 5 : density === 'full' ? 11 : 7;
    const picked = [];
    const seen = new Set();
    const addTag = (t) => {
      if (!t) return;
      const norm = t.startsWith('#') ? t.toLowerCase() : `#${t.toLowerCase()}`;
      if (norm.length < 3 || seen.has(norm)) return;
      seen.add(norm);
      picked.push(norm);
    };

    // Tier A: Channel brand tag (always first/kept)
    const chTag = toSlugTag((state.layers.channelName && state.layers.channelName.text) || 'chill1truc');
    addTag(chTag || '#chill1truc');

    // Tier B: User's custom context keywords (comma/semicolon separated)
    const ctxRaw = (state.hashtagContext || '').trim();
    if (ctxRaw) {
      ctxRaw
        .split(/[,;\n|]+/)
        .map((s) => toSlugTag(s.trim()))
        .filter(Boolean)
        .slice(0, 3)
        .forEach(addTag);
    }

    // Tier C: Active song title + motion/audio effect tags
    if (activeTrack && activeTrack.title && !activeTrack.isSample) {
      addTag(toSlugTag(activeTrack.title));
    }
    if (state.motionEffect && MOTION_TAG_MAP[state.motionEffect]) {
      addTag(MOTION_TAG_MAP[state.motionEffect]);
    }
    if (state.audioEffect && AUDIO_TAG_MAP[state.audioEffect]) {
      addTag(AUDIO_TAG_MAP[state.audioEffect]);
    }

    // Tier D: Mood-specific niche tags
    const moodPool = shouldShuffle ? shuffleArray(bank.tags) : bank.tags;
    const moodQuota = density === 'minimal' ? 2 : density === 'full' ? 5 : 3;
    let addedMood = 0;
    for (const t of moodPool) {
      if (addedMood >= moodQuota || picked.length >= targetCount) break;
      const before = picked.length;
      addTag(t);
      if (picked.length > before) addedMood++;
    }

    // Tier E: Broad viral / FYP tags to fill target count
    const viralPool = shouldShuffle ? shuffleArray(BROAD_VIRAL_TAGS) : BROAD_VIRAL_TAGS;
    for (const t of viralPool) {
      if (picked.length >= targetCount) break;
      addTag(t);
    }

    // Fill any remaining slots from mood pool
    for (const t of moodPool) {
      if (picked.length >= targetCount) break;
      addTag(t);
    }

    generatedHashtags = picked.slice(0, targetCount).map((tag) => ({ tag, active: true }));
    renderHashtagChips();
  }

  function renderHashtagChips() {
    if (!dom.hashtagChips) return;
    dom.hashtagChips.innerHTML = generatedHashtags
      .map(
        (item, idx) =>
          `<button type="button" class="hashtag-chip ${item.active ? '' : 'is-off'}" data-tag-idx="${idx}">${escapeHtml(item.tag)}</button>`
      )
      .join('');
    const activeTags = generatedHashtags.filter((t) => t.active).map((t) => t.tag);
    if (dom.hashtagRawOut) dom.hashtagRawOut.value = activeTags.join(' ');
    if (dom.hashtagCountBadge) dom.hashtagCountBadge.textContent = `${activeTags.length} thẻ`;
  }

  // =========================================================================
  // Rendered Song History & Duplicate Checker
  // =========================================================================
  function normalizeTitleKey(raw) {
    return String(raw || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  function findDuplicateInHistory(title) {
    const key = normalizeTitleKey(title);
    if (!key || !Array.isArray(state.songHistory) || !state.songHistory.length) return null;
    return state.songHistory.find((it) => (it.normalizedTitle || normalizeTitleKey(it.title)) === key) || null;
  }

  async function loadSongHistory(showNotice = false) {
    try {
      const res = await fetch('/api/history');
      if (!res.ok) return;
      const data = await res.json();
      state.songHistory = Array.isArray(data.items) ? data.items : [];
      renderSongHistoryList();
      renderTracksTable();
      if (showNotice) showToast(`Đã tải ${state.songHistory.length} bài trong lịch sử.`);
    } catch {
      // ignore
    }
  }

  function renderSongHistoryList() {
    if (!dom.historyList) return;
    const total = state.songHistory.length;
    if (dom.historyCountBadge) dom.historyCountBadge.textContent = `${total} bài`;

    const q = normalizeTitleKey(dom.historySearchInput ? dom.historySearchInput.value : '');
    const filtered = q
      ? state.songHistory.filter((it) =>
          (it.normalizedTitle || normalizeTitleKey(it.title)).includes(q)
        )
      : state.songHistory;

    if (!filtered.length) {
      dom.historyList.innerHTML = `<div class="history-empty">${
        total
          ? 'Không tìm thấy bài trùng khớp.'
          : 'Chưa có bài nào được xuất. Khi xuất video xong, tên bài &amp; ngày giờ sẽ tự động lưu tại đây.'
      }</div>`;
      return;
    }

    dom.historyList.innerHTML = filtered
      .map(
        (it) => `
      <div class="history-item">
        <div class="history-item-main">
          <div class="history-item-title" title="${escapeHtml(it.title)}">${escapeHtml(it.title)}</div>
          <div class="history-item-meta">
            <span>${escapeHtml(it.date || '')} ${escapeHtml(it.time || '')}</span>
            <span>·</span>
            <span>${escapeHtml(it.format || '')} ${escapeHtml(it.resolution || '')}</span>
            ${it.status === 'Đã gửi TikTok Inbox' ? '<span class="history-status-tag">· TikTok Inbox</span>' : ''}
          </div>
        </div>
        <button type="button" class="op-btn" data-del-history="${escapeHtml(it.id)}" title="Xóa dòng này">×</button>
      </div>`
      )
      .join('');
  }

  init();
})();
