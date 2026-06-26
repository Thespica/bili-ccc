// ==UserScript==
// @name         Bilibili Watchlater CC Copier
// @namespace    https://github.com/local/watchlater-cc
// @version      0.1.22
// @description  Copy Bilibili video subtitles from video pages and watch-later lists.
// @author       watchlater-cc
// @match        https://www.bilibili.com/video/*
// @match        https://www.bilibili.com/list/watchlater*
// @match        https://www.bilibili.com/watchlater*
// @match        https://www.bilibili.com/medialist/play/watchlater*
// @connect      api.bilibili.com
// @connect      www.bilibili.com
// @connect      hdslb.com
// @connect      *.hdslb.com
// @grant        GM_addStyle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        GM_setClipboard
// @grant        GM_xmlhttpRequest
// @grant        unsafeWindow
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  const SCRIPT_PREFIX = 'bwcc';
  const API_BASE = 'https://api.bilibili.com';
  const DEFAULT_SHORTCUT = getDefaultShortcut();
  const DEFAULT_LANGUAGE = 'zh';
  const DEFAULT_FORMAT = 'plain';
  const DEFAULT_DEBUG = false;
  const DEFAULT_VIDEO_BUTTON_MODE = 'full';
  const VIDEO_BUTTON_MODES = ['full', 'icon', 'hidden'];
  const VIDEO_BUTTON_MODE_LABELS = {
    full: '显示图标和文字',
    icon: '仅显示图标',
    hidden: '隐藏（仅快捷键）',
  };
  const COPY_DIAGNOSTIC_LIMIT = 160;
  const VIDEO_ENHANCE_DEBOUNCE_MS = 800;
  const VIDEO_FLOATING_FALLBACK_RETRY_LIMIT = 4;
  const WATCHLATER_ENHANCE_DEBOUNCE_MS = 1000;
  const WATCHLATER_CARD_SELECTOR = [
    '.watchlater-list-container > .video-card.video-card--grid',
    '.watchlater-list-container > .video-card',
    '.video-card.video-card--grid',
    '.video-card',
  ].join(',');
  const WATCHLATER_ITEM_SELECTOR = [
    '.watchlater-list-item',
    '.watch-later-list-item',
    '.watchlater-item',
    '.watch-later-item',
    '.video-card.video-card--grid',
    '.video-card',
  ].join(',');
  const WATCHLATER_DELETE_SELECTOR = [
    '[title*="删除"]',
    '[aria-label*="删除"]',
    '[title*="移除"]',
    '[aria-label*="移除"]',
    '[data-title*="删除"]',
    '[data-title*="移除"]',
    '[data-tooltip*="删除"]',
    '[data-tooltip*="移除"]',
    '.watch-later-list-del',
    '.watchlater-list-del',
    '[class*="delete"]',
    '[class*="Delete"]',
    '[class*="remove"]',
    '[class*="Remove"]',
    '[class*="trash"]',
    '[class*="Trash"]',
    'use[href*="delete"]',
    'use[href*="remove"]',
    'use[href*="trash"]',
    'use[xlink\\:href*="delete"]',
    'use[xlink\\:href*="remove"]',
    'use[xlink\\:href*="trash"]',
  ].join(',');
  const BUTTON_ICON = [
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">',
    '<path d="M8 4.75A2.75 2.75 0 0 1 10.75 2h2.5A2.75 2.75 0 0 1 16 4.75V5h1.25A2.75 2.75 0 0 1 20 7.75v10.5A2.75 2.75 0 0 1 17.25 21H6.75A2.75 2.75 0 0 1 4 18.25V7.75A2.75 2.75 0 0 1 6.75 5H8v-.25Zm1.5.25h5v-.25c0-.69-.56-1.25-1.25-1.25h-2.5c-.69 0-1.25.56-1.25 1.25V5Zm-2.75 1.5c-.69 0-1.25.56-1.25 1.25v10.5c0 .69.56 1.25 1.25 1.25h10.5c.69 0 1.25-.56 1.25-1.25V7.75c0-.69-.56-1.25-1.25-1.25H6.75Zm2.75 4.25c0-.41.34-.75.75-.75h3.5a.75.75 0 0 1 0 1.5h-3.5a.75.75 0 0 1-.75-.75Zm0 3.5c0-.41.34-.75.75-.75h5.5a.75.75 0 0 1 0 1.5h-5.5a.75.75 0 0 1-.75-.75Z"></path>',
    '</svg>',
  ].join('');
  let observer = null;
  let observerRoot = null;
  let scheduled = 0;
  let lastUrl = location.href;
  let activeCopy = null;
  let debugEnabled = null;
  let lastWatchlaterScanLogAt = 0;
  let videoToolbarRetryCount = 0;
  let watchlaterRootRetryCount = 0;
  let copySequence = 0;
  const copyDiagnostics = [];

  function init() {
    logDebug('init', {
      href: location.href,
      shortcut: getShortcut(),
      language: getPreferredLanguage(),
      format: getCopyFormat(),
      videoButtonMode: getVideoButtonMode(),
    });
    addStyles();
    registerMenuCommands();
    bindKeyboardShortcut();
    observeDom();
    patchHistory();
    scheduleEnhance();
    setInterval(checkUrlChange, 1200);
  }

  function addStyles() {
    const css = `
      .${SCRIPT_PREFIX}-video-button {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        width: auto;
        height: 32px;
        padding: 0;
        border: 0;
        background: transparent;
        color: #61666d;
        cursor: pointer;
        font: inherit;
        font-size: 14px;
        font-weight: 400;
        line-height: 32px;
        white-space: nowrap;
        appearance: none;
        transition: color .16s ease, opacity .16s ease;
      }

      .${SCRIPT_PREFIX}-video-button-wrap {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex: 0 0 auto;
        height: 32px;
        white-space: nowrap;
      }

      .${SCRIPT_PREFIX}-video-button-wrap--icon {
        width: 32px;
      }

      .${SCRIPT_PREFIX}-video-button-wrap--icon .${SCRIPT_PREFIX}-video-button {
        width: 32px;
        gap: 0;
      }

      .${SCRIPT_PREFIX}-video-button-wrap--floating {
        position: fixed;
        right: 24px;
        bottom: 96px;
        z-index: 2147483640;
        height: 36px;
        padding: 0 14px;
        border-radius: 18px;
        background: #00aeec;
        box-shadow: 0 6px 18px rgba(0, 0, 0, .18);
      }

      .${SCRIPT_PREFIX}-video-button-wrap--floating.${SCRIPT_PREFIX}-video-button-wrap--icon {
        width: 36px;
        padding: 0;
      }

      .${SCRIPT_PREFIX}-video-button-wrap--floating .${SCRIPT_PREFIX}-video-button {
        height: 36px;
        color: #fff;
        font-weight: 500;
        line-height: 36px;
      }

      .${SCRIPT_PREFIX}-video-button-wrap--floating.${SCRIPT_PREFIX}-video-button-wrap--icon .${SCRIPT_PREFIX}-video-button {
        width: 36px;
      }

      .${SCRIPT_PREFIX}-video-button-wrap--floating .${SCRIPT_PREFIX}-video-button:hover,
      .${SCRIPT_PREFIX}-video-button-wrap--floating .${SCRIPT_PREFIX}-video-button:active,
      .${SCRIPT_PREFIX}-video-button-wrap--floating .${SCRIPT_PREFIX}-video-button[data-state="success"],
      .${SCRIPT_PREFIX}-video-button-wrap--floating .${SCRIPT_PREFIX}-video-button[data-state="error"] {
        color: #fff;
      }

      .${SCRIPT_PREFIX}-video-button:hover {
        color: #00aeec;
      }

      .${SCRIPT_PREFIX}-video-button:active {
        color: #008ac5;
      }

      .${SCRIPT_PREFIX}-video-button[disabled] {
        cursor: default;
        opacity: .72;
      }

      .${SCRIPT_PREFIX}-video-button[data-state="success"] {
        color: #2ac864;
      }

      .${SCRIPT_PREFIX}-video-button[data-state="error"] {
        color: #ff6699;
      }

      .${SCRIPT_PREFIX}-watchlater-button svg {
        width: 16px;
        height: 16px;
        fill: currentColor;
        flex: 0 0 auto;
      }

      .${SCRIPT_PREFIX}-video-button svg {
        width: 20px;
        height: 20px;
        flex: 0 0 auto;
        fill: currentColor;
        margin-right: 0 !important;
      }

      .${SCRIPT_PREFIX}-video-button svg path {
        stroke: currentColor;
        stroke-width: .35;
        stroke-linejoin: round;
      }

      .${SCRIPT_PREFIX}-watchlater-button {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 28px;
        height: 28px;
        margin-left: 6px;
        padding: 0;
        border: 0;
        border-radius: 4px;
        background: transparent;
        color: #9499a0;
        cursor: pointer;
        vertical-align: middle;
        appearance: none;
        transition: color .16s ease, background .16s ease;
      }

      .video-card__left > .${SCRIPT_PREFIX}-watchlater-button {
        position: absolute;
        right: 26px;
        bottom: 0;
        width: 18px;
        height: 18px;
        margin: 0;
        border-radius: 3px;
        background: transparent;
        color: #9499a0;
        line-height: 18px;
      }

      .video-card__left > .${SCRIPT_PREFIX}-watchlater-button svg {
        width: 18px;
        height: 18px;
      }

      .video-card__left > .${SCRIPT_PREFIX}-watchlater-button:hover {
        background: transparent;
        color: #00aeec;
      }

      .${SCRIPT_PREFIX}-watchlater-button:hover {
        background: rgba(0, 174, 236, .1);
        color: #00aeec;
      }

      .${SCRIPT_PREFIX}-watchlater-button[disabled] {
        cursor: default;
        opacity: 1;
      }

      .${SCRIPT_PREFIX}-watchlater-button[data-state="loading"],
      .${SCRIPT_PREFIX}-watchlater-button[data-state="loading"]:hover,
      .video-card__left > .${SCRIPT_PREFIX}-watchlater-button[data-state="loading"],
      .video-card__left > .${SCRIPT_PREFIX}-watchlater-button[data-state="loading"]:hover {
        color: #00aeec;
      }

      .${SCRIPT_PREFIX}-watchlater-button[data-state="success"],
      .${SCRIPT_PREFIX}-watchlater-button[data-state="success"]:hover,
      .video-card__left > .${SCRIPT_PREFIX}-watchlater-button[data-state="success"],
      .video-card__left > .${SCRIPT_PREFIX}-watchlater-button[data-state="success"]:hover {
        color: #2ac864;
      }

      .${SCRIPT_PREFIX}-watchlater-button[data-state="error"],
      .${SCRIPT_PREFIX}-watchlater-button[data-state="error"]:hover,
      .video-card__left > .${SCRIPT_PREFIX}-watchlater-button[data-state="error"],
      .video-card__left > .${SCRIPT_PREFIX}-watchlater-button[data-state="error"]:hover {
        color: #ff6699;
      }

      .${SCRIPT_PREFIX}-toast {
        position: fixed;
        left: 50%;
        top: 72px;
        z-index: 2147483641;
        max-width: min(520px, calc(100vw - 32px));
        padding: 10px 14px;
        border-radius: 6px;
        background: rgba(24, 25, 28, .92);
        color: #fff;
        box-shadow: 0 8px 28px rgba(0, 0, 0, .2);
        font-size: 14px;
        line-height: 1.45;
        opacity: 0;
        pointer-events: none;
        transform: translate(-50%, -8px);
        transition: opacity .18s ease, transform .18s ease;
      }

      .${SCRIPT_PREFIX}-toast[data-show="true"] {
        opacity: 1;
        transform: translate(-50%, 0);
      }

      .${SCRIPT_PREFIX}-shortcut-mask {
        position: fixed;
        inset: 0;
        z-index: 2147483642;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 24px;
        background: rgba(24, 25, 28, .42);
      }

      .${SCRIPT_PREFIX}-shortcut-dialog {
        width: min(420px, calc(100vw - 48px));
        padding: 22px;
        border-radius: 8px;
        background: #fff;
        color: #18191c;
        box-shadow: 0 18px 54px rgba(0, 0, 0, .26);
        font-size: 14px;
        line-height: 1.5;
      }

      .${SCRIPT_PREFIX}-shortcut-dialog h2 {
        margin: 0 0 14px;
        font-size: 18px;
        font-weight: 600;
        line-height: 1.35;
      }

      .${SCRIPT_PREFIX}-shortcut-current {
        display: flex;
        align-items: center;
        justify-content: center;
        min-height: 46px;
        margin: 0 0 14px;
        padding: 0 12px;
        border: 1px solid #e3e5e7;
        border-radius: 6px;
        background: #f6f7f8;
        color: #00aeec;
        font-size: 20px;
        font-weight: 600;
      }

      .${SCRIPT_PREFIX}-shortcut-hint {
        margin: 0 0 18px;
        color: #61666d;
      }

      .${SCRIPT_PREFIX}-shortcut-actions {
        display: flex;
        justify-content: flex-end;
        gap: 10px;
      }

      .${SCRIPT_PREFIX}-shortcut-actions button {
        min-width: 72px;
        height: 32px;
        padding: 0 12px;
        border: 1px solid #e3e5e7;
        border-radius: 4px;
        background: #fff;
        color: #18191c;
        cursor: pointer;
      }

      .${SCRIPT_PREFIX}-shortcut-actions button:hover {
        border-color: #00aeec;
        color: #00aeec;
      }
    `;

    if (typeof GM_addStyle === 'function') {
      GM_addStyle(css);
      return;
    }

    const style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);
  }

  function registerMenuCommands() {
    if (typeof GM_registerMenuCommand !== 'function') {
      return;
    }

    GM_registerMenuCommand(`设置复制字幕快捷键（当前：${formatShortcutForDisplay(getShortcut()) || '已禁用'}）`, () => {
      openShortcutCaptureDialog();
    });

    GM_registerMenuCommand(`设置字幕语言优先级（当前：${getPreferredLanguage()}）`, () => {
      const next = prompt('输入语言关键字，例如 zh、en、ja。脚本会优先选择 lan 或 lan_doc 匹配的字幕。', getPreferredLanguage());
      if (next === null) {
        return;
      }

      const language = next.trim() || DEFAULT_LANGUAGE;
      setValue('language', language);
      alert(`已优先选择 ${language}`);
    });

    GM_registerMenuCommand(`设置复制格式（当前：${getCopyFormat()}）`, () => {
      const next = prompt('输入 plain、srt 或 json。', getCopyFormat());
      if (next === null) {
        return;
      }

      const format = next.trim().toLowerCase();
      if (!['plain', 'srt', 'json'].includes(format)) {
        alert('格式只能是 plain、srt 或 json。');
        return;
      }

      setValue('format', format);
      alert(`已设置为 ${format}`);
    });

    GM_registerMenuCommand(`设置单个视频页复制按钮（当前：${getVideoButtonModeLabel(getVideoButtonMode())}）`, () => {
      const next = prompt(
        [
          '选择单个视频页复制按钮：',
          '1. 显示图标和文字',
          '2. 仅显示图标',
          '3. 隐藏（仅快捷键）',
          '',
          '也可以输入 full、icon 或 hidden。',
        ].join('\n'),
        getVideoButtonMode()
      );
      if (next === null) {
        return;
      }

      const mode = normalizeVideoButtonMode(next);
      if (!mode) {
        alert('只能选择 1、2、3，或输入 full、icon、hidden。');
        return;
      }

      setValue('videoButtonMode', mode);
      enhanceVideoPage();
      alert(`单个视频页复制按钮已设置为：${getVideoButtonModeLabel(mode)}。刷新页面后菜单文案会更新。`);
    });

    GM_registerMenuCommand(`调试记录：${isDebugEnabled() ? '开' : '关'}`, () => {
      const next = !isDebugEnabled();
      setValue('debug', String(next));
      debugEnabled = next;
      if (next) {
        copyDiagnostics.length = 0;
        copySequence = 0;
      }
      alert(`调试记录已${next ? '开启，已清空旧记录' : '关闭'}。刷新页面后菜单文案会更新。`);
    });

    GM_registerMenuCommand('调试：复制调试信息', async () => {
      await copyRecentCopyDiagnostics();
    });
  }

  function openShortcutCaptureDialog() {
    document.querySelector(`.${SCRIPT_PREFIX}-shortcut-mask`)?.remove();

    if (!document.body) {
      alert('页面还没准备好，请稍后再设置快捷键。');
      return;
    }

    const mask = document.createElement('div');
    mask.className = `${SCRIPT_PREFIX}-shortcut-mask`;
    mask.tabIndex = -1;

    const dialog = document.createElement('div');
    dialog.className = `${SCRIPT_PREFIX}-shortcut-dialog`;
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-label', '设置复制字幕快捷键');

    const title = document.createElement('h2');
    title.textContent = '设置复制字幕快捷键';

    const current = document.createElement('div');
    current.className = `${SCRIPT_PREFIX}-shortcut-current`;
    current.textContent = formatShortcutForDisplay(getShortcut()) || '已禁用';

    const hint = document.createElement('p');
    hint.className = `${SCRIPT_PREFIX}-shortcut-hint`;
    hint.textContent = isApplePlatform()
      ? '直接按新的组合键。Command 和 Option 会自动识别；Esc 取消，Delete 清空。'
      : '直接按新的组合键。Esc 取消，Backspace 或 Delete 清空。';

    const actions = document.createElement('div');
    actions.className = `${SCRIPT_PREFIX}-shortcut-actions`;

    const clearButton = document.createElement('button');
    clearButton.type = 'button';
    clearButton.textContent = '清空';

    const cancelButton = document.createElement('button');
    cancelButton.type = 'button';
    cancelButton.textContent = '取消';

    actions.append(clearButton, cancelButton);
    dialog.append(title, current, hint, actions);
    mask.appendChild(dialog);

    function closeDialog() {
      window.removeEventListener('keydown', handleShortcutCapture, true);
      mask.remove();
    }

    function saveShortcut(shortcut) {
      setValue('shortcut', shortcut);
      updateVideoButtonDisplay();
      closeDialog();
      showToast(shortcut ? `快捷键已设置为 ${formatShortcutForDisplay(shortcut)}` : '已禁用快捷键');
    }

    function handleShortcutCapture(event) {
      if (event.isComposing || event.repeat) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation?.();

      const key = normalizeEventKey(event);
      if (key === 'Escape') {
        closeDialog();
        return;
      }
      if (key === 'Backspace' || key === 'Delete') {
        saveShortcut('');
        return;
      }

      const shortcut = normalizeKeyboardEvent(event);
      if (!hasShortcutPrimaryKey(shortcut)) {
        current.textContent = formatShortcutForDisplay(shortcut) || '继续按一个字母或功能键';
        return;
      }

      saveShortcut(shortcut);
    }

    clearButton.addEventListener('click', () => saveShortcut(''));
    cancelButton.addEventListener('click', closeDialog);
    mask.addEventListener('click', event => {
      if (event.target === mask) {
        closeDialog();
      }
    });

    document.body.appendChild(mask);
    window.addEventListener('keydown', handleShortcutCapture, true);
    mask.focus();
  }

  function isShortcutCaptureOpen() {
    return Boolean(document.querySelector(`.${SCRIPT_PREFIX}-shortcut-mask`));
  }

  function bindKeyboardShortcut() {
    document.addEventListener(
      'keydown',
      event => {
        if (isShortcutCaptureOpen()) {
          return;
        }

        if (event.defaultPrevented || isEditableTarget(event.target)) {
          return;
        }
        if (event.repeat || event.isComposing) {
          return;
        }

        const shortcut = getShortcut();
        if (!shortcut || normalizeKeyboardEvent(event) !== shortcut) {
          return;
        }

        event.preventDefault();
        copyCurrentPageSubtitles();
      },
      true
    );
  }

  function observeDom() {
    if (!document.body) {
      window.addEventListener('DOMContentLoaded', observeDom, { once: true });
      return;
    }

    if (observer) {
      observer.disconnect();
    }

    const watchlater = isWatchlaterPage();
    const watchlaterRoot = watchlater ? getWatchlaterRoot() : null;
    const root = watchlater
      ? watchlaterRoot || document.querySelector('#app') || document.body
      : document.body;

    observer = new MutationObserver(() => {
      if (scheduled) {
        return;
      }

      if (!isWatchlaterPage()) {
        scheduleEnhance();
        return;
      }

      const currentRoot = getWatchlaterRoot();
      if (currentRoot && observerRoot !== currentRoot) {
        observeDom();
      }

      scheduleEnhance();
    });
    observerRoot = root;
    observer.observe(root, {
      childList: true,
      subtree: watchlater && Boolean(watchlaterRoot),
    });
    logDebug('observer configured', {
      root: root === document.body ? 'body' : getElementPath(root),
      subtree: watchlater && Boolean(watchlaterRoot),
      href: location.href,
    });
  }

  function patchHistory() {
    ['pushState', 'replaceState'].forEach(method => {
      const original = history[method];
      if (typeof original !== 'function') {
        return;
      }

      history[method] = function patchedHistoryMethod() {
        const result = original.apply(this, arguments);
        checkUrlChange();
        return result;
      };
    });

    window.addEventListener('popstate', checkUrlChange);
    window.addEventListener('hashchange', checkUrlChange);
  }

  function checkUrlChange() {
    if (location.href === lastUrl) {
      return;
    }

    lastUrl = location.href;
    videoToolbarRetryCount = 0;
    watchlaterRootRetryCount = 0;
    logDebug('url changed', { href: location.href });
    observeDom();
    scheduleEnhance();
  }

  function scheduleEnhance(delay) {
    if (scheduled) {
      return;
    }

    const actualDelay =
      typeof delay === 'number'
        ? delay
        : isWatchlaterPage()
          ? WATCHLATER_ENHANCE_DEBOUNCE_MS
          : VIDEO_ENHANCE_DEBOUNCE_MS;

    scheduled = window.setTimeout(() => {
      scheduled = 0;
      enhancePage();
    }, actualDelay);
  }

  function enhancePage() {
    enhanceVideoPage();
    enhanceWatchlaterList();
  }

  function enhanceVideoPage() {
    const shouldShow = isVideoLikePage() && getVideoButtonMode() !== 'hidden';
    const existingWrap = document.querySelector(`.${SCRIPT_PREFIX}-video-button-wrap`);
    const existingLooseButton = findLooseVideoButton();

    if (!shouldShow) {
      existingWrap?.remove();
      existingLooseButton?.remove();
      return;
    }

    const anchor = findVideoToolbarAnchor();
    if (!anchor?.parentElement) {
      videoToolbarRetryCount += 1;
      const wrapper = existingWrap || createVideoToolbarButtonWrap();
      if (shouldUseFloatingVideoButtonFallback()) {
        placeFloatingVideoButton(wrapper);
        updateVideoButtonDisplay();
        scheduleEnhance(Math.min(3000, 500 + videoToolbarRetryCount * 150));
        logDebug('video toolbar anchor not found, floating fallback used', {
          retry: videoToolbarRetryCount,
          href: location.href,
        });
        return;
      }

      wrapper.remove();
      existingLooseButton?.remove();
      scheduleEnhance(Math.min(3000, 500 + videoToolbarRetryCount * 150));
      logDebug('video toolbar anchor not found, retry scheduled', {
        retry: videoToolbarRetryCount,
        href: location.href,
      });
      return;
    }

    videoToolbarRetryCount = 0;
    const wrapper = existingWrap || createVideoToolbarButtonWrap();
    placeVideoToolbarButton(wrapper, anchor);
    updateVideoButtonDisplay();
  }

  function createVideoToolbarButtonWrap() {
    const wrapper = document.createElement('div');
    wrapper.className = `${SCRIPT_PREFIX}-video-button-wrap`;

    const existingLooseButton = findLooseVideoButton();
    const button = existingLooseButton || document.createElement('button');
    button.type = 'button';
    button.className = `${SCRIPT_PREFIX}-video-button`;
    if (!button.dataset.bwccBound) {
      button.innerHTML = `${BUTTON_ICON}<span class="${SCRIPT_PREFIX}-video-button-label"></span>`;
      button.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();
        copyCurrentPageSubtitles(button);
      });
      button.dataset.bwccBound = 'true';
    }

    wrapper.appendChild(button);
    return wrapper;
  }

  function placeVideoToolbarButton(wrapper, anchor) {
    wrapper.classList.remove(`${SCRIPT_PREFIX}-video-button-wrap--floating`);
    wrapper.classList.add('video-toolbar-right-item');
    if (wrapper.nextElementSibling !== anchor) {
      anchor.insertAdjacentElement('beforebegin', wrapper);
    }
  }

  function placeFloatingVideoButton(wrapper) {
    wrapper.classList.remove('video-toolbar-right-item');
    wrapper.classList.add(`${SCRIPT_PREFIX}-video-button-wrap--floating`);
    if (wrapper.parentElement !== document.body) {
      document.body.appendChild(wrapper);
    }
  }

  function shouldUseFloatingVideoButtonFallback() {
    return isWatchlaterPlaybackPage() || videoToolbarRetryCount >= VIDEO_FLOATING_FALLBACK_RETRY_LIMIT;
  }

  function findLooseVideoButton() {
    return Array.from(document.querySelectorAll(`.${SCRIPT_PREFIX}-video-button`)).find(button => {
      return !button.closest(`.${SCRIPT_PREFIX}-video-button-wrap`);
    });
  }

  function findVideoToolbarAnchor() {
    const candidates = [
      { selector: '#arc_toolbar_report .video-toolbar-right .video-tool-more' },
      { selector: '.arc_toolbar_report .video-toolbar-right .video-tool-more' },
      { selector: '.video-toolbar-right .video-tool-more' },
      { selector: '#arc_toolbar_report .video-toolbar-right [class*="tool-more"]' },
      { selector: '.arc_toolbar_report .video-toolbar-right [class*="tool-more"]' },
      { selector: '.video-toolbar-right [class*="tool-more"]' },
      { selector: '#arc_toolbar_report .video-toolbar-right > *:last-child', requireVisible: true },
      { selector: '.arc_toolbar_report .video-toolbar-right > *:last-child', requireVisible: true },
      { selector: '.video-toolbar-right > *:last-child', requireVisible: true },
      { selector: '[class*="toolbar-right"] > *:last-child', requireVisible: true },
    ];

    for (const candidate of candidates) {
      const element = document.querySelector(candidate.selector);
      if (
        element instanceof Element &&
        !element.closest(`.${SCRIPT_PREFIX}-video-button-wrap`) &&
        (!candidate.requireVisible || isElementVisible(element))
      ) {
        return element;
      }
    }

    return null;
  }

  function enhanceWatchlaterList() {
    if (!isWatchlaterPage()) {
      return;
    }

    const root = getWatchlaterRoot();
    if (!root) {
      if (watchlaterRootRetryCount < 30) {
        watchlaterRootRetryCount += 1;
        scheduleEnhance(Math.min(3000, 500 + watchlaterRootRetryCount * 100));
      }
      return;
    }

    watchlaterRootRetryCount = 0;
    if (observerRoot !== root) {
      observeDom();
    }

    cleanupMisplacedWatchlaterButtons();
    enhanceWatchlaterListFromDom();
  }

  function enhanceWatchlaterListFromDom() {
    const cards = collectVisibleWatchlaterCards();

    let added = 0;
    cards.forEach(card => {
      const identity = extractVideoIdentityFromCard(card);
      if (!identity.bvid && !identity.aid) {
        return;
      }

      const existingButton = findWatchlaterButton(card);
      if (existingButton) {
        refreshWatchlaterButtonIdentity(existingButton, identity);
        return;
      }

      insertWatchlaterButton(card, identity);
      added += 1;
    });

    maybeLogWatchlaterScan('dom scan', {
      cards: cards.length,
      added,
      href: location.href,
    });

    return added;
  }

  function collectVisibleWatchlaterCards() {
    const root = getWatchlaterRoot();
    if (!root) {
      return [];
    }

    const seen = new Set();
    const cards = [];

    root.querySelectorAll(WATCHLATER_CARD_SELECTOR).forEach(element => {
      const card = findWatchlaterCard(element);
      if (!card || seen.has(card) || !isElementVisible(card)) {
        return;
      }
      seen.add(card);
      cards.push(card);
    });

    return cards;
  }

  function extractVideoIdentityFromCard(card) {
    const links = Array.from(card.querySelectorAll('a[href]'));
    const titleLink =
      card.querySelector('.bili-video-card__title a[href], .video-card__right a.title[href], a.title[href]') ||
      links.find(link => normalizeText(link.textContent || '').length > 4);
    const titleIdentity = extractVideoIdentityFromElement(titleLink);
    const identityLink = titleIdentity.bvid || titleIdentity.aid
      ? titleLink
      : links.find(link => {
          const identity = extractVideoIdentityFromElement(link);
          return identity.bvid || identity.aid;
        });
    const identity = extractVideoIdentityFromElement(identityLink || card);
    const title = normalizeText(titleLink?.getAttribute('title') || titleLink?.textContent || identity.title || '');

    return normalizeVideoIdentity({
      ...identity,
      title,
    });
  }

  function insertWatchlaterButton(item, identity) {
    const card = findWatchlaterCard(item) || item;
    if (hasWatchlaterButton(card, identity)) {
      return;
    }

    const button = createWatchlaterButton(identity);
    const anchor = findDeleteControl(card);
    if (anchor?.parentElement) {
      insertNearWatchlaterDeleteControl(anchor, button);
      logDebug('watchlater button inserted after delete control', {
        identity: summarizeIdentity(identity),
        itemClass: card.className,
      });
      return;
    }

    const operationArea = findOperationArea(card);
    operationArea.appendChild(button);
    logDebug('watchlater button appended to operation area', {
      identity: summarizeIdentity(identity),
      itemClass: card.className,
      operationClass: operationArea.className,
    });
  }

  function insertAfterControl(control, button) {
    const target = normalizeClickableControl(control);
    target.insertAdjacentElement('afterend', button);
  }

  function insertNearWatchlaterDeleteControl(control, button) {
    const cardLeft = control.closest('.video-card__left');
    if (cardLeft) {
      if (getComputedStyle(cardLeft).position === 'static') {
        cardLeft.style.position = 'relative';
      }
      cardLeft.appendChild(button);
      return;
    }

    insertAfterControl(control, button);
  }

  function createWatchlaterButton(identity) {
    const normalized = normalizeVideoIdentity(identity);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `${SCRIPT_PREFIX}-watchlater-button`;
    applyWatchlaterButtonIdentity(button, normalized);
    button.title = '复制字幕';
    button.setAttribute('aria-label', '复制字幕');
    button.innerHTML = BUTTON_ICON;
    button.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      const context = createCopyContext('watchlater-button', button);
      const identity = resolveWatchlaterButtonIdentity(button, context);
      copyVideoIdentitySubtitles(identity, button, context);
    });
    return button;
  }

  function findWatchlaterButton(item) {
    return item.querySelector(`.${SCRIPT_PREFIX}-watchlater-button`);
  }

  function refreshWatchlaterButtonIdentity(button, identity) {
    const next = normalizeVideoIdentity(identity);
    const previousKey = button.dataset.videoKey || '';
    const nextKey = getIdentityKey(next);

    applyWatchlaterButtonIdentity(button, next);

    if (previousKey && nextKey && previousKey !== nextKey) {
      logDebug('watchlater button identity refreshed', {
        previousKey,
        next: summarizeIdentity(next),
      });
    }
  }

  function resolveWatchlaterButtonIdentity(button, context) {
    const stored = getWatchlaterButtonStoredIdentity(button);
    const card = findWatchlaterCard(button) || button.closest(WATCHLATER_ITEM_SELECTOR);
    const current = card ? extractVideoIdentityFromCard(card) : null;

    if (current?.bvid || current?.aid) {
      const storedKey = getIdentityKey(stored);
      const currentKey = getIdentityKey(current);
      if (storedKey && currentKey && storedKey !== currentKey) {
        logWarn('watchlater button stored identity mismatch, using current card identity', {
          stored: summarizeIdentity(stored),
          current: summarizeIdentity(current),
        });
      }
      applyWatchlaterButtonIdentity(button, current);
      traceCopy(context, 'watchlater button identity resolved', {
        stored: summarizeIdentity(stored),
        current: summarizeIdentity(current),
        used: summarizeIdentity(current),
        card: describeWatchlaterCardForDiagnostics(card),
      });
      return current;
    }

    traceCopy(context, 'watchlater button identity resolved from stored data', {
      stored: summarizeIdentity(stored),
      card: describeWatchlaterCardForDiagnostics(card),
    });
    return stored;
  }

  function getWatchlaterButtonStoredIdentity(button) {
    return normalizeVideoIdentity({
      bvid: button?.dataset?.bvid || '',
      aid: button?.dataset?.aid || 0,
      cid: button?.dataset?.cid || 0,
      title: button?.dataset?.videoTitle || '',
    });
  }

  function applyWatchlaterButtonIdentity(button, identity) {
    const normalized = normalizeVideoIdentity(identity);
    setDatasetValue(button, 'bvid', normalized.bvid);
    setDatasetValue(button, 'aid', normalized.aid ? String(normalized.aid) : '');
    setDatasetValue(button, 'cid', normalized.cid ? String(normalized.cid) : '');
    setDatasetValue(button, 'videoTitle', normalized.title);
    setDatasetValue(button, 'videoKey', getIdentityKey(normalized));
  }

  function setDatasetValue(element, key, value) {
    const text = String(value || '').trim();
    if (text) {
      element.dataset[key] = text;
      return;
    }
    delete element.dataset[key];
  }

  function cleanupMisplacedWatchlaterButtons() {
    const root = getWatchlaterRoot();
    document.querySelectorAll(`.${SCRIPT_PREFIX}-watchlater-button`).forEach(button => {
      if (root && !root.contains(button)) {
        logDebug('remove watchlater button outside list root', {
          parentClass: String(button.parentElement?.className || ''),
          href: location.href,
        });
        button.remove();
        return;
      }

      if (button.closest('.bili-card-watch-later, .bili-card-watch-later__btn')) {
        logDebug('remove hidden overlay watchlater button', {
          parentClass: String(button.parentElement?.className || ''),
          href: location.href,
        });
        button.remove();
        return;
      }

      const rect = button.getBoundingClientRect();
      if (button.closest('.video-card') && rect.width === 0 && rect.height === 0) {
        logDebug('remove zero-size watchlater button', {
          parentClass: String(button.parentElement?.className || ''),
          href: location.href,
        });
        button.remove();
        return;
      }

      const strictHeader = button.closest('header, nav, .bili-header, .international-header, .mini-header, [class*="navbar"], [class*="nav-bar"]');
      const looseHeader = button.closest('[class*="header"], [class*="Header"]');
      const looseHeaderRect = looseHeader?.getBoundingClientRect();
      const isTopLooseHeader = looseHeaderRect && looseHeaderRect.bottom <= 180;

      if (!strictHeader && !isTopLooseHeader) {
        return;
      }

      logDebug('remove misplaced watchlater button', {
        parentClass: String(button.parentElement?.className || ''),
        href: location.href,
      });
      button.remove();
    });
  }

  function findWatchlaterCard(element) {
    if (!(element instanceof Element)) {
      return null;
    }

    const root = getWatchlaterRoot();
    const card = element.closest('.video-card.video-card--grid, .video-card');
    if (!card || (root && !root.contains(card))) {
      return null;
    }

    return card;
  }

  function hasWatchlaterButton(item, identity) {
    const key = getIdentityKey(identity);
    if (key && item.querySelector(`.${SCRIPT_PREFIX}-watchlater-button[data-video-key="${key}"]`)) {
      return true;
    }
    if (identity.bvid && item.querySelector(`.${SCRIPT_PREFIX}-watchlater-button[data-bvid="${identity.bvid}"]`)) {
      return true;
    }
    if (identity.aid && item.querySelector(`.${SCRIPT_PREFIX}-watchlater-button[data-aid="${identity.aid}"]`)) {
      return true;
    }
    return Boolean(item.querySelector(`.${SCRIPT_PREFIX}-watchlater-button`));
  }

  function getIdentityKey(identity) {
    const normalized = normalizeVideoIdentity(identity);
    return normalized.bvid || (normalized.aid ? `av${normalized.aid}` : '');
  }

  function normalizeVideoIdentity(source) {
    return {
      bvid: source?.bvid || extractBvid(source?.href || source?.url || ''),
      aid: Number(source?.aid || source?.oid || extractAid(source?.href || source?.url || '') || 0),
      cid: Number(source?.cid || 0),
      title: String(source?.title || '').trim(),
      subtitles: Array.isArray(source?.subtitles) ? source.subtitles : [],
      subtitlesTrusted: Boolean(source?.subtitlesTrusted),
    };
  }

  function extractVideoIdentityFromElement(element) {
    const href = element?.href || element?.getAttribute?.('href') || '';
    const hostElement = element?.closest?.('[data-bvid], [data-aid], [data-oid], [bvid], [aid], [oid]') || element;
    const title =
      element?.getAttribute?.('title') ||
      element?.getAttribute?.('aria-label') ||
      element?.textContent ||
      '';

    return normalizeVideoIdentity({
      href,
      bvid:
        element?.dataset?.bvid ||
        hostElement?.dataset?.bvid ||
        element?.getAttribute?.('bvid') ||
        hostElement?.getAttribute?.('bvid') ||
        '',
      aid:
        element?.dataset?.aid ||
        element?.dataset?.oid ||
        hostElement?.dataset?.aid ||
        hostElement?.dataset?.oid ||
        element?.getAttribute?.('aid') ||
        element?.getAttribute?.('oid') ||
        hostElement?.getAttribute?.('aid') ||
        hostElement?.getAttribute?.('oid') ||
        0,
      title,
    });
  }

  function maybeLogWatchlaterScan(label, payload) {
    if (!isDebugEnabled()) {
      return;
    }

    const now = Date.now();
    const shouldLog = payload?.added > 0 || now - lastWatchlaterScanLogAt > 5000;
    if (!shouldLog) {
      return;
    }

    lastWatchlaterScanLogAt = now;
    logDebug(`watchlater ${label}`, payload);
  }

  function findDeleteControl(item) {
    const selectorHits = Array.from(item.querySelectorAll(WATCHLATER_DELETE_SELECTOR));
    for (const hit of selectorHits) {
      const control = normalizeClickableControl(hit);
      if (control instanceof Element && isElementVisible(control) && isDeleteControl(control)) {
        return control;
      }
    }

    const candidates = item.querySelectorAll('button, a, [role="button"]');
    for (const candidate of candidates) {
      if (isElementVisible(candidate) && isDeleteControl(candidate)) {
        return normalizeClickableControl(candidate);
      }
    }

    return null;
  }

  function isDeleteControl(element) {
    return /删除|移除|移出|trash|delete|remove/i.test(getElementSignal(element));
  }

  function getElementSignal(element) {
    if (!(element instanceof Element)) {
      return '';
    }

    const useHrefs = Array.from(element.querySelectorAll?.('use') || [])
      .map(use => use.getAttribute('href') || use.getAttribute('xlink:href') || '')
      .join(' ');

    return [
      element.getAttribute('title'),
      element.getAttribute('aria-label'),
      element.getAttribute('data-title'),
      element.getAttribute('data-tooltip'),
      element.getAttribute('data-v-clipboard'),
      element.dataset?.tooltip,
      element.className,
      element.id,
      useHrefs,
      element.textContent,
    ]
      .filter(Boolean)
      .join(' ');
  }

  function normalizeClickableControl(element) {
    return element.closest('button,a') || element;
  }

  function findOperationArea(item) {
    const candidates = [
      '.video-card__left',
      '[class*="operate"]',
      '[class*="operation"]',
      '[class*="action"]',
      '[class*="toolbar"]',
      '[class*="control"]',
    ];

    const area = item.querySelector(candidates.join(','));
    if (area) {
      return area;
    }

    return item;
  }

  async function copyCurrentPageSubtitles(button) {
    if (!isVideoLikePage()) {
      showToast('当前页面没有可识别的视频。');
      return;
    }

    const context = createCopyContext('current-page', button);
    await runCopy(async () => {
      const identity = await getCurrentVideoIdentity(context);
      traceCopy(context, 'current page identity resolved', {
        identity: summarizeIdentity(identity),
      });
      return copyVideoSubtitles(identity, context);
    }, button, context);
  }

  async function copyVideoIdentitySubtitles(identity, button, context = createCopyContext('explicit-video', button, identity)) {
    await runCopy(async () => {
      traceCopy(context, 'explicit identity received', {
        identity: summarizeIdentity(identity),
      });
      return copyVideoSubtitles(identity, context);
    }, button, context);
  }

  async function runCopy(task, button, context) {
    if (activeCopy) {
      traceCopy(context, 'copy blocked by active copy');
      showToast('正在复制上一条字幕，请稍候。');
      return activeCopy;
    }

    setButtonState(button, 'loading');
    showToast('正在读取字幕...');
    traceCopy(context, 'copy start', {
      button: describeCopyButton(button),
    });
    logDebug('copy start', {
      buttonClass: button?.className || '',
      href: location.href,
    });

    activeCopy = Promise.resolve()
      .then(task)
      .then(result => {
        setButtonState(button, 'success');
        showToast(`已复制字幕：${result.title || result.bvid}（${result.lineCount} 行）`);
        traceCopy(context, 'copy success', result);
        logDebug('copy success', result);
        return result;
      })
      .catch(error => {
        setButtonState(button, 'error');
        traceCopy(context, 'copy failed', {
          message: error?.message || String(error),
          stack: String(error?.stack || '').slice(0, 1000),
        });
        logWarn('copy failed', {
          message: error?.message || String(error),
          stack: error?.stack,
        });
        showToast(`复制失败：${toReadableError(error)}`);
      })
      .finally(() => {
        activeCopy = null;
        if (button) {
          setTimeout(() => setButtonState(button, 'idle'), 1600);
        }
      });

    return activeCopy;
  }

  async function copyVideoSubtitles(identity, context) {
    traceCopy(context, 'ensure identity input', {
      identity: summarizeIdentity(identity),
    });
    identity = await ensureVideoIdentity(identity, context);
    traceCopy(context, 'ensure identity output', {
      identity: summarizeIdentity(identity),
    });
    logDebug('copy identity resolved', summarizeIdentity(identity));

    if (!identity?.bvid && !identity?.aid) {
      throw new Error('未识别到视频编号');
    }
    if (!identity.cid) {
      throw new Error('未识别到分 P 信息');
    }

    const subtitle = await getBestSubtitle(identity, context);
    traceCopy(context, 'subtitle selected', {
      subtitle: summarizeSubtitle(subtitle),
    });
    logDebug('subtitle selected', summarizeSubtitle(subtitle));
    const subtitleUrl = normalizeSubtitleUrl(subtitle.subtitle_url || subtitle.url);
    const subtitlePayload = await requestJson(subtitleUrl, context);
    const body = extractSubtitleBody(subtitlePayload);
    if (!body.length) {
      throw new Error('字幕内容为空');
    }

    const text = formatSubtitleBody(body, getCopyFormat());
    logDebug('subtitle body formatted', {
      lineCount: body.length,
      format: getCopyFormat(),
      textLength: text.length,
      url: sanitizeUrl(subtitleUrl),
    });
    traceCopy(context, 'subtitle body formatted', {
      lineCount: body.length,
      format: getCopyFormat(),
      textLength: text.length,
      url: sanitizeUrl(subtitleUrl),
      firstLine: body[0]?.content || '',
    });
    await writeClipboard(text);

    return {
      bvid: identity.bvid,
      title: identity.title,
      lineCount: body.length,
    };
  }

  async function getCurrentVideoIdentity(context) {
    const initial = getInitialState();
    const url = new URL(location.href);
    let bvid =
      extractBvid(location.href) ||
      extractBvid(document.querySelector('link[rel="canonical"]')?.href || '') ||
      initial?.bvid ||
      initial?.videoData?.bvid;
    const initialBvid = initial?.bvid || initial?.videoData?.bvid || '';
    const initialAid = Number(initial?.aid || initial?.videoData?.aid || 0);
    const urlAid = Number(url.searchParams.get('aid') || url.searchParams.get('oid') || extractAid(location.href) || 0);
    const initialMatchesTarget =
      (bvid && initialBvid && initialBvid === bvid) ||
      (!bvid && urlAid && initialAid && initialAid === urlAid);

    if (bvid && initialBvid && initialBvid !== bvid) {
      traceCopy(context, 'initial state video mismatch', {
        targetBvid: bvid,
        initialBvid,
      });
      logWarn('initial state video mismatch, ignoring initial video fields', {
        targetBvid: bvid,
        initialBvid,
      });
    }

    const p = Number(url.searchParams.get('p') || (initialMatchesTarget ? initial?.p || initial?.videoData?.p : 0) || 1);
    const pages = initialMatchesTarget ? initial?.videoData?.pages || initial?.pages || [] : [];
    const page = pages[Math.max(0, p - 1)] || pages[0];
    let cid = Number(url.searchParams.get('cid') || (initialMatchesTarget ? initial?.cid || initial?.videoData?.cid || page?.cid : 0) || 0);
    let aid = Number(url.searchParams.get('aid') || url.searchParams.get('oid') || (initialMatchesTarget ? initial?.aid || initial?.videoData?.aid : 0) || 0);
    let title = initialMatchesTarget
      ? initial?.videoData?.title || document.title.replace(/_哔哩哔哩_bilibili$/, '').trim()
      : document.title.replace(/_哔哩哔哩_bilibili$/, '').trim();
    let subtitles = initialMatchesTarget ? extractKnownSubtitles(initial) : [];
    let subtitlesTrusted = initialMatchesTarget && subtitles.length > 0;

    if ((!initialMatchesTarget || !cid || !aid || !title) && (bvid || urlAid)) {
      const view = await getViewInfo(bvid ? { bvid } : { aid: urlAid }, context);
      const viewPage = view.pages?.[Math.max(0, p - 1)] || view.pages?.[0];
      bvid = bvid || view.bvid || '';
      cid = cid || Number(viewPage?.cid || view.cid || 0);
      aid = aid || Number(view.aid || 0);
      title = title || view.title;
      if (!subtitles.length) {
        subtitles = extractKnownSubtitles(view);
        subtitlesTrusted = subtitles.length > 0;
      }
    }

    return { bvid, aid, cid, title, subtitles, subtitlesTrusted };
  }

  async function getVideoIdentityByBvid(bvid) {
    const view = await getViewInfo({ bvid });
    const firstPage = view.pages?.[0];
    return {
      bvid: view.bvid || bvid,
      aid: Number(view.aid || 0),
      cid: Number(firstPage?.cid || view.cid || 0),
      title: view.title || bvid,
      subtitles: extractKnownSubtitles(view),
      subtitlesTrusted: extractKnownSubtitles(view).length > 0,
    };
  }

  async function ensureVideoIdentity(identity, context) {
    const normalized = normalizeVideoIdentity(identity);
    if (normalized.cid && (normalized.bvid || normalized.aid)) {
      return normalized;
    }

    const view = await getViewInfo(normalized, context);
    const firstPage = view.pages?.[0];
    const viewSubtitles = extractKnownSubtitles(view);
    const subtitles = normalized.subtitles?.length ? normalized.subtitles : viewSubtitles;
    return {
      bvid: view.bvid || normalized.bvid,
      aid: Number(view.aid || normalized.aid || 0),
      cid: Number(normalized.cid || firstPage?.cid || view.cid || 0),
      title: normalized.title || view.title || normalized.bvid || `av${normalized.aid}`,
      subtitles,
      subtitlesTrusted: normalized.subtitlesTrusted || (!normalized.subtitles?.length && viewSubtitles.length > 0),
    };
  }

  async function getViewInfo(identity, context) {
    const normalized = normalizeVideoIdentity(identity);
    const params = new URLSearchParams();
    if (normalized.bvid) {
      params.set('bvid', normalized.bvid);
    } else if (normalized.aid) {
      params.set('aid', String(normalized.aid));
    } else {
      throw new Error('未识别到视频编号');
    }

    const url = `${API_BASE}/x/web-interface/view?${params.toString()}`;
    logDebug('view info request', {
      identity: summarizeIdentity(normalized),
      url: sanitizeUrl(url),
    });
    const json = await requestBilibiliApi(url, context);
    if (!json.data) {
      throw new Error('无法读取视频信息');
    }
    logDebug('view info response', {
      bvid: json.data.bvid,
      aid: json.data.aid,
      pages: json.data.pages?.length || 0,
      subtitles: extractKnownSubtitles(json.data).length,
    });
    traceCopy(context, 'view info response', {
      bvid: json.data.bvid,
      aid: json.data.aid,
      pages: json.data.pages?.length || 0,
      firstCid: json.data.pages?.[0]?.cid || json.data.cid || 0,
      subtitles: extractKnownSubtitles(json.data).length,
    });
    return json.data;
  }

  async function getBestSubtitle(identity, context) {
    const knownSubtitles = identity.subtitlesTrusted ? (identity.subtitles || []).filter(hasSubtitleUrl) : [];

    const playerParams = new URLSearchParams({ cid: String(identity.cid) });
    if (identity.bvid) {
      playerParams.set('bvid', identity.bvid);
    }
    if (identity.aid) {
      playerParams.set('aid', String(identity.aid));
    }

    const primaryQuery = `${API_BASE}/x/player/wbi/v2?${playerParams.toString()}`;
    const fallbackQuery = `${API_BASE}/x/player/v2?${playerParams.toString()}`;

    try {
      const primaryResult = await requestSubtitleTrack(primaryQuery, identity, context, 'primary');
      if (primaryResult.subtitles.length) {
        return chooseSubtitle(primaryResult.subtitles);
      }
      if (primaryResult.needLogin) {
        throw new Error('字幕接口要求登录，请确认浏览器已登录 B 站');
      }

      traceCopy(context, 'primary subtitle track empty, skip legacy fallback', {
        identity: summarizeIdentity(identity),
        url: sanitizeUrl(primaryQuery),
      });
      throw new Error('此视频没有可复制的字幕轨道');
    } catch (primaryError) {
      if (/没有可复制的字幕轨道|字幕接口要求登录/.test(primaryError?.message || '')) {
        throw primaryError;
      }

      traceCopy(context, 'primary subtitle track failed, try legacy fallback', {
        url: sanitizeUrl(primaryQuery),
        message: primaryError?.message || String(primaryError),
      });
    }

    try {
      const fallbackResult = await requestSubtitleTrack(fallbackQuery, identity, context, 'legacy-fallback');
      if (fallbackResult.subtitles.length) {
        return chooseSubtitle(fallbackResult.subtitles);
      }
      if (fallbackResult.needLogin) {
        throw new Error('字幕接口要求登录，请确认浏览器已登录 B 站');
      }
    } catch (fallbackError) {
      const knownSubtitle = chooseTrustedKnownSubtitle(identity, knownSubtitles, context);
      if (knownSubtitle) {
        return knownSubtitle;
      }

      throw fallbackError;
    }

    const knownSubtitle = chooseTrustedKnownSubtitle(identity, knownSubtitles, context);
    if (knownSubtitle) {
      return knownSubtitle;
    }

    throw new Error('此视频没有可复制的字幕轨道');
  }

  async function requestSubtitleTrack(query, identity, context, source) {
    logDebug('subtitle track request', {
      source,
      identity: summarizeIdentity(identity),
      url: sanitizeUrl(query),
    });
    traceCopy(context, 'subtitle track request', {
      source,
      identity: summarizeIdentity(identity),
      url: sanitizeUrl(query),
    });

    try {
      const json = await requestBilibiliApi(query, context);
      const subtitles = (json.data?.subtitle?.subtitles || json.data?.subtitle?.list || json.data?.subtitles || []).filter(hasSubtitleUrl);
      const result = {
        source,
        url: sanitizeUrl(query),
        subtitles,
        trackCount: subtitles.length,
        rawTrackCount: json.data?.subtitle?.subtitles?.length || json.data?.subtitle?.list?.length || json.data?.subtitles?.length || 0,
        needLogin: Boolean(json.data?.need_login_subtitle),
      };

      logDebug('subtitle track response', {
        source: result.source,
        url: result.url,
        trackCount: result.trackCount,
        rawTrackCount: result.rawTrackCount,
        needLogin: result.needLogin,
      });
      traceCopy(context, 'subtitle track response', {
        source: result.source,
        url: result.url,
        trackCount: result.trackCount,
        rawTrackCount: result.rawTrackCount,
        needLogin: result.needLogin,
        tracks: summarizeSubtitleTracks(subtitles),
      });

      return result;
    } catch (error) {
      traceCopy(context, 'subtitle track request failed', {
        source,
        url: sanitizeUrl(query),
        message: error?.message || String(error),
      });
      throw error;
    }
  }

  function chooseTrustedKnownSubtitle(identity, knownSubtitles, context) {
    if (knownSubtitles.length) {
      logDebug('trusted known subtitle fallback selected', {
        identity: summarizeIdentity(identity),
        trackCount: knownSubtitles.length,
      });
      traceCopy(context, 'trusted known subtitle fallback selected', {
        identity: summarizeIdentity(identity),
        trackCount: knownSubtitles.length,
        tracks: summarizeSubtitleTracks(knownSubtitles),
      });
      return chooseSubtitle(knownSubtitles);
    }

    return null;
  }

  function extractKnownSubtitles(source) {
    const subtitles =
      source?.subtitle?.list ||
      source?.subtitle?.subtitles ||
      source?.videoData?.subtitle?.list ||
      source?.videoData?.subtitle?.subtitles ||
      [];
    return Array.isArray(subtitles) ? subtitles : [];
  }

  function hasSubtitleUrl(subtitle) {
    return Boolean(subtitle?.subtitle_url || subtitle?.url);
  }

  function chooseSubtitle(subtitles) {
    const preferred = getPreferredLanguage().toLowerCase();
    const fallbackPriority = ['zh-cn', 'zh-hans', 'zh', 'ai-zh', 'zh-hant', 'en'];

    return subtitles
      .map((subtitle, index) => ({
        subtitle,
        score: scoreSubtitle(subtitle, preferred, fallbackPriority) - index / 100,
      }))
      .sort((a, b) => b.score - a.score)[0].subtitle;
  }

  function scoreSubtitle(subtitle, preferred, fallbackPriority) {
    const language = String(subtitle.lan || '').toLowerCase();
    const label = String(subtitle.lan_doc || '').toLowerCase();
    const haystack = `${language} ${label}`;

    if (preferred && haystack.includes(preferred)) {
      return 100;
    }

    for (let index = 0; index < fallbackPriority.length; index += 1) {
      if (haystack.includes(fallbackPriority[index])) {
        return 80 - index;
      }
    }

    return 1;
  }

  function extractSubtitleBody(payload) {
    const body = payload?.body || payload?.data?.body || [];
    if (!Array.isArray(body)) {
      return [];
    }

    return body
      .map(item => ({
        from: Number(item.from || 0),
        to: Number(item.to || 0),
        content: String(item.content || '').trim(),
      }))
      .filter(item => item.content);
  }

  function formatSubtitleBody(body, format) {
    if (format === 'json') {
      return JSON.stringify(body, null, 2);
    }

    if (format === 'srt') {
      return body
        .map((item, index) => {
          return [
            String(index + 1),
            `${formatSrtTime(item.from)} --> ${formatSrtTime(item.to || item.from + 2)}`,
            item.content,
          ].join('\n');
        })
        .join('\n\n');
    }

    const lines = [];
    let previous = '';
    body.forEach(item => {
      const content = item.content.replace(/\s+/g, ' ').trim();
      if (content && content !== previous) {
        lines.push(content);
        previous = content;
      }
    });
    return lines.join(getPlainSubtitleDelimiter(lines));
  }

  function getPlainSubtitleDelimiter(lines) {
    const text = lines.join('');
    return /[\u3400-\u9FFF\uF900-\uFAFF]/.test(text) ? '，' : ', ';
  }

  function formatSrtTime(seconds) {
    const value = Math.max(0, Number(seconds) || 0);
    const hours = Math.floor(value / 3600);
    const minutes = Math.floor((value % 3600) / 60);
    const wholeSeconds = Math.floor(value % 60);
    const milliseconds = Math.floor((value % 1) * 1000);
    return `${pad(hours)}:${pad(minutes)}:${pad(wholeSeconds)},${String(milliseconds).padStart(3, '0')}`;
  }

  function pad(value) {
    return String(value).padStart(2, '0');
  }

  async function requestBilibiliApi(url, context) {
    const json = await requestJson(url, context);
    logDebug('bilibili api response code', {
      url: sanitizeUrl(url),
      code: json.code,
      message: json.message,
    });
    traceCopy(context, 'bilibili api response code', {
      url: sanitizeUrl(url),
      code: json.code,
      message: json.message,
    });
    if (typeof json.code === 'number' && json.code !== 0) {
      throw new Error(json.message || `Bilibili API ${json.code}`);
    }
    return json;
  }

  async function requestJson(url, context) {
    const normalizedUrl = normalizeSubtitleUrl(url);
    logDebug('request start', {
      url: sanitizeUrl(normalizedUrl),
      mode: 'fetch',
    });
    traceCopy(context, 'request start', {
      url: sanitizeUrl(normalizedUrl),
      mode: 'fetch',
    });
    try {
      const response = await fetch(normalizedUrl, {
        credentials: 'include',
        cache: 'no-cache',
        mode: 'cors',
      });
      logDebug('fetch response', {
        url: sanitizeUrl(normalizedUrl),
        status: response.status,
        ok: response.ok,
      });
      traceCopy(context, 'fetch response', {
        url: sanitizeUrl(normalizedUrl),
        status: response.status,
        ok: response.ok,
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return await response.json();
    } catch (fetchError) {
      logWarn('fetch failed, fallback to GM_xmlhttpRequest', {
        url: sanitizeUrl(normalizedUrl),
        message: fetchError?.message || String(fetchError),
      });
      traceCopy(context, 'fetch failed, fallback to GM_xmlhttpRequest', {
        url: sanitizeUrl(normalizedUrl),
        message: fetchError?.message || String(fetchError),
      });
      if (typeof GM_xmlhttpRequest !== 'function') {
        throw fetchError;
      }
      return gmRequestJson(normalizedUrl, context);
    }
  }

  function gmRequestJson(url, context) {
    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        method: 'GET',
        url,
        responseType: 'json',
        withCredentials: true,
        timeout: 20000,
        headers: {
          Accept: 'application/json, text/plain, */*',
        },
        onload: response => {
          logDebug('GM_xmlhttpRequest response', {
            url: sanitizeUrl(url),
            status: response.status,
            finalUrl: sanitizeUrl(response.finalUrl || url),
            responseType: typeof response.response,
            textLength: response.responseText?.length || 0,
          });
          traceCopy(context, 'GM_xmlhttpRequest response', {
            url: sanitizeUrl(url),
            status: response.status,
            finalUrl: sanitizeUrl(response.finalUrl || url),
            responseType: typeof response.response,
            textLength: response.responseText?.length || 0,
          });
          if (response.status < 200 || response.status >= 300) {
            reject(new Error(`HTTP ${response.status}`));
            return;
          }

          if (response.response && typeof response.response === 'object') {
            resolve(response.response);
            return;
          }

          try {
            resolve(JSON.parse(response.responseText));
          } catch (error) {
            reject(error);
          }
        },
        onerror: response => {
          logWarn('GM_xmlhttpRequest failed', {
            url: sanitizeUrl(url),
            status: response?.status,
            error: response?.error,
            finalUrl: sanitizeUrl(response?.finalUrl || url),
          });
          traceCopy(context, 'GM_xmlhttpRequest failed', {
            url: sanitizeUrl(url),
            status: response?.status,
            error: response?.error,
            finalUrl: sanitizeUrl(response?.finalUrl || url),
          });
          reject(new Error(`网络请求失败：${sanitizeUrl(url)}${response?.status ? ` HTTP ${response.status}` : ''}`));
        },
        ontimeout: () => {
          logWarn('GM_xmlhttpRequest timeout', { url: sanitizeUrl(url) });
          traceCopy(context, 'GM_xmlhttpRequest timeout', { url: sanitizeUrl(url) });
          reject(new Error(`网络请求超时：${sanitizeUrl(url)}`));
        },
      });
    });
  }

  async function writeClipboard(text) {
    if (!text) {
      throw new Error('没有可复制的字幕文本');
    }

    if (typeof GM_setClipboard === 'function') {
      GM_setClipboard(text, { type: 'text', mimetype: 'text/plain' });
      logDebug('clipboard written by GM_setClipboard', { length: text.length });
      return;
    }

    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      logDebug('clipboard written by navigator.clipboard', { length: text.length });
      return;
    }

    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    textarea.remove();
    logDebug('clipboard written by execCommand fallback', { length: text.length });
  }

  function setButtonState(button, state) {
    if (!button) {
      return;
    }

    button.dataset.state = state;
    button.disabled = state === 'loading';

    if (button.classList.contains(`${SCRIPT_PREFIX}-video-button`)) {
      updateVideoButtonDisplay(button);
    }

    if (button.classList.contains(`${SCRIPT_PREFIX}-watchlater-button`)) {
      button.title = state === 'loading' ? '正在复制字幕' : state === 'success' ? '已复制字幕' : state === 'error' ? '复制字幕失败' : '复制字幕';
    }
  }

  function showToast(message) {
    let toast = document.querySelector(`.${SCRIPT_PREFIX}-toast`);
    if (!toast) {
      toast = document.createElement('div');
      toast.className = `${SCRIPT_PREFIX}-toast`;
      document.body.appendChild(toast);
    }

    toast.textContent = message;
    toast.dataset.show = 'true';
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => {
      toast.dataset.show = 'false';
    }, 2400);
  }

  function updateVideoButtonDisplay(button = document.querySelector(`.${SCRIPT_PREFIX}-video-button`)) {
    if (!button) {
      return;
    }

    const mode = getVideoButtonMode();
    const state = button.dataset.state || 'idle';
    const label = button.querySelector(`.${SCRIPT_PREFIX}-video-button-label`);
    if (label) {
      label.textContent = getVideoButtonStateLabel(state);
      label.hidden = mode === 'icon';
    }

    const wrapper = button.closest(`.${SCRIPT_PREFIX}-video-button-wrap`);
    wrapper?.classList.toggle(`${SCRIPT_PREFIX}-video-button-wrap--icon`, mode === 'icon');
    button.dataset.mode = mode;

    const shortcut = getShortcut();
    const title = state === 'idle'
      ? shortcut
        ? `复制字幕（${formatShortcutForDisplay(shortcut)}）`
        : '复制字幕'
      : getVideoButtonStateLabel(state);
    button.title = title;
    button.setAttribute('aria-label', button.title);
  }

  function getVideoButtonStateLabel(state) {
    return {
      loading: '复制中',
      success: '已复制',
      error: '复制失败',
      idle: '复制字幕',
    }[state] || '复制字幕';
  }

  function isVideoLikePage() {
    return Boolean(
      extractBvid(location.href) ||
        /\/video\//.test(location.pathname) ||
        isWatchlaterPlaybackPage()
    );
  }

  function isWatchlaterPlaybackPage() {
    const path = location.pathname.replace(/\/+$/, '');
    const searchParams = new URLSearchParams(location.search);
    return (
      (/\/list\/watchlater/.test(path) || /\/medialist\/play\/watchlater/.test(path)) &&
      hasPlayableVideoSearchParams(searchParams)
    );
  }

  function isWatchlaterPage() {
    const path = location.pathname.replace(/\/+$/, '');
    const hash = location.hash || '';
    const searchParams = new URLSearchParams(location.search);

    if (hasPlayableVideoSearchParams(searchParams)) {
      return false;
    }

    return (
      path === '/watchlater' ||
      path === '/watchlater/list' ||
      (/\/watchlater/.test(path) && /\/list/.test(hash)) ||
      (/\/list\/watchlater/.test(path) && !hasPlayableVideoSearchParams(searchParams))
    );
  }

  function hasPlayableVideoSearchParams(searchParams) {
    return ['bvid', 'aid', 'oid'].some(key => searchParams.has(key));
  }

  function getWatchlaterRoot() {
    return document.querySelector('main.watchlater-list') || document.querySelector('.watchlater-list');
  }

  function extractBvid(text) {
    const match = String(text || '').match(/BV[0-9A-Za-z]{8,14}/);
    return match ? match[0] : '';
  }

  function extractAid(text) {
    const source = String(text || '');
    const match = source.match(/(?:\bav|[?&](?:aid|oid)=)(\d{3,})/i);
    return match ? Number(match[1]) : 0;
  }

  function normalizeText(text) {
    return String(text || '').replace(/\s+/g, ' ').trim();
  }

  function isElementVisible(element) {
    if (!(element instanceof Element) || !element.isConnected) {
      return false;
    }

    const rect = element.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return false;
    }

    const style = getComputedStyle(element);
    return style.visibility !== 'hidden' && style.display !== 'none' && Number(style.opacity || 1) !== 0;
  }

  function summarizeIdentity(identity) {
    const normalized = normalizeVideoIdentity(identity);
    return {
      bvid: normalized.bvid || '',
      aid: normalized.aid || 0,
      cid: normalized.cid || 0,
      title: normalized.title || '',
      subtitles: normalized.subtitles?.length || 0,
      subtitlesTrusted: Boolean(normalized.subtitlesTrusted),
    };
  }

  function summarizeSubtitle(subtitle) {
    return {
      lan: subtitle?.lan || '',
      lanDoc: subtitle?.lan_doc || '',
      id: subtitle?.id || subtitle?.id_str || '',
      url: sanitizeUrl(subtitle?.subtitle_url || subtitle?.url || ''),
    };
  }

  function summarizeSubtitleTracks(subtitles) {
    return (Array.isArray(subtitles) ? subtitles : [])
      .slice(0, 8)
      .map(summarizeSubtitle);
  }

  function createCopyContext(source, button, initialIdentity) {
    const context = {
      id: copySequence += 1,
      source,
    };
    traceCopy(context, 'context created', {
      source,
      button: describeCopyButton(button),
      initialIdentity: initialIdentity ? summarizeIdentity(initialIdentity) : null,
    });
    return context;
  }

  function traceCopy(context, event, payload) {
    if (!context || !isDebugEnabled()) {
      return;
    }

    const entry = {
      id: context.id,
      source: context.source,
      event,
      at: new Date().toISOString(),
      href: sanitizeUrl(location.href),
      payload: normalizeDiagnosticValue(payload || {}),
    };

    copyDiagnostics.push(entry);
    if (copyDiagnostics.length > COPY_DIAGNOSTIC_LIMIT) {
      copyDiagnostics.splice(0, copyDiagnostics.length - COPY_DIAGNOSTIC_LIMIT);
    }

  }

  function normalizeDiagnosticValue(value, depth = 0) {
    if (value === null || value === undefined) {
      return value;
    }
    if (typeof value === 'string') {
      return value.length > 800 ? `${value.slice(0, 800)}...` : value;
    }
    if (typeof value === 'number' || typeof value === 'boolean') {
      return value;
    }
    if (value instanceof Error) {
      return {
        message: value.message,
        stack: String(value.stack || '').slice(0, 1000),
      };
    }
    if (value instanceof Element) {
      return describeDiagnosticElement(value);
    }
    if (depth >= 4) {
      return '[depth-limit]';
    }
    if (Array.isArray(value)) {
      return value.slice(0, 20).map(item => normalizeDiagnosticValue(item, depth + 1));
    }
    if (typeof value === 'object') {
      const output = {};
      Object.entries(value)
        .slice(0, 40)
        .forEach(([key, item]) => {
          output[key] = normalizeDiagnosticValue(item, depth + 1);
        });
      return output;
    }
    return String(value);
  }

  function describeCopyButton(button) {
    if (!(button instanceof Element)) {
      return null;
    }

    return {
      path: getElementPath(button),
      className: normalizeText(String(button.className || '')).slice(0, 160),
      title: button.getAttribute('title') || '',
      ariaLabel: button.getAttribute('aria-label') || '',
      state: button.dataset?.state || '',
      dataset: {
        bvid: button.dataset?.bvid || '',
        aid: button.dataset?.aid || '',
        cid: button.dataset?.cid || '',
        videoKey: button.dataset?.videoKey || '',
        videoTitle: button.dataset?.videoTitle || '',
      },
    };
  }

  function describeWatchlaterCardForDiagnostics(card) {
    if (!(card instanceof Element)) {
      return null;
    }

    return {
      path: getElementPath(card),
      className: normalizeText(String(card.className || '')).slice(0, 160),
      text: normalizeText(card.textContent || '').slice(0, 220),
      links: Array.from(card.querySelectorAll('a[href]'))
        .slice(0, 8)
        .map(link => ({
          text: normalizeText(link.textContent || '').slice(0, 120),
          title: link.getAttribute('title') || '',
          href: sanitizeUrl(link.href),
          identity: summarizeIdentity(extractVideoIdentityFromElement(link)),
        })),
    };
  }

  function sanitizeUrl(url) {
    if (!url) {
      return '';
    }

    try {
      const parsed = new URL(normalizeSubtitleUrl(String(url)), location.href);
      const keys = Array.from(parsed.searchParams.keys());
      parsed.search = keys.length ? `?${keys.join(',')}` : '';
      return parsed.toString();
    } catch (error) {
      return String(url).replace(/\?.*$/, '?...');
    }
  }

  function isDebugEnabled() {
    if (debugEnabled === null) {
      debugEnabled = String(getValue('debug', String(DEFAULT_DEBUG))) !== 'false';
    }
    return debugEnabled;
  }

  function logDebug(message, payload) {
    void message;
    void payload;
  }

  function logWarn(message, payload) {
    void message;
    void payload;
  }

  async function copyRecentCopyDiagnostics() {
    const report = {
      version: '0.1.22',
      generatedAt: new Date().toISOString(),
      href: location.href,
      title: document.title,
      debugRecording: isDebugEnabled(),
      entries: copyDiagnostics.slice(),
    };

    await writeClipboard(JSON.stringify(report, null, 2));
    showToast(`已复制 ${report.entries.length} 条调试信息`);
  }

  function describeDiagnosticElement(element) {
    if (!(element instanceof Element)) {
      return null;
    }

    return {
      path: getElementPath(element),
      tag: element.tagName.toLowerCase(),
      id: element.id || '',
      className: normalizeText(String(element.className || '')).slice(0, 160),
      title: element.getAttribute('title') || '',
      ariaLabel: element.getAttribute('aria-label') || '',
      href: element instanceof HTMLAnchorElement ? sanitizeUrl(element.href) : '',
      text: normalizeText(element.textContent || '').slice(0, 160),
    };
  }

  function getElementPath(element) {
    const parts = [];
    let current = element;
    for (let depth = 0; depth < 7 && current instanceof Element; depth += 1) {
      let part = current.tagName.toLowerCase();
      if (current.id) {
        part += `#${current.id}`;
        parts.unshift(part);
        break;
      }

      const className = String(current.className || '')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 3)
        .map(name => `.${cssEscape(name)}`)
        .join('');
      part += className;

      if (current.parentElement) {
        const siblings = Array.from(current.parentElement.children).filter(child => child.tagName === current.tagName);
        if (siblings.length > 1) {
          part += `:nth-of-type(${siblings.indexOf(current) + 1})`;
        }
      }

      parts.unshift(part);
      current = current.parentElement;
    }
    return parts.join(' > ');
  }

  function cssEscape(value) {
    if (window.CSS?.escape) {
      return CSS.escape(value);
    }
    return String(value).replace(/[^a-zA-Z0-9_-]/g, '\\$&');
  }

  function getInitialState() {
    return (
      window.__INITIAL_STATE__ ||
      (typeof unsafeWindow !== 'undefined' && unsafeWindow.__INITIAL_STATE__) ||
      {}
    );
  }

  function normalizeSubtitleUrl(url) {
    if (!url) {
      throw new Error('字幕地址为空');
    }
    if (url.startsWith('//')) {
      return `https:${url}`;
    }
    if (url.startsWith('http://')) {
      return url.replace(/^http:/, 'https:');
    }
    return url;
  }

  function getDefaultShortcut() {
    return isApplePlatform() ? 'Meta+Shift+V' : 'Ctrl+Shift+V';
  }

  function isApplePlatform() {
    const platform = String(navigator.userAgentData?.platform || navigator.platform || navigator.userAgent || '');
    return /Mac|iPhone|iPad|iPod/i.test(platform);
  }

  function getShortcut() {
    const shortcut = normalizeShortcutInput(getValue('shortcut', DEFAULT_SHORTCUT));
    return hasShortcutPrimaryKey(shortcut) ? shortcut : '';
  }

  function getPreferredLanguage() {
    return String(getValue('language', DEFAULT_LANGUAGE) || DEFAULT_LANGUAGE).trim();
  }

  function getCopyFormat() {
    return String(getValue('format', DEFAULT_FORMAT) || DEFAULT_FORMAT).trim().toLowerCase();
  }

  function getVideoButtonMode() {
    return normalizeVideoButtonMode(getValue('videoButtonMode', DEFAULT_VIDEO_BUTTON_MODE)) || DEFAULT_VIDEO_BUTTON_MODE;
  }

  function normalizeVideoButtonMode(input) {
    const value = String(input || '').trim().toLowerCase();
    const mode = { 1: 'full', 2: 'icon', 3: 'hidden' }[value] || value;
    return VIDEO_BUTTON_MODES.includes(mode) ? mode : '';
  }

  function getVideoButtonModeLabel(mode) {
    return VIDEO_BUTTON_MODE_LABELS[mode] || VIDEO_BUTTON_MODE_LABELS[DEFAULT_VIDEO_BUTTON_MODE];
  }

  function getValue(key, fallback) {
    try {
      if (typeof GM_getValue === 'function') {
        return GM_getValue(key, fallback);
      }
    } catch (error) {
      console.warn('[BWCC] GM_getValue failed:', error);
    }

    try {
      return localStorage.getItem(`${SCRIPT_PREFIX}:${key}`) || fallback;
    } catch (error) {
      return fallback;
    }
  }

  function setValue(key, value) {
    try {
      if (typeof GM_setValue === 'function') {
        GM_setValue(key, value);
        return;
      }
    } catch (error) {
      console.warn('[BWCC] GM_setValue failed:', error);
    }

    try {
      localStorage.setItem(`${SCRIPT_PREFIX}:${key}`, value);
    } catch (error) {
      console.warn('[BWCC] localStorage failed:', error);
    }
  }

  function formatShortcutForDisplay(shortcut) {
    const normalized = normalizeShortcutInput(shortcut);
    if (!normalized) {
      return '';
    }

    const parts = normalized.split('+').filter(Boolean);
    if (!isApplePlatform()) {
      return parts.join('+');
    }

    const symbols = {
      Ctrl: '⌃',
      Alt: '⌥',
      Shift: '⇧',
      Meta: '⌘',
      Space: 'Space',
      ArrowUp: '↑',
      ArrowDown: '↓',
      ArrowLeft: '←',
      ArrowRight: '→',
      Enter: 'Return',
      Escape: 'Esc',
    };
    return parts.map(part => symbols[part] || part).join('');
  }

  function hasShortcutPrimaryKey(shortcut) {
    return normalizeShortcutInput(shortcut)
      .split('+')
      .some(part => part && !['Ctrl', 'Alt', 'Shift', 'Meta', 'OS'].includes(part));
  }

  function normalizeKeyboardEvent(event) {
    const parts = [];
    if (event.ctrlKey) {
      parts.push('Ctrl');
    }
    if (event.altKey) {
      parts.push('Alt');
    }
    if (event.shiftKey) {
      parts.push('Shift');
    }
    if (event.metaKey) {
      parts.push('Meta');
    }

    const key = normalizeEventKey(event);
    if (!['Control', 'Alt', 'Shift', 'Meta', 'OS'].includes(key)) {
      parts.push(key);
    }
    return parts.join('+');
  }

  function normalizeShortcutInput(input) {
    const raw = String(input || '').trim();
    if (!raw) {
      return '';
    }

    const expanded = raw
      .replace(/[⌃^]/g, 'Ctrl+')
      .replace(/⌥/g, 'Alt+')
      .replace(/⇧/g, 'Shift+')
      .replace(/⌘/g, 'Meta+');

    const parts = expanded
      .split('+')
      .map(part => part.trim())
      .filter(Boolean);
    const modifiers = new Set();
    let key = '';

    parts.forEach(part => {
      const normalized = part.toLowerCase();
      if (['ctrl', 'control', 'cmdorctrl'].includes(normalized)) {
        modifiers.add('Ctrl');
      } else if (['alt', 'option', 'opt'].includes(normalized)) {
        modifiers.add('Alt');
      } else if (['shift'].includes(normalized)) {
        modifiers.add('Shift');
      } else if (['meta', 'cmd', 'command', 'win', 'windows'].includes(normalized)) {
        modifiers.add('Meta');
      } else {
        key = normalizeKey(part);
      }
    });

    const ordered = ['Ctrl', 'Alt', 'Shift', 'Meta'].filter(modifier => modifiers.has(modifier));
    if (key && !ordered.includes(key)) {
      ordered.push(key);
    }

    return ordered.join('+');
  }

  function normalizeEventKey(event) {
    if (event.code?.startsWith('Key')) {
      return event.code.slice(3).toUpperCase();
    }
    if (event.code?.startsWith('Digit')) {
      return event.code.slice(5);
    }
    return normalizeKey(event.key, event.code);
  }

  function normalizeKey(key, code) {
    const value = String(key || '').trim();
    if (value.length === 1) {
      return value.toUpperCase();
    }

    const named = {
      ' ': 'Space',
      spacebar: 'Space',
      esc: 'Escape',
      escape: 'Escape',
      os: 'Meta',
      super: 'Meta',
      arrowup: 'ArrowUp',
      arrowdown: 'ArrowDown',
      arrowleft: 'ArrowLeft',
      arrowright: 'ArrowRight',
      return: 'Enter',
    };
    const lowered = value.toLowerCase();
    if (named[lowered]) {
      return named[lowered];
    }

    if (!value && code) {
      if (code.startsWith('Key')) {
        return code.slice(3).toUpperCase();
      }
      if (code.startsWith('Digit')) {
        return code.slice(5);
      }
      return code;
    }

    return value.charAt(0).toUpperCase() + value.slice(1);
  }

  function isEditableTarget(target) {
    if (!(target instanceof Element)) {
      return false;
    }

    return Boolean(
      target.closest('input, textarea, select, [contenteditable="true"], [contenteditable="plaintext-only"]')
    );
  }

  function toReadableError(error) {
    const message = error?.message || String(error);
    if (/subtitle|字幕地址为空/i.test(message)) {
      return '没有找到字幕地址';
    }
    if (/没有可复制的字幕轨道|字幕内容为空|没有字幕/.test(message)) {
      return message;
    }
    if (/HTTP 401|HTTP 403|未登录|权限/.test(message)) {
      return '没有权限读取字幕，请确认已登录 B 站';
    }
    return message;
  }

  init();
})();
