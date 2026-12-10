// ==UserScript==
// @name         Bili-CCC
// @namespace    https://github.com/local/bili-ccc
// @version      0.2.9
// @description  Copy subtitles from Bilibili pages and YouTube video pages.
// @author       bili-ccc
// @icon         data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMTI4IiBoZWlnaHQ9IjEyOCIgdmlld0JveD0iMCAwIDEyOCAxMjgiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyIgcm9sZT0iaW1nIiBhcmlhLWxhYmVsPSJCaWxpLUNDQyI+CiAgPHJlY3Qgd2lkdGg9IjEyOCIgaGVpZ2h0PSIxMjgiIHJ4PSIyOCIgZmlsbD0iIzAwYWVlYyIvPgogIDxwYXRoIGZpbGw9IiNmZmYiIGQ9Ik04IDQuNzVBMi43NSAyLjc1IDAgMCAxIDEwLjc1IDJoMi41QTIuNzUgMi43NSAwIDAgMSAxNiA0Ljc1VjVoMS4yNUEyLjc1IDIuNzUgMCAwIDEgMjAgNy43NXYxMC41QTIuNzUgMi43NSAwIDAgMSAxNy4yNSAyMUg2Ljc1QTIuNzUgMi43NSAwIDAgMSA0IDE4LjI1VjcuNzVBMi43NSAyLjc1IDAgMCAxIDYuNzUgNUg4di0uMjVabTEuNS4yNWg1di0uMjVjMC0uNjktLjU2LTEuMjUtMS4yNS0xLjI1aC0yLjVjLS42OSAwLTEuMjUuNTYtMS4yNSAxLjI1VjVabS0yLjc1IDEuNWMtLjY5IDAtMS4yNS41Ni0xLjI1IDEuMjV2MTAuNWMwIC42OS41NiAxLjI1IDEuMjUgMS4yNWgxMC41Yy42OSAwIDEuMjUtLjU2IDEuMjUtMS4yNVY3Ljc1YzAtLjY5LS41Ni0xLjI1LTEuMjUtMS4yNUg2Ljc1Wm0yLjc1IDQuMjVjMC0uNDEuMzQtLjc1Ljc1LS43NWgzLjVhLjc1Ljc1IDAgMCAxIDAgMS41aC0zLjVhLjc1Ljc1IDAgMCAxLS43NS0uNzVabTAgMy41YzAtLjQxLjM0LS43NS43NS0uNzVoNS41YS43NS43NSAwIDAgMSAwIDEuNWgtNS41YS43NS43NSAwIDAgMS0uNzUtLjc1WiIgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMTYgMTQpIHNjYWxlKDQpIi8+Cjwvc3ZnPgo=
// @match        https://www.bilibili.com/video/*
// @match        https://www.bilibili.com/list/watchlater*
// @match        https://www.bilibili.com/watchlater*
// @match        https://www.bilibili.com/medialist/play/watchlater*
// @match        https://space.bilibili.com/*/favlist*
// @match        https://www.youtube.com/watch*
// @connect      api.bilibili.com
// @connect      www.bilibili.com
// @connect      hdslb.com
// @connect      *.hdslb.com
// @connect      www.youtube.com
// @connect      *.youtube.com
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

  // ── 配置与状态 ──

  const SCRIPT_PREFIX = 'bili-ccc';
  const SCRIPT_VERSION = '0.2.9';
  const API_BASE = 'https://api.bilibili.com';
  const DEFAULT_SHORTCUT = getDefaultShortcut();
  const DEFAULT_VIDEO_BUTTON_MODE = 'full';
  const PREFERRED_LANGUAGE = 'zh';
  const VIDEO_BUTTON_MODE_LABELS = {
    full: '显示图标和文字',
    icon: '显示图标',
    hidden: '隐藏（仅快捷键）',
  };
  const VIDEO_BUTTON_MODES = Object.keys(VIDEO_BUTTON_MODE_LABELS);
  const WATCHLATER_CARD_SELECTOR = '.watchlater-list-container > .video-card';
  const FAVORITE_CARD_SELECTOR = '.bili-video-card';
  const SSR_ATTRIBUTE = 'data-server-rendered';
  const VIDEO_ANCHORS = [
    '#arc_toolbar_report .video-toolbar-right .video-tool-more',
    '.video-toolbar-right .video-tool-more',
    '#arc_toolbar_report .video-toolbar-right > *:last-child',
    '.video-toolbar-right > *:last-child',
  ];
  const YOUTUBE_ACTIONS = 'ytd-watch-metadata #actions #menu ytd-menu-renderer #top-level-buttons-computed';
  const TRANSCRIPT_PANELS = [
    'ytd-engagement-panel-section-list-renderer[target-id="PAmodern_transcript_view"]',
    'ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-searchable-transcript"]',
    'ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-transcript"]',
  ].join(',');
  let scheduled = 0;
  let lastUrl = location.href;
  let activeCopy = null;
  let closeSettings = null;
  let copySequence = 0;
  const buttonResetTimers = new WeakMap();
  const pageLoadId = crypto.randomUUID();
  const diagnosticKey = 'diagnosticsV2';

  const COPY_ICON_PATH = 'M8 4.75A2.75 2.75 0 0 1 10.75 2h2.5A2.75 2.75 0 0 1 16 4.75V5h1.25A2.75 2.75 0 0 1 20 7.75v10.5A2.75 2.75 0 0 1 17.25 21H6.75A2.75 2.75 0 0 1 4 18.25V7.75A2.75 2.75 0 0 1 6.75 5H8v-.25Zm1.5.25h5v-.25c0-.69-.56-1.25-1.25-1.25h-2.5c-.69 0-1.25.56-1.25 1.25V5Zm-2.75 1.5c-.69 0-1.25.56-1.25 1.25v10.5c0 .69.56 1.25 1.25 1.25h10.5c.69 0 1.25-.56 1.25-1.25V7.75c0-.69-.56-1.25-1.25-1.25H6.75Zm2.75 4.25c0-.41.34-.75.75-.75h3.5a.75.75 0 0 1 0 1.5h-3.5a.75.75 0 0 1-.75-.75Zm0 3.5c0-.41.34-.75.75-.75h5.5a.75.75 0 0 1 0 1.5h-5.5a.75.75 0 0 1-.75-.75Z';

  // ── 样式 ──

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

      .${SCRIPT_PREFIX}-video-button-wrap.video-toolbar-right-item:not(.${SCRIPT_PREFIX}-video-button-wrap--floating) {
        margin-left: 4px;
        margin-right: 10px;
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

      .${SCRIPT_PREFIX}-video-button-wrap--floating.${SCRIPT_PREFIX}-video-button-wrap--youtube {
        bottom: 88px;
        background: #f00;
      }

      .${SCRIPT_PREFIX}-video-button-wrap--youtube-actions {
        align-self: center;
        height: var(--bili-ccc-yt-action-height, 40px);
        margin-left: 8px;
      }

      .${SCRIPT_PREFIX}-video-button-wrap--youtube-actions .${SCRIPT_PREFIX}-video-button {
        height: 100%;
        box-sizing: border-box;
        padding: 0 16px;
        border-radius: 999px;
        background: var(--yt-spec-badge-chip-background, rgba(0, 0, 0, .05));
        color: var(--yt-spec-text-primary, #0f0f0f);
        font-family: Roboto, Arial, sans-serif;
        font-size: 14px;
        font-weight: 500;
        line-height: normal;
      }

      .${SCRIPT_PREFIX}-video-button-wrap--youtube-actions .${SCRIPT_PREFIX}-video-button svg {
        width: 24px;
        height: 24px;
      }

      .${SCRIPT_PREFIX}-youtube-tooltip {
        position: fixed;
        inset: auto;
        margin: 0;
        padding: 8px;
        border: 0;
        border-radius: 4px;
        background: var(--yt-spec-tooltip-background, #6f6f6f);
        color: #fff;
        font: 400 12px/18px Roboto, Arial, sans-serif;
        white-space: nowrap;
        pointer-events: none;
        transform: translateX(-50%);
      }

      .${SCRIPT_PREFIX}-video-button-wrap--youtube-actions .${SCRIPT_PREFIX}-video-button:hover {
        background: var(--yt-spec-button-chip-background-hover, rgba(0, 0, 0, .1));
        color: var(--yt-spec-text-primary, #0f0f0f);
      }

      .${SCRIPT_PREFIX}-video-button-wrap--youtube-actions.${SCRIPT_PREFIX}-video-button-wrap--icon {
        width: auto;
        aspect-ratio: 1;
      }

      .${SCRIPT_PREFIX}-video-button-wrap--youtube-actions.${SCRIPT_PREFIX}-video-button-wrap--icon .${SCRIPT_PREFIX}-video-button {
        width: 100%;
        padding: 0;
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
      .${SCRIPT_PREFIX}-video-button-wrap--floating .${SCRIPT_PREFIX}-video-button[data-state="empty"],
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

      .${SCRIPT_PREFIX}-video-button[data-state="empty"],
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
        transform: translateY(2px);
      }

      .video-card__left > .${SCRIPT_PREFIX}-watchlater-button:hover {
        background: transparent;
        color: #00aeec;
      }

      .${SCRIPT_PREFIX}-favorite-details {
        position: relative;
      }

      .${SCRIPT_PREFIX}-favorite-details .bili-video-card__subtitle {
        padding-right: 28px !important;
      }

      .${SCRIPT_PREFIX}-favorite-details > .${SCRIPT_PREFIX}-favorite-button {
        position: absolute;
        right: 0;
        bottom: -1px;
        z-index: 2;
        width: 18px;
        height: 18px;
        margin: 0;
        border-radius: 3px;
        background: transparent;
        color: #9499a0;
        line-height: 18px;
      }

      .${SCRIPT_PREFIX}-favorite-details > .${SCRIPT_PREFIX}-favorite-button svg {
        width: 18px;
        height: 18px;
      }

      .${SCRIPT_PREFIX}-favorite-details > .${SCRIPT_PREFIX}-favorite-button:hover {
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

      .${SCRIPT_PREFIX}-watchlater-button[data-state="loading"] { color: #00aeec !important; }
      .${SCRIPT_PREFIX}-watchlater-button[data-state="success"] { color: #2ac864 !important; }
      .${SCRIPT_PREFIX}-watchlater-button[data-state="empty"],
      .${SCRIPT_PREFIX}-watchlater-button[data-state="error"] { color: #ff6699 !important; }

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

      .${SCRIPT_PREFIX}-content-options {
        display: grid;
        gap: 12px;
        margin-bottom: 18px;
      }

      .${SCRIPT_PREFIX}-content-option {
        display: flex;
        align-items: center;
        gap: 8px;
        cursor: pointer;
      }

      .${SCRIPT_PREFIX}-content-option input {
        width: 16px;
        height: 16px;
        margin: 0;
        accent-color: #00aeec;
      }

      .${SCRIPT_PREFIX}-mode-options {
        display: grid;
        gap: 10px;
        margin: 0 0 18px;
      }

      .${SCRIPT_PREFIX}-mode-option {
        display: flex;
        align-items: center;
        justify-content: space-between;
        width: 100%;
        min-height: 42px;
        padding: 0 12px;
        border: 1px solid #e3e5e7;
        border-radius: 6px;
        background: #fff;
        color: #18191c;
        cursor: pointer;
        font: inherit;
        text-align: left;
      }

      .${SCRIPT_PREFIX}-mode-option:hover,
      .${SCRIPT_PREFIX}-mode-option[aria-pressed="true"] {
        border-color: #00aeec;
        background: rgba(0, 174, 236, .06);
        color: #00aeec;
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

    GM_addStyle(css);
  }

  // ── 菜单与设置 ──

  function registerMenuCommands() {
    GM_registerMenuCommand('设置复制内容', openCopyContentDialog);
    GM_registerMenuCommand('设置复制字幕快捷键', openShortcutCaptureDialog);
    GM_registerMenuCommand('设置单个视频页复制按钮', openVideoButtonModeDialog);
    GM_registerMenuCommand('开启／关闭调试记录', () => {
      const enabled = !isDebugEnabled();
      GM_setValue('debug', String(enabled));
      if (enabled) {
        GM_setValue('diagnosticSessionId', crypto.randomUUID());
        GM_setValue(diagnosticKey, []);
        logDebug('debug enabled', describePage);
      }
      showToast(enabled ? '调试记录已开启，旧记录已清空' : '调试记录已关闭');
    });
    GM_registerMenuCommand('调试：复制调试信息', copyDiagnostics);
  }

  function openSettings(title, render, onKey) {
    closeSettings?.();
    const previousFocus = document.activeElement;
    const mask = createElement('div', 'shortcut-mask');
    mask.tabIndex = -1;
    const dialog = createElement('div', 'shortcut-dialog');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-label', title);
    const content = createElement('div', 'settings-content');
    const actions = createElement('div', 'shortcut-actions');
    const cancel = createElement('button', '', '取消');
    actions.append(cancel);
    dialog.append(createElement('h2', '', title), content, actions);
    mask.append(dialog);
    const close = () => {
      window.removeEventListener('keydown', handleKey, true);
      mask.remove();
      closeSettings = null;
      previousFocus?.focus();
    };
    function handleKey(event) {
      if (event.isComposing || event.repeat) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        close();
      } else {
        onKey?.(event, close);
      }
    }
    cancel.addEventListener('click', close);
    mask.addEventListener('click', event => { if (event.target === mask) close(); });
    render(content, close, actions);
    document.body.appendChild(mask);
    window.addEventListener('keydown', handleKey, true);
    closeSettings = close;
    mask.focus();
  }

  function openVideoButtonModeDialog() {
    openSettings('设置单个视频页复制按钮', (content, close) => {
      content.className = `${SCRIPT_PREFIX}-mode-options`;
      for (const mode of VIDEO_BUTTON_MODES) {
        const option = document.createElement('button');
        option.type = 'button';
        option.className = `${SCRIPT_PREFIX}-mode-option`;
        option.textContent = VIDEO_BUTTON_MODE_LABELS[mode];
        option.setAttribute('aria-pressed', String(mode === getVideoButtonMode()));
        option.addEventListener('click', () => {
          GM_setValue('videoButtonMode', mode);
          scheduleEnhance(0);
          close();
        });
        content.appendChild(option);
      }
    });
  }

  function openCopyContentDialog() {
    openSettings('设置复制内容', (content, close, actions) => {
      const options = getCopyContentOptions();
      const fields = createElement('div', 'content-options');
      for (const [key, text] of [
        ['includeTitle', '附带视频标题'],
        ['includePublishedAt', '附带视频发布时间'],
        ['includeDescription', '附带视频简介'],
      ]) {
        const label = createElement('label', 'content-option');
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = options[key];
        checkbox.addEventListener('change', () => { options[key] = checkbox.checked; });
        label.append(checkbox, document.createTextNode(text));
        fields.append(label);
      }
      const hint = createElement('p', 'shortcut-hint', '字幕为必选内容。没有字幕时不复制，保留剪贴板原内容。');
      const save = createElement('button', '', '保存');
      save.addEventListener('click', () => {
        GM_setValue('copyContentOptions', options);
        close();
        showToast('复制内容设置已保存');
      });
      actions.append(save);
      content.append(fields, hint);
    });
  }

  function openShortcutCaptureDialog() {
    let current;
    const save = (shortcut, close) => {
      GM_setValue('shortcut', shortcut);
      updateVideoButtonDisplay();
      close();
      showToast(shortcut ? `快捷键已设置为 ${formatShortcutForDisplay(shortcut)}` : '已禁用快捷键');
    };
    openSettings('设置复制字幕快捷键', (content, close) => {
      current = createElement('div', 'shortcut-current', formatShortcutForDisplay(getShortcut()) || '已禁用');
      const hint = createElement('p', 'shortcut-hint', '直接按新的组合键。Esc 取消，Backspace 或 Delete 清空。');
      const actions = createElement('div', 'shortcut-actions');
      const clear = createElement('button', '', '清空快捷键');
      clear.addEventListener('click', () => save('', close));
      actions.append(clear);
      content.append(current, hint, actions);
    }, (event, close) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      const key = normalizeEventKey(event);
      if (key === 'Backspace' || key === 'Delete') return save('', close);
      const shortcut = normalizeKeyboardEvent(event);
      if (hasShortcutPrimaryKey(shortcut)) save(shortcut, close);
      else current.textContent = formatShortcutForDisplay(shortcut) || '继续按一个字母或功能键';
    });
  }

  function bindKeyboardShortcut() {
    document.addEventListener('keydown', event => {
      if (closeSettings || !isVideoLikePage() || event.defaultPrevented ||
          event.repeat || event.isComposing || isEditableTarget(event.target)) return;
      const shortcut = getShortcut();
      if (!shortcut || normalizeKeyboardEvent(event) !== shortcut) return;
      event.preventDefault();
      copyCurrentPageSubtitles(document.querySelector(`.${SCRIPT_PREFIX}-video-button`));
    }, true);
  }

  // ── 页面挂载：统一观察、重复执行不重复插入 ──

  function init() {
    addStyles();
    registerMenuCommands();
    bindKeyboardShortcut();
    const observer = new MutationObserver(records => {
      // Ignore our own labels, dialogs and toast updates, avoiding a render loop.
      if (records.some(record => !isScriptElement(record.target) &&
          (record.type === 'attributes' || record.removedNodes.length ||
            [...record.addedNodes].some(node => !isScriptElement(node))))) scheduleEnhance();
    });
    observer.observe(document.body, {
      childList: true, subtree: true, attributes: true, attributeFilter: ['href', SSR_ATTRIBUTE],
    });
    for (const event of ['load', 'popstate', 'hashchange', 'yt-navigate-finish', 'yt-page-data-updated', 'resize']) {
      window.addEventListener(event, () => scheduleEnhance(0));
    }
    // Also catches navigation performed in the page's own JS world.
    setInterval(() => {
      if (location.href !== lastUrl) scheduleEnhance(0);
    }, 1000);
    logDebug('init', describePage);
    scheduleEnhance(0);
  }

  function isScriptElement(node) {
    const element = node instanceof Element ? node : node.parentElement;
    return Boolean(element?.closest([
      `.${SCRIPT_PREFIX}-video-button-wrap`, `.${SCRIPT_PREFIX}-watchlater-button`,
      `.${SCRIPT_PREFIX}-shortcut-mask`, `.${SCRIPT_PREFIX}-toast`,
    ].join(',')));
  }

  function scheduleEnhance(delay = 200) {
    if (scheduled && delay !== 0) return;
    clearTimeout(scheduled);
    scheduled = setTimeout(() => {
      scheduled = 0;
      if (lastUrl !== location.href) {
        lastUrl = location.href;
        logDebug('navigation', describePage);
      }
      enhanceVideoPage();
      enhanceList();
    }, delay);
  }

  function enhanceVideoPage() {
    let wrapper = document.querySelector(`.${SCRIPT_PREFIX}-video-button-wrap`);
    if (!isVideoLikePage() || getVideoButtonMode() === 'hidden') {
      wrapper?.remove();
      return;
    }
    const youtube = isYouTubeVideoPage();
    const anchor = youtube ? document.querySelector(YOUTUBE_ACTIONS) : findVideoToolbarAnchor();
    // Vue hydrates Bilibili's server-rendered tree in place. An extra child can
    // make it replace #app, discarding the independently mounted navigation.
    // Removing the SSR attribute wakes our observer even if all nodes are reused.
    if (!youtube && anchor?.closest(`[${SSR_ATTRIBUTE}]`)) return;
    if (!anchor && !youtube && !isWatchlaterPlaybackPage()) {
      wrapper?.remove();
      return;
    }
    if (!wrapper) {
      wrapper = document.createElement('div');
      const button = createCopyButton('video-button', copyCurrentPageSubtitles);
      button.append(createElement('span', 'video-button-label'));
      wrapper.appendChild(button);
      if (youtube) bindYouTubeTooltip(wrapper, button);
    }
    const modifier = anchor
      ? youtube ? `${SCRIPT_PREFIX}-video-button-wrap--youtube-actions` : 'video-toolbar-right-item'
      : `${SCRIPT_PREFIX}-video-button-wrap--floating${youtube ? ` ${SCRIPT_PREFIX}-video-button-wrap--youtube` : ''}`;
    if (youtube && anchor) {
      // YouTube varies action size with the toolbar layout.
      const nativeButton = Array.from(anchor.querySelectorAll('button')).find(button =>
        !wrapper.contains(button) && button.offsetHeight > 0);
      if (nativeButton) wrapper.style.setProperty('--bili-ccc-yt-action-height', `${nativeButton.offsetHeight}px`);
      else wrapper.style.removeProperty('--bili-ccc-yt-action-height');
    }
    wrapper.className = `${SCRIPT_PREFIX}-video-button-wrap ${modifier}`;
    if (anchor && !youtube) {
      if (wrapper.nextElementSibling !== anchor) anchor.before(wrapper);
    } else {
      const parent = anchor || document.body;
      if (wrapper.parentElement !== parent) parent.appendChild(wrapper);
    }
    updateVideoButtonDisplay();
  }

  function bindYouTubeTooltip(wrapper, button) {
    const tip = createElement('span', 'youtube-tooltip');
    if (typeof tip.showPopover !== 'function') return;
    tip.popover = 'manual';
    tip.setAttribute('aria-hidden', 'true'); // The button already has an accessible name.
    wrapper.append(tip);

    const position = () => {
      const rect = button.getBoundingClientRect();
      tip.style.left = `${rect.left + rect.width / 2}px`;
      tip.style.top = `${rect.bottom + 16}px`;
    };
    const show = () => {
      if (!wrapper.classList.contains(`${SCRIPT_PREFIX}-video-button-wrap--youtube-actions`)) return;
      position();
      tip.showPopover();
    };
    const hide = () => tip.hidePopover();
    button.addEventListener('pointerenter', event => { if (event.pointerType !== 'touch') show(); });
    button.addEventListener('pointerleave', () => { if (!button.matches(':focus-visible')) hide(); });
    button.addEventListener('focus', () => { if (button.matches(':focus-visible')) show(); });
    button.addEventListener('blur', hide);
    tip.addEventListener('toggle', () => {
      if (tip.matches(':popover-open')) {
        document.addEventListener('scroll', hide, true);
        window.addEventListener('resize', hide);
        document.addEventListener('keydown', dismiss);
      } else {
        document.removeEventListener('scroll', hide, true);
        window.removeEventListener('resize', hide);
        document.removeEventListener('keydown', dismiss);
      }
    });
    function dismiss(event) {
      if (event.key === 'Escape') hide();
    }
  }

  function findVideoToolbarAnchor() {
    for (const [index, selector] of VIDEO_ANCHORS.entries()) {
      const anchor = queryAll(selector).find(element => !isScriptElement(element) && (index < 2 || isElementVisible(element)));
      if (anchor) return anchor;
    }
    return null;
  }

  function enhanceList() {
    const favorite = isFavoriteListPage();
    const root = favorite ? getFavoriteListRoot() : isWatchlaterPage() ? getWatchlaterRoot() : null;
    if (root?.closest(`[${SSR_ATTRIBUTE}]`)) return;
    queryAll(`.${SCRIPT_PREFIX}-watchlater-button`).forEach(button => {
      if (!root?.contains(button)) button.remove();
    });
    if (!root) return;
    const selector = favorite ? FAVORITE_CARD_SELECTOR : WATCHLATER_CARD_SELECTOR;
    for (const card of queryAll(selector, root)) {
      const existing = card.querySelector(`.${SCRIPT_PREFIX}-watchlater-button`);
      const identity = extractVideoIdentityFromCard(card);
      if (!identity.bvid && !identity.aid) {
        existing?.remove();
        continue;
      }
      if (existing) continue;
      const anchor = favorite ? null : queryAll('.video-card__delete', card).find(isElementVisible);
      const area = favorite ? card.querySelector('.bili-video-card__details')
        : anchor?.closest('.video-card__left') || anchor?.parentElement || card.querySelector('.video-card__left') || card;
      if (!area) continue;
      const button = createCopyButton('watchlater-button', button => {
        const context = createCopyContext(favorite ? 'favorite' : 'watchlater');
        // Cards can be reused by the site; resolve the current identity on every click.
        runCopy(() => readBilibiliSubtitles(extractVideoIdentityFromCard(card), context), button, context);
      });
      if (favorite) {
        area.classList.add(`${SCRIPT_PREFIX}-favorite-details`);
        button.classList.add(`${SCRIPT_PREFIX}-favorite-button`);
      } else if (area.matches('.video-card__left') && getComputedStyle(area).position === 'static') {
        area.style.position = 'relative';
      }
      if (anchor && area === anchor.parentElement && !area.matches('.video-card__left')) anchor.after(button);
      else area.appendChild(button);
    }
  }

  function createCopyButton(className, onClick) {
    const button = createElement('button', className);
    button.title = '复制字幕';
    button.setAttribute('aria-label', button.title);
    button.append(createCopyIcon());
    button.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      onClick(button);
    });
    return button;
  }

  // ── 复制流程与反馈 ──

  class NoSubtitlesError extends Error {
    constructor() {
      super('此视频暂无可复制的字幕');
      this.name = 'NoSubtitlesError';
    }
  }

  async function copyCurrentPageSubtitles(button) {
    if (!isVideoLikePage()) return;
    const youtube = isYouTubeVideoPage();
    const context = createCopyContext(youtube ? 'youtube' : 'bilibili');
    return runCopy(async () => youtube
      ? readYouTubeSubtitles(context)
      : readBilibiliSubtitles(await getCurrentVideoIdentity(context), context), button, context);
  }

  async function runCopy(read, button, context) {
    if (activeCopy) {
      showToast('正在复制上一条字幕，请稍候。', 0);
      return activeCopy;
    }
    setButtonState(button, 'loading');
    showToast('正在读取字幕…', 0);
    activeCopy = (async () => {
      let resetDelay = 1600;
      try {
        const result = await read();
        const subtitleText = formatSubtitleBody(result.body);
        if (!subtitleText) throw new NoSubtitlesError();
        const options = context.contentOptions;
        let metadata = result;
        let warning = '';
        if (options.includeTitle || options.includePublishedAt || options.includeDescription) {
          if (result.readMetadata) {
            try {
              metadata = { ...result, ...await result.readMetadata() };
            } catch (error) {
              warning = '附加信息未能完整读取';
              traceCopy(context, 'metadata failed', () => ({ message: error.message }));
            }
          }
          const missing = [];
          if (options.includeTitle && !metadata.title) missing.push('标题');
          if (options.includeDescription && typeof metadata.description !== 'string') missing.push('简介');
          if (options.includePublishedAt && !metadata.publishedAt) missing.push('发布时间');
          if (!warning && missing.length) warning = `${missing.join('、')}未能读取`;
        }
        const text = formatCopyText(subtitleText, metadata, options);
        // A request started on the previous video must never copy stale subtitles.
        if (context.href !== location.href) throw new Error('页面已切换，请重新复制当前视频');
        await writeClipboard(text);
        setButtonState(button, 'success');
        if (warning) resetDelay = 5000;
        showToast(`已复制字幕：${result.title || '当前视频'}（${result.body.length} 行）${warning ? `；${warning}` : ''}`,
          warning ? 5000 : 2400);
        traceCopy(context, 'success', () => ({
          lineCount: result.body.length, textLength: text.length, contentOptions: options, metadataWarning: warning,
        }));
      } catch (error) {
        const empty = error instanceof NoSubtitlesError;
        resetDelay = 5000;
        setButtonState(button, empty ? 'empty' : 'error');
        showToast(empty ? error.message : `复制失败：${toReadableError(error)}`, resetDelay);
        traceCopy(context, 'failed', () => ({ message: error.message }));
      } finally {
        if (button) buttonResetTimers.set(button, setTimeout(() => setButtonState(button, 'idle'), resetDelay));
      }
    })();
    try { await activeCopy; }
    finally { activeCopy = null; }
  }

  async function writeClipboard(text) {
    GM_setClipboard(text, { type: 'text', mimetype: 'text/plain' });
  }

  function setButtonState(button, state) {
    if (!button) {
      return;
    }

    clearTimeout(buttonResetTimers.get(button));
    buttonResetTimers.delete(button);
    button.dataset.state = state;
    button.disabled = state === 'loading';

    if (button.classList.contains(`${SCRIPT_PREFIX}-video-button`)) {
      updateVideoButtonDisplay(button);
    }

    if (button.classList.contains(`${SCRIPT_PREFIX}-watchlater-button`)) {
      button.title = getVideoButtonStateLabel(state);
      button.setAttribute('aria-label', button.title);
    }
  }

  function showToast(message, duration = 2400) {
    let toast = document.querySelector(`.${SCRIPT_PREFIX}-toast`);
    if (!toast) {
      toast = document.createElement('div');
      toast.className = `${SCRIPT_PREFIX}-toast`;
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      document.body.appendChild(toast);
    }

    toast.textContent = message;
    toast.dataset.show = 'true';
    clearTimeout(showToast.timer);
    if (duration > 0) {
      showToast.timer = setTimeout(() => {
        toast.dataset.show = 'false';
      }, duration);
    }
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
    const tooltip = wrapper?.querySelector(`.${SCRIPT_PREFIX}-youtube-tooltip`);
    if (tooltip && wrapper.classList.contains(`${SCRIPT_PREFIX}-video-button-wrap--youtube-actions`)) {
      tooltip.textContent = getVideoButtonStateLabel(state);
      button.removeAttribute('title');
    } else {
      tooltip?.hidePopover();
      button.title = title;
    }
    button.setAttribute('aria-label', title);
  }

  function getVideoButtonStateLabel(state) {
    return {
      loading: '复制中',
      success: '已复制',
      error: '复制失败',
      empty: '暂无字幕',
      idle: '复制字幕',
    }[state] || '复制字幕';
  }

  // ── B 站：视频身份、字幕轨道与正文 ──

  async function readBilibiliSubtitles(identity, context) {
    traceCopy(context, 'ensure identity input', () => ({
      identity: summarizeIdentity(identity),
    }));
    identity = await ensureVideoIdentity(identity, context);
    traceCopy(context, 'ensure identity output', () => ({
      identity: summarizeIdentity(identity),
    }));

    if (!identity?.bvid && !identity?.aid) {
      throw new Error('未识别到视频编号');
    }
    if (!identity.cid) {
      throw new Error('未识别到分 P 信息');
    }

    const subtitle = await getBestSubtitle(identity, context);
    traceCopy(context, 'subtitle selected', () => ({
      subtitle: summarizeSubtitle(subtitle),
    }));
    const subtitleUrl = normalizeSubtitleUrl(subtitle.subtitle_url || subtitle.url);
    const subtitlePayload = await requestJson(subtitleUrl, context);
    const body = extractSubtitleBody(subtitlePayload);
    if (!body.length) {
      throw new NoSubtitlesError();
    }

    const publishedAt = formatPublishTime(Number(context.videoInfo?.pubdate));
    return {
      body, title: identity.title, publishedAt,
      description: context.videoInfo?.desc,
      readMetadata: () => readBilibiliMetadata(identity, context, publishedAt),
    };
  }

  async function readBilibiliMetadata(identity, context, publishedAt) {
    let video = context.videoInfo;
    const options = context.contentOptions;
    const incomplete = !video || (options.includeDescription && typeof video.desc !== 'string') ||
      (options.includePublishedAt && !publishedAt) ||
      (options.includeTitle && (!video.title || !Array.isArray(video.pages)));
    if (incomplete && !context.loadedViewInfo) {
      video = { ...video, ...await getViewInfo(identity, context) };
      publishedAt = formatPublishTime(Number(video.pubdate)) || publishedAt;
    }
    const page = video.pages?.find(page => Number(page.cid) === identity.cid);
    return {
      title: normalizeText(video.title || identity.title),
      partTitle: video.pages?.length > 1 ? normalizeText(page?.part || '') : '',
      description: video.desc,
      publishedAt,
    };
  }

  async function getCurrentVideoIdentity(context) {
    const url = new URL(location.href);
    const initial = getInitialState();
    const video = initial.videoData || initial;
    const urlAid = Number(url.searchParams.get('aid') || url.searchParams.get('oid') || extractAid(url.href));
    const bvid = extractBvid(url.href) || (!urlAid && (
      extractBvid(document.querySelector('link[rel="canonical"]')?.href) || initial.bvid || video.bvid
    )) || '';
    const matches = bvid ? bvid === (initial.bvid || video.bvid)
      : urlAid && urlAid === Number(initial.aid || video.aid);
    if (matches) context.videoInfo = video;
    const part = Number(url.searchParams.get('p') || (matches && (initial.p || video.p)) || 1);
    const page = matches ? (video.pages || initial.pages || [])[part - 1] : null;
    let identity = {
      bvid, aid: urlAid || (matches ? Number(initial.aid || video.aid || 0) : 0),
      cid: Number(url.searchParams.get('cid') || page?.cid ||
        (matches && !url.searchParams.has('p') ? initial.cid || video.cid : 0) || 0),
      title: matches ? video.title || '' : '',
    };
    if (!identity.cid || (!identity.bvid && !identity.aid)) {
      const view = await getViewInfo(identity, context);
      const selected = view.pages?.[part - 1];
      if (!identity.cid && !selected && part !== 1) throw new Error(`未找到第 ${part} 分 P`);
      identity = {
        bvid: view.bvid || bvid, aid: Number(view.aid),
        cid: identity.cid || Number(selected?.cid || view.cid || 0), title: view.title,
      };
    }
    traceCopy(context, 'current video', () => ({ part, initialMatches: Boolean(matches), identity }));
    return identity;
  }

  async function ensureVideoIdentity(identity, context) {
    const normalized = normalizeVideoIdentity(identity);
    if (normalized.cid && (normalized.bvid || normalized.aid)) {
      return normalized;
    }

    const view = await getViewInfo(normalized, context);
    const firstPage = view.pages?.[0];
    traceCopy(context, 'ensured identity page selected', () => ({
      usesFirstPageCid: !normalized.cid,
      firstPageCid: firstPage?.cid || 0,
    }));
    return {
      bvid: view.bvid || normalized.bvid,
      aid: Number(view.aid || normalized.aid || 0),
      cid: Number(normalized.cid || firstPage?.cid || view.cid || 0),
      title: normalized.title || view.title || '',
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
    const json = await requestBilibiliApi(url, context);
    if (!json.data) {
      throw new Error('无法读取视频信息');
    }
    context.videoInfo = json.data;
    context.loadedViewInfo = true;
    traceCopy(context, 'view info response', () => ({
      bvid: json.data.bvid,
      aid: json.data.aid,
      pages: json.data.pages?.length || 0,
      firstCid: json.data.pages?.[0]?.cid || json.data.cid || 0,
    }));
    return json.data;
  }

  async function getBestSubtitle(identity, context) {
    const params = new URLSearchParams({ cid: String(identity.cid) });
    if (identity.bvid) params.set('bvid', identity.bvid);
    if (identity.aid) params.set('aid', String(identity.aid));
    const { data } = await requestBilibiliApi(`${API_BASE}/x/player/wbi/v2?${params}`, context);
    const subtitles = (data?.subtitle?.subtitles || data?.subtitle?.list || data?.subtitles || [])
      .filter(subtitle => subtitle.subtitle_url || subtitle.url);
    traceCopy(context, 'subtitle tracks', () => ({
      identity, needLogin: Boolean(data?.need_login_subtitle), tracks: summarizeSubtitleTracks(subtitles),
    }));
    if (subtitles.length) return chooseSubtitle(subtitles);
    if (data?.need_login_subtitle) throw new Error('字幕接口要求登录，请确认浏览器已登录 B 站');
    throw new NoSubtitlesError();
  }

  function chooseSubtitle(subtitles) {
    const fallbackPriority = ['zh-cn', 'zh-hans', 'zh', 'ai-zh', 'zh-hant', 'en'];

    return subtitles
      .map((subtitle, index) => ({
        subtitle,
        score: scoreSubtitle(subtitle, fallbackPriority) - index / 100,
      }))
      .sort((a, b) => b.score - a.score)[0].subtitle;
  }

  function scoreSubtitle(subtitle, fallbackPriority) {
    const language = String(subtitle.lan || '').toLowerCase();
    const label = String(subtitle.lan_doc || '').toLowerCase();
    const haystack = `${language} ${label}`;

    if (haystack.includes(PREFERRED_LANGUAGE)) {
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
      .map(item => String(item.content || '').trim())
      .filter(Boolean);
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

  function normalizeVideoIdentity(source) {
    return {
      bvid: source?.bvid || extractBvid(source?.href || source?.url || ''),
      aid: Number(source?.aid || source?.oid || extractAid(source?.href || source?.url || '') || 0),
      cid: Number(source?.cid || 0),
      title: String(source?.title || '').trim(),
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

  // ── YouTube：播放器字幕与原生文字记录 ──

  async function readYouTubeSubtitles(context) {
    const videoId = getYouTubeVideoId();
    if (!videoId) {
      throw new Error('未识别到 YouTube 视频编号');
    }

    const snapshot = await waitForYouTubePlayerResponse(videoId, context);
    const response = snapshot.response;
    const responseVideoId = String(response?.videoDetails?.videoId || '');
    if (responseVideoId !== videoId) {
      throw new Error('YouTube 播放器状态尚未切换到当前视频，请稍后重试');
    }

    const renderer = response?.captions?.playerCaptionsTracklistRenderer;
    const tracks = Array.isArray(renderer?.captionTracks)
      ? renderer.captionTracks.filter(track => track?.baseUrl)
      : [];
    traceCopy(context, 'youtube subtitle tracks resolved', () => ({
      videoId,
      responseSource: snapshot.source,
      responseVideoId,
      trackCount: tracks.length,
      tracks: summarizeYouTubeSubtitleTracks(tracks),
      playabilityStatus: response?.playabilityStatus?.status || '',
    }));

    let body = [];
    if (tracks.length) {
      const originalLanguage = getYouTubeOriginalLanguage(response, renderer);
      const track = chooseYouTubeSubtitleTrack(tracks, originalLanguage);
      traceCopy(context, 'youtube subtitle selected', () => ({
        videoId,
        originalLanguage,
        track: summarizeYouTubeSubtitleTrack(track),
      }));
      body = await fetchYouTubeSubtitleBody(track, context);
    } else {
      traceCopy(context, 'youtube subtitle tracks empty, trying native transcript panel', () => ({
        videoId,
      }));
      try {
        body = await fetchYouTubeTranscriptDomBody(context);
      } catch (error) {
        traceCopy(context, 'youtube empty-track native transcript panel failed', () => ({
          videoId,
          message: error?.message || String(error),
        }));
        const reason = normalizeText(response?.playabilityStatus?.reason || '');
        if (context.href !== location.href) throw error;
        if (reason) throw new Error(reason);
        throw new NoSubtitlesError();
      }
    }

    if (!body.length) {
      throw new NoSubtitlesError();
    }

    return {
      body,
      title: normalizeText(response?.videoDetails?.title || document.title.replace(/\s*-\s*YouTube\s*$/, '')),
      description: response?.videoDetails?.shortDescription,
      publishedAt: formatPublishTime(snapshot.publishDate),
    };
  }

  async function waitForYouTubePlayerResponse(videoId, context) {
    let lastSnapshot = getYouTubePlayerResponseSnapshot(videoId);
    for (let attempt = 0; attempt < 8 && !lastSnapshot.response; attempt += 1) {
      await delay(250);
      lastSnapshot = getYouTubePlayerResponseSnapshot(videoId);
    }

    traceCopy(context, 'youtube player response resolved', () => ({
      videoId,
      source: lastSnapshot.source,
      matched: Boolean(lastSnapshot.response),
      candidates: lastSnapshot.candidates,
    }));
    if (!lastSnapshot.response) {
      throw new Error('没有读取到当前 YouTube 播放器字幕信息，请稍后重试');
    }
    return lastSnapshot;
  }

  function getYouTubePlayerResponseSnapshot(targetVideoId = getYouTubeVideoId()) {
    const pageWindow = getPageWindow();
    const player = pageWindow?.document?.getElementById('movie_player') || document.getElementById('movie_player');
    const candidates = [];

    try {
      if (typeof player?.getPlayerResponse === 'function') {
        candidates.push({ source: 'movie_player.getPlayerResponse', response: player.getPlayerResponse() });
      }
    } catch (error) {
      candidates.push({ source: 'movie_player.getPlayerResponse', error: error?.message || String(error) });
    }

    candidates.push({ source: 'ytInitialPlayerResponse', response: pageWindow?.ytInitialPlayerResponse });
    const playerArgs = pageWindow?.ytplayer?.config?.args || {};
    candidates.push({ source: 'ytplayer.config.args.raw_player_response', response: playerArgs.raw_player_response });
    candidates.push({
      source: 'ytplayer.config.args.player_response',
      response: parseJsonObject(playerArgs.player_response),
    });

    const summaries = candidates.map(candidate => ({
      source: candidate.source,
      videoId: String(candidate.response?.videoDetails?.videoId || ''),
      hasCaptions: Boolean(candidate.response?.captions?.playerCaptionsTracklistRenderer),
      trackCount: Array.isArray(candidate.response?.captions?.playerCaptionsTracklistRenderer?.captionTracks)
        ? candidate.response.captions.playerCaptionsTracklistRenderer.captionTracks.length
        : 0,
      error: candidate.error || '',
    }));
    const matched = candidates.find(candidate => {
      const candidateVideoId = String(candidate.response?.videoDetails?.videoId || '');
      return candidate.response && candidateVideoId && candidateVideoId === targetVideoId;
    });

    const dateSource = candidates.find(({ response }) => response?.videoDetails?.videoId === targetVideoId &&
      response.microformat?.playerMicroformatRenderer?.publishDate);
    return {
      publishDate: dateSource?.response.microformat.playerMicroformatRenderer.publishDate,
      source: matched?.source || '',
      response: matched?.response || null,
      candidates: summaries,
    };
  }

  function getPageWindow() {
    return typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  }

  function parseJsonObject(value) {
    if (value && typeof value === 'object') {
      return value;
    }
    if (typeof value !== 'string' || !value.trim()) {
      return null;
    }

    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (error) {
      return null;
    }
  }

  function getYouTubeOriginalLanguage(response, renderer) {
    const direct =
      response?.videoDetails?.defaultAudioLanguage ||
      response?.microformat?.playerMicroformatRenderer?.defaultAudioLanguage ||
      '';
    if (direct) {
      return normalizeYouTubeLanguageCode(direct);
    }

    const audioTracks = Array.isArray(renderer?.audioTracks) ? renderer.audioTracks : [];
    const defaultIndex = Number(renderer?.defaultAudioTrackIndex || 0);
    const audioTrackId = audioTracks[defaultIndex]?.audioTrackId || audioTracks[0]?.audioTrackId || '';
    return normalizeYouTubeLanguageCode(String(audioTrackId).split('.')[0]);
  }

  function chooseYouTubeSubtitleTrack(tracks, originalLanguage) {
    return tracks
      .map((track, index) => ({
        track,
        score: scoreYouTubeSubtitleTrack(track, originalLanguage) - index / 100,
      }))
      .sort((a, b) => b.score - a.score)[0].track;
  }

  function scoreYouTubeSubtitleTrack(track, originalLanguage) {
    const language = normalizeYouTubeLanguageCode(track?.languageCode);
    const manualBonus = track?.kind === 'asr' ? 0 : 30;
    if (language === 'zh' || language.startsWith('zh-')) {
      return 400 + manualBonus;
    }
    if (originalLanguage && (language === originalLanguage || language.startsWith(`${originalLanguage}-`))) {
      return 300 + manualBonus;
    }
    if (language === 'en' || language.startsWith('en-')) {
      return 200 + manualBonus;
    }
    return 100 + manualBonus;
  }

  function normalizeYouTubeLanguageCode(language) {
    return String(language || '').trim().toLowerCase().replace(/_/g, '-');
  }

  async function fetchYouTubeSubtitleBody(track, context) {
    if (/[?&]exp=xpe(?:&|$)/.test(track?.baseUrl || '')) {
      traceCopy(context, 'youtube proof-token subtitle routed to native transcript fallback', () => ({
        track: summarizeYouTubeSubtitleTrack(track),
      }));
      return fetchYouTubeTranscriptDomBody(context);
    }

    let timedTextError = null;
    const jsonUrl = getYouTubeSubtitleUrl(track?.baseUrl, 'json3');
    try {
      const payload = await requestJson(jsonUrl, context);
      const body = extractYouTubeJson3Body(payload);
      traceCopy(context, 'youtube json3 subtitle parsed', () => ({
        url: sanitizeUrl(jsonUrl),
        lineCount: body.length,
      }));
      if (body.length) {
        return body;
      }
    } catch (error) {
      timedTextError = error;
      traceCopy(context, 'youtube json3 subtitle failed', () => ({
        url: sanitizeUrl(jsonUrl),
        message: error?.message || String(error),
      }));
    }

    const xmlUrl = getYouTubeSubtitleUrl(track?.baseUrl, '');
    try {
      const payload = await requestText(xmlUrl, context);
      const body = extractYouTubeXmlBody(payload);
      traceCopy(context, 'youtube xml subtitle parsed', () => ({
        url: sanitizeUrl(xmlUrl),
        lineCount: body.length,
      }));
      if (body.length) {
        return body;
      }
    } catch (error) {
      timedTextError = error;
      traceCopy(context, 'youtube xml subtitle failed', () => ({
        url: sanitizeUrl(xmlUrl),
        message: error?.message || String(error),
      }));
    }

    try {
      const body = await fetchYouTubeTranscriptDomBody(context);
      if (body.length) {
        return body;
      }
    } catch (error) {
      traceCopy(context, 'youtube native transcript panel fallback failed', () => ({
        message: error?.message || String(error),
      }));
      const needsProof =
        /HTTP 401|HTTP 403/.test(timedTextError?.message || '') ||
        /[?&]exp=xpe(?:&|$)/.test(track?.baseUrl || '');
      if (needsProof) {
        throw new Error(`YouTube 字幕需要额外验证，页面文字记录回退也失败：${error?.message || String(error)}`);
      }
      throw timedTextError || error;
    }

    throw new NoSubtitlesError();
  }

  async function fetchYouTubeTranscriptDomBody(context) {
    let opened = false;
    // YouTube renders the description button after the player and toolbar.
    for (let attempt = 0; attempt < 30; attempt += 1) {
      if (context.href !== location.href) throw new Error('页面已切换，请重新复制当前视频');
      const body = extractYouTubeTranscriptDomBody();
      if (body.length) {
        traceCopy(context, 'youtube native transcript parsed', () => ({ lineCount: body.length }));
        return body;
      }
      const button = opened ? null : findYouTubeTranscriptOpenButton();
      if (button) {
        traceCopy(context, 'youtube native transcript opening', () => ({ button: describeElement(button) }));
        button.click();
        opened = true;
      }
      await delay(200);
    }
    throw new Error(opened
      ? 'YouTube 文字记录面板打开后没有渲染字幕行'
      : '没有找到 YouTube 的“内容转文字”按钮');
  }

  function findYouTubeTranscriptOpenButton() {
    const buttons = queryAll('ytd-video-description-transcript-section-renderer button');
    return buttons.find(isElementVisible) || buttons.find(button => button.isConnected) || null;
  }

  function extractYouTubeTranscriptDomBody() {
    const panels = queryAll(TRANSCRIPT_PANELS);
    const panel =
      panels.find(element => element.getAttribute('visibility') === 'ENGAGEMENT_PANEL_VISIBILITY_EXPANDED') ||
      panels.find(isElementVisible) ||
      null;
    if (!(panel instanceof Element)) {
      return [];
    }

    return queryAll('.segment-text, transcript-segment-view-model > span[role="text"]', panel)
      .map(element => normalizeYouTubeCaptionText(element.textContent || ''))
      .filter(Boolean);
  }

  function getYouTubeSubtitleUrl(baseUrl, format) {
    const url = new URL(normalizeSubtitleUrl(baseUrl), location.href);
    if (format) {
      url.searchParams.set('fmt', format);
    } else {
      url.searchParams.delete('fmt');
    }
    return url.toString();
  }

  function extractYouTubeJson3Body(payload) {
    const events = Array.isArray(payload?.events) ? payload.events : [];
    return events
      .map(event => {
        if (Array.isArray(event?.segs)) {
          return event.segs.map(segment => String(segment?.utf8 || '')).join('');
        }
        return String(event?.utf8 || '');
      })
      .map(normalizeYouTubeCaptionText)
      .filter(Boolean);
  }

  function extractYouTubeXmlBody(payload) {
    const source = String(payload || '');
    if (!source.trim()) {
      return [];
    }

    return Array.from(source.matchAll(/<(text|p)\b[^>]*>([\s\S]*?)<\/\1>/gi))
      .map(match => match[2].replace(/<[^>]*>/g, ''))
      .map(decodeYouTubeXmlEntities)
      .map(normalizeYouTubeCaptionText)
      .filter(Boolean);
  }

  function decodeYouTubeXmlEntities(text) {
    const namedEntities = {
      amp: '&',
      apos: "'",
      gt: '>',
      lt: '<',
      quot: '"',
    };

    return String(text || '')
      .replace(/&#x([0-9a-f]+);/gi, (match, value) => safeCodePoint(Number.parseInt(value, 16), match))
      .replace(/&#(\d+);/g, (match, value) => safeCodePoint(Number.parseInt(value, 10), match))
      .replace(/&(amp|apos|gt|lt|quot);/gi, (match, name) => namedEntities[name.toLowerCase()] || match);
  }

  function safeCodePoint(value, fallback) {
    return Number.isInteger(value) && value >= 0 && value <= 0x10ffff
      ? String.fromCodePoint(value) : fallback;
  }

  function normalizeYouTubeCaptionText(text) {
    return String(text || '')
      .replace(/\u200b/g, '')
      .replace(/\n+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // ── 网络：传输与解析分开，HTTP 错误不重复请求 ──

  async function requestBilibiliApi(url, context) {
    const json = await requestJson(url, context);
    traceCopy(context, 'bilibili api response code', () => ({
      url: sanitizeUrl(url),
      code: json.code,
      message: json.message,
    }));
    if (typeof json.code === 'number' && json.code !== 0) {
      throw new Error(json.message || `Bilibili API ${json.code}`);
    }
    return json;
  }

  async function requestJson(url, context) {
    return JSON.parse(await requestText(url, context));
  }

  async function requestText(url, context) {
    url = normalizeSubtitleUrl(url);
    let response;
    // Subtitle CDN requires the userscript transport; same-site requests use fetch.
    if (/(^|\.)hdslb\.com$/i.test(new URL(url).hostname)) {
      response = await gmRequest(url);
    } else {
      try {
        const result = await fetch(url, {
          credentials: 'include', cache: 'no-cache', signal: AbortSignal.timeout(20000),
        });
        response = { status: result.status, text: await result.text() };
      } catch (error) {
        traceCopy(context, 'fetch unavailable, using GM', () => ({ url: sanitizeUrl(url), message: error.message }));
        response = await gmRequest(url);
      }
    }
    traceCopy(context, 'response', () => ({ url: sanitizeUrl(url), status: response.status, length: response.text.length }));
    if (response.status < 200 || response.status >= 300) {
      throw new Error(`HTTP ${response.status}：${summarizeHttpErrorBody(response.text)}`);
    }
    return response.text;
  }

  function gmRequest(url) {
    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        method: 'GET', url, responseType: 'text', withCredentials: true, timeout: 20000,
        onload: response => resolve({ status: response.status, text: response.responseText || '' }),
        onerror: () => reject(new Error(`网络请求失败：${sanitizeUrl(url)}`)),
        ontimeout: () => reject(new Error(`网络请求超时：${sanitizeUrl(url)}`)),
      });
    });
  }

  function summarizeHttpErrorBody(rawBody) {
    const text = String(rawBody || '').trim();
    if (!text) {
      return '';
    }

    try {
      const payload = JSON.parse(text);
      const detail =
        payload?.error?.message ||
        payload?.error?.status ||
        payload?.message ||
        payload?.status ||
        '';
      if (detail) {
        return normalizeText(detail).slice(0, 300);
      }
    } catch (error) {
      // Fall through to a short plain-text summary.
    }

    return normalizeText(text.replace(/<[^>]*>/g, ' ')).slice(0, 300);
  }

  // ── 通用工具 ──

  function isVideoLikePage() {
    return Boolean(
      isYouTubeVideoPage() ||
        extractBvid(location.href) ||
        /\/video\//.test(location.pathname) ||
        isWatchlaterPlaybackPage()
    );
  }

  function isYouTubeHost() {
    return /(^|\.)youtube\.com$/i.test(location.hostname);
  }

  function isYouTubeVideoPage() {
    return isYouTubeHost() && location.pathname === '/watch' && Boolean(getYouTubeVideoId());
  }

  function getYouTubeVideoId(url = location.href) {
    try {
      const parsed = new URL(url, location.href);
      return parsed.hostname.match(/(^|\.)youtube\.com$/i) && parsed.pathname === '/watch'
        ? String(parsed.searchParams.get('v') || '').trim()
        : '';
    } catch (error) {
      return '';
    }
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

  function isFavoriteListPage() {
    const path = location.pathname.replace(/\/+$/, '');
    return location.hostname === 'space.bilibili.com' && /\/favlist$/.test(path);
  }

  function hasPlayableVideoSearchParams(searchParams) {
    return ['bvid', 'aid', 'oid'].some(key => searchParams.has(key));
  }

  function getWatchlaterRoot() {
    return document.querySelector('main.watchlater-list') || document.querySelector('.watchlater-list');
  }

  function getFavoriteListRoot() {
    return (
      document.querySelector('main.space-main.route_favlist') ||
      document.querySelector('main.route_favlist') ||
      document.querySelector('.space-favlist') ||
      document.querySelector('#app')
    );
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

  function formatSubtitleBody(body) {
    const lines = [];
    let previous = '';
    body.forEach(line => {
      const content = line.replace(/\s+/g, ' ').trim();
      if (content && content !== previous) {
        lines.push(content);
        previous = content;
      }
    });
    const text = lines.join('');
    return lines.join(/[\u3400-\u9FFF\uF900-\uFAFF]/.test(text) ? '，' : ', ');
  }

  function formatPublishTime(value) {
    // YouTube sometimes provides only a date. Keep the precision supplied by the platform.
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
    const milliseconds = typeof value === 'number' ? value * 1000 : Date.parse(value);
    if (!Number.isFinite(milliseconds) || milliseconds <= 0) return '';
    const date = new Date(milliseconds);
    if (!Number.isFinite(date.getTime())) return '';
    const local = date.toLocaleString('sv-SE', {
      timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    });
    return `${local}（北京时间）`;
  }

  function formatCopyText(subtitleText, metadata, options) {
    const sections = [];
    if (options.includeTitle && metadata.title) {
      const part = metadata.partTitle && metadata.partTitle !== metadata.title ? `\n分 P：${metadata.partTitle}` : '';
      sections.push(`标题：${metadata.title}${part}`);
    }
    if (options.includePublishedAt && metadata.publishedAt) sections.push(`发布时间：${metadata.publishedAt}`);
    if (options.includeDescription && typeof metadata.description === 'string' && metadata.description.trim()) {
      sections.push(`简介：\n${metadata.description.trim()}`);
    }
    if (!sections.length) return subtitleText;
    return [...sections, `字幕：\n${subtitleText}`].join('\n\n');
  }

  function delay(milliseconds) {
    return new Promise(resolve => setTimeout(resolve, milliseconds));
  }

  function createElement(tag, className = '', text = '') {
    const element = document.createElement(tag);
    if (className) element.className = `${SCRIPT_PREFIX}-${className}`;
    if (tag === 'button') element.type = 'button';
    if (text) element.textContent = text;
    return element;
  }

  function createCopyIcon() {
    const namespace = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(namespace, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const path = document.createElementNS(namespace, 'path');
    path.setAttribute('d', COPY_ICON_PATH);
    svg.append(path);
    return svg;
  }

  function queryAll(selector, root = document) {
    return Array.from(root.querySelectorAll(selector));
  }

  function getDefaultShortcut() {
    return isApplePlatform() ? 'Meta+Shift+V' : 'Ctrl+Shift+V';
  }

  function isApplePlatform() {
    const platform = String(navigator.userAgentData?.platform || navigator.platform || navigator.userAgent || '');
    return /Mac|iPhone|iPad|iPod/i.test(platform);
  }

  function getShortcut() {
    const shortcut = normalizeShortcutInput(GM_getValue('shortcut', DEFAULT_SHORTCUT));
    return hasShortcutPrimaryKey(shortcut) ? shortcut : '';
  }

  function getVideoButtonMode() {
    const fallback = isYouTubeVideoPage() ? 'icon' : DEFAULT_VIDEO_BUTTON_MODE;
    return normalizeVideoButtonMode(GM_getValue('videoButtonMode', fallback)) || fallback;
  }

  function getCopyContentOptions() {
    const saved = GM_getValue('copyContentOptions', {});
    return {
      includeTitle: saved.includeTitle === true,
      includePublishedAt: saved.includePublishedAt !== false,
      includeDescription: saved.includeDescription === true,
    };
  }

  function normalizeVideoButtonMode(input) {
    const value = String(input || '').trim().toLowerCase();
    return VIDEO_BUTTON_MODES.includes(value) ? value : '';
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
    if (key === ' ') return 'Space';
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
      target.isContentEditable || target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')
    );
  }

  function toReadableError(error) {
    const message = error?.message || String(error);
    if (/YouTube|文字记录/i.test(message)) {
      return message;
    }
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

  // ── 精简诊断：跨刷新保留最近 150 条，页面快照按需采集 ──

  function isDebugEnabled() {
    return String(GM_getValue('debug', 'false')) === 'true';
  }

  function createCopyContext(source) {
    return { id: ++copySequence, source, href: location.href, contentOptions: getCopyContentOptions() };
  }

  function traceCopy(context, event, payload) {
    logDebug(event, payload, context);
  }

  function logDebug(event, payload, context) {
    if (!isDebugEnabled()) return;
    const session = GM_getValue('diagnosticSessionId', '');
    const entries = GM_getValue(diagnosticKey, []).filter(entry => entry.session === session);
    entries.push({
      session, page: pageLoadId, at: new Date().toISOString(),
      href: sanitizeUrl(location.href), copy: context?.id, source: context?.source,
      event, detail: typeof payload === 'function' ? payload() : payload,
    });
    GM_setValue(diagnosticKey, entries.slice(-150));
  }

  function describeElement(element) {
    if (!element) return null;
    return {
      tag: element.tagName.toLowerCase(), id: element.id,
      class: String(element.className).slice(0, 200), children: element.childElementCount,
    };
  }

  function describePage() {
    const favorite = isFavoriteListPage();
    const root = favorite ? getFavoriteListRoot() : getWatchlaterRoot();
    const cards = root ? queryAll(favorite ? FAVORITE_CARD_SELECTOR : WATCHLATER_CARD_SELECTOR, root) : [];
    return {
      href: sanitizeUrl(location.href),
      kind: isYouTubeVideoPage() ? 'youtube' : isVideoLikePage() ? 'video' : favorite ? 'favorite' : 'watchlater',
      readyState: document.readyState,
      header: describeElement(document.querySelector('#biliMainHeader')),
      toolbar: VIDEO_ANCHORS.map(selector => ({ selector, count: queryAll(selector).length })),
      root: describeElement(root), cardCount: cards.length,
      cards: cards.slice(0, 3).map(card => ({
        element: describeElement(card), identity: extractVideoIdentityFromCard(card),
        children: Array.from(card.children).slice(0, 6).map(describeElement),
      })),
      buttons: queryAll(`.${SCRIPT_PREFIX}-video-button, .${SCRIPT_PREFIX}-watchlater-button`).length,
      youtube: isYouTubeVideoPage() ? {
        actions: queryAll(YOUTUBE_ACTIONS).length,
        panels: queryAll(TRANSCRIPT_PANELS).map(describeElement),
        lines: extractYouTubeTranscriptDomBody().length,
      } : undefined,
    };
  }

  async function copyDiagnostics() {
    const report = {
      version: SCRIPT_VERSION, page: describePage(),
      entries: GM_getValue(diagnosticKey, []),
    };
    await writeClipboard(JSON.stringify(report, null, 2));
    showToast('已复制调试信息');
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

  function summarizeIdentity(identity) {
    const normalized = normalizeVideoIdentity(identity);
    return {
      bvid: normalized.bvid || '',
      aid: normalized.aid || 0,
      cid: normalized.cid || 0,
      title: normalized.title || '',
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

  function summarizeYouTubeSubtitleTrack(track) {
    const name = track?.name?.simpleText || track?.name?.runs?.map(run => run?.text || '').join('') || '';
    return {
      languageCode: track?.languageCode || '',
      name: normalizeText(name).slice(0, 120),
      kind: track?.kind || '',
      vssId: track?.vssId || '',
      isTranslatable: Boolean(track?.isTranslatable),
      url: sanitizeUrl(track?.baseUrl || ''),
    };
  }

  function summarizeYouTubeSubtitleTracks(tracks) {
    return (Array.isArray(tracks) ? tracks : [])
      .slice(0, 12)
      .map(summarizeYouTubeSubtitleTrack);
  }

  init();
})();
