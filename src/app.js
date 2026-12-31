/* ==========================================================================
   CATLOFT · 工作台交互
   状态管理、选项面板、预览播放器、弹窗、剪贴板与下载控制。
   ========================================================================== */
'use strict';

(() => {
  const STORAGE_KEY = 'catloft:scene:v1';
  const PREFS_KEY = 'catloft:export:v1';
  const CYCLE = WORLD.cycle;
  const PART_LABELS = { window: '窗户', furniture: '家具', plant: '绿植', rug: '地毯', decor: '墙饰', cat: '猫咪' };
  const DRAGGABLE_PARTS = new Set(['furniture', 'rug', 'decor']);

  const ICONS = {
    play: '<path d="M8 5.4v13.2L19 12z" fill="currentColor" stroke="none"/>',
    pause: '<rect x="7" y="5" width="3.6" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="13.4" y="5" width="3.6" height="14" rx="1" fill="currentColor" stroke="none"/>',
    check: '<path d="m5 12 4.5 4.5L19 7"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    download: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
    spinner: '<path d="M21 12a9 9 0 1 1-6.2-8.6"/>',
    alert: '<path d="M12 3 2 21h20L12 3Z"/><path d="M12 9v5"/><path d="M12 17h.01"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/>',
    sparkle: '<path d="m12 3 1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7L12 3Z"/><path d="M19 16v4M17 18h4"/>',
    pencil: '<path d="m4 20 4.2-1 10.6-10.6a2.2 2.2 0 0 0-3.2-3.2L5 15.8 4 20Z"/><path d="m14 6 4 4"/>',
    arrow: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
    moon: '<path d="M20 15.2A8.3 8.3 0 0 1 8.8 4 8.3 8.3 0 1 0 20 15.2Z"/>',
    paw: '<circle cx="7" cy="10" r="1.6"/><circle cx="12" cy="6.5" r="1.6"/><circle cx="17" cy="10" r="1.6"/><path d="M5.5 17.8c0-3.3 2.9-5.3 6.5-5.3s6.5 2 6.5 5.3c0 2.4-1.9 3.5-3.9 2.9L12 19.6l-2.6 1.1c-2 .6-3.9-.5-3.9-2.9Z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/>',
    sunset: '<path d="M5 17h14M8 21h8"/><path d="M12 5v5M6.3 9.3l1.4 1.4M17.7 9.3l-1.4 1.4M4 13h2M18 13h2"/><path d="M8 17a4 4 0 0 1 8 0"/>',
    rain: '<path d="M7 15a4 4 0 0 1 .6-8 5.4 5.4 0 0 1 10.2 1.5A3.4 3.4 0 0 1 17 15Z"/><path d="M8 18l-1 2M12 18l-1 2M16 18l-1 2"/>',
    dawn: '<path d="M4 18h16M8 21h8M12 9V4M8.5 10.5 7 9M15.5 10.5 17 9"/><path d="M7 18a5 5 0 0 1 10 0"/><path d="M5 14h2M17 14h2"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
  };

  const icon = (name, size = 18, className = '') =>
    `<svg class="icon${className ? ` ${className}` : ''}" width="${size}" height="${size}" style="width:${size}px;height:${size}px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
  const escapeHtml = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const dom = {};
  let state;
  let activeTab = 'time';
  let selectedPart = null;
  let exportSizeId = 'medium';
  let exportRateId = 'standard';
  let currentSvg = '';
  let playing = true;
  let currentTime = 0;
  let lastTick = 0;
  let rafId = 0;
  let gifBusy = false;
  let gifAbort = null;
  let svgBusy = false;
  let copying = false;
  let copied = false;
  let copyingTimer = 0;
  let toastTimer = 0;
  let lastFocusedBeforeModal = null;
  let drag = null;
  const reduceMotion = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ----------------------------- persistence ----------------------------- */

  function loadState() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) return normalizeState(JSON.parse(raw));
    } catch (error) {
      // Private mode / file:// with storage blocked: a fresh visit still works.
    }
    return normalizeState(cloneState(DEFAULT_STATE));
  }

  function loadPrefs() {
    try {
      const raw = window.localStorage.getItem(PREFS_KEY);
      if (raw) {
        const value = JSON.parse(raw);
        const size = GIF_SIZES.find((item) => item.id === value.size);
        const rate = GIF_RATES.find((item) => item.id === value.rate);
        if (size) exportSizeId = size.id;
        if (rate) exportRateId = rate.id;
      }
    } catch (error) {
      // Preferences are optional.
    }
  }

  function saveScene() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      const now = new Date();
      const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      dom.saveState.innerHTML = `<i></i>已保存到本机 · ${time}`;
    } catch (error) {
      dom.saveState.innerHTML = '<i></i>仅本次会话有效';
    }
  }

  function savePrefs() {
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify({ size: exportSizeId, rate: exportRateId }));
    } catch (error) {
      // Preferences are optional.
    }
  }

  /* ------------------------------ formatting ----------------------------- */

  function formatBytes(bytes) {
    if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
    if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${bytes} B`;
  }

  function timestampForFile(now = new Date()) {
    const pad = (value) => String(value).padStart(2, '0');
    return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
  }

  function exportStem() {
    return `catloft-${byId(THEMES, state.theme).en.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  }

  function showToast(message, type = 'success') {
    if (!dom.toast) return;
    window.clearTimeout(toastTimer);
    const iconName = type === 'error' ? 'alert' : type === 'info' ? 'info' : 'check';
    dom.toast.className = `toast toast--${type}`;
    dom.toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
    dom.toast.innerHTML = `${icon(iconName, 17)}<span>${escapeHtml(message)}</span>`;
    // Force a style flush so repeated toasts get the little slide-in again.
    void dom.toast.offsetWidth;
    dom.toast.classList.add('is-visible');
    toastTimer = window.setTimeout(() => dom.toast.classList.remove('is-visible'), type === 'error' ? 5600 : 3300);
  }

  /* ------------------------------ config UI ------------------------------ */

  function renderThemeCards() {
    dom.themeGrid.innerHTML = THEME_ORDER.map((id) => {
      const theme = THEMES[id];
      const active = state.theme === id;
      const ink = id === 'night' || id === 'sunset' ? '#FFF4E2' : '#1D2C36';
      return `<button type="button" class="theme-card${active ? ' is-active' : ''}" data-action="theme" data-value="${id}" data-focus="theme-${id}" aria-pressed="${active}" title="${theme.tagline}" style="--theme-ink:${ink};--theme-from:${theme.sky[0]};--theme-mid:${theme.sky[2]};--theme-to:${theme.sky[4]}">
        <span class="theme-visual" aria-hidden="true"><span class="theme-horizon"></span>${icon(theme.icon, 25)}</span>
        <span class="theme-copy">
          <span class="theme-name-line"><strong>${theme.name}</strong><em>${theme.clock}</em></span>
          <span class="theme-en">${theme.en}</span>
          <span class="theme-tagline">${theme.tagline}</span>
        </span>
        <span class="option-check" aria-hidden="true">${icon('check', 12)}</span>
      </button>`;
    }).join('');
  }

  function renderShapeCards() {
    const theme = THEMES[state.theme];
    dom.shapeGrid.innerHTML = WINDOW_SHAPES.map((shape) => {
      const active = state.window.shape === shape.id;
      const thumb = windowThumbSvg(shape.id, state.window.frame, state.theme, `cl-thumb-${shape.id}`);
      return `<button type="button" class="shape-card${active ? ' is-active' : ''}" data-action="shape" data-value="${shape.id}" data-focus="shape-${shape.id}" aria-pressed="${active}" title="${shape.note}">
        <span class="shape-thumb" style="--thumb-wall:${theme.wall};--thumb-wall-2:${theme.wallAlt}" aria-hidden="true">${thumb}</span>
        <span class="shape-name">${shape.name}</span>
        <span class="shape-en">${shape.en}</span>
        <span class="option-check" aria-hidden="true">${icon('check', 11)}</span>
      </button>`;
    }).join('');
  }

  function swatchesHtml(items, selectedId, action, getColors) {
    return items.map((item) => {
      const active = item.id === selectedId;
      const colors = getColors(item);
      return `<button type="button" class="swatch${active ? ' is-active' : ''}" data-action="${action}" data-value="${item.id}" data-focus="${action}-${item.id}" aria-pressed="${active}" aria-label="${item.name}" title="${item.name}">
        <span class="swatch-chip" aria-hidden="true"><i style="background:${colors[0]}"></i><i style="background:${colors[1]}"></i>${active ? `<span class="swatch-check">${icon('check', 10)}</span>` : ''}</span>
        <span class="swatch-name">${item.name}</span>
      </button>`;
    }).join('');
  }

  function slotsHtml(action, selected) {
    return SLOT_ORDER.map((slot) => {
      const active = slot === selected;
      return `<button type="button" class="segment${active ? ' is-active' : ''}" data-action="${action}" data-value="${slot}" data-focus="${action}-${slot}" aria-pressed="${active}">
        <span class="pos-glyph pos-glyph--${slot}" aria-hidden="true"><i></i></span><span>${SLOT_LABELS[slot]}</span>
      </button>`;
    }).join('');
  }

  function furnitureCardsHtml(theme) {
    const selected = new Map(state.furniture.map((item) => [item.id, item]));
    const full = state.furniture.length >= MAX_FURNITURE;
    return FURNITURE.map((item) => {
      const current = selected.get(item.id);
      const active = Boolean(current);
      const locked = full && !active;
      const paletteId = current ? current.palette : state.furniture[0].palette;
      const caption = active ? '已摆上 · 再点移除' : locked ? '先移除一件再添加' : item.hint;
      const title = active ? `${item.name}：点击移除` : locked ? `最多同时摆 ${MAX_FURNITURE} 件家具` : `${item.name}：${item.hint}`;
      return `<button type="button" class="item-card furniture-card${active ? ' is-active' : ''}${locked ? ' is-locked' : ''}" data-action="furniture" data-value="${item.id}" data-focus="furniture-${item.id}" aria-pressed="${active}"${locked ? ' disabled data-locked="true"' : ''} title="${title}">
        <span class="item-thumb" style="--item-wall:${theme.wall};--item-wall-2:${theme.wallAlt}" aria-hidden="true">${furnitureThumbSvg(item.id, paletteId)}</span>
        <span class="item-copy"><strong>${item.name}</strong><em>${caption}</em></span>
        <span class="add-mark" aria-hidden="true">${icon('plus', 12)}</span>
        <span class="option-check" aria-hidden="true">${icon('check', 12)}</span>
      </button>`;
    }).join('');
  }

  function plantCardsHtml(theme) {
    return PLANTS.map((item) => {
      const active = item.id === state.plant.id;
      return `<button type="button" class="item-card${active ? ' is-active' : ''}" data-action="plant" data-value="${item.id}" data-focus="plant-${item.id}" aria-pressed="${active}" title="${item.name}：${item.hint}">
        <span class="item-thumb" style="--item-wall:${theme.wall};--item-wall-2:${theme.wallAlt}" aria-hidden="true">${plantThumbSvg(item.id, state.plant.palette)}</span>
        <span class="item-copy"><strong>${item.name}</strong><em>${item.hint}</em></span>
        <span class="option-check" aria-hidden="true">${icon('check', 12)}</span>
      </button>`;
    }).join('');
  }

  function rugCardsHtml(theme) {
    return RUG_OPTIONS.map((item) => {
      const active = item.id === state.rug.id;
      return `<button type="button" class="item-card rug-card${active ? ' is-active' : ''}" data-action="rug" data-value="${item.id}" data-focus="rug-${item.id}" aria-pressed="${active}" title="${item.name}：${item.hint}">
        <span class="item-thumb" style="background:linear-gradient(180deg, ${theme.floor} 0%, ${theme.floor} 68%, ${theme.floorAlt} 100%)" aria-hidden="true">${rugThumbSvg(item.id, state.rug.palette)}</span>
        <span class="item-copy"><strong>${item.name}</strong><em>${item.hint}</em></span>
        <span class="option-check" aria-hidden="true">${icon('check', 12)}</span>
      </button>`;
    }).join('');
  }

  function decorCardsHtml(theme) {
    const selected = new Map(state.decor.map((item) => [item.id, item]));
    const fallbackPalette = state.decor[0] ? state.decor[0].palette : DEFAULT_STATE.decor[0].palette;
    return WALL_DECORS.map((item) => {
      const current = selected.get(item.id);
      const active = Boolean(current);
      const paletteId = current ? current.palette : fallbackPalette;
      return `<button type="button" class="item-card decor-card${active ? ' is-active' : ''}" data-action="decor" data-value="${item.id}" data-focus="decor-${item.id}" aria-pressed="${active}" title="${item.name}：${item.hint}">
        <span class="item-thumb" style="background:linear-gradient(180deg, ${theme.wall} 0%, ${theme.wallAlt} 100%)" aria-hidden="true">${wallDecorThumbSvg(item.id, paletteId, state.cat.coat)}</span>
        <span class="item-copy"><strong>${item.name}</strong><em>${active ? '已挂上 · 再点移除' : item.hint}</em></span>
        <span class="add-mark" aria-hidden="true">${icon('plus', 12)}</span>
        <span class="option-check" aria-hidden="true">${icon('check', 12)}</span>
      </button>`;
    }).join('');
  }

  function renderFurnitureRows() {
    const count = state.furniture.length;
    dom.furnitureCountValue.textContent = `${count} / ${MAX_FURNITURE} 件 · 拖动摆放`;
    dom.furniturePlaced.innerHTML = state.furniture.map((item) => {
      const option = byId(FURNITURE, item.id);
      const palette = byId(FURNITURE_PALETTES, item.palette);
      const swatches = FURNITURE_PALETTES.map((p) => {
        const active = p.id === item.palette;
        return `<button type="button" class="mini-swatch${active ? ' is-active' : ''}" data-action="furniture-palette" data-id="${item.id}" data-value="${p.id}" data-focus="fpal-${item.id}-${p.id}" aria-pressed="${active}" title="${p.name}" aria-label="${option.name}：使用${p.name}配色" style="--sw1:${p.main};--sw2:${p.light}"><i></i>${active ? `<span>${icon('check', 9)}</span>` : ''}</button>`;
      }).join('');
      return `<div class="placed-row" data-furniture-row="${item.id}">
        <span class="placed-thumb" aria-hidden="true" style="background:linear-gradient(145deg, ${palette.light}44, ${palette.main}22)">${furnitureThumbSvg(item.id, item.palette)}</span>
        <div class="placed-body">
          <div class="placed-top">
            <strong>${option.name}</strong><span class="placed-name-note">拖动定位</span>
            <button type="button" class="row-remove" data-action="furniture-remove" data-value="${item.id}" data-focus="fremove-${item.id}" aria-label="移除${option.name}" title="${count === 1 ? '至少保留一件家具' : '移除这件家具'}"${count === 1 ? ' disabled data-locked="true"' : ''}>${icon('x', 12)}</button>
          </div>
          <div class="placed-controls">
            <div class="mini-swatches" role="group" aria-label="${option.name}配色">${swatches}</div>
          </div>
        </div>
      </div>`;
    }).join('');
  }

  function renderDecorRows() {
    const count = state.decor.length;
    dom.decorCountValue.textContent = `${count} / ${MAX_DECORS} 件 · 可多选 · 拖动摆放`;
    dom.decorPlaced.innerHTML = state.decor.map((item) => {
      const option = byId(WALL_DECORS, item.id);
      const palette = byId(DECOR_PALETTES, item.palette);
      const swatches = DECOR_PALETTES.map((p) => {
        const active = p.id === item.palette;
        return `<button type="button" class="mini-swatch${active ? ' is-active' : ''}" data-action="decor-palette" data-id="${item.id}" data-value="${p.id}" data-focus="dpal-${item.id}-${p.id}" aria-pressed="${active}" title="${p.name}" aria-label="${option.name}：使用${p.name}配色" style="--sw1:${p.frame};--sw2:${p.paper}"><i></i>${active ? `<span>${icon('check', 9)}</span>` : ''}</button>`;
      }).join('');
      return `<div class="placed-row" data-decor-row="${item.id}">
        <span class="placed-thumb" aria-hidden="true" style="background:linear-gradient(145deg, ${palette.frame}44, ${palette.paper}44)">${wallDecorThumbSvg(item.id, item.palette, state.cat.coat)}</span>
        <div class="placed-body">
          <div class="placed-top">
            <strong>${option.name}</strong><span class="placed-name-note">拖动定位</span>
            <button type="button" class="row-remove" data-action="decor-remove" data-value="${item.id}" data-focus="dremove-${item.id}" aria-label="移除${option.name}" title="${count === 1 ? '至少保留一件墙饰' : '移除这件墙饰'}"${count === 1 ? ' disabled data-locked="true"' : ''}>${icon('x', 12)}</button>
          </div>
          <div class="placed-controls">
            <div class="mini-swatches" role="group" aria-label="${option.name}配色">${swatches}</div>
          </div>
        </div>
      </div>`;
    }).join('');
  }

  function renderCoatCards() {
    dom.coatGrid.innerHTML = COATS.map((coat) => {
      const active = state.cat.coat === coat.id;
      return `<button type="button" class="coat-card${active ? ' is-active' : ''}" data-action="coat" data-value="${coat.id}" data-focus="coat-${coat.id}" aria-pressed="${active}" title="${coat.name}：${coat.note}">
        <span class="coat-thumb" style="background:linear-gradient(145deg, ${coat.shade}3b, ${coat.light}2e)" aria-hidden="true">${catHeadThumbSvg(coat)}</span>
        <span class="coat-copy"><span class="coat-name-line"><strong>${coat.name}</strong><small>${coat.en}</small></span><em>${coat.note}</em></span>
        <span class="option-check" aria-hidden="true">${icon('check', 12)}</span>
      </button>`;
    }).join('');
  }

  function renderPoseCards() {
    dom.poseGrid.innerHTML = POSES.map((pose) => {
      const active = state.cat.pose === pose.id;
      const poseIcon = pose.id === 'walk' ? 'paw' : 'moon';
      return `<button type="button" class="pose-card${active ? ' is-active' : ''}" data-action="pose" data-value="${pose.id}" data-focus="pose-${pose.id}" aria-pressed="${active}">
        <span class="pose-icon" aria-hidden="true">${icon(poseIcon, 19)}</span>
        <span class="pose-copy"><strong>${pose.name}</strong><em>${pose.note}</em></span>
        <span class="option-check" aria-hidden="true">${icon('check', 12)}</span>
      </button>`;
    }).join('');
  }

  function renderPresets() {
    dom.presetList.innerHTML = PRESETS.map((preset) => {
      const presetState = normalizeState(preset.state);
      const theme = presetState.theme;
      const ink = theme === 'night' || theme === 'sunset' ? '#FFF4E2' : '#1D2C36';
      return `<button type="button" class="preset-card" data-action="preset" data-value="${preset.id}" data-focus="preset-${preset.id}" title="套用「${preset.name}」：${preset.note}" style="--preset-from:${THEMES[theme].sky[0]};--preset-mid:${THEMES[theme].sky[2]};--preset-to:${THEMES[theme].sky[4]};--preset-ink:${ink}">
        <span class="preset-swatch" aria-hidden="true">${icon(THEMES[theme].icon, 17)}</span>
        <span class="preset-copy"><strong>${preset.name}</strong><small>${preset.note}</small></span>
        <span class="preset-arrow" aria-hidden="true">${icon('arrow', 14)}</span>
      </button>`;
    }).join('');
  }

  function applyPreset(id) {
    if (gifBusy) return;
    const preset = PRESETS.find((item) => item.id === id);
    if (!preset) return;
    applyState(normalizeState(cloneState(preset.state)), {
      tab: 'time', select: null, toast: `已套用「${preset.name}」，还可以继续改`, toastType: 'info',
    });
  }

  function renderConfig() {
    const active = document.activeElement;
    const focusKey = active && dom.configScroll.contains(active) && active.dataset ? active.dataset.focus : null;
    const theme = byId(THEMES, state.theme);
    const frame = byId(WINDOW_FRAMES, state.window.frame);
    const shape = byId(WINDOW_SHAPES, state.window.shape);
    const plant = byId(PLANTS, state.plant.id);
    const pPalette = byId(PLANT_PALETTES, state.plant.palette);
    const rug = byId(RUG_OPTIONS, state.rug.id);
    const rugPalette = byId(RUG_PALETTES, state.rug.palette);
    const coat = byId(COATS, state.cat.coat);
    const pose = byId(POSES, state.cat.pose);

    renderThemeCards();
    renderShapeCards();
    dom.frameSwatches.innerHTML = swatchesHtml(WINDOW_FRAMES, state.window.frame, 'frame', (item) => [item.base, item.light]);
    dom.frameValue.textContent = frame.name;
    dom.windowSlots.innerHTML = slotsHtml('window-slot', state.window.slot);
    dom.windowSlotValue.textContent = `${shape.name} · ${SLOT_LABELS[state.window.slot]}`;

    dom.furnitureGrid.innerHTML = furnitureCardsHtml(theme);
    renderFurnitureRows();

    dom.plantGrid.innerHTML = plantCardsHtml(theme);
    dom.plantSwatches.innerHTML = swatchesHtml(PLANT_PALETTES, state.plant.palette, 'plant-palette', (item) => [item.pot, item.potLight]);
    dom.plantPaletteValue.textContent = pPalette.name;
    dom.plantSlots.innerHTML = slotsHtml('plant-slot', state.plant.slot);
    dom.plantSlotValue.textContent = `${plant.name} · ${SLOT_LABELS[state.plant.slot]}`;

    dom.rugGrid.innerHTML = rugCardsHtml(theme);
    dom.rugSwatches.innerHTML = swatchesHtml(RUG_PALETTES, state.rug.palette, 'rug-palette', (item) => [item.main, item.cream]);
    dom.rugPaletteValue.textContent = rugPalette.name;

    dom.decorGrid.innerHTML = decorCardsHtml(theme);
    renderDecorRows();

    renderCoatCards();
    renderPoseCards();
    dom.poseValue.textContent = `${coat.name} · ${pose.name}`;

    if (focusKey && !gifBusy) {
      const target = dom.configScroll.querySelector(`[data-focus="${focusKey}"]`);
      if (target && !target.disabled) target.focus({ preventScroll: true });
    }
  }

  function syncTabs() {
    document.querySelectorAll('.config-tab').forEach((tab) => {
      const active = tab.dataset.tab === activeTab;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
      tab.tabIndex = active ? 0 : -1;
    });
    document.querySelectorAll('.module-panel').forEach((panel) => {
      panel.hidden = panel.dataset.panel !== activeTab;
    });
  }

  function activateTab(tab, options = {}) {
    if (!tab || gifBusy) return;
    activeTab = tab;
    selectedPart = tab === 'time' ? null : tab;
    syncTabs();
    dom.configScroll.scrollTop = 0;
    updateStageSelection();
    updateStageChrome();
    if (options.focusTab) {
      const button = document.querySelector(`.config-tab[data-tab="${tab}"]`);
      if (button) button.focus({ preventScroll: true });
    }
  }

  function selectPart(part) {
    if (!part || gifBusy) return;
    activeTab = part;
    selectedPart = part;
    syncTabs();
    dom.configScroll.scrollTop = 0;
    updateStageSelection();
    updateStageChrome();
  }

  /* ----------------------------- summary UI ------------------------------ */

  function plantVisualBoxAt(slot) {
    return partVisualBox('plant', state.plant.id, WINDOW_SLOTS[slot], WORLD.baseY);
  }

  function furnitureBlockersForPlant(slot) {
    const plantBox = plantVisualBoxAt(slot);
    return state.furniture.filter((item) => boxesOverlap(partVisualBox('furniture', item.id, item.x, item.y), plantBox));
  }

  function freePlantSlots() {
    return SLOT_ORDER.filter((slot) => furnitureBlockersForPlant(slot).length === 0);
  }

  function renderSummary() {
    const summary = stateSummary(state);
    const decorAccent = summary.decor[0] ? summary.decor[0].palette.accent : summary.decorPal.accent;
    const dots = [summary.rug.main, summary.furniture[0].palette.main, decorAccent, summary.pPal.pot, summary.coat.base, summary.rugPal.trim];
    dom.mixDots.innerHTML = dots.map((color) => `<i style="background:${color}"></i>`).join('');
    const rows = [
      ['时刻', `${summary.theme.name}<em>${summary.theme.clock}</em>`],
      ['窗户', `${summary.shape.name} · ${summary.frame.name} · ${SLOT_LABELS[state.window.slot]}`],
      ...summary.furniture.map((item, index) => [summary.furniture.length > 1 ? `家具 ${index + 1}` : '家具', `${item.option.name} · ${item.palette.name} · 自由摆放`]),
      ['绿植', `${summary.plant.name} · ${summary.pPal.name} · ${SLOT_LABELS[state.plant.slot]}`],
      ['地毯', `${summary.rug.name} · ${summary.rugPal.name} · 自由摆放`],
      ...summary.decor.map((item, index) => [summary.decor.length > 1 ? `墙饰 ${index + 1}` : '墙饰', `${item.option.name} · ${item.palette.name} · 自由摆放`]),
      ['猫咪', `${summary.coat.name} · ${byId(POSES, state.cat.pose).name}`],
    ];
    dom.mixList.innerHTML = rows.map(([label, value]) => `<li><span>${label}</span><strong>${value}</strong></li>`).join('');
    const blockers = furnitureBlockersForPlant(state.plant.slot);
    const freeSlots = freePlantSlots();
    dom.placementNote.hidden = !blockers.length;
    if (blockers.length) {
      const names = blockers.map((item) => byId(FURNITURE, item.id).name).join('、');
      const hint = freeSlots.length ? '' : ' 请拖动或移除一件家具，给绿植腾个位置。';
      dom.placementNote.innerHTML = `<span>${icon('alert', 15)}<span>绿植和「${names}」叠在一起了。${hint}</span></span>${freeSlots.length ? `<button type="button" id="tidyButton">帮我错开 ${icon('arrow', 13)}</button>` : ''}`;
    } else {
      dom.placementNote.innerHTML = '';
    }
  }

  /* ------------------------------ export UI ------------------------------ */

  function buildExportControls() {
    dom.sizeChips.innerHTML = GIF_SIZES.map((size) =>
      `<button type="button" data-size="${size.id}" aria-pressed="false" aria-label="${size.label}号画布，${size.width} × ${size.height} 像素，${size.hint}" title="${size.width} × ${size.height} · ${size.hint}"><strong>${size.label}</strong><small>${size.width}×${size.height}</small></button>`,
    ).join('');
    dom.rateChips.innerHTML = GIF_RATES.map((rate) =>
      `<button type="button" data-rate="${rate.id}" aria-pressed="false" title="${rate.hint}">${rate.label}</button>`,
    ).join('');
  }

  function updateExportUI() {
    const size = byId(GIF_SIZES, exportSizeId);
    const rate = byId(GIF_RATES, exportRateId);
    dom.sizeChips.querySelectorAll('button').forEach((button) => {
      button.setAttribute('aria-pressed', button.dataset.size === exportSizeId ? 'true' : 'false');
    });
    dom.rateChips.querySelectorAll('button').forEach((button) => {
      button.setAttribute('aria-pressed', button.dataset.rate === exportRateId ? 'true' : 'false');
    });
    dom.gifFacts.innerHTML = `<span>${size.width} × ${size.height} px</span><i aria-hidden="true"></i><span>${rate.hint}</span><i aria-hidden="true"></i><span>10 秒循环</span>`;
    dom.gifButtonSub.textContent = `${size.width} × ${size.height} · ${rate.frames} 帧 · 10 秒`;
    currentSvg = buildExportSVG(state);
    const bytes = new Blob([currentSvg], { type: 'image/svg+xml' }).size;
    dom.svgSize.textContent = `${formatBytes(bytes)} · SVG`;
  }

  function syncCopyUI() {
    dom.copyIcon.innerHTML = icon(copying ? 'spinner' : copied ? 'check' : 'copy', 18, copying ? 'spin' : '');
    dom.copyLabel.textContent = copying ? '正在复制…' : copied ? '已复制到剪贴板' : '复制 SVG 代码';
    dom.copySvgButton.classList.toggle('is-done', copied);
    dom.copySvgButton.classList.toggle('is-loading', copying);
    if (!gifBusy) dom.codeCopyButton.textContent = copied ? '已复制 ✓' : '复制代码';
  }

  function syncDisabledState() {
    document.querySelectorAll('#configPanel button').forEach((button) => {
      button.disabled = gifBusy || button.dataset.locked === 'true';
    });
    dom.sizeChips.querySelectorAll('button').forEach((button) => {
      button.disabled = gifBusy;
    });
    dom.rateChips.querySelectorAll('button').forEach((button) => {
      button.disabled = gifBusy;
    });
    dom.presetList.querySelectorAll('button').forEach((button) => {
      button.disabled = gifBusy;
    });
    dom.downloadGifButton.disabled = gifBusy;
    dom.randomButton.disabled = gifBusy;
    dom.resetButton.disabled = gifBusy;
    dom.viewCodeButton.disabled = gifBusy;
    dom.copySvgButton.disabled = gifBusy || svgBusy || copying;
    dom.downloadSvgButton.disabled = gifBusy || svgBusy;
    dom.codeCopyButton.disabled = gifBusy || copying;
    dom.codeDownloadButton.disabled = gifBusy || svgBusy;
    dom.gifButtonIcon.innerHTML = icon(gifBusy ? 'spinner' : 'download', 20, gifBusy ? 'spin' : '');
    dom.gifButtonLabel.textContent = gifBusy ? '正在生成 GIF…' : '生成并下载 GIF';
    dom.downloadGifButton.classList.toggle('is-busy', gifBusy);
    dom.downloadSvgButton.classList.toggle('is-busy', svgBusy);
    dom.svgDownloadIcon.innerHTML = icon(svgBusy ? 'spinner' : 'download', 16, svgBusy ? 'spin' : '');
    dom.svgDownloadLabel.textContent = svgBusy ? '正在准备 SVG…' : '下载 SVG';
    syncCopyUI();
  }

  function applyState(next, options = {}) {
    if (gifBusy) return;
    state = normalizeState(next);
    activeTab = options.tab || activeTab;
    selectedPart = Object.prototype.hasOwnProperty.call(options, 'select') ? options.select : (activeTab === 'time' ? null : activeTab);
    saveScene();
    renderConfig();
    syncTabs();
    renderSummary();
    updateExportUI();
    renderStage({ reset: !options.preserveTime });
    updatePlaybackUI();
    syncDisabledState();
    if (options.toast) showToast(options.toast, options.toastType || 'success');
  }

  function handleOption(action, value, itemId) {
    if (gifBusy || !value) return;
    const next = cloneState(state);
    let tab = activeTab;
    let select = selectedPart;
    let toastMsg = '';
    let wallRepositioned = 0;
    const repairDecor = () => {
      const repaired = normalizeState(next);
      wallRepositioned = next.decor.reduce((count, item) => {
        const after = repaired.decor.find((candidate) => candidate.id === item.id);
        return count + (after && (after.x !== item.x || after.y !== item.y) ? 1 : 0);
      }, 0);
      next.decor = repaired.decor;
    };
    switch (action) {
      case 'theme':
        next.theme = value; tab = 'time'; select = null;
        break;
      case 'shape':
        next.window.shape = value; repairDecor(); tab = 'window'; select = 'window';
        break;
      case 'frame':
        next.window.frame = value; tab = 'window'; select = 'window';
        break;
      case 'window-slot':
        next.window.slot = value;
        repairDecor();
        tab = 'window'; select = 'window';
        break;
      case 'furniture': {
        const index = next.furniture.findIndex((item) => item.id === value);
        if (index >= 0) {
          if (next.furniture.length <= 1) {
            showToast('至少要留一件家具在房间里', 'info');
            return;
          }
          next.furniture.splice(index, 1);
        } else {
          if (next.furniture.length >= MAX_FURNITURE) {
            showToast(`最多同时摆 ${MAX_FURNITURE} 件家具，先移除一件再添加`, 'info');
            return;
          }
          const palette = next.furniture[next.furniture.length - 1].palette;
          const position = nextFurniturePosition(next.furniture, value);
          next.furniture.push({ id: value, palette, ...position });
        }
        tab = 'furniture'; select = 'furniture';
        break;
      }
      case 'furniture-remove':
        if (next.furniture.length <= 1) {
          showToast('至少要留一件家具在房间里', 'info');
          return;
        }
        next.furniture = next.furniture.filter((item) => item.id !== value);
        tab = 'furniture'; select = 'furniture';
        break;
      case 'furniture-palette': {
        const item = next.furniture.find((candidate) => candidate.id === itemId);
        if (!item) return;
        item.palette = value; tab = 'furniture'; select = 'furniture';
        break;
      }
      case 'plant':
        next.plant.id = value; tab = 'plant'; select = 'plant';
        break;
      case 'plant-palette':
        next.plant.palette = value; tab = 'plant'; select = 'plant';
        break;
      case 'plant-slot':
        next.plant.slot = value; tab = 'plant'; select = 'plant';
        break;
      case 'rug':
        next.rug.id = value; tab = 'rug'; select = 'rug';
        break;
      case 'rug-palette':
        next.rug.palette = value; tab = 'rug'; select = 'rug';
        break;
      case 'decor': {
        const index = next.decor.findIndex((item) => item.id === value);
        if (index >= 0) {
          if (next.decor.length <= 1) {
            showToast('至少要留一件墙饰在墙上', 'info');
            return;
          }
          next.decor.splice(index, 1);
        } else {
          if (next.decor.length >= MAX_DECORS) {
            showToast('墙饰已经挂满了', 'info');
            return;
          }
          const palette = next.decor[next.decor.length - 1].palette;
          const position = nextDecorPosition(next.decor, value, next.window);
          next.decor.push({ id: value, palette, ...position });
        }
        tab = 'decor'; select = 'decor';
        break;
      }
      case 'decor-remove': {
        if (next.decor.length <= 1) {
          showToast('至少要留一件墙饰在墙上', 'info');
          return;
        }
        next.decor = next.decor.filter((item) => item.id !== value);
        tab = 'decor'; select = 'decor';
        break;
      }
      case 'decor-palette':
        {
          const item = next.decor.find((candidate) => candidate.id === itemId);
          if (!item) return;
          item.palette = value; tab = 'decor'; select = 'decor';
        }
        break;
      case 'coat':
        next.cat.coat = value; tab = 'cat'; select = 'cat';
        break;
      case 'pose':
        next.cat.pose = value; tab = 'cat'; select = 'cat';
        break;
      default:
        return;
    }
    applyState(next, { tab, select });
    if (wallRepositioned) showToast(`${wallRepositioned} 件墙饰已经让到不挡窗的位置`, 'info');
    else if (toastMsg) showToast(toastMsg, 'info');
    if (action === 'furniture-remove' || action === 'decor-remove') {
      const tabButton = document.querySelector(`.config-tab[data-tab="${action === 'furniture-remove' ? 'furniture' : 'decor'}"]`);
      if (tabButton && !tabButton.disabled) tabButton.focus({ preventScroll: true });
    }
  }

  /* ----------------------------- stage render ----------------------------- */

  function updateStageChrome() {
    const theme = byId(THEMES, state.theme);
    dom.stageTitle.innerHTML = `${theme.name}的猫宅<span>.</span>`;
    dom.sceneChip.innerHTML = `<i></i>${theme.name} · ${theme.clock}`;
    document.title = `${theme.name}的猫宅 · 猫宅造景台`;
    if (selectedPart) {
      const hint = selectedPart === 'cat'
        ? '切换毛色或姿态，看看它现在的样子'
        : selectedPart === 'furniture'
          ? '在画面中左右拖动家具换位置，方向键可微调'
        : selectedPart === 'rug'
          ? '在画面中左右拖动地毯，打盹的猫会跟着它'
          : selectedPart === 'decor'
            ? '在空墙上拖动任意墙饰，方向键可微调；不会盖住窗户'
          : '当前选中物件已用虚线框标出';
      dom.stageTip.innerHTML = `<span class="tip-icon">${icon('pencil', 15)}</span><span>正在编辑 <strong>${PART_LABELS[selectedPart]}</strong></span><span class="tip-sep" aria-hidden="true"></span><span class="tip-muted">${hint}</span>`;
    } else {
      dom.stageTip.innerHTML = `<span class="tip-icon">${icon('sparkle', 15)}</span><span>点击物件打开选项；家具、地毯和墙饰可以直接在画面中拖动。</span>`;
    }
  }

  function updateStageSelection() {
    const svg = dom.sceneCanvas.querySelector('svg');
    if (!svg) return;
    const existing = svg.querySelector('[data-ui="selection"]');
    if (existing) existing.remove();
    if (selectedPart) svg.insertAdjacentHTML('beforeend', selectionMarkup(state, selectedPart));
  }

  function renderStage(options = {}) {
    if (options.reset) {
      currentTime = 0;
      lastTick = performance.now();
    }
    const sceneState = options.state || state;
    dom.sceneCanvas.innerHTML = buildSceneSVG(sceneState, {
      mode: 'animated',
      preview: true,
      selectedPart,
      prefix: 'cl-preview',
    });
    paintPlaybackFrame();
    updateStageChrome();
    if (playing && !rafId) startPlaybackLoop();
  }

  function paintPlaybackFrame() {
    const svg = dom.sceneCanvas.querySelector('svg');
    if (svg) {
      try {
        svg.pauseAnimations();
        svg.setCurrentTime(currentTime);
      } catch (error) {
        // Browsers without SMIL still show the fully composed first frame.
      }
    }
    dom.timeline.value = String(currentTime);
    dom.timeline.style.setProperty('--progress', `${(currentTime / CYCLE) * 100}%`);
    dom.timeReadout.textContent = `${currentTime.toFixed(1).padStart(4, '0')} / ${CYCLE.toFixed(1)} s`;
    dom.timeline.setAttribute('aria-valuetext', `${currentTime.toFixed(1)} 秒`);
  }

  function tick(now) {
    if (!playing) {
      rafId = 0;
      return;
    }
    const delta = Math.min(0.15, Math.max(0, (now - lastTick) / 1000));
    if (now - lastTick >= 32) {
      lastTick = now;
      currentTime = (currentTime + delta) % CYCLE;
      paintPlaybackFrame();
    }
    rafId = window.requestAnimationFrame(tick);
  }

  function startPlaybackLoop() {
    if (rafId) return;
    lastTick = performance.now();
    rafId = window.requestAnimationFrame(tick);
  }

  function stopPlaybackLoop() {
    if (rafId) window.cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function updatePlaybackUI() {
    dom.playButton.innerHTML = icon(playing ? 'pause' : 'play', 22);
    dom.playButton.setAttribute('aria-label', playing ? '暂停预览' : '播放预览');
    dom.playButton.title = playing ? '暂停预览' : '播放预览';
    dom.livePill.classList.toggle('is-paused', !playing);
    dom.liveLabel.textContent = playing ? '实时预览' : '预览暂停';
  }

  function togglePlayback() {
    playing = !playing;
    if (playing) startPlaybackLoop();
    else {
      stopPlaybackLoop();
      paintPlaybackFrame();
    }
    updatePlaybackUI();
  }

  function restartPlayback() {
    currentTime = 0;
    if (!playing) playing = true;
    stopPlaybackLoop();
    lastTick = performance.now();
    paintPlaybackFrame();
    startPlaybackLoop();
    updatePlaybackUI();
  }

  /* ----------------------------- choose actions --------------------------- */

  function randomItem(items) {
    return items[Math.floor(Math.random() * items.length)];
  }

  function makeRandomState() {
    let next = state;
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const shuffledFurniture = [...FURNITURE].sort(() => Math.random() - 0.5);
      const furnitureCount = Math.random() < 0.55 ? 2 : 1;
      const furniture = [];
      for (const item of shuffledFurniture.slice(0, furnitureCount)) {
        const base = nextFurniturePosition(furniture, item.id);
        const jitter = Math.round((Math.random() * 2 - 1) * 36);
        furniture.push({ id: item.id, palette: randomItem(FURNITURE_PALETTES).id, ...constrainFurniturePosition(item.id, base.x + jitter) });
      }
      const plantId = randomItem(PLANTS).id;
      const plantSlots = SLOT_ORDER.filter((slot) => {
        const plantBox = partVisualBox('plant', plantId, WINDOW_SLOTS[slot], WORLD.baseY);
        return !furniture.some((item) => boxesOverlap(plantBox, partVisualBox('furniture', item.id, item.x, item.y)));
      });
      const plantSlot = randomItem(plantSlots.length ? plantSlots : SLOT_ORDER);
      const windowShape = randomItem(WINDOW_SHAPES);
      const windowSlot = randomItem(SLOT_ORDER);
      const window = { shape: windowShape.id, frame: randomItem(WINDOW_FRAMES).id, slot: windowSlot };
      const decorCount = 1 + Math.floor(Math.random() * 3);
      const decor = [...WALL_DECORS]
        .sort(() => Math.random() - 0.5)
        .slice(0, decorCount)
        .reduce((list, item) => {
          const position = nextDecorPosition(list, item.id, window);
          list.push({ id: item.id, palette: randomItem(DECOR_PALETTES).id, ...position });
          return list;
        }, []);
      const candidate = normalizeState({
        theme: randomItem(THEME_ORDER),
        window,
        furniture,
        plant: { id: plantId, palette: randomItem(PLANT_PALETTES).id, slot: plantSlot },
        rug: { id: randomItem(RUG_OPTIONS).id, palette: randomItem(RUG_PALETTES).id, x: randomItem([360, 480, 600, 720, 840]) },
        decor,
        cat: { coat: randomItem(COATS).id, pose: Math.random() < 0.64 ? 'walk' : 'nap' },
      });
      next = candidate;
      if (JSON.stringify(candidate) !== JSON.stringify(state)) break;
    }
    return next;
  }

  function handleRandom() {
    if (gifBusy) return;
    const next = makeRandomState();
    applyState(next, { tab: 'time', select: null, toast: '灵感骰子摇好了，换一套新搭配', toastType: 'info' });
  }

  function handleReset() {
    if (gifBusy) return;
    applyState(normalizeState(cloneState(DEFAULT_STATE)), { tab: 'time', select: null, toast: '已恢复成最初的夜晚', toastType: 'info' });
  }

  function tidyPlacement() {
    if (gifBusy || !furnitureBlockersForPlant(state.plant.slot).length) return;
    const freeSlots = freePlantSlots();
    if (!freeSlots.length) {
      showToast('三个绿植位置都被家具挡住了，先拖动或移除一件家具', 'info');
      return;
    }
    const target = freeSlots.includes('center') ? 'center' : freeSlots[0];
    const next = cloneState(state);
    next.plant.slot = target;
    applyState(next, { tab: 'plant', select: 'plant', toast: `绿植已经挪到${SLOT_LABELS[target]}，现在不打架了`, toastType: 'info' });
    const tab = document.querySelector('.config-tab[data-tab="plant"]');
    if (tab && !tab.disabled) tab.focus({ preventScroll: true });
  }

  /* ------------------------------- clipboard ------------------------------ */

  function legacyCopy(text) {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
    document.body.appendChild(area);
    const previous = document.activeElement;
    area.focus();
    area.select();
    area.setSelectionRange(0, text.length);
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (error) {
      ok = false;
    }
    area.remove();
    if (previous && typeof previous.focus === 'function') previous.focus({ preventScroll: true });
    return ok;
  }

  async function copySvgText() {
    if (gifBusy || copying || svgBusy) return;
    copying = true;
    syncDisabledState();
    try {
      const svg = buildExportSVG(state);
      let ok = false;
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(svg);
          ok = true;
        }
      } catch (error) {
        ok = false;
      }
      if (!ok) ok = legacyCopy(svg);
      if (!ok) throw new Error('clipboard unavailable');
      copied = true;
      window.clearTimeout(copyingTimer);
      copyingTimer = window.setTimeout(() => {
        copied = false;
        syncDisabledState();
      }, 2400);
      showToast('SVG 代码已复制到剪贴板');
    } catch (error) {
      console.error(error);
      showToast('复制失败，请改用“下载 SVG”', 'error');
    } finally {
      copying = false;
      syncDisabledState();
    }
  }

  /* -------------------------------- downloads ------------------------------ */

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.rel = 'noopener';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 6000);
  }

  function downloadSvgFile() {
    if (gifBusy || svgBusy) return;
    svgBusy = true;
    syncDisabledState();
    try {
      const svg = buildExportSVG(state);
      const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
      const filename = `${exportStem()}-${timestampForFile()}.svg`;
      triggerDownload(blob, filename);
      showToast(`SVG 已开始下载（${formatBytes(blob.size)}）`);
    } catch (error) {
      console.error(error);
      showToast('SVG 下载失败，请再试一次', 'error');
    } finally {
      svgBusy = false;
      syncDisabledState();
    }
  }

  function setGifOverlay(visible) {
    dom.renderOverlay.hidden = !visible;
    if (visible) {
      dom.cancelRender.disabled = false;
      dom.cancelRender.textContent = '取消导出';
      dom.cancelRender.focus({ preventScroll: true });
    } else {
      dom.cancelRender.disabled = false;
      dom.cancelRender.textContent = '取消导出';
    }
  }

  function updateRenderProgress(progress, meta) {
    const size = meta.size;
    const rate = meta.rate;
    let title = '正在准备画布';
    let detail = '打开画布，准备逐帧绘制…';
    if (progress.phase === 'palette') {
      title = '正在分析配色';
      detail = `正在分析第 ${Math.min(progress.done, 4)} / 4 个采样画面`;
    } else if (progress.phase === 'frames') {
      title = '正在逐帧绘制';
      const rendered = Math.min(rate.frames, Math.max(0, progress.done - 4));
      detail = `已绘制 ${rendered} / ${rate.frames} 帧 · ${size.width} × ${size.height}`;
    } else if (progress.phase === 'packing') {
      title = '正在封装 GIF';
      detail = `${rate.frames} 帧已就绪 · 正在写入循环信息…`;
    } else if (progress.phase === 'saving') {
      title = '正在保存 GIF';
      detail = progress.detail || `${size.width} × ${size.height} · ${rate.frames} 帧`;
    }
    const percent = Math.max(0, Math.min(100, Math.round((progress.progress || 0) * 100)));
    dom.renderTitle.textContent = title;
    dom.renderDetail.textContent = detail;
    dom.renderProgress.style.width = `${percent}%`;
    dom.renderProgressTrack.setAttribute('aria-valuenow', String(percent));
    dom.renderPercent.textContent = `${percent}%`;
  }

  async function downloadGifFile() {
    if (gifBusy) return;
    const size = byId(GIF_SIZES, exportSizeId);
    const rate = byId(GIF_RATES, exportRateId);
    const snapshot = cloneState(state);
    const controller = new AbortController();
    const meta = { size, rate };
    gifAbort = controller;
    gifBusy = true;
    syncDisabledState();
    setGifOverlay(true);
    updateRenderProgress({ phase: 'palette', done: 0, total: rate.frames + 5, progress: 0 }, meta);
    try {
      const bytes = await renderGif(snapshot, {
        width: size.width,
        height: size.height,
        frameCount: rate.frames,
        frameDelayMs: rate.delay,
        signal: controller.signal,
        onProgress: (progress) => updateRenderProgress(progress, meta),
      });
      if (controller.signal.aborted) throw new DOMException('已取消导出', 'AbortError');
      updateRenderProgress({ phase: 'saving', progress: 1, detail: `${formatBytes(bytes.length)} · ${size.width} × ${size.height} · ${rate.frames} 帧` }, meta);
      await new Promise((resolve) => window.setTimeout(resolve, 120));
      if (controller.signal.aborted) throw new DOMException('已取消导出', 'AbortError');
      const blob = new Blob([bytes], { type: 'image/gif' });
      const filename = `${exportStem()}-${size.width}x${size.height}-${timestampForFile()}.gif`;
      triggerDownload(blob, filename);
      setGifOverlay(false);
      showToast(`GIF 已开始下载（${formatBytes(blob.size)} · ${rate.frames} 帧）`);
    } catch (error) {
      setGifOverlay(false);
      if (error && error.name === 'AbortError') {
        showToast('已取消 GIF 导出', 'info');
      } else {
        console.error(error);
        showToast(`GIF 生成失败：${(error && error.message) || '请再试一次'}`, 'error');
      }
    } finally {
      gifAbort = null;
      gifBusy = false;
      syncDisabledState();
      if (!document.querySelector('dialog[open]')) dom.downloadGifButton.focus({ preventScroll: true });
    }
  }

  function cancelGifExport() {
    if (!gifBusy || !gifAbort) return;
    dom.cancelRender.disabled = true;
    dom.cancelRender.textContent = '正在取消…';
    dom.renderDetail.textContent = '正在收好画笔，马上停下…';
    gifAbort.abort();
  }

  /* -------------------------------- dialogs ------------------------------- */

  function updateModalState() {
    const anyOpen = Boolean(document.querySelector('dialog[open]'));
    document.body.classList.toggle('modal-open', anyOpen);
  }

  function openDialog(dialog) {
    if (!dialog || dialog.open) return;
    lastFocusedBeforeModal = document.activeElement;
    dialog.showModal();
    updateModalState();
  }

  function closeDialog(dialog) {
    if (dialog && dialog.open) dialog.close();
  }

  function openCodeDialog() {
    if (gifBusy) return;
    const svg = buildExportSVG(state);
    dom.codeText.textContent = svg;
    const bytes = new Blob([svg], { type: 'image/svg+xml' }).size;
    dom.codeStats.textContent = ` 当前代码约 ${formatBytes(bytes)}，共 ${svg.split('\n').length} 行。`;
    dom.codeView.scrollTop = 0;
    dom.codeView.scrollLeft = 0;
    dom.codeCopyButton.textContent = copied ? '已复制 ✓' : '复制代码';
    openDialog(dom.codeDialog);
  }

  /* ------------------------------- stage drag ------------------------------ */

  function draggableFromEvent(target) {
    if (!target || typeof target.closest !== 'function') return null;
    const node = target.closest('[data-item]');
    if (!node) return null;
    const part = node.dataset.part;
    if (!DRAGGABLE_PARTS.has(part)) return null;
    return { part, id: node.dataset.item };
  }

  function findPositionedItem(part, id, sourceState) {
    if (part === 'rug') return sourceState.rug;
    const list = part === 'furniture' ? sourceState.furniture : sourceState.decor;
    return list.find((item) => item.id === id) || null;
  }

  function positionForDrag(part, id, x, y, windowSpec) {
    if (part === 'furniture') return constrainFurniturePosition(id, x);
    if (part === 'rug') return constrainRugPosition(id, x);
    return constrainDecorPosition(id, x, y, windowSpec);
  }

  function endSceneDrag(event) {
    if (!drag || (event && event.pointerId !== drag.pointerId)) return;
    const finished = drag;
    drag = null;
    document.body.classList.remove('is-dragging-object');
    dom.sceneCanvas.classList.remove('is-dragging');
    if (!finished.moved) return;
    applyState(finished.working, { tab: finished.part, select: finished.part, preserveTime: true });
    showToast(`${PART_LABELS[finished.part]}已挪到新位置`, 'info');
  }

  function handleScenePointerMove(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const dx = event.clientX - drag.startClientX;
    const dy = event.clientY - drag.startClientY;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    if (event.cancelable) event.preventDefault();
    const position = positionForDrag(drag.part, drag.id, drag.originX + dx * drag.scaleX, drag.originY + dy * drag.scaleY, drag.working.window);
    drag.item.x = position.x;
    drag.item.y = position.y;
    renderStage({ state: drag.working, reset: false });
  }

  function nudgeScenePart(event, node) {
    if (!node) return false;
    const part = node.dataset.part;
    const id = node.dataset.item;
    if (!DRAGGABLE_PARTS.has(part) || !id) return false;
    const vertical = event.key === 'ArrowUp' || event.key === 'ArrowDown';
    if (vertical && part !== 'decor') return false;
    const step = event.shiftKey ? 24 : 8;
    const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
    const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
    if (!dx && !dy) return false;
    const next = cloneState(state);
    const item = findPositionedItem(part, id, next);
    if (!item) return false;
    const position = positionForDrag(part, id, item.x + dx, item.y + dy, next.window);
    if (position.x === item.x && position.y === item.y) return false;
    item.x = position.x;
    item.y = position.y;
    applyState(next, { tab: part, select: part, preserveTime: true });
    const replacement = dom.sceneCanvas.querySelector(`[data-part="${part}"][data-item="${id}"]`);
    if (replacement) replacement.focus({ preventScroll: true });
    return true;
  }

  /* --------------------------------- events -------------------------------- */

  function bindEvents() {
    // Config option buttons are replaced on every state change, so delegate.
    dom.configScroll.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-action]');
      if (!button || gifBusy) return;
      handleOption(button.dataset.action, button.dataset.value, button.dataset.id);
    });

    document.querySelector('.config-tabs').addEventListener('click', (event) => {
      const tab = event.target.closest('.config-tab');
      if (!tab || gifBusy) return;
      activateTab(tab.dataset.tab);
    });

    document.querySelector('.config-tabs').addEventListener('keydown', (event) => {
      const tab = event.target.closest('.config-tab');
      if (!tab || gifBusy) return;
      const tabs = Array.from(document.querySelectorAll('.config-tab'));
      const current = tabs.indexOf(tab);
      let next = null;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (current + 1) % tabs.length;
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (current - 1 + tabs.length) % tabs.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = tabs.length - 1;
      if (next === null) return;
      event.preventDefault();
      activateTab(tabs[next].dataset.tab, { focusTab: true });
    });

    dom.sceneCanvas.addEventListener('pointerdown', (event) => {
      if (gifBusy || (event.pointerType === 'mouse' && event.button !== 0)) return;
      const target = draggableFromEvent(event.target);
      if (!target) return;
      const svg = dom.sceneCanvas.querySelector('svg');
      const item = findPositionedItem(target.part, target.id, state);
      if (!svg || !item) return;
      const rect = svg.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      event.preventDefault();
      selectPart(target.part);
      const working = cloneState(state);
      drag = {
        part: target.part, id: target.id, pointerId: event.pointerId,
        startClientX: event.clientX, startClientY: event.clientY,
        originX: item.x, originY: item.y,
        scaleX: WORLD.width / rect.width, scaleY: WORLD.height / rect.height,
        working, item: findPositionedItem(target.part, target.id, working), moved: false,
      };
      document.body.classList.add('is-dragging-object');
      dom.sceneCanvas.classList.add('is-dragging');
    }, { passive: false });

    window.addEventListener('pointermove', handleScenePointerMove, { passive: false });
    window.addEventListener('pointerup', endSceneDrag);
    window.addEventListener('pointercancel', endSceneDrag);

    dom.sceneCanvas.addEventListener('click', (event) => {
      const part = event.target.closest('[data-part]');
      if (part) selectPart(part.dataset.part);
    });

    dom.sceneCanvas.addEventListener('keydown', (event) => {
      if (event.key.startsWith('Arrow') && nudgeScenePart(event, event.target.closest('[data-item]'))) {
        event.preventDefault();
        return;
      }
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const part = event.target.closest('[data-part]');
      if (!part) return;
      event.preventDefault();
      selectPart(part.dataset.part);
    });

    dom.playButton.addEventListener('click', togglePlayback);
    dom.replayButton.addEventListener('click', restartPlayback);

    dom.timeline.addEventListener('input', () => {
      playing = false;
      stopPlaybackLoop();
      currentTime = Math.min(CYCLE, Math.max(0, Number(dom.timeline.value) || 0));
      paintPlaybackFrame();
      updatePlaybackUI();
    });

    dom.randomButton.addEventListener('click', handleRandom);
    dom.resetButton.addEventListener('click', handleReset);

    dom.sizeChips.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-size]');
      if (!button || gifBusy) return;
      exportSizeId = button.dataset.size;
      savePrefs();
      updateExportUI();
      syncDisabledState();
      button.focus({ preventScroll: true });
    });

    dom.rateChips.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-rate]');
      if (!button || gifBusy) return;
      exportRateId = button.dataset.rate;
      savePrefs();
      updateExportUI();
      syncDisabledState();
      button.focus({ preventScroll: true });
    });

    dom.downloadGifButton.addEventListener('click', downloadGifFile);
    dom.cancelRender.addEventListener('click', cancelGifExport);

    dom.copySvgButton.addEventListener('click', copySvgText);
    dom.codeCopyButton.addEventListener('click', copySvgText);
    dom.downloadSvgButton.addEventListener('click', downloadSvgFile);
    dom.codeDownloadButton.addEventListener('click', downloadSvgFile);
    dom.viewCodeButton.addEventListener('click', openCodeDialog);

    dom.placementNote.addEventListener('click', (event) => {
      if (event.target.closest('#tidyButton')) tidyPlacement();
    });

    dom.presetList.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-action="preset"]');
      if (button && !gifBusy) applyPreset(button.dataset.value);
    });

    dom.helpButton.addEventListener('click', () => openDialog(dom.helpDialog));

    [dom.helpDialog, dom.codeDialog].forEach((dialog) => {
      dialog.addEventListener('click', (event) => {
        if (event.target === dialog) {
          closeDialog(dialog);
          return;
        }
        if (event.target.closest('[data-close-dialog]')) closeDialog(dialog);
      });
      dialog.addEventListener('close', () => {
        updateModalState();
        if (lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === 'function') {
          lastFocusedBeforeModal.focus({ preventScroll: true });
        }
      });
    });

    window.addEventListener('keydown', (event) => {
      if (event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
      if (document.querySelector('dialog[open]')) return;
      const target = event.target;
      if (target && target.closest && target.closest('input, textarea, select, button, a, [contenteditable="true"], [role="button"], [role="tab"]')) return;
      if (event.key === ' ' || event.code === 'Space') {
        event.preventDefault();
        togglePlayback();
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && playing && !rafId) startPlaybackLoop();
    });
  }

  function cacheDom() {
    const pick = (selector) => document.querySelector(selector);
    dom.themeGrid = pick('#themeGrid');
    dom.shapeGrid = pick('#shapeGrid');
    dom.coatGrid = pick('#coatGrid');
    dom.poseGrid = pick('#poseGrid');
    dom.frameSwatches = pick('#frameSwatches');
    dom.frameValue = pick('#frameValue');
    dom.windowSlots = pick('#windowSlots');
    dom.windowSlotValue = pick('#windowSlotValue');
    dom.furnitureGrid = pick('#furnitureGrid');
    dom.furniturePlaced = pick('#furniturePlaced');
    dom.furnitureCountValue = pick('#furnitureCountValue');
    dom.plantGrid = pick('#plantGrid');
    dom.plantSwatches = pick('#plantSwatches');
    dom.plantPaletteValue = pick('#plantPaletteValue');
    dom.plantSlots = pick('#plantSlots');
    dom.plantSlotValue = pick('#plantSlotValue');
    dom.rugGrid = pick('#rugGrid');
    dom.rugSwatches = pick('#rugSwatches');
    dom.rugPaletteValue = pick('#rugPaletteValue');
    dom.decorGrid = pick('#decorGrid');
    dom.decorPlaced = pick('#decorPlaced');
    dom.decorCountValue = pick('#decorCountValue');
    dom.poseValue = pick('#poseValue');
    dom.configScroll = pick('#configScroll');
    dom.saveState = pick('#saveState');

    dom.stageTitle = pick('#stageTitle');
    dom.livePill = pick('#livePill');
    dom.liveLabel = pick('#liveLabel');
    dom.randomButton = pick('#randomButton');
    dom.resetButton = pick('#resetButton');
    dom.helpButton = pick('#helpButton');
    dom.stageTip = pick('#stageTip');
    dom.sceneChip = pick('#sceneChip');
    dom.sceneCanvas = pick('#sceneCanvas');
    dom.playButton = pick('#playButton');
    dom.replayButton = pick('#replayButton');
    dom.timeline = pick('#timeline');
    dom.timeReadout = pick('#timeReadout');
    dom.renderOverlay = pick('#renderOverlay');
    dom.renderTitle = pick('#renderTitle');
    dom.renderDetail = pick('#renderDetail');
    dom.renderProgress = pick('#renderProgress');
    dom.renderProgressTrack = pick('#renderProgressTrack');
    dom.renderPercent = pick('#renderPercent');
    dom.cancelRender = pick('#cancelRender');

    dom.mixDots = pick('#mixDots');
    dom.mixList = pick('#mixList');
    dom.placementNote = pick('#placementNote');
    dom.presetList = pick('#presetList');
    dom.sizeChips = pick('#sizeChips');
    dom.rateChips = pick('#rateChips');
    dom.gifFacts = pick('#gifFacts');
    dom.downloadGifButton = pick('#downloadGifButton');
    dom.gifButtonIcon = pick('#gifButtonIcon');
    dom.gifButtonLabel = pick('#gifButtonLabel');
    dom.gifButtonSub = pick('#gifButtonSub');
    dom.copySvgButton = pick('#copySvgButton');
    dom.copyIcon = pick('#copyIcon');
    dom.copyLabel = pick('#copyLabel');
    dom.downloadSvgButton = pick('#downloadSvgButton');
    dom.svgDownloadIcon = pick('#svgDownloadIcon');
    dom.svgDownloadLabel = pick('#svgDownloadLabel');
    dom.svgSize = pick('#svgSize');
    dom.viewCodeButton = pick('#viewCodeButton');
    dom.helpDialog = pick('#helpDialog');
    dom.codeDialog = pick('#codeDialog');
    dom.codeText = pick('#codeText');
    dom.codeView = pick('#codeView');
    dom.codeStats = pick('#codeStats');
    dom.codeCopyButton = pick('#codeCopyButton');
    dom.codeDownloadButton = pick('#codeDownloadButton');
    dom.toast = pick('#toast');
  }

  function init() {
    cacheDom();
    state = loadState();
    loadPrefs();
    savePrefs();
    playing = !reduceMotion;
    buildExportControls();
    renderPresets();
    bindEvents();
    syncTabs();
    renderConfig();
    renderSummary();
    updateExportUI();
    updatePlaybackUI();
    renderStage({ reset: true });
    updatePlaybackUI();
    syncDisabledState();
    selectedPart = null;
    updateStageChrome();
    if (playing) startPlaybackLoop();
  }

  init();
})();
