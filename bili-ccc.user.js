// ==UserScript==
// @name         Bili-CCC
// @namespace    https://github.com/local/bili-ccc
// @version      0.1.56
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

  const SCRIPT_PREFIX = 'bili-ccc';
  const SCRIPT_VERSION = '0.1.56';
  const API_BASE = 'https://api.bilibili.com';
  const DEFAULT_SHORTCUT = getDefaultShortcut();
  const PREFERRED_LANGUAGE = 'zh';
  const DEFAULT_DEBUG = false;
  const DEFAULT_VIDEO_BUTTON_MODE = 'full';
  const DEFAULT_FAVORITE_DELETE_BUTTON_ENABLED = false;
  const VIDEO_BUTTON_MODES = ['full', 'icon', 'hidden'];
  const VIDEO_BUTTON_MODE_LABELS = {
    full: '显示图标和文字',
    icon: '显示图标',
    hidden: '隐藏（仅快捷键）',
  };
  // Debug recording is intentionally cross-page: operate freely, even across tabs,
  // then copy diagnostics once at the end.
  const COPY_DIAGNOSTIC_LIMIT = 500;
  const DIAGNOSTIC_STORAGE_KEY = 'diagnostics';
  const DIAGNOSTIC_SESSION_KEY = 'diagnosticSessionId';
  const DIAGNOSTIC_SNAPSHOT_MIN_INTERVAL_MS = 2500;
  const VIDEO_TOPBAR_STABLE_MS = 2500;
  const VIDEO_TOPBAR_STABLE_GUARD_MS = 12000;
  const VIDEO_TOPBAR_STABLE_MAX_RETRIES = 12;
  const PAGE_STARTED_AT = Date.now();
  const PAGE_LOAD_ID = `${PAGE_STARTED_AT.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const VIDEO_ENHANCE_DEBOUNCE_MS = 800;
  const WATCHLATER_ENHANCE_DEBOUNCE_MS = 1000;
  const WATCHLATER_CARD_SELECTOR = [
    '.watchlater-list-container > .video-card.video-card--grid',
    '.watchlater-list-container > .video-card',
  ].join(',');
  const FAVORITE_CARD_SELECTOR = [
    'main.route_favlist .bili-video-card',
    '.space-favlist .bili-video-card',
    '.fav-list-main .bili-video-card',
    '.bili-video-card',
  ].join(',');
  const WATCHLATER_DELETE_SELECTOR = '.video-card__delete';
  const WATCHLATER_DELETE_ICON_STORAGE_KEY = 'watchlaterDeleteIconHtml';
  const WATCHLATER_DELETE_ICON_MAX_LENGTH = 3000;
  const FAVORITE_DELETE_BUTTON_ENABLED_KEY = 'favoriteDeleteButtonEnabled';
  const FAVORITE_VIDEO_RESOURCE_TYPE = 2;
  const TOPBAR_CONTENT_SELECTORS = [
    '#biliMainHeader',
    '#internationalHeader',
    '.bili-header',
    '.bili-header__bar',
    '.international-header',
    '.mini-header',
    '.bili-header-m',
    '.bili-header .left-entry',
    '.bili-header .center-search-container',
    '.bili-header .right-entry',
    '.left-entry',
    '.center-search-container',
    '.right-entry',
    '.nav-search-box',
  ];
  const BUTTON_ICON = [
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">',
    '<path d="M8 4.75A2.75 2.75 0 0 1 10.75 2h2.5A2.75 2.75 0 0 1 16 4.75V5h1.25A2.75 2.75 0 0 1 20 7.75v10.5A2.75 2.75 0 0 1 17.25 21H6.75A2.75 2.75 0 0 1 4 18.25V7.75A2.75 2.75 0 0 1 6.75 5H8v-.25Zm1.5.25h5v-.25c0-.69-.56-1.25-1.25-1.25h-2.5c-.69 0-1.25.56-1.25 1.25V5Zm-2.75 1.5c-.69 0-1.25.56-1.25 1.25v10.5c0 .69.56 1.25 1.25 1.25h10.5c.69 0 1.25-.56 1.25-1.25V7.75c0-.69-.56-1.25-1.25-1.25H6.75Zm2.75 4.25c0-.41.34-.75.75-.75h3.5a.75.75 0 0 1 0 1.5h-3.5a.75.75 0 0 1-.75-.75Zm0 3.5c0-.41.34-.75.75-.75h5.5a.75.75 0 0 1 0 1.5h-5.5a.75.75 0 0 1-.75-.75Z"></path>',
    '</svg>',
  ].join('');
  const DELETE_ICON = [
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">',
    '<path d="M9.25 3a1.75 1.75 0 0 0-1.66 1.2L7.32 5H4.75a.75.75 0 0 0 0 1.5h.79l.73 12.1A2.75 2.75 0 0 0 9.02 21h5.96a2.75 2.75 0 0 0 2.75-2.4l.73-12.1h.79a.75.75 0 0 0 0-1.5h-2.57l-.27-.8A1.75 1.75 0 0 0 14.75 3h-5.5Zm-.35 2 .1-.32a.25.25 0 0 1 .25-.18h5.5c.11 0 .21.07.25.18l.1.32H8.9Zm-1.85 1.5h9.9l-.72 12.01a1.25 1.25 0 0 1-1.25.99H9.02a1.25 1.25 0 0 1-1.25-.99L7.05 6.5Zm3.2 2.5a.75.75 0 0 1 .75.75v6.5a.75.75 0 0 1-1.5 0v-6.5A.75.75 0 0 1 10.25 9Zm3.5 0a.75.75 0 0 1 .75.75v6.5a.75.75 0 0 1-1.5 0v-6.5a.75.75 0 0 1 .75-.75Z"></path>',
    '</svg>',
  ].join('');
  let observer = null;
  let observerRoot = null;
  let scheduled = 0;
  let lastUrl = location.href;
  let activeCopy = null;
  let debugEnabled = null;
  let lastWatchlaterScanLogAt = 0;
  let lastFavoriteScanLogAt = 0;
  let lastEnhanceScheduleLogAt = 0;
  let videoToolbarRetryCount = 0;
  let watchlaterRootRetryCount = 0;
  let favoriteRootRetryCount = 0;
  let topbarShellDeferRetryCount = 0;
  let videoTopbarStableDeferRetryCount = 0;
  let videoTopbarReadySince = 0;
  let lastVideoButtonPlacementSignature = '';
  let copySequence = 0;
  let diagnosticsLoaded = false;
  let diagnosticSessionId = '';
  const lastDiagnosticSnapshotAt = {};
  const copyDiagnostics = [];

  function init() {
    logDebug('init', {
      href: sanitizeUrl(location.href),
      shortcut: getShortcut(),
      videoButtonMode: getVideoButtonMode(),
      favoriteDeleteButtonEnabled: isFavoriteDeleteButtonEnabled(),
      readyState: document.readyState,
      pageLoadId: PAGE_LOAD_ID,
    });
    addStyles();
    registerMenuCommands();
    bindKeyboardShortcut();
    observeDom();
    patchHistory();
    bindYouTubeNavigation();
    scheduleEnhance();
    recordDiagnosticSnapshot('init', { force: true });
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
        height: 36px;
        margin-left: 8px;
      }

      .${SCRIPT_PREFIX}-video-button-wrap--youtube-actions .${SCRIPT_PREFIX}-video-button {
        height: 36px;
        padding: 0 16px;
        border-radius: 18px;
        background: var(--yt-spec-badge-chip-background, rgba(0, 0, 0, .05));
        color: var(--yt-spec-text-primary, #0f0f0f);
        font-family: Roboto, Arial, sans-serif;
        font-size: 14px;
        font-weight: 500;
        line-height: 36px;
      }

      .${SCRIPT_PREFIX}-video-button-wrap--youtube-actions .${SCRIPT_PREFIX}-video-button:hover {
        background: var(--yt-spec-button-chip-background-hover, rgba(0, 0, 0, .1));
        color: var(--yt-spec-text-primary, #0f0f0f);
      }

      .${SCRIPT_PREFIX}-video-button-wrap--youtube-actions.${SCRIPT_PREFIX}-video-button-wrap--icon {
        width: 36px;
      }

      .${SCRIPT_PREFIX}-video-button-wrap--youtube-actions.${SCRIPT_PREFIX}-video-button-wrap--icon .${SCRIPT_PREFIX}-video-button {
        width: 36px;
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

      .${SCRIPT_PREFIX}-favorite-details.${SCRIPT_PREFIX}-favorite-details--delete .bili-video-card__subtitle {
        padding-right: 52px !important;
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

      .${SCRIPT_PREFIX}-favorite-details.${SCRIPT_PREFIX}-favorite-details--delete > .${SCRIPT_PREFIX}-favorite-button {
        right: 24px;
      }

      .${SCRIPT_PREFIX}-favorite-details > .${SCRIPT_PREFIX}-favorite-button svg {
        width: 18px;
        height: 18px;
      }

      .${SCRIPT_PREFIX}-favorite-details > .${SCRIPT_PREFIX}-favorite-button:hover {
        background: transparent;
        color: #00aeec;
      }

      .${SCRIPT_PREFIX}-favorite-details > .${SCRIPT_PREFIX}-favorite-delete-button {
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

      .${SCRIPT_PREFIX}-favorite-details > .${SCRIPT_PREFIX}-favorite-delete-button svg {
        width: 18px;
        height: 18px;
      }

      .${SCRIPT_PREFIX}-favorite-details > .${SCRIPT_PREFIX}-favorite-delete-button img,
      .${SCRIPT_PREFIX}-favorite-details > .${SCRIPT_PREFIX}-favorite-delete-button > i,
      .${SCRIPT_PREFIX}-favorite-details > .${SCRIPT_PREFIX}-favorite-delete-button > span {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 18px;
        height: 18px;
        font-size: 18px;
        line-height: 18px;
      }

      .${SCRIPT_PREFIX}-favorite-details > .${SCRIPT_PREFIX}-favorite-delete-button:hover {
        background: transparent;
        color: #ff6699;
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
      .video-card__left > .${SCRIPT_PREFIX}-watchlater-button[data-state="loading"]:hover,
      .${SCRIPT_PREFIX}-favorite-details > .${SCRIPT_PREFIX}-favorite-button[data-state="loading"],
      .${SCRIPT_PREFIX}-favorite-details > .${SCRIPT_PREFIX}-favorite-button[data-state="loading"]:hover,
      .${SCRIPT_PREFIX}-favorite-details > .${SCRIPT_PREFIX}-favorite-delete-button[data-state="loading"],
      .${SCRIPT_PREFIX}-favorite-details > .${SCRIPT_PREFIX}-favorite-delete-button[data-state="loading"]:hover {
        color: #00aeec;
      }

      .${SCRIPT_PREFIX}-watchlater-button[data-state="success"],
      .${SCRIPT_PREFIX}-watchlater-button[data-state="success"]:hover,
      .video-card__left > .${SCRIPT_PREFIX}-watchlater-button[data-state="success"],
      .video-card__left > .${SCRIPT_PREFIX}-watchlater-button[data-state="success"]:hover,
      .${SCRIPT_PREFIX}-favorite-details > .${SCRIPT_PREFIX}-favorite-button[data-state="success"],
      .${SCRIPT_PREFIX}-favorite-details > .${SCRIPT_PREFIX}-favorite-button[data-state="success"]:hover,
      .${SCRIPT_PREFIX}-favorite-details > .${SCRIPT_PREFIX}-favorite-delete-button[data-state="success"],
      .${SCRIPT_PREFIX}-favorite-details > .${SCRIPT_PREFIX}-favorite-delete-button[data-state="success"]:hover {
        color: #2ac864;
      }

      .${SCRIPT_PREFIX}-watchlater-button[data-state="error"],
      .${SCRIPT_PREFIX}-watchlater-button[data-state="error"]:hover,
      .video-card__left > .${SCRIPT_PREFIX}-watchlater-button[data-state="error"],
      .video-card__left > .${SCRIPT_PREFIX}-watchlater-button[data-state="error"]:hover,
      .${SCRIPT_PREFIX}-favorite-details > .${SCRIPT_PREFIX}-favorite-button[data-state="error"],
      .${SCRIPT_PREFIX}-favorite-details > .${SCRIPT_PREFIX}-favorite-button[data-state="error"]:hover,
      .${SCRIPT_PREFIX}-favorite-details > .${SCRIPT_PREFIX}-favorite-delete-button[data-state="error"],
      .${SCRIPT_PREFIX}-favorite-details > .${SCRIPT_PREFIX}-favorite-delete-button[data-state="error"]:hover {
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

      .${SCRIPT_PREFIX}-mode-current {
        margin-left: 12px;
        color: #00aeec;
        font-size: 12px;
        white-space: nowrap;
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
      const styleElement = GM_addStyle(css);
      logDebug('styles added', {
        method: 'GM_addStyle',
        styleElement: styleElement instanceof Element ? describeDiagnosticElement(styleElement) : null,
        script: describeScriptDomForDiagnostics(),
      });
      return;
    }

    const style = document.createElement('style');
    style.dataset.biliCcc = 'style';
    style.textContent = css;
    document.head.appendChild(style);
    logDebug('styles added', {
      method: 'style-element',
      styleElement: describeDiagnosticElement(style),
      script: describeScriptDomForDiagnostics(),
    });
  }

  function registerMenuCommands() {
    if (typeof GM_registerMenuCommand !== 'function') {
      return;
    }

    GM_registerMenuCommand(`设置复制字幕快捷键（当前：${formatShortcutForDisplay(getShortcut()) || '已禁用'}）`, () => {
      openShortcutCaptureDialog();
    });

    GM_registerMenuCommand(`设置单个视频页复制按钮（当前：${getVideoButtonModeLabel(getVideoButtonMode())}）`, () => {
      openVideoButtonModeDialog();
    });

    GM_registerMenuCommand(`收藏页删除按钮：${isFavoriteDeleteButtonEnabled() ? '开' : '关'}（默认关）`, () => {
      toggleFavoriteDeleteButtonEnabled();
    });

    GM_registerMenuCommand(`调试记录：${isDebugEnabled() ? '开' : '关'}`, () => {
      const next = !isDebugEnabled();
      setValue('debug', String(next));
      debugEnabled = next;
      if (next) {
        resetDiagnostics();
        recordDiagnosticSnapshot('debug-enabled', { force: true });
      }
      alert(`调试记录已${next ? '开启，已清空旧记录' : '关闭'}。刷新页面后菜单文案会更新。`);
    });

    GM_registerMenuCommand('调试：复制调试信息', async () => {
      await copyRecentCopyDiagnostics();
    });

    if (isYouTubeHost()) {
      GM_registerMenuCommand('调试：复制 YouTube 页面信息', async () => {
        await copyYouTubePageDiagnostics();
      });
    }
  }

  function toggleFavoriteDeleteButtonEnabled() {
    const next = !isFavoriteDeleteButtonEnabled();
    setValue(FAVORITE_DELETE_BUTTON_ENABLED_KEY, String(next));

    if (next) {
      enhanceFavoriteList();
    } else {
      document
        .querySelectorAll(`.${SCRIPT_PREFIX}-favorite-delete-button`)
        .forEach(removeFavoriteDeleteButton);
    }

    const message = `收藏页删除按钮已${next ? '开启' : '关闭'}。刷新页面后菜单文案会更新。`;
    if (document.body) {
      showToast(message);
    } else {
      alert(message);
    }
  }

  function openVideoButtonModeDialog() {
    document.querySelector(`.${SCRIPT_PREFIX}-shortcut-mask`)?.remove();

    if (!document.body) {
      alert('页面还没准备好，请稍后再设置按钮显示方式。');
      return;
    }

    const currentMode = getVideoButtonMode();
    const mask = document.createElement('div');
    mask.className = `${SCRIPT_PREFIX}-shortcut-mask`;
    mask.tabIndex = -1;

    const dialog = document.createElement('div');
    dialog.className = `${SCRIPT_PREFIX}-shortcut-dialog`;
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-label', '设置单个视频页复制按钮');

    const title = document.createElement('h2');
    title.textContent = '设置单个视频页复制按钮';

    const options = document.createElement('div');
    options.className = `${SCRIPT_PREFIX}-mode-options`;

    VIDEO_BUTTON_MODES.forEach(mode => {
      const option = document.createElement('button');
      option.type = 'button';
      option.className = `${SCRIPT_PREFIX}-mode-option`;
      option.setAttribute('aria-pressed', String(mode === currentMode));

      const label = document.createElement('span');
      label.textContent = getVideoButtonModeLabel(mode);
      option.appendChild(label);

      if (mode === currentMode) {
        const current = document.createElement('span');
        current.className = `${SCRIPT_PREFIX}-mode-current`;
        current.textContent = '当前';
        option.appendChild(current);
      }

      option.addEventListener('click', () => saveVideoButtonMode(mode));
      options.appendChild(option);
    });

    const actions = document.createElement('div');
    actions.className = `${SCRIPT_PREFIX}-shortcut-actions`;

    const cancelButton = document.createElement('button');
    cancelButton.type = 'button';
    cancelButton.textContent = '取消';

    actions.appendChild(cancelButton);
    dialog.append(title, options, actions);
    mask.appendChild(dialog);

    function closeDialog() {
      window.removeEventListener('keydown', handleModeDialogKeydown, true);
      mask.remove();
    }

    function saveVideoButtonMode(mode) {
      setValue('videoButtonMode', mode);
      enhanceVideoPage();
      closeDialog();
      showToast(`单个视频页复制按钮：${getVideoButtonModeLabel(mode)}`);
    }

    function handleModeDialogKeydown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeDialog();
      }
    }

    cancelButton.addEventListener('click', closeDialog);
    mask.addEventListener('click', event => {
      if (event.target === mask) {
        closeDialog();
      }
    });

    document.body.appendChild(mask);
    window.addEventListener('keydown', handleModeDialogKeydown, true);
    mask.focus();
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
    const favoriteList = isFavoriteListPage();
    const listPage = watchlater || favoriteList;
    const listRoot = watchlater ? getWatchlaterRoot() : favoriteList ? getFavoriteListRoot() : null;
    const root = listPage
      ? listRoot || document.querySelector('#app') || document.body
      : document.body;

    observer = new MutationObserver(() => {
      if (scheduled) {
        return;
      }

      if (!isWatchlaterPage() && !isFavoriteListPage()) {
        scheduleEnhance();
        return;
      }

      const currentRoot = isWatchlaterPage() ? getWatchlaterRoot() : getFavoriteListRoot();
      if (currentRoot && observerRoot !== currentRoot) {
        observeDom();
      }

      scheduleEnhance();
    });
    observerRoot = root;
    observer.observe(root, {
      childList: true,
      subtree: listPage,
    });
    logDebug('observer configured', {
      root: root === document.body ? 'body' : getElementPath(root),
      subtree: listPage,
      href: sanitizeUrl(location.href),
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

  function bindYouTubeNavigation() {
    if (!isYouTubeHost()) {
      return;
    }

    window.addEventListener('yt-navigate-finish', () => {
      checkUrlChange();
      scheduleEnhance(0);
      recordDiagnosticSnapshot('youtube-navigate-finish', { force: true });
    });
    window.addEventListener('yt-page-data-updated', () => {
      scheduleEnhance(300);
    });
  }

  function checkUrlChange() {
    if (location.href === lastUrl) {
      return;
    }

    lastUrl = location.href;
    videoToolbarRetryCount = 0;
    watchlaterRootRetryCount = 0;
    favoriteRootRetryCount = 0;
    topbarShellDeferRetryCount = 0;
    videoTopbarStableDeferRetryCount = 0;
    videoTopbarReadySince = 0;
    lastVideoButtonPlacementSignature = '';
    logDebug('url changed', {
      href: sanitizeUrl(location.href),
      script: describeScriptDomForDiagnostics(),
    });
    observeDom();
    scheduleEnhance();
    recordDiagnosticSnapshot('url-changed', { force: true });
  }

  function scheduleEnhance(delay) {
    if (scheduled) {
      return;
    }

    const actualDelay =
      typeof delay === 'number'
        ? delay
        : isWatchlaterPage() || isFavoriteListPage()
          ? WATCHLATER_ENHANCE_DEBOUNCE_MS
          : VIDEO_ENHANCE_DEBOUNCE_MS;

    maybeLogEnhanceSchedule(actualDelay);
    scheduled = window.setTimeout(() => {
      scheduled = 0;
      enhancePage();
    }, actualDelay);
  }

  function enhancePage() {
    if (shouldDeferEnhanceForTopbarShell()) {
      return;
    }

    enhanceVideoPage();
    enhanceWatchlaterList();
    enhanceFavoriteList();
    recordDiagnosticSnapshot('enhance-page');
  }

  function shouldDeferEnhanceForTopbarShell() {
    if (!isTopbarShellMissingContent()) {
      topbarShellDeferRetryCount = 0;
      return false;
    }

    topbarShellDeferRetryCount += 1;

    if (topbarShellDeferRetryCount >= 20) {
      topbarShellDeferRetryCount = 0;
      return false;
    }

    scheduleEnhance(Math.min(4000, 800 + topbarShellDeferRetryCount * 200));
    return true;
  }

  function isTopbarShellMissingContent() {
    const root = document.querySelector('#biliMainHeader');
    if (!(root instanceof Element) || !isElementVisible(root)) {
      return false;
    }

    const hasKnownContent = TOPBAR_CONTENT_SELECTORS
      .filter(selector => selector !== '#biliMainHeader')
      .some(selector => querySelectorAllSafe(selector, root).some(isElementVisible));
    return !hasKnownContent && root.childElementCount === 0;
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

    if (isYouTubeVideoPage()) {
      videoToolbarRetryCount = 0;
      const wrapper = existingWrap || createVideoToolbarButtonWrap();
      const button = wrapper.querySelector(`.${SCRIPT_PREFIX}-video-button`);
      if (button) {
        button.dataset.videoId = getYouTubeVideoId();
      }
      const actions = findYouTubeActionsContainer();
      if (actions) {
        placeYouTubeActionsButton(wrapper, actions);
      } else {
        placeYouTubeFloatingVideoButton(wrapper);
      }
      updateVideoButtonDisplay();
      maybeLogYouTubeButtonPlacement(wrapper);
      return;
    }

    if (shouldDeferVideoToolbarForTopbarStability()) {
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
          href: sanitizeUrl(location.href),
          toolbar: describeVideoToolbarForDiagnostics(),
          script: describeScriptDomForDiagnostics(),
        });
        return;
      }

      wrapper.remove();
      existingLooseButton?.remove();
      scheduleEnhance(Math.min(3000, 500 + videoToolbarRetryCount * 150));
      logDebug('video toolbar anchor not found, retry scheduled', {
        retry: videoToolbarRetryCount,
        href: sanitizeUrl(location.href),
        toolbar: describeVideoToolbarForDiagnostics(),
        script: describeScriptDomForDiagnostics(),
      });
      return;
    }

    videoToolbarRetryCount = 0;
    const wrapper = existingWrap || createVideoToolbarButtonWrap();
    placeVideoToolbarButton(wrapper, anchor);
    updateVideoButtonDisplay();
    maybeLogVideoButtonPlacement(wrapper, anchor);
  }

  function shouldDeferVideoToolbarForTopbarStability() {
    if (!isVideoLikePage()) {
      return false;
    }

    const elapsed = Date.now() - PAGE_STARTED_AT;
    if (elapsed > VIDEO_TOPBAR_STABLE_GUARD_MS) {
      videoTopbarStableDeferRetryCount = 0;
      videoTopbarReadySince = 0;
      return false;
    }

    if (!isTopbarReadyForVideoToolbar()) {
      videoTopbarReadySince = 0;
      videoTopbarStableDeferRetryCount += 1;

      if (videoTopbarStableDeferRetryCount >= VIDEO_TOPBAR_STABLE_MAX_RETRIES) {
        videoTopbarStableDeferRetryCount = 0;
        return false;
      }

      scheduleEnhance(Math.min(3000, 500 + videoTopbarStableDeferRetryCount * 250));
      return true;
    }

    const now = Date.now();
    if (!videoTopbarReadySince) {
      videoTopbarReadySince = now;
    }

    const stableMs = now - videoTopbarReadySince;
    if (stableMs < VIDEO_TOPBAR_STABLE_MS) {
      videoTopbarStableDeferRetryCount += 1;
      scheduleEnhance(Math.max(250, Math.min(1200, VIDEO_TOPBAR_STABLE_MS - stableMs)));
      return true;
    }

    videoTopbarStableDeferRetryCount = 0;
    return false;
  }

  function isTopbarReadyForVideoToolbar() {
    const root = document.querySelector('#biliMainHeader');
    if (!(root instanceof Element) || !isElementVisible(root)) {
      return true;
    }

    return !isTopbarShellMissingContent();
  }

  function createVideoToolbarButtonWrap() {
    const wrapper = document.createElement('div');
    wrapper.className = `${SCRIPT_PREFIX}-video-button-wrap`;

    const existingLooseButton = findLooseVideoButton();
    const button = existingLooseButton || document.createElement('button');
    button.type = 'button';
    button.className = `${SCRIPT_PREFIX}-video-button`;
    if (!button.dataset.biliCccBound) {
      button.innerHTML = `${BUTTON_ICON}<span class="${SCRIPT_PREFIX}-video-button-label"></span>`;
      button.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();
        copyCurrentPageSubtitles(button);
      });
      button.dataset.biliCccBound = 'true';
    }

    wrapper.appendChild(button);
    return wrapper;
  }

  function placeVideoToolbarButton(wrapper, anchor) {
    wrapper.classList.remove(`${SCRIPT_PREFIX}-video-button-wrap--floating`);
    wrapper.classList.remove(`${SCRIPT_PREFIX}-video-button-wrap--youtube`);
    wrapper.classList.remove(`${SCRIPT_PREFIX}-video-button-wrap--youtube-actions`);
    wrapper.classList.add('video-toolbar-right-item');
    if (wrapper.nextElementSibling !== anchor) {
      anchor.insertAdjacentElement('beforebegin', wrapper);
    }
  }

  function placeFloatingVideoButton(wrapper) {
    wrapper.classList.remove('video-toolbar-right-item');
    wrapper.classList.remove(`${SCRIPT_PREFIX}-video-button-wrap--youtube`);
    wrapper.classList.remove(`${SCRIPT_PREFIX}-video-button-wrap--youtube-actions`);
    wrapper.classList.add(`${SCRIPT_PREFIX}-video-button-wrap--floating`);
    if (wrapper.parentElement !== document.body) {
      document.body.appendChild(wrapper);
    }
  }

  function placeYouTubeFloatingVideoButton(wrapper) {
    placeFloatingVideoButton(wrapper);
    wrapper.classList.add(`${SCRIPT_PREFIX}-video-button-wrap--youtube`);
  }

  function findYouTubeActionsContainer() {
    return querySelectorAllSafe(
      'ytd-watch-metadata #actions #menu ytd-menu-renderer #top-level-buttons-computed'
    ).find(isElementVisible) || null;
  }

  function placeYouTubeActionsButton(wrapper, actions) {
    wrapper.classList.remove('video-toolbar-right-item');
    wrapper.classList.remove(`${SCRIPT_PREFIX}-video-button-wrap--floating`);
    wrapper.classList.remove(`${SCRIPT_PREFIX}-video-button-wrap--youtube`);
    wrapper.classList.add(`${SCRIPT_PREFIX}-video-button-wrap--youtube-actions`);
    if (wrapper.parentElement !== actions) {
      actions.appendChild(wrapper);
    }
  }

  function shouldUseFloatingVideoButtonFallback() {
    return isWatchlaterPlaybackPage();
  }

  function findLooseVideoButton() {
    return Array.from(document.querySelectorAll(`.${SCRIPT_PREFIX}-video-button`)).find(button => {
      return !button.closest(`.${SCRIPT_PREFIX}-video-button-wrap`);
    });
  }

  function findVideoToolbarAnchor() {
    for (const candidate of getVideoToolbarAnchorCandidateDefinitions()) {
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

  function getVideoToolbarAnchorCandidateDefinitions() {
    return [
      { selector: '#arc_toolbar_report .video-toolbar-right .video-tool-more' },
      { selector: '.video-toolbar-right .video-tool-more' },
      { selector: '#arc_toolbar_report .video-toolbar-right > *:last-child', requireVisible: true },
      { selector: '.video-toolbar-right > *:last-child', requireVisible: true },
    ];
  }

  function enhanceWatchlaterList() {
    if (!isWatchlaterPage()) {
      return;
    }

    const root = getWatchlaterRoot();
    if (!root) {
      if (watchlaterRootRetryCount < 30) {
        watchlaterRootRetryCount += 1;
        logDebug('watchlater root not found', {
          retry: watchlaterRootRetryCount,
          href: sanitizeUrl(location.href),
        });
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
        if (isDebugEnabled()) {
          logDebug('watchlater card identity missing', {
            card: describeWatchlaterCardForDiagnostics(card),
          });
        }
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

    const watchlaterDiagnostics = !cards.length && isDebugEnabled()
      ? describeWatchlaterDomForDiagnostics()
      : null;
    maybeLogWatchlaterScan('dom scan', {
      cards: cards.length,
      added,
      href: sanitizeUrl(location.href),
      watchlater: watchlaterDiagnostics,
    });
    if (cards.length || added) {
      recordDiagnosticSnapshot('watchlater-scan', { key: 'watchlater-scan' });
    }

    return added;
  }

  function collectVisibleWatchlaterCards() {
    const root = getWatchlaterRoot();
    if (!root) {
      return [];
    }

    return Array.from(root.querySelectorAll(WATCHLATER_CARD_SELECTOR)).filter(isElementVisible);
  }

  function enhanceFavoriteList() {
    if (!isFavoriteListPage()) {
      cleanupFavoriteButtons(null);
      return;
    }

    const root = getFavoriteListRoot();
    if (!root) {
      if (favoriteRootRetryCount < 30) {
        favoriteRootRetryCount += 1;
        logDebug('favorite list root not found', {
          retry: favoriteRootRetryCount,
          href: sanitizeUrl(location.href),
        });
        scheduleEnhance(Math.min(3000, 500 + favoriteRootRetryCount * 100));
      }
      return;
    }

    favoriteRootRetryCount = 0;
    if (observerRoot !== root) {
      observeDom();
    }

    cleanupFavoriteButtons(root);
    enhanceFavoriteListFromDom(root);
  }

  function enhanceFavoriteListFromDom(root = getFavoriteListRoot()) {
    const cards = collectVisibleFavoriteCards(root);
    const deleteEnabled = isFavoriteDeleteButtonEnabled();
    const canDelete = deleteEnabled && canManageCurrentFavoriteList();
    if (!canDelete) {
      root?.querySelectorAll(`.${SCRIPT_PREFIX}-favorite-delete-button`).forEach(removeFavoriteDeleteButton);
    }

    let added = 0;
    let deleteAdded = 0;
    cards.forEach(card => {
      const identity = extractVideoIdentityFromCard(card);
      if (!identity.bvid && !identity.aid) {
        if (isDebugEnabled()) {
          logDebug('favorite card identity missing', {
            card: describeFavoriteCardForDiagnostics(card),
          });
        }
        return;
      }

      const existingButton = findFavoriteButton(card);
      if (existingButton) {
        refreshWatchlaterButtonIdentity(existingButton, identity);
      } else if (insertFavoriteButton(card, identity)) {
        added += 1;
      }

      if (!canDelete) {
        cleanupFavoriteDeleteButton(card);
        return;
      }

      const existingDeleteButton = findFavoriteDeleteButton(card);
      if (existingDeleteButton) {
        refreshFavoriteDeleteButtonIdentity(existingDeleteButton, identity);
        return;
      }

      if (insertFavoriteDeleteButton(card, identity)) {
        deleteAdded += 1;
      }
    });

    maybeLogFavoriteScan('dom scan', {
      cards: cards.length,
      added,
      deleteAdded,
      deleteEnabled,
      canDelete,
      mediaId: getCurrentFavoriteMediaId(),
      href: sanitizeUrl(location.href),
    });
    if (cards.length || added || deleteAdded) {
      recordDiagnosticSnapshot('favorite-scan', { key: 'favorite-scan' });
    }

    return added + deleteAdded;
  }

  function collectVisibleFavoriteCards(root = getFavoriteListRoot()) {
    if (!root) {
      return [];
    }

    return Array.from(root.querySelectorAll(FAVORITE_CARD_SELECTOR))
      .filter(card => card.closest('.bili-video-card') === card)
      .filter(isElementVisible);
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

  function insertFavoriteButton(card, identity) {
    if (findFavoriteButton(card)) {
      return false;
    }

    const detailsArea = findFavoriteDetailsArea(card);
    if (!detailsArea) {
      logDebug('favorite details area not found', {
        identity: summarizeIdentity(identity),
        card: describeDiagnosticElement(card),
      });
      return false;
    }

    const button = createFavoriteButton(identity);
    detailsArea.classList.add(`${SCRIPT_PREFIX}-favorite-details`);
    if (getComputedStyle(detailsArea).position === 'static') {
      detailsArea.style.position = 'relative';
    }

    detailsArea.appendChild(button);

    logDebug('favorite button inserted in details footer', {
      identity: summarizeIdentity(identity),
      cardClass: card.className,
      detailsClass: detailsArea.className,
    });
    return true;
  }

  function createFavoriteButton(identity) {
    const normalized = normalizeVideoIdentity(identity);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `${SCRIPT_PREFIX}-watchlater-button ${SCRIPT_PREFIX}-favorite-button`;
    applyWatchlaterButtonIdentity(button, normalized);
    button.title = '复制字幕';
    button.setAttribute('aria-label', '复制字幕');
    button.innerHTML = BUTTON_ICON;
    button.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      const context = createCopyContext('favorite-button', button);
      const identity = resolveFavoriteButtonIdentity(button, context);
      copyVideoIdentitySubtitles(identity, button, context);
    });
    return button;
  }

  function findFavoriteButton(card) {
    return card.querySelector(`.${SCRIPT_PREFIX}-favorite-button`);
  }

  function insertFavoriteDeleteButton(card, identity) {
    if (findFavoriteDeleteButton(card)) {
      return false;
    }

    const detailsArea = findFavoriteDetailsArea(card);
    if (!detailsArea) {
      logDebug('favorite delete details area not found', {
        identity: summarizeIdentity(identity),
        card: describeDiagnosticElement(card),
      });
      return false;
    }

    const button = createFavoriteDeleteButton(identity);
    detailsArea.classList.add(`${SCRIPT_PREFIX}-favorite-details`, `${SCRIPT_PREFIX}-favorite-details--delete`);
    if (getComputedStyle(detailsArea).position === 'static') {
      detailsArea.style.position = 'relative';
    }

    detailsArea.appendChild(button);

    logDebug('favorite delete button inserted in details footer', {
      identity: summarizeIdentity(identity),
      mediaId: button.dataset.mediaId || '',
      cardClass: card.className,
      detailsClass: detailsArea.className,
    });
    return true;
  }

  function createFavoriteDeleteButton(identity) {
    const normalized = normalizeVideoIdentity(identity);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `${SCRIPT_PREFIX}-watchlater-button ${SCRIPT_PREFIX}-favorite-delete-button`;
    applyWatchlaterButtonIdentity(button, normalized);
    refreshFavoriteDeleteButtonMediaId(button);
    setFavoriteDeleteButtonState(button, 'idle');
    button.innerHTML = getFavoriteDeleteIconHtml();
    button.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      deleteFavoriteVideoFromButton(button);
    });
    return button;
  }

  function findFavoriteDeleteButton(card) {
    return card.querySelector(`.${SCRIPT_PREFIX}-favorite-delete-button`);
  }

  function cleanupFavoriteDeleteButton(card) {
    removeFavoriteDeleteButton(findFavoriteDeleteButton(card));
  }

  function refreshFavoriteDeleteButtonIdentity(button, identity) {
    refreshWatchlaterButtonIdentity(button, identity);
    refreshFavoriteDeleteButtonMediaId(button);
    button.closest(`.${SCRIPT_PREFIX}-favorite-details`)?.classList.add(`${SCRIPT_PREFIX}-favorite-details--delete`);
  }

  function refreshFavoriteDeleteButtonMediaId(button) {
    setDatasetValue(button, 'mediaId', getCurrentFavoriteMediaId() || '');
  }

  function removeFavoriteDeleteButton(button) {
    if (!(button instanceof Element)) {
      return;
    }

    const detailsArea = button.closest(`.${SCRIPT_PREFIX}-favorite-details`);
    button.remove();
    detailsArea?.classList.remove(`${SCRIPT_PREFIX}-favorite-details--delete`);
  }

  function findFavoriteDetailsArea(card) {
    return card.querySelector('.bili-video-card__details');
  }

  function findFavoriteTitleArea(card) {
    return card.querySelector('.bili-video-card__title');
  }

  function findFavoriteSubtitleArea(card) {
    return card.querySelector('.bili-video-card__subtitle');
  }

  function resolveFavoriteButtonIdentity(button, context) {
    const stored = getWatchlaterButtonStoredIdentity(button);
    const card = findFavoriteCard(button);
    const current = card ? extractVideoIdentityFromCard(card) : null;

    if (current?.bvid || current?.aid) {
      const storedKey = getIdentityKey(stored);
      const currentKey = getIdentityKey(current);
      if (storedKey && currentKey && storedKey !== currentKey) {
        logWarn('favorite button stored identity mismatch, using current card identity', {
          stored: summarizeIdentity(stored),
          current: summarizeIdentity(current),
        });
      }
      applyWatchlaterButtonIdentity(button, current);
      traceCopy(context, 'favorite button identity resolved', {
        stored: summarizeIdentity(stored),
        current: summarizeIdentity(current),
        used: summarizeIdentity(current),
        card: describeDiagnosticElement(card),
      });
      return current;
    }

    traceCopy(context, 'favorite button identity resolved from stored data', {
      stored: summarizeIdentity(stored),
      card: describeDiagnosticElement(card),
    });
    return stored;
  }

  async function deleteFavoriteVideoFromButton(button) {
    const context = createCopyContext('favorite-delete-button', button, getWatchlaterButtonStoredIdentity(button));
    const card = findFavoriteCard(button);
    const mediaId = getCurrentFavoriteMediaId(card) || Number(button?.dataset?.mediaId || 0);

    setFavoriteDeleteButtonState(button, 'loading');
    showToast('正在从收藏夹删除...');
    traceCopy(context, 'favorite delete start', {
      button: describeCopyButton(button),
      mediaId,
      card: describeFavoriteCardForDiagnostics(card),
    });

    try {
      const identity = await resolveFavoriteDeleteButtonIdentity(button, context);
      if (!identity.aid) {
        throw new Error('未识别到视频 avid，无法删除收藏');
      }
      if (!mediaId) {
        throw new Error('未识别到当前收藏夹 ID');
      }

      await deleteFavoriteResource(mediaId, identity, context);
      setFavoriteDeleteButtonState(button, 'success');
      showToast(`已从收藏夹删除：${identity.title || identity.bvid || `av${identity.aid}`}`);
      traceCopy(context, 'favorite delete success', {
        mediaId,
        identity: summarizeIdentity(identity),
      });
      removeFavoriteCardAfterDelete(card);
      recordDiagnosticSnapshot('favorite-delete-success', { force: true });
    } catch (error) {
      setFavoriteDeleteButtonState(button, 'error');
      traceCopy(context, 'favorite delete failed', {
        mediaId,
        message: error?.message || String(error),
        stack: String(error?.stack || '').slice(0, 1000),
      });
      showToast(`删除失败：${toReadableFavoriteDeleteError(error)}`);
      setTimeout(() => setFavoriteDeleteButtonState(button, 'idle'), 1600);
    }
  }

  async function resolveFavoriteDeleteButtonIdentity(button, context) {
    const stored = getWatchlaterButtonStoredIdentity(button);
    const card = findFavoriteCard(button);
    const current = card ? extractVideoIdentityFromCard(card) : null;
    const identity = current?.bvid || current?.aid ? current : stored;

    applyWatchlaterButtonIdentity(button, identity);
    traceCopy(context, 'favorite delete identity resolved', {
      stored: summarizeIdentity(stored),
      current: summarizeIdentity(current),
      used: summarizeIdentity(identity),
      card: describeDiagnosticElement(card),
    });

    return ensureVideoAid(identity, context);
  }

  async function ensureVideoAid(identity, context) {
    const normalized = normalizeVideoIdentity(identity);
    if (normalized.aid) {
      return normalized;
    }

    const view = await getViewInfo(normalized, context);
    return normalizeVideoIdentity({
      bvid: view.bvid || normalized.bvid,
      aid: view.aid || normalized.aid,
      cid: normalized.cid || view.cid || view.pages?.[0]?.cid || 0,
      title: normalized.title || view.title || normalized.bvid,
    });
  }

  async function deleteFavoriteResource(mediaId, identity, context) {
    const csrf = getCookieValue('bili_jct');
    if (!csrf) {
      throw new Error('未登录或缺少 CSRF Token');
    }

    const resource = `${Number(identity.aid)}:${FAVORITE_VIDEO_RESOURCE_TYPE}`;
    const body = new URLSearchParams({
      media_id: String(mediaId),
      resources: resource,
      platform: 'web',
      csrf,
    });
    traceCopy(context, 'favorite delete request prepared', {
      mediaId,
      resource,
      hasCsrf: Boolean(csrf),
    });

    return requestBilibiliApi(`${API_BASE}/x/v3/fav/resource/batch-del`, context, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
      },
      body: body.toString(),
    });
  }

  function removeFavoriteCardAfterDelete(card) {
    if (!(card instanceof Element)) {
      scheduleEnhance(250);
      return;
    }

    card.remove();
    scheduleEnhance(250);
  }

  function setFavoriteDeleteButtonState(button, state) {
    if (!button) {
      return;
    }

    button.dataset.state = state;
    button.disabled = state === 'loading';
    const title = {
      loading: '正在删除收藏',
      success: '已删除收藏',
      error: '删除收藏失败',
      idle: '从收藏夹删除',
    }[state] || '从收藏夹删除';
    button.title = title;
    button.setAttribute('aria-label', title);
  }

  function getFavoriteDeleteIconHtml() {
    return sanitizeWatchlaterDeleteIconHtml(getValue(WATCHLATER_DELETE_ICON_STORAGE_KEY, '')) || DELETE_ICON;
  }

  function rememberWatchlaterDeleteIcon(control) {
    const icon = findWatchlaterDeleteIconElement(control);
    const iconHtml = sanitizeWatchlaterDeleteIconHtml(icon?.outerHTML || control?.innerHTML || '');
    if (!iconHtml || iconHtml === getFavoriteDeleteIconHtml()) {
      return;
    }

    setValue(WATCHLATER_DELETE_ICON_STORAGE_KEY, iconHtml);
    logDebug('watchlater delete icon captured', {
      control: describeDiagnosticElement(control),
    });
  }

  function findWatchlaterDeleteIconElement(control) {
    if (!(control instanceof Element)) {
      return null;
    }

    return control.matches('svg, img, i, [class*="icon"]')
      ? control
      : control.querySelector('svg, img, i, [class*="icon"]');
  }

  function sanitizeWatchlaterDeleteIconHtml(html) {
    const text = String(html || '').trim();
    if (!text || text.length > WATCHLATER_DELETE_ICON_MAX_LENGTH) {
      return '';
    }

    if (!/^<(svg|img|i|span)\b/i.test(text)) {
      return '';
    }

    if (/<(?:script|style|iframe|object|embed)\b|\son\w+\s*=|javascript:/i.test(text)) {
      return '';
    }

    return text;
  }

  function insertWatchlaterButton(item, identity) {
    const card = findWatchlaterCard(item) || item;
    if (findWatchlaterButton(card)) {
      return;
    }

    const button = createWatchlaterButton(identity);
    const anchor = findDeleteControl(card);
    if (anchor) {
      rememberWatchlaterDeleteIcon(anchor);
    }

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

  function insertNearWatchlaterDeleteControl(control, button) {
    const cardLeft = control.closest('.video-card__left');
    if (cardLeft) {
      if (getComputedStyle(cardLeft).position === 'static') {
        cardLeft.style.position = 'relative';
      }
      cardLeft.appendChild(button);
      return;
    }

    control.insertAdjacentElement('afterend', button);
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
    const card = findWatchlaterCard(button) || button.closest('.video-card');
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
        card: describeDiagnosticElement(card),
      });
      return current;
    }

    traceCopy(context, 'watchlater button identity resolved from stored data', {
      stored: summarizeIdentity(stored),
      card: describeDiagnosticElement(card),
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
    if (!root) {
      return;
    }

    document.querySelectorAll(`.${SCRIPT_PREFIX}-watchlater-button`).forEach(button => {
      if (button.classList.contains(`${SCRIPT_PREFIX}-favorite-button`)) {
        return;
      }

      if (!root.contains(button)) {
        logDebug('remove watchlater button outside list root', {
          parentClass: String(button.parentElement?.className || ''),
          href: sanitizeUrl(location.href),
        });
        button.remove();
      }
    });
  }

  function cleanupFavoriteButtons(root = getFavoriteListRoot()) {
    document.querySelectorAll(`.${SCRIPT_PREFIX}-favorite-button, .${SCRIPT_PREFIX}-favorite-delete-button`).forEach(button => {
      if (root && root.contains(button)) {
        return;
      }

      logDebug('remove favorite button outside list root', {
        parentClass: String(button.parentElement?.className || ''),
        href: sanitizeUrl(location.href),
      });
      if (button.classList.contains(`${SCRIPT_PREFIX}-favorite-delete-button`)) {
        removeFavoriteDeleteButton(button);
      } else {
        button.remove();
      }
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

  function findFavoriteCard(element) {
    if (!(element instanceof Element)) {
      return null;
    }

    const root = getFavoriteListRoot();
    const card = element.closest('.bili-video-card');
    if (!card || (root && !root.contains(card))) {
      return null;
    }

    return card;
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

  function maybeLogFavoriteScan(label, payload) {
    if (!isDebugEnabled()) {
      return;
    }

    const now = Date.now();
    const shouldLog = payload?.added > 0 || now - lastFavoriteScanLogAt > 5000;
    if (!shouldLog) {
      return;
    }

    lastFavoriteScanLogAt = now;
    logDebug(`favorite ${label}`, payload);
  }

  function findDeleteControl(item) {
    return Array.from(item.querySelectorAll(WATCHLATER_DELETE_SELECTOR)).find(isElementVisible) || null;
  }

  function findOperationArea(item) {
    return item.querySelector('.video-card__left') || item;
  }

  async function copyCurrentPageSubtitles(button) {
    if (!isVideoLikePage()) {
      showToast('当前页面没有可识别的视频。');
      return;
    }

    const context = createCopyContext(isYouTubeVideoPage() ? 'youtube-current-page' : 'current-page', button);
    await runCopy(async () => {
      if (isYouTubeVideoPage()) {
        return copyYouTubeCurrentPageSubtitles(context);
      }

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

    activeCopy = Promise.resolve()
      .then(task)
      .then(result => {
        setButtonState(button, 'success');
        showToast(`已复制字幕：${result.title || result.bvid || result.videoId}（${result.lineCount} 行）`);
        traceCopy(context, 'copy success', result);
        return result;
      })
      .catch(error => {
        setButtonState(button, 'error');
        traceCopy(context, 'copy failed', {
          message: error?.message || String(error),
          stack: String(error?.stack || '').slice(0, 1000),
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
    const subtitleUrl = normalizeSubtitleUrl(subtitle.subtitle_url || subtitle.url);
    const subtitlePayload = await requestJson(subtitleUrl, context);
    const body = extractSubtitleBody(subtitlePayload);
    if (!body.length) {
      throw new Error('字幕内容为空');
    }

    const text = formatSubtitleBody(body);
    traceCopy(context, 'subtitle body formatted', {
      lineCount: body.length,
      format: 'plain',
      textLength: text.length,
      url: sanitizeUrl(subtitleUrl),
    });
    await writeClipboard(text);

    return {
      bvid: identity.bvid,
      title: identity.title,
      lineCount: body.length,
    };
  }

  async function copyYouTubeCurrentPageSubtitles(context) {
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
    traceCopy(context, 'youtube subtitle tracks resolved', {
      videoId,
      responseSource: snapshot.source,
      responseVideoId,
      trackCount: tracks.length,
      tracks: summarizeYouTubeSubtitleTracks(tracks),
      playabilityStatus: response?.playabilityStatus?.status || '',
    });

    let body = [];
    if (tracks.length) {
      const originalLanguage = getYouTubeOriginalLanguage(response, renderer);
      const track = chooseYouTubeSubtitleTrack(tracks, originalLanguage);
      traceCopy(context, 'youtube subtitle selected', {
        videoId,
        originalLanguage,
        track: summarizeYouTubeSubtitleTrack(track),
      });
      body = await fetchYouTubeSubtitleBody(track, context);
    } else {
      traceCopy(context, 'youtube subtitle tracks empty, trying native transcript panel', {
        videoId,
      });
      try {
        body = await fetchYouTubeTranscriptDomBody(context);
      } catch (error) {
        traceCopy(context, 'youtube empty-track native transcript panel failed', {
          videoId,
          message: error?.message || String(error),
        });
        const reason = normalizeText(response?.playabilityStatus?.reason || '');
        throw new Error(reason || `此 YouTube 视频没有可复制的字幕轨道：${error?.message || String(error)}`);
      }
    }

    if (!body.length) {
      throw new Error('YouTube 字幕内容为空');
    }

    const text = formatSubtitleBody(body);
    traceCopy(context, 'youtube subtitle body formatted', {
      videoId,
      lineCount: body.length,
      format: 'plain',
      textLength: text.length,
    });
    await writeClipboard(text);

    return {
      videoId,
      title: normalizeText(response?.videoDetails?.title || document.title.replace(/\s*-\s*YouTube\s*$/, '')),
      lineCount: body.length,
    };
  }

  async function waitForYouTubePlayerResponse(videoId, context) {
    let lastSnapshot = getYouTubePlayerResponseSnapshot(videoId);
    for (let attempt = 0; attempt < 8 && !lastSnapshot.response; attempt += 1) {
      await delay(250);
      lastSnapshot = getYouTubePlayerResponseSnapshot(videoId);
    }

    traceCopy(context, 'youtube player response resolved', {
      videoId,
      source: lastSnapshot.source,
      matched: Boolean(lastSnapshot.response),
      candidates: lastSnapshot.candidates,
    });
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

    return {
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
      traceCopy(context, 'youtube proof-token subtitle routed to native transcript fallback', {
        track: summarizeYouTubeSubtitleTrack(track),
      });
      return fetchYouTubeTranscriptDomBody(context);
    }

    let timedTextError = null;
    const jsonUrl = getYouTubeSubtitleUrl(track?.baseUrl, 'json3');
    try {
      const payload = await requestJson(jsonUrl, context);
      const body = extractYouTubeJson3Body(payload);
      traceCopy(context, 'youtube json3 subtitle parsed', {
        url: sanitizeUrl(jsonUrl),
        lineCount: body.length,
      });
      if (body.length) {
        return body;
      }
    } catch (error) {
      timedTextError = error;
      traceCopy(context, 'youtube json3 subtitle failed', {
        url: sanitizeUrl(jsonUrl),
        message: error?.message || String(error),
      });
    }

    const xmlUrl = getYouTubeSubtitleUrl(track?.baseUrl, '');
    try {
      const payload = await requestText(xmlUrl, context);
      const body = extractYouTubeXmlBody(payload);
      traceCopy(context, 'youtube xml subtitle parsed', {
        url: sanitizeUrl(xmlUrl),
        lineCount: body.length,
      });
      if (body.length) {
        return body;
      }
    } catch (error) {
      timedTextError = error;
      traceCopy(context, 'youtube xml subtitle failed', {
        url: sanitizeUrl(xmlUrl),
        message: error?.message || String(error),
      });
    }

    try {
      const body = await fetchYouTubeTranscriptDomBody(context);
      if (body.length) {
        return body;
      }
    } catch (error) {
      traceCopy(context, 'youtube native transcript panel fallback failed', {
        message: error?.message || String(error),
      });
      const needsProof =
        /HTTP 401|HTTP 403/.test(timedTextError?.message || '') ||
        /[?&]exp=xpe(?:&|$)/.test(track?.baseUrl || '');
      if (needsProof) {
        throw new Error(`YouTube 字幕需要额外验证，页面文字记录回退也失败：${error?.message || String(error)}`);
      }
      throw timedTextError || error;
    }

    throw new Error('YouTube 字幕内容为空');
  }

  async function fetchYouTubeTranscriptDomBody(context) {
    let body = extractYouTubeTranscriptDomBody();
    if (body.length) {
      traceCopy(context, 'youtube native transcript panel already available', {
        lineCount: body.length,
      });
      return body;
    }

    const button = findYouTubeTranscriptOpenButton();
    if (!(button instanceof Element) || typeof button.click !== 'function') {
      throw new Error('没有找到 YouTube 的“内容转文字”按钮');
    }

    traceCopy(context, 'youtube native transcript panel opening', {
      button: describeDiagnosticElement(button),
    });
    button.click();

    for (let attempt = 0; attempt < 30; attempt += 1) {
      await delay(200);
      body = extractYouTubeTranscriptDomBody();
      if (body.length) {
        traceCopy(context, 'youtube native transcript panel parsed', {
          attempt: attempt + 1,
          lineCount: body.length,
        });
        return body;
      }
    }

    throw new Error('YouTube 文字记录面板打开后没有渲染字幕行');
  }

  function findYouTubeTranscriptOpenButton() {
    const buttons = querySelectorAllSafe('ytd-video-description-transcript-section-renderer button');
    return buttons.find(isElementVisible) || buttons.find(button => button.isConnected) || null;
  }

  function extractYouTubeTranscriptDomBody() {
    const panels = querySelectorAllSafe(
      'ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-searchable-transcript"], ' +
      'ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-transcript"]'
    );
    const panel =
      panels.find(element => element.getAttribute('visibility') === 'ENGAGEMENT_PANEL_VISIBILITY_EXPANDED') ||
      panels.find(isElementVisible) ||
      null;
    if (!(panel instanceof Element)) {
      return [];
    }

    return querySelectorAllSafe('.segment-text', panel)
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
    try {
      return Number.isInteger(value) && value >= 0 && value <= 0x10ffff
        ? String.fromCodePoint(value)
        : fallback;
    } catch (error) {
      return fallback;
    }
  }

  function normalizeYouTubeCaptionText(text) {
    return String(text || '')
      .replace(/\u200b/g, '')
      .replace(/\n+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function delay(milliseconds) {
    return new Promise(resolve => setTimeout(resolve, milliseconds));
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
    }

    const p = Number(url.searchParams.get('p') || (initialMatchesTarget ? initial?.p || initial?.videoData?.p : 0) || 1);
    const pages = initialMatchesTarget ? initial?.videoData?.pages || initial?.pages || [] : [];
    const page = pages[Math.max(0, p - 1)] || pages[0];
    let cid = Number(url.searchParams.get('cid') || (initialMatchesTarget ? initial?.cid || initial?.videoData?.cid || page?.cid : 0) || 0);
    let aid = Number(url.searchParams.get('aid') || url.searchParams.get('oid') || (initialMatchesTarget ? initial?.aid || initial?.videoData?.aid : 0) || 0);
    let title = initialMatchesTarget
      ? initial?.videoData?.title || document.title.replace(/_哔哩哔哩_bilibili$/, '').trim()
      : document.title.replace(/_哔哩哔哩_bilibili$/, '').trim();

    if ((!initialMatchesTarget || !cid || !aid || !title) && (bvid || urlAid)) {
      const view = await getViewInfo(bvid ? { bvid } : { aid: urlAid }, context);
      const viewPage = view.pages?.[Math.max(0, p - 1)] || view.pages?.[0];
      bvid = bvid || view.bvid || '';
      cid = cid || Number(viewPage?.cid || view.cid || 0);
      aid = aid || Number(view.aid || 0);
      title = title || view.title;
    }

    traceCopy(context, 'current page identity source details', {
      initialMatchesTarget,
      p,
      usedInitialPages: pages.length,
    });

    return { bvid, aid, cid, title };
  }

  async function ensureVideoIdentity(identity, context) {
    const normalized = normalizeVideoIdentity(identity);
    if (normalized.cid && (normalized.bvid || normalized.aid)) {
      return normalized;
    }

    const view = await getViewInfo(normalized, context);
    const firstPage = view.pages?.[0];
    traceCopy(context, 'ensured identity page selected', {
      usesFirstPageCid: !normalized.cid,
      firstPageCid: firstPage?.cid || 0,
    });
    return {
      bvid: view.bvid || normalized.bvid,
      aid: Number(view.aid || normalized.aid || 0),
      cid: Number(normalized.cid || firstPage?.cid || view.cid || 0),
      title: normalized.title || view.title || normalized.bvid || `av${normalized.aid}`,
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
    traceCopy(context, 'view info response', {
      bvid: json.data.bvid,
      aid: json.data.aid,
      pages: json.data.pages?.length || 0,
      firstCid: json.data.pages?.[0]?.cid || json.data.cid || 0,
    });
    return json.data;
  }

  async function getBestSubtitle(identity, context) {
    const playerParams = new URLSearchParams({ cid: String(identity.cid) });
    if (identity.bvid) {
      playerParams.set('bvid', identity.bvid);
    }
    if (identity.aid) {
      playerParams.set('aid', String(identity.aid));
    }

    const primaryQuery = `${API_BASE}/x/player/wbi/v2?${playerParams.toString()}`;
    const primaryResult = await requestSubtitleTrack(primaryQuery, identity, context, 'primary');
    if (primaryResult.subtitles.length) {
      return chooseSubtitle(primaryResult.subtitles);
    }
    if (primaryResult.needLogin) {
      throw new Error('字幕接口要求登录，请确认浏览器已登录 B 站');
    }

    traceCopy(context, 'primary subtitle track empty', {
      identity: summarizeIdentity(identity),
      url: sanitizeUrl(primaryQuery),
    });
    throw new Error('此视频没有可复制的字幕轨道');
  }

  async function requestSubtitleTrack(query, identity, context, source) {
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

  function hasSubtitleUrl(subtitle) {
    return Boolean(subtitle?.subtitle_url || subtitle?.url);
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

  async function requestBilibiliApi(url, context, options) {
    const json = await requestJson(url, context, options);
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

  async function requestJson(url, context, options = {}) {
    const normalizedUrl = normalizeSubtitleUrl(url);
    const method = String(options.method || 'GET').toUpperCase();
    const headers = options.headers || {};
    const body = options.body ?? null;
    const useGmFirst = shouldUseGmRequestFirst(normalizedUrl);
    const mode = useGmFirst ? 'GM_xmlhttpRequest' : 'fetch';
    traceCopy(context, 'request start', {
      url: sanitizeUrl(normalizedUrl),
      mode,
      method,
    });
    if (useGmFirst) {
      return gmRequestJson(normalizedUrl, context, { method, headers, body });
    }

    try {
      const response = await fetch(normalizedUrl, {
        method,
        credentials: 'include',
        cache: 'no-cache',
        mode: 'cors',
        headers,
        body,
      });
      const errorDetail = response.ok ? '' : summarizeHttpErrorBody(await response.text());
      traceCopy(context, 'fetch response', {
        url: sanitizeUrl(normalizedUrl),
        status: response.status,
        ok: response.ok,
        method,
        errorDetail,
      });
      if (!response.ok) {
        throw createHttpStatusError(response.status, errorDetail);
      }
      return await response.json();
    } catch (fetchError) {
      traceCopy(context, 'fetch failed, fallback to GM_xmlhttpRequest', {
        url: sanitizeUrl(normalizedUrl),
        method,
        message: fetchError?.message || String(fetchError),
      });
      if (typeof GM_xmlhttpRequest !== 'function') {
        throw fetchError;
      }
      return gmRequestJson(normalizedUrl, context, { method, headers, body });
    }
  }

  function shouldUseGmRequestFirst(url) {
    if (typeof GM_xmlhttpRequest !== 'function') {
      return false;
    }

    try {
      return /(^|\.)hdslb\.com$/i.test(new URL(url, location.href).hostname);
    } catch (error) {
      return false;
    }
  }

  function gmRequestJson(url, context, options = {}) {
    const method = String(options.method || 'GET').toUpperCase();
    const headers = {
      Accept: 'application/json, text/plain, */*',
      ...(options.headers || {}),
    };
    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        method,
        url,
        responseType: 'json',
        withCredentials: true,
        timeout: 20000,
        headers,
        data: options.body ?? undefined,
        onload: response => {
          const rawResponseText = String(
            response.responseText ??
            (typeof response.response === 'string' ? response.response : '') ??
            ''
          );
          const errorDetail = response.status >= 200 && response.status < 300
            ? ''
            : summarizeHttpErrorBody(rawResponseText);
          traceCopy(context, 'GM_xmlhttpRequest response', {
            url: sanitizeUrl(url),
            status: response.status,
            finalUrl: sanitizeUrl(response.finalUrl || url),
            responseType: typeof response.response,
            textLength: rawResponseText.length,
            method,
            errorDetail,
          });
          if (response.status < 200 || response.status >= 300) {
            reject(createHttpStatusError(response.status, errorDetail));
            return;
          }

          if (response.response && typeof response.response === 'object') {
            resolve(response.response);
            return;
          }

          try {
            resolve(JSON.parse(rawResponseText));
          } catch (error) {
            reject(error);
          }
        },
        onerror: response => {
          traceCopy(context, 'GM_xmlhttpRequest failed', {
            url: sanitizeUrl(url),
            status: response?.status,
            error: response?.error,
            finalUrl: sanitizeUrl(response?.finalUrl || url),
          });
          reject(new Error(`网络请求失败：${sanitizeUrl(url)}${response?.status ? ` HTTP ${response.status}` : ''}`));
        },
        ontimeout: () => {
          traceCopy(context, 'GM_xmlhttpRequest timeout', { url: sanitizeUrl(url) });
          reject(new Error(`网络请求超时：${sanitizeUrl(url)}`));
        },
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

  function createHttpStatusError(status, detail) {
    return new Error(`HTTP ${status}${detail ? `：${detail}` : ''}`);
  }

  async function requestText(url, context, options = {}) {
    const normalizedUrl = normalizeSubtitleUrl(url);
    const method = String(options.method || 'GET').toUpperCase();
    const headers = options.headers || {};
    const body = options.body ?? null;
    const useGmFirst = shouldUseGmRequestFirst(normalizedUrl);
    traceCopy(context, 'text request start', {
      url: sanitizeUrl(normalizedUrl),
      mode: useGmFirst ? 'GM_xmlhttpRequest' : 'fetch',
      method,
    });
    if (useGmFirst) {
      return gmRequestText(normalizedUrl, context, { method, headers, body });
    }

    try {
      const response = await fetch(normalizedUrl, {
        method,
        credentials: 'include',
        cache: 'no-cache',
        mode: 'cors',
        headers,
        body,
      });
      traceCopy(context, 'text fetch response', {
        url: sanitizeUrl(normalizedUrl),
        status: response.status,
        ok: response.ok,
        method,
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return await response.text();
    } catch (fetchError) {
      traceCopy(context, 'text fetch failed, fallback to GM_xmlhttpRequest', {
        url: sanitizeUrl(normalizedUrl),
        method,
        message: fetchError?.message || String(fetchError),
      });
      if (typeof GM_xmlhttpRequest !== 'function') {
        throw fetchError;
      }
      return gmRequestText(normalizedUrl, context, { method, headers, body });
    }
  }

  function gmRequestText(url, context, options = {}) {
    const method = String(options.method || 'GET').toUpperCase();
    const headers = {
      Accept: 'text/xml, text/plain, */*',
      ...(options.headers || {}),
    };
    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        method,
        url,
        responseType: 'text',
        withCredentials: true,
        timeout: 20000,
        headers,
        data: options.body ?? undefined,
        onload: response => {
          traceCopy(context, 'GM_xmlhttpRequest text response', {
            url: sanitizeUrl(url),
            status: response.status,
            finalUrl: sanitizeUrl(response.finalUrl || url),
            textLength: response.responseText?.length || 0,
            method,
          });
          if (response.status < 200 || response.status >= 300) {
            reject(new Error(`HTTP ${response.status}`));
            return;
          }
          resolve(String(response.responseText ?? response.response ?? ''));
        },
        onerror: response => {
          traceCopy(context, 'GM_xmlhttpRequest text failed', {
            url: sanitizeUrl(url),
            status: response?.status,
            error: response?.error,
            finalUrl: sanitizeUrl(response?.finalUrl || url),
          });
          reject(new Error(`网络请求失败：${sanitizeUrl(url)}${response?.status ? ` HTTP ${response.status}` : ''}`));
        },
        ontimeout: () => {
          traceCopy(context, 'GM_xmlhttpRequest text timeout', { url: sanitizeUrl(url) });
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

  function canManageCurrentFavoriteList() {
    const spaceMid = getCurrentSpaceMid();
    const loggedInMid = getLoggedInMid();
    return !spaceMid || !loggedInMid || spaceMid === loggedInMid;
  }

  function getCurrentSpaceMid() {
    const match = location.pathname.match(/^\/(\d+)(?:\/|$)/);
    return match ? match[1] : '';
  }

  function getLoggedInMid() {
    return getCookieValue('DedeUserID');
  }

  function getCurrentFavoriteMediaId(card) {
    return (
      getFavoriteMediaIdFromUrl(location.href) ||
      getFavoriteMediaIdFromSelectedFolder() ||
      getFavoriteMediaIdFromElement(card) ||
      getFavoriteMediaIdFromElement(getFavoriteListRoot()) ||
      getFavoriteMediaIdFromInitialState()
    );
  }

  function getFavoriteMediaIdFromUrl(url) {
    try {
      const params = new URL(url, location.href).searchParams;
      return Number(params.get('media_id') || params.get('mediaId') || params.get('fid') || 0);
    } catch (error) {
      return 0;
    }
  }

  function getFavoriteMediaIdFromSelectedFolder() {
    const selectors = [
      'a[href*="fid="].active',
      'a[href*="fid="][class*="active"]',
      'a[href*="fid="][class*="selected"]',
      '.active a[href*="fid="]',
      '.selected a[href*="fid="]',
      '.router-link-active[href*="fid="]',
      '[data-fid][class*="active"]',
      '[data-media-id][class*="active"]',
    ];

    for (const selector of selectors) {
      const element = querySelectorAllSafe(selector).find(isElementVisible);
      const mediaId = getFavoriteMediaIdFromElement(element);
      if (mediaId) {
        return mediaId;
      }
    }

    return 0;
  }

  function getFavoriteMediaIdFromElement(element) {
    if (!(element instanceof Element)) {
      return 0;
    }

    const dataset = element.dataset || {};
    const attrValue =
      dataset.mediaId ||
      dataset.mediaid ||
      dataset.fid ||
      element.getAttribute('data-media-id') ||
      element.getAttribute('data-fid') ||
      element.getAttribute('media-id') ||
      element.getAttribute('fid') ||
      '';
    const attrId = Number(attrValue || 0);
    if (attrId) {
      return attrId;
    }

    if (element instanceof HTMLAnchorElement) {
      return getFavoriteMediaIdFromUrl(element.href);
    }

    const link = element.querySelector('a[href*="fid="], a[href*="media_id="]');
    return getFavoriteMediaIdFromUrl(link?.href || '');
  }

  function getFavoriteMediaIdFromInitialState() {
    const initial = getInitialState();
    const candidates = [
      initial?.mediaId,
      initial?.media_id,
      initial?.fid,
      initial?.favInfo?.mediaId,
      initial?.favInfo?.media_id,
      initial?.favInfo?.id,
      initial?.mediaInfo?.mediaId,
      initial?.mediaInfo?.media_id,
      initial?.mediaInfo?.id,
      initial?.favList?.mediaId,
      initial?.favList?.media_id,
      initial?.favList?.id,
    ];

    return Number(candidates.find(value => Number(value || 0)) || 0);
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

  function getCookieValue(name) {
    const target = `${encodeURIComponent(name)}=`;
    return document.cookie
      .split(';')
      .map(item => item.trim())
      .find(item => item.startsWith(target))
      ?.slice(target.length) || '';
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
      type: 'copy',
      id: context.id,
      source: context.source,
      event,
      at: new Date().toISOString(),
      href: sanitizeUrl(location.href),
      payload: normalizeDiagnosticValue(payload || {}),
    };

    pushDiagnosticEntry(entry);
  }

  function recordPageDiagnostic(level, event, payload) {
    if (!isDebugEnabled()) {
      return;
    }

    pushDiagnosticEntry({
      type: 'page',
      level,
      source: 'page',
      event,
      at: new Date().toISOString(),
      href: sanitizeUrl(location.href),
      payload: normalizeDiagnosticValue(payload || {}),
    });
  }

  function recordDiagnosticSnapshot(reason, options = {}) {
    if (!isDebugEnabled()) {
      return;
    }

    // Keep page snapshots in the accumulated log so the final copied report does
    // not depend on which Bilibili tab/page the user happens to end on.
    const key = options.key || `${reason}:${sanitizeUrl(location.href)}`;
    const now = Date.now();
    const minInterval = typeof options.minInterval === 'number'
      ? options.minInterval
      : DIAGNOSTIC_SNAPSHOT_MIN_INTERVAL_MS;
    if (!options.force && lastDiagnosticSnapshotAt[key] && now - lastDiagnosticSnapshotAt[key] < minInterval) {
      return;
    }

    lastDiagnosticSnapshotAt[key] = now;
    pushDiagnosticEntry({
      type: 'snapshot',
      level: 'debug',
      source: 'page-snapshot',
      event: `snapshot:${reason}`,
      at: new Date(now).toISOString(),
      href: sanitizeUrl(location.href),
      payload: {
        reason,
        page: safeDescribePageForDiagnostics(),
      },
    });
  }

  function maybeLogEnhanceSchedule(delay) {
    if (!isDebugEnabled()) {
      return;
    }

    const now = Date.now();
    if (now - lastEnhanceScheduleLogAt < 4000) {
      return;
    }

    lastEnhanceScheduleLogAt = now;
    logDebug('enhance scheduled', {
      delay,
      pageKind: getPageKindForDiagnostics(),
      script: describeScriptDomForDiagnostics(),
    });
  }

  function maybeLogVideoButtonPlacement(wrapper, anchor) {
    if (!isDebugEnabled() || !(wrapper instanceof Element) || !(anchor instanceof Element)) {
      return;
    }

    const signature = [
      getElementPath(wrapper.parentElement),
      getElementPath(wrapper),
      getElementPath(anchor),
    ].join('|');
    if (signature === lastVideoButtonPlacementSignature) {
      return;
    }

    lastVideoButtonPlacementSignature = signature;
    logDebug('video toolbar button placed', {
      wrapper: describeElementWithLayoutForDiagnostics(wrapper),
      anchor: describeElementWithLayoutForDiagnostics(anchor),
      toolbar: describeVideoToolbarForDiagnostics(),
      script: describeScriptDomForDiagnostics(),
    });
  }

  function maybeLogYouTubeButtonPlacement(wrapper) {
    if (!isDebugEnabled() || !(wrapper instanceof Element)) {
      return;
    }

    const signature = `youtube|${getElementPath(wrapper.parentElement)}|${getElementPath(wrapper)}`;
    if (signature === lastVideoButtonPlacementSignature) {
      return;
    }

    lastVideoButtonPlacementSignature = signature;
    logDebug('youtube video button placed', {
      videoId: getYouTubeVideoId(),
      wrapper: describeElementWithLayoutForDiagnostics(wrapper),
      youtube: describeYouTubePageForDiagnostics(),
      script: describeScriptDomForDiagnostics(),
    });
  }

  function pushDiagnosticEntry(entry) {
    const fullEntry = {
      sessionId: getDiagnosticSessionId(),
      pageLoadId: PAGE_LOAD_ID,
      diagnosticEntryId: createDiagnosticEntryId(),
      ...entry,
    };
    // Merge persisted entries before saving so separate tabs/pages do not
    // overwrite each other's diagnostics during one debug session.
    const merged = mergeDiagnosticEntries([
      ...loadDiagnostics(),
      ...copyDiagnostics,
      fullEntry,
    ]);
    copyDiagnostics.length = 0;
    merged.forEach(item => copyDiagnostics.push(item));
    diagnosticsLoaded = true;
    saveDiagnostics();
  }

  function resetDiagnostics() {
    diagnosticSessionId = createDiagnosticSessionId();
    diagnosticsLoaded = true;
    copyDiagnostics.length = 0;
    copySequence = 0;
    Object.keys(lastDiagnosticSnapshotAt).forEach(key => delete lastDiagnosticSnapshotAt[key]);
    setValue(DIAGNOSTIC_SESSION_KEY, diagnosticSessionId);
    saveDiagnostics();
  }

  function ensureDiagnosticsLoaded() {
    if (diagnosticsLoaded) {
      return;
    }

    copyDiagnostics.length = 0;
    loadDiagnostics().forEach(entry => copyDiagnostics.push(entry));
    diagnosticsLoaded = true;
  }

  function loadDiagnostics() {
    const stored = getValue(DIAGNOSTIC_STORAGE_KEY, '[]');
    if (Array.isArray(stored)) {
      return stored.filter(entry => entry && typeof entry === 'object').slice(-COPY_DIAGNOSTIC_LIMIT);
    }

    try {
      const parsed = JSON.parse(String(stored || '[]'));
      return Array.isArray(parsed)
        ? parsed.filter(entry => entry && typeof entry === 'object').slice(-COPY_DIAGNOSTIC_LIMIT)
        : [];
    } catch (error) {
      return [];
    }
  }

  function saveDiagnostics() {
    setValue(DIAGNOSTIC_STORAGE_KEY, JSON.stringify(copyDiagnostics.slice(-COPY_DIAGNOSTIC_LIMIT)));
  }

  function mergeDiagnosticEntries(entries) {
    const seen = new Set();
    const merged = [];
    entries
      .filter(entry => entry && typeof entry === 'object')
      .forEach(entry => {
        const key = getDiagnosticEntryKey(entry);
        if (seen.has(key)) {
          return;
        }
        seen.add(key);
        merged.push(entry);
      });

    return merged.slice(-COPY_DIAGNOSTIC_LIMIT);
  }

  function getDiagnosticEntryKey(entry) {
    if (entry.diagnosticEntryId) {
      return `id:${entry.diagnosticEntryId}`;
    }

    return [
      entry.sessionId || '',
      entry.pageLoadId || '',
      entry.type || '',
      entry.id || '',
      entry.source || '',
      entry.event || '',
      entry.at || '',
      entry.href || '',
    ].join('|');
  }

  function createDiagnosticEntryId() {
    return `${PAGE_LOAD_ID}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function getDiagnosticSessionId() {
    if (!diagnosticSessionId) {
      diagnosticSessionId = String(getValue(DIAGNOSTIC_SESSION_KEY, '') || '');
    }
    if (!diagnosticSessionId) {
      diagnosticSessionId = createDiagnosticSessionId();
      setValue(DIAGNOSTIC_SESSION_KEY, diagnosticSessionId);
    }
    return diagnosticSessionId;
  }

  function createDiagnosticSessionId() {
    return `${new Date().toISOString()}-${Math.random().toString(36).slice(2, 8)}`;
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
      return value.slice(0, 12).map(item => normalizeDiagnosticValue(item, depth + 1));
    }
    if (typeof value === 'object') {
      const output = {};
      Object.entries(value)
        .slice(0, 30)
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
        videoId: button.dataset?.videoId || '',
        mediaId: button.dataset?.mediaId || '',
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
      element: describeDiagnosticElement(card),
      identity: summarizeIdentity(extractVideoIdentityFromCard(card)),
      linkCount: card.querySelectorAll('a[href]').length,
      links: describeLinksForDiagnostics(card, 3),
    };
  }

  function describeFavoriteCardForDiagnostics(card) {
    if (!(card instanceof Element)) {
      return null;
    }

    return {
      element: describeDiagnosticElement(card),
      identity: summarizeIdentity(extractVideoIdentityFromCard(card)),
      details: describeDiagnosticElement(findFavoriteDetailsArea(card)),
      title: describeDiagnosticElement(findFavoriteTitleArea(card)),
      subtitle: describeDiagnosticElement(findFavoriteSubtitleArea(card)),
      buttonCount: card.querySelectorAll(`.${SCRIPT_PREFIX}-favorite-button`).length,
      deleteButtonCount: card.querySelectorAll(`.${SCRIPT_PREFIX}-favorite-delete-button`).length,
      mediaId: getCurrentFavoriteMediaId(card),
      links: describeLinksForDiagnostics(card, 3),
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
    recordPageDiagnostic('debug', message, payload);
  }

  function logWarn(message, payload) {
    recordPageDiagnostic('warn', message, payload);
  }

  async function copyRecentCopyDiagnostics() {
    // Capture the current page too, then export the whole cross-page session.
    recordDiagnosticSnapshot('copy-diagnostics', { force: true });
    ensureDiagnosticsLoaded();
    const report = {
      version: SCRIPT_VERSION,
      generatedAt: new Date().toISOString(),
      href: sanitizeUrl(location.href),
      title: document.title,
      debugRecording: isDebugEnabled(),
      sessionId: getDiagnosticSessionId(),
      pageLoadId: PAGE_LOAD_ID,
      page: safeDescribePageForDiagnostics(),
      pageSnapshots: getRecentDiagnosticSnapshots(),
      entries: copyDiagnostics.slice(),
    };

    await writeClipboard(JSON.stringify(report, null, 2));
    showToast(`已复制 ${report.entries.length} 条调试信息`);
  }

  async function copyYouTubePageDiagnostics() {
    ensureDiagnosticsLoaded();
    const report = {
      version: SCRIPT_VERSION,
      generatedAt: new Date().toISOString(),
      href: sanitizeUrl(location.href),
      title: document.title,
      pageLoadId: PAGE_LOAD_ID,
      youtube: isYouTubeVideoPage()
        ? describeYouTubePageForDiagnostics()
        : {
            error: '当前页面不是可识别的 YouTube 普通视频页',
            host: location.hostname,
            pathname: location.pathname,
          },
      script: describeScriptDomForDiagnostics(),
      recentCopyEntries: copyDiagnostics
        .filter(entry => entry?.type === 'copy' && entry?.source === 'youtube-current-page')
        .slice(-40),
    };

    await writeClipboard(JSON.stringify(report, null, 2));
    showToast('已复制 YouTube 页面诊断信息');
  }

  function getRecentDiagnosticSnapshots(limit = 12) {
    return copyDiagnostics
      .filter(entry => entry?.type === 'snapshot')
      .slice(-limit)
      .map(entry => ({
        at: entry.at,
        href: entry.href,
        reason: entry.payload?.reason || '',
        pageLoadId: entry.pageLoadId || '',
        page: entry.payload?.page || null,
      }));
  }

  function safeDescribePageForDiagnostics() {
    try {
      return describePageForDiagnostics();
    } catch (error) {
      return {
        error: error?.message || String(error),
        href: sanitizeUrl(location.href),
        title: document.title,
      };
    }
  }

  function describePageForDiagnostics() {
    const pageKind = getPageKindForDiagnostics();

    return {
      readyState: document.readyState,
      viewport: {
        width: window.innerWidth,
        height: window.innerHeight,
        devicePixelRatio: window.devicePixelRatio || 1,
      },
      pageKind,
      location: {
        href: sanitizeUrl(location.href),
        pathname: location.pathname,
        searchKeys: Array.from(new URLSearchParams(location.search).keys()),
        hash: location.hash,
      },
      canonical: sanitizeUrl(document.querySelector('link[rel="canonical"]')?.href || ''),
      script: describeScriptDomForDiagnostics(),
      initialState: pageKind.videoLike && !pageKind.youtubeVideo ? describeInitialStateForDiagnostics() : null,
      videoToolbar: pageKind.videoLike && !pageKind.youtubeVideo ? describeVideoToolbarForDiagnostics() : null,
      youtube: pageKind.youtubeVideo ? describeYouTubePageForDiagnostics() : null,
      watchlater: pageKind.watchlater ? describeWatchlaterDomForDiagnostics() : null,
      favoriteList: pageKind.favoriteList ? describeFavoriteListDomForDiagnostics() : null,
    };
  }

  function getPageKindForDiagnostics() {
    return {
      videoLike: isVideoLikePage(),
      youtubeVideo: isYouTubeVideoPage(),
      watchlater: isWatchlaterPage(),
      watchlaterPlayback: isWatchlaterPlaybackPage(),
      favoriteList: isFavoriteListPage(),
    };
  }

  function describeScriptDomForDiagnostics() {
    const styleElements = Array.from(document.querySelectorAll('style'))
      .filter(style => String(style.textContent || '').includes(SCRIPT_PREFIX));
    const wrappers = Array.from(document.querySelectorAll(`.${SCRIPT_PREFIX}-video-button-wrap`));
    const looseVideoButtons = Array.from(document.querySelectorAll(`.${SCRIPT_PREFIX}-video-button`))
      .filter(button => !button.closest(`.${SCRIPT_PREFIX}-video-button-wrap`));

    return {
      version: SCRIPT_VERSION,
      pageLoadId: PAGE_LOAD_ID,
      readyState: document.readyState,
      debug: isDebugEnabled(),
      videoButtonMode: getVideoButtonMode(),
      scheduled: Boolean(scheduled),
      observerRoot: describeDiagnosticElement(observerRoot),
      retryCounts: {
        videoToolbar: videoToolbarRetryCount,
        watchlaterRoot: watchlaterRootRetryCount,
        favoriteRoot: favoriteRootRetryCount,
      },
      counts: {
        videoButtonWrap: wrappers.length,
        floatingVideoButtonWrap: wrappers.filter(wrapper => wrapper.classList.contains(`${SCRIPT_PREFIX}-video-button-wrap--floating`)).length,
        looseVideoButton: looseVideoButtons.length,
        watchlaterButton: document.querySelectorAll(`.${SCRIPT_PREFIX}-watchlater-button`).length,
        favoriteButton: document.querySelectorAll(`.${SCRIPT_PREFIX}-favorite-button`).length,
        favoriteDeleteButton: document.querySelectorAll(`.${SCRIPT_PREFIX}-favorite-delete-button`).length,
        shortcutMask: document.querySelectorAll(`.${SCRIPT_PREFIX}-shortcut-mask`).length,
        toast: document.querySelectorAll(`.${SCRIPT_PREFIX}-toast`).length,
        style: styleElements.length,
      },
      nodes: {
        firstVideoButtonWrap: describeElementWithLayoutForDiagnostics(wrappers[0]),
        toast: describeElementWithLayoutForDiagnostics(document.querySelector(`.${SCRIPT_PREFIX}-toast`)),
      },
      styleElements: styleElements.slice(0, 3).map(describeDiagnosticElement),
    };
  }

  function querySelectorAllSafe(selector, root = document) {
    try {
      return Array.from(root.querySelectorAll(selector));
    } catch (error) {
      return [];
    }
  }

  function describeInitialStateForDiagnostics() {
    const initial = getInitialState();
    const videoData = initial?.videoData || {};
    const playInfo =
      window.__playinfo__ ||
      (typeof unsafeWindow !== 'undefined' && unsafeWindow.__playinfo__) ||
      {};

    return {
      initialKeys: getObjectKeys(initial, 40),
      playInfoKeys: getObjectKeys(playInfo, 30),
      initialVideo: summarizeStateVideoForDiagnostics(initial),
      videoData: summarizeStateVideoForDiagnostics(videoData),
      pagesCount: countArray(initial?.pages || videoData?.pages),
    };
  }

  function describeYouTubePageForDiagnostics() {
    const videoId = getYouTubeVideoId();
    const snapshot = getYouTubePlayerResponseSnapshot(videoId);
    const renderer = snapshot.response?.captions?.playerCaptionsTracklistRenderer;
    const tracks = Array.isArray(renderer?.captionTracks) ? renderer.captionTracks : [];
    const player = document.getElementById('movie_player');

    return {
      videoId,
      player: describeDiagnosticElement(player),
      responseSource: snapshot.source,
      responseVideoId: snapshot.response?.videoDetails?.videoId || '',
      title: normalizeText(snapshot.response?.videoDetails?.title || '').slice(0, 160),
      originalLanguage: getYouTubeOriginalLanguage(snapshot.response, renderer),
      playabilityStatus: snapshot.response?.playabilityStatus?.status || '',
      trackCount: tracks.length,
      tracks: summarizeYouTubeSubtitleTracks(tracks),
      candidates: snapshot.candidates,
      transcriptDom: describeYouTubeTranscriptDomForDiagnostics(),
      actions: describeYouTubeActionsForDiagnostics(),
    };
  }

  function describeYouTubeTranscriptDomForDiagnostics() {
    const panels = querySelectorAllSafe(
      'ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-searchable-transcript"], ' +
      'ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-transcript"]'
    );
    const expandedPanel = panels.find(
      panel => panel.getAttribute('visibility') === 'ENGAGEMENT_PANEL_VISIBILITY_EXPANDED'
    );

    return {
      triggerButtonCount: querySelectorAllSafe('ytd-video-description-transcript-section-renderer button').length,
      panelCount: panels.length,
      expandedPanel: describeDiagnosticElement(expandedPanel),
      expandedSegmentCount: expandedPanel
        ? querySelectorAllSafe('.segment-text', expandedPanel).length
        : 0,
    };
  }

  function describeYouTubeActionsForDiagnostics() {
    const selectors = [
      'ytd-watch-metadata',
      '#above-the-fold',
      '#actions',
      '#actions-inner',
      '#menu',
      'ytd-menu-renderer #top-level-buttons-computed',
      '#top-level-buttons-computed',
    ];

    return selectors.map(selector => {
      const elements = querySelectorAllSafe(selector).slice(0, 3);
      return {
        selector,
        count: querySelectorAllSafe(selector).length,
        elements: elements.map(element => ({
          element: describeElementWithLayoutForDiagnostics(element),
          childCount: element.children.length,
          visibleChildren: describeToolbarChildrenForDiagnostics(element),
        })),
      };
    });
  }

  function summarizeStateVideoForDiagnostics(source) {
    return {
      bvid: source?.bvid || '',
      aid: Number(source?.aid || 0),
      cid: Number(source?.cid || 0),
      p: Number(source?.p || 0),
      title: String(source?.title || '').slice(0, 160),
      pagesCount: countArray(source?.pages),
    };
  }

  function describeVideoToolbarForDiagnostics() {
    const selectors = [
      '#arc_toolbar_report',
      '.video-toolbar-right',
      '#arc_toolbar_report .video-toolbar-right .video-tool-more',
      '.video-toolbar-right .video-tool-more',
      '#arc_toolbar_report .video-toolbar-right > *:last-child',
      '.video-toolbar-right > *:last-child',
    ];

    const areas = Array.from(document.querySelectorAll('#arc_toolbar_report, .video-toolbar-right'))
      .slice(0, 4)
      .map(area => ({
        element: describeDiagnosticElement(area),
        childCount: area.children.length,
        visibleChildren: describeToolbarChildrenForDiagnostics(area),
      }));

    return {
      anchor: describeDiagnosticElement(findVideoToolbarAnchor()),
      selectors: selectors.map(selector => describeSelectorCount(selector)),
      areas,
    };
  }

  function describeToolbarChildrenForDiagnostics(area) {
    if (!(area instanceof Element)) {
      return [];
    }

    const children = Array.from(area.children).filter(isElementVisible).slice(0, 12);
    return children.map((child, index) => ({
      element: describeDiagnosticElement(child),
      text: normalizeText(child.textContent || '').slice(0, 80),
      box: describeElementBoxForDiagnostics(child),
      margin: describeElementMarginForDiagnostics(child),
      gapFromPrevious: index > 0 ? describeElementGapForDiagnostics(children[index - 1], child) : null,
    }));
  }

  function describeElementWithLayoutForDiagnostics(element) {
    if (!(element instanceof Element)) {
      return null;
    }

    return {
      ...describeDiagnosticElement(element),
      box: describeElementBoxForDiagnostics(element),
      style: describeElementComputedStyleForDiagnostics(element),
    };
  }

  function describeElementBoxForDiagnostics(element) {
    if (!(element instanceof Element)) {
      return null;
    }

    const rect = element.getBoundingClientRect();
    return {
      left: roundDiagnosticNumber(rect.left),
      right: roundDiagnosticNumber(rect.right),
      width: roundDiagnosticNumber(rect.width),
      height: roundDiagnosticNumber(rect.height),
    };
  }

  function describeElementComputedStyleForDiagnostics(element) {
    if (!(element instanceof Element) || !element.isConnected) {
      return null;
    }

    const style = getComputedStyle(element);
    return {
      display: style.display,
      visibility: style.visibility,
      opacity: style.opacity,
      position: style.position,
      zIndex: style.zIndex,
      top: style.top,
      height: style.height,
      overflow: style.overflow,
      pointerEvents: style.pointerEvents,
    };
  }

  function describeElementMarginForDiagnostics(element) {
    if (!(element instanceof Element)) {
      return null;
    }

    const style = getComputedStyle(element);
    return {
      left: style.marginLeft,
      right: style.marginRight,
    };
  }

  function describeElementGapForDiagnostics(previous, current) {
    if (!(previous instanceof Element) || !(current instanceof Element)) {
      return null;
    }

    const previousRect = previous.getBoundingClientRect();
    const currentRect = current.getBoundingClientRect();
    return roundDiagnosticNumber(currentRect.left - previousRect.right);
  }

  function roundDiagnosticNumber(value) {
    return Math.round((Number(value) || 0) * 100) / 100;
  }

  function describeWatchlaterDomForDiagnostics() {
    const root = getWatchlaterRoot();
    const rootSelectors = [
      'main.watchlater-list',
      '.watchlater-list',
      '.watchlater-list-container',
      '#app',
      'main',
    ];
    const cardElements = root ? Array.from(root.querySelectorAll(WATCHLATER_CARD_SELECTOR)) : [];
    const visibleCards = cardElements.filter(isElementVisible);

    return {
      root: describeDiagnosticElement(root),
      rootSelectors: rootSelectors.map(selector => describeSelectorCount(selector)),
      cardSelector: WATCHLATER_CARD_SELECTOR,
      cardCount: cardElements.length,
      visibleCardCount: visibleCards.length,
      buttonCount: root ? root.querySelectorAll(`.${SCRIPT_PREFIX}-watchlater-button`).length : 0,
      cards: visibleCards.slice(0, 3).map(describeWatchlaterCardForDiagnostics),
    };
  }

  function describeFavoriteListDomForDiagnostics() {
    const root = getFavoriteListRoot();
    const deleteEnabled = isFavoriteDeleteButtonEnabled();
    const selectors = [
      '#app',
      'main.space-main.route_favlist',
      '.space-favlist',
      '.fav-list-main',
      '.items__item',
      '.bili-video-card',
      '.bili-video-card__title',
      '.bili-video-card__subtitle',
      `.${SCRIPT_PREFIX}-favorite-delete-button`,
    ];
    const cards = collectVisibleFavoriteCards(root);

    return {
      root: describeDiagnosticElement(root),
      selectors: selectors.map(selector => describeSelectorCount(selector)),
      cardSelector: FAVORITE_CARD_SELECTOR,
      cardCount: cards.length,
      buttonCount: root ? root.querySelectorAll(`.${SCRIPT_PREFIX}-favorite-button`).length : 0,
      deleteButtonCount: root ? root.querySelectorAll(`.${SCRIPT_PREFIX}-favorite-delete-button`).length : 0,
      mediaId: getCurrentFavoriteMediaId(),
      deleteEnabled,
      canDelete: deleteEnabled && canManageCurrentFavoriteList(),
      spaceMid: getCurrentSpaceMid(),
      loggedInMid: getLoggedInMid(),
      hasCsrf: Boolean(getCookieValue('bili_jct')),
      cards: cards.slice(0, 3).map(describeFavoriteCardForDiagnostics),
    };
  }

  function describeLinksForDiagnostics(root, limit) {
    if (!(root instanceof Element)) {
      return [];
    }

    return Array.from(root.querySelectorAll('a[href]'))
      .slice(0, limit)
      .map(link => ({
        element: describeDiagnosticElement(link),
        identity: summarizeIdentity(extractVideoIdentityFromElement(link)),
      }));
  }

  function describeSelectorCount(selector, root = document) {
    try {
      return {
        selector,
        count: root.querySelectorAll(selector).length,
      };
    } catch (error) {
      return {
        selector,
        error: error?.message || String(error),
      };
    }
  }

  function getObjectKeys(value, limit) {
    return value && typeof value === 'object' ? Object.keys(value).slice(0, limit) : [];
  }

  function countArray(value) {
    return Array.isArray(value) ? value.length : 0;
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
      role: element.getAttribute('role') || '',
      title: element.getAttribute('title') || '',
      ariaLabel: element.getAttribute('aria-label') || '',
      href: element instanceof HTMLAnchorElement ? sanitizeUrl(element.href) : '',
      visible: isElementVisible(element),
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

  function getVideoButtonMode() {
    return normalizeVideoButtonMode(getValue('videoButtonMode', DEFAULT_VIDEO_BUTTON_MODE)) || DEFAULT_VIDEO_BUTTON_MODE;
  }

  function isFavoriteDeleteButtonEnabled() {
    return String(getValue(FAVORITE_DELETE_BUTTON_ENABLED_KEY, String(DEFAULT_FAVORITE_DELETE_BUTTON_ENABLED))) === 'true';
  }

  function normalizeVideoButtonMode(input) {
    const value = String(input || '').trim().toLowerCase();
    return VIDEO_BUTTON_MODES.includes(value) ? value : '';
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
      console.warn('[Bili-CCC] GM_getValue failed:', error);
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
      console.warn('[Bili-CCC] GM_setValue failed:', error);
    }

    try {
      localStorage.setItem(`${SCRIPT_PREFIX}:${key}`, value);
    } catch (error) {
      console.warn('[Bili-CCC] localStorage failed:', error);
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

  function toReadableFavoriteDeleteError(error) {
    const message = error?.message || String(error);
    if (/CSRF|未登录|HTTP 401|HTTP 403|-101|-111/i.test(message)) {
      return '没有权限删除，请确认已登录 B 站后刷新页面';
    }
    if (/收藏夹 ID|media_id|mediaId|fid/.test(message)) {
      return '没有识别到当前收藏夹，请打开具体收藏夹后重试';
    }
    if (/avid|视频编号|aid/.test(message)) {
      return '没有识别到视频编号';
    }
    return message;
  }

  init();
})();
