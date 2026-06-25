// ==UserScript==
// @name         Bilibili Watchlater CC Copier
// @namespace    https://github.com/local/watchlater-cc
// @version      0.1.7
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
  const DEFAULT_SHORTCUT = 'Alt+Shift+C';
  const DEFAULT_LANGUAGE = 'zh';
  const DEFAULT_FORMAT = 'plain';
  const DEFAULT_DEBUG = false;
  const VIDEO_ENHANCE_DEBOUNCE_MS = 800;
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
  let scheduled = 0;
  let lastUrl = location.href;
  let activeCopy = null;
  let debugEnabled = null;
  let lastWatchlaterScanLogAt = 0;

  function init() {
    logDebug('init', {
      href: location.href,
      shortcut: getShortcut(),
      language: getPreferredLanguage(),
      format: getCopyFormat(),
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
        position: fixed;
        right: 24px;
        bottom: 96px;
        z-index: 2147483640;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-width: 108px;
        height: 36px;
        padding: 0 14px;
        border: 0;
        border-radius: 18px;
        background: #00aeec;
        color: #fff;
        box-shadow: 0 6px 18px rgba(0, 0, 0, .18);
        cursor: pointer;
        font-size: 14px;
        font-weight: 500;
        line-height: 36px;
        transition: background .16s ease, transform .16s ease, opacity .16s ease;
      }

      .${SCRIPT_PREFIX}-video-button:hover {
        background: #00bdf5;
        transform: translateY(-1px);
      }

      .${SCRIPT_PREFIX}-video-button:active {
        transform: translateY(0);
      }

      .${SCRIPT_PREFIX}-video-button[disabled] {
        cursor: default;
        opacity: .72;
        transform: none;
      }

      .${SCRIPT_PREFIX}-video-button svg,
      .${SCRIPT_PREFIX}-watchlater-button svg {
        width: 16px;
        height: 16px;
        fill: currentColor;
        flex: 0 0 auto;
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
        opacity: .68;
      }

      .${SCRIPT_PREFIX}-watchlater-button[data-state="success"] {
        color: #2ac864;
      }

      .${SCRIPT_PREFIX}-watchlater-button[data-state="error"] {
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

    GM_registerMenuCommand(`设置复制字幕快捷键（当前：${getShortcut() || '已禁用'}）`, () => {
      const next = prompt(
        '输入快捷键，例如 Alt+Shift+C、Ctrl+Shift+C、Meta+Shift+C。留空可禁用快捷键。',
        getShortcut()
      );
      if (next === null) {
        return;
      }

      const normalized = normalizeShortcutInput(next);
      setValue('shortcut', normalized);
      updateVideoButtonTitle();
      alert(normalized ? `已设置为 ${normalized}` : '已禁用快捷键');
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

    GM_registerMenuCommand(`调试日志：${isDebugEnabled() ? '开' : '关'}`, () => {
      const next = !isDebugEnabled();
      setValue('debug', String(next));
      debugEnabled = next;
      alert(`调试日志已${next ? '开启' : '关闭'}。刷新页面后菜单文案会更新。`);
    });

    GM_registerMenuCommand('调试：重新扫描页面', () => {
      logDebug('manual rescan requested');
      scheduleEnhance();
    });

    GM_registerMenuCommand('调试：输出页面快照', () => {
      dumpDebugSnapshot();
    });

    GM_registerMenuCommand('调试：复制稍后再看定位信息', async () => {
      await copyWatchlaterLocatorReport();
    });
  }

  function bindKeyboardShortcut() {
    document.addEventListener(
      'keydown',
      event => {
        if (event.defaultPrevented || isEditableTarget(event.target)) {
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

    const root = isWatchlaterPage()
      ? getWatchlaterRoot() || document.querySelector('#app') || document.body
      : document.body;

    observer = new MutationObserver(mutations => {
      if (!isWatchlaterPage() || hasRelevantWatchlaterMutation(mutations)) {
        scheduleEnhance();
      }
    });
    observer.observe(root, {
      childList: true,
      subtree: isWatchlaterPage(),
    });
    logDebug('observer configured', {
      root: root === document.body ? 'body' : getElementPath(root),
      subtree: isWatchlaterPage(),
      href: location.href,
    });
  }

  function hasRelevantWatchlaterMutation(mutations) {
    const root = getWatchlaterRoot();

    for (const mutation of mutations) {
      if (root && mutation.target instanceof Element && root.contains(mutation.target)) {
        return true;
      }

      for (const node of mutation.addedNodes) {
        if (!(node instanceof Element)) {
          continue;
        }

        if (
          node.matches('main.watchlater-list, .watchlater-list') ||
          node.querySelector('main.watchlater-list, .watchlater-list')
        ) {
          return true;
        }

        if (root && (root.contains(node) || node.contains(root))) {
          return true;
        }
      }
    }

    return false;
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
    const shouldShow = isVideoLikePage();
    const existing = document.querySelector(`.${SCRIPT_PREFIX}-video-button`);

    if (!shouldShow) {
      existing?.remove();
      return;
    }

    if (existing) {
      updateVideoButtonTitle();
      return;
    }

    const button = document.createElement('button');
    button.type = 'button';
    button.className = `${SCRIPT_PREFIX}-video-button`;
    button.innerHTML = `${BUTTON_ICON}<span>复制字幕</span>`;
    button.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      copyCurrentPageSubtitles(button);
    });

    document.body.appendChild(button);
    updateVideoButtonTitle();
  }

  function enhanceWatchlaterList() {
    if (!isWatchlaterPage()) {
      return;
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

      if (hasWatchlaterButton(card, identity)) {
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
    const identityLink =
      links.find(link => {
        const identity = extractVideoIdentityFromElement(link);
        return identity.bvid || identity.aid;
      }) || titleLink;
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
    if (normalized.bvid) {
      button.dataset.bvid = normalized.bvid;
    }
    if (normalized.aid) {
      button.dataset.aid = String(normalized.aid);
    }
    button.dataset.videoKey = getIdentityKey(normalized);
    button.title = '复制字幕';
    button.setAttribute('aria-label', '复制字幕');
    button.innerHTML = BUTTON_ICON;
    button.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      copyVideoIdentitySubtitles(normalized, button);
    });
    return button;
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

  function collectWatchlaterItemCandidates() {
    const root = getWatchlaterRoot();
    if (!root) {
      return [];
    }

    return Array.from(root.querySelectorAll(WATCHLATER_ITEM_SELECTOR)).filter(element => {
      if (!(element instanceof Element)) {
        return false;
      }
      if (element.closest(`.${SCRIPT_PREFIX}-toast`)) {
        return false;
      }
      if (!isElementVisible(element)) {
        return false;
      }
      return Boolean(
        element.querySelector('a[href], button, [class*="delete"], [class*="remove"], [class*="trash"]') ||
          extractBvid(element.innerHTML || '') ||
          extractAid(element.innerHTML || '')
      );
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
    logDebug(`watchlater ${label}`, {
      ...payload,
      itemCandidates: collectWatchlaterItemCandidates().length,
    });
  }

  function collectWatchlaterDeleteControls() {
    const root = getWatchlaterRoot();
    if (!root) {
      return [];
    }
    const controls = [];
    const seen = new Set();
    const candidates = Array.from(root.querySelectorAll(WATCHLATER_DELETE_SELECTOR));

    candidates.forEach(candidate => {
      const control = normalizeClickableControl(candidate);
      if (!(control instanceof Element) || seen.has(control) || !isElementVisible(control)) {
        return;
      }
      if (control.closest(`.${SCRIPT_PREFIX}-watchlater-button, .${SCRIPT_PREFIX}-toast`)) {
        return;
      }

      const signal = getElementSignal(control);
      if (!/删除|移除|移出|trash|delete|remove/i.test(signal)) {
        return;
      }

      seen.add(control);
      controls.push(control);
    });

    return controls.sort((a, b) => {
      if (a === b) {
        return 0;
      }
      return a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
    });
  }

  function findLikelyItemFromControl(control) {
    const closest = findWatchlaterCard(control) || control.closest(WATCHLATER_ITEM_SELECTOR);
    if (closest) {
      return closest;
    }

    let current = control;
    for (let depth = 0; depth < 7 && current?.parentElement; depth += 1) {
      current = current.parentElement;
      const text = normalizeText(current.textContent || '');
      if (text.length > 8 && text.length < 1200 && current.querySelector('button, a, svg')) {
        return current;
      }
    }

    return control.parentElement;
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

    await runCopy(async () => {
      const identity = await getCurrentVideoIdentity();
      return copyVideoSubtitles(identity);
    }, button);
  }

  async function copyVideoIdentitySubtitles(identity, button) {
    await runCopy(async () => {
      return copyVideoSubtitles(identity);
    }, button);
  }

  async function runCopy(task, button) {
    if (activeCopy) {
      showToast('正在复制上一条字幕，请稍候。');
      return activeCopy;
    }

    setButtonState(button, 'loading');
    showToast('正在读取字幕...');
    logDebug('copy start', {
      buttonClass: button?.className || '',
      href: location.href,
    });

    activeCopy = Promise.resolve()
      .then(task)
      .then(result => {
        setButtonState(button, 'success');
        showToast(`已复制字幕：${result.title || result.bvid}（${result.lineCount} 行）`);
        logDebug('copy success', result);
        return result;
      })
      .catch(error => {
        setButtonState(button, 'error');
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

  async function copyVideoSubtitles(identity) {
    identity = await ensureVideoIdentity(identity);
    logDebug('copy identity resolved', summarizeIdentity(identity));

    if (!identity?.bvid && !identity?.aid) {
      throw new Error('未识别到视频编号');
    }
    if (!identity.cid) {
      throw new Error('未识别到分 P 信息');
    }

    const subtitle = await getBestSubtitle(identity);
    logDebug('subtitle selected', summarizeSubtitle(subtitle));
    const subtitleUrl = normalizeSubtitleUrl(subtitle.subtitle_url || subtitle.url);
    const subtitlePayload = await requestJson(subtitleUrl);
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
    await writeClipboard(text);

    return {
      bvid: identity.bvid,
      title: identity.title,
      lineCount: body.length,
    };
  }

  async function getCurrentVideoIdentity() {
    const initial = getInitialState();
    const url = new URL(location.href);
    const bvid =
      extractBvid(location.href) ||
      extractBvid(document.querySelector('link[rel="canonical"]')?.href || '') ||
      initial?.bvid ||
      initial?.videoData?.bvid;
    const p = Number(url.searchParams.get('p') || initial?.p || initial?.videoData?.p || 1);
    const pages = initial?.videoData?.pages || initial?.pages || [];
    const page = pages[Math.max(0, p - 1)] || pages[0];
    let cid = Number(url.searchParams.get('cid') || initial?.cid || initial?.videoData?.cid || page?.cid || 0);
    let aid = Number(url.searchParams.get('aid') || initial?.aid || initial?.videoData?.aid || 0);
    let title = initial?.videoData?.title || document.title.replace(/_哔哩哔哩_bilibili$/, '').trim();
    let subtitles = extractKnownSubtitles(initial);

    if ((!cid || !aid || !title) && bvid) {
      const view = await getViewInfo({ bvid });
      const viewPage = view.pages?.[Math.max(0, p - 1)] || view.pages?.[0];
      cid = cid || Number(viewPage?.cid || view.cid || 0);
      aid = aid || Number(view.aid || 0);
      title = title || view.title;
      subtitles = subtitles.length ? subtitles : extractKnownSubtitles(view);
    }

    return { bvid, aid, cid, title, subtitles };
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
    };
  }

  async function ensureVideoIdentity(identity) {
    const normalized = normalizeVideoIdentity(identity);
    if (normalized.cid && (normalized.bvid || normalized.aid)) {
      return normalized;
    }

    const view = await getViewInfo(normalized);
    const firstPage = view.pages?.[0];
    return {
      bvid: view.bvid || normalized.bvid,
      aid: Number(view.aid || normalized.aid || 0),
      cid: Number(normalized.cid || firstPage?.cid || view.cid || 0),
      title: normalized.title || view.title || normalized.bvid || `av${normalized.aid}`,
      subtitles: normalized.subtitles?.length ? normalized.subtitles : extractKnownSubtitles(view),
    };
  }

  async function getViewInfo(identity) {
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
    const json = await requestBilibiliApi(url);
    if (!json.data) {
      throw new Error('无法读取视频信息');
    }
    logDebug('view info response', {
      bvid: json.data.bvid,
      aid: json.data.aid,
      pages: json.data.pages?.length || 0,
      subtitles: extractKnownSubtitles(json.data).length,
    });
    return json.data;
  }

  async function getBestSubtitle(identity) {
    const knownSubtitles = (identity.subtitles || []).filter(hasSubtitleUrl);
    if (knownSubtitles.length) {
      return chooseSubtitle(knownSubtitles);
    }

    const queries = [];
    const playerParams = new URLSearchParams({ cid: String(identity.cid) });
    if (identity.bvid) {
      playerParams.set('bvid', identity.bvid);
    } else if (identity.aid) {
      playerParams.set('aid', String(identity.aid));
    }

    queries.push(`${API_BASE}/x/player/wbi/v2?${playerParams.toString()}`);
    queries.push(`${API_BASE}/x/player/v2?${playerParams.toString()}`);

    let lastError = null;
    for (const query of queries) {
      try {
        logDebug('subtitle track request', {
          identity: summarizeIdentity(identity),
          url: sanitizeUrl(query),
        });
        const json = await requestBilibiliApi(query);
        const subtitles = (json.data?.subtitle?.subtitles || json.data?.subtitle?.list || json.data?.subtitles || []).filter(hasSubtitleUrl);
        logDebug('subtitle track response', {
          url: sanitizeUrl(query),
          trackCount: subtitles.length,
          rawTrackCount: json.data?.subtitle?.subtitles?.length || json.data?.subtitle?.list?.length || json.data?.subtitles?.length || 0,
          needLogin: Boolean(json.data?.need_login_subtitle),
        });
        if (subtitles.length) {
          return chooseSubtitle(subtitles);
        }
        if (json.data?.need_login_subtitle) {
          lastError = new Error('字幕接口要求登录，请确认浏览器已登录 B 站');
        }
      } catch (error) {
        lastError = error;
      }
    }

    if (lastError) {
      throw lastError;
    }
    throw new Error('此视频没有可复制的字幕轨道');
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
    return lines.join('\n');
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

  async function requestBilibiliApi(url) {
    const json = await requestJson(url);
    logDebug('bilibili api response code', {
      url: sanitizeUrl(url),
      code: json.code,
      message: json.message,
    });
    if (typeof json.code === 'number' && json.code !== 0) {
      throw new Error(json.message || `Bilibili API ${json.code}`);
    }
    return json;
  }

  async function requestJson(url) {
    const normalizedUrl = normalizeSubtitleUrl(url);
    logDebug('request start', {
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
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return await response.json();
    } catch (fetchError) {
      logWarn('fetch failed, fallback to GM_xmlhttpRequest', {
        url: sanitizeUrl(normalizedUrl),
        message: fetchError?.message || String(fetchError),
      });
      if (typeof GM_xmlhttpRequest !== 'function') {
        throw fetchError;
      }
      return gmRequestJson(normalizedUrl);
    }
  }

  function gmRequestJson(url) {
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
          reject(new Error(`网络请求失败：${sanitizeUrl(url)}${response?.status ? ` HTTP ${response.status}` : ''}`));
        },
        ontimeout: () => {
          logWarn('GM_xmlhttpRequest timeout', { url: sanitizeUrl(url) });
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
      const label = button.querySelector('span');
      if (label) {
        label.textContent = state === 'loading' ? '复制中' : state === 'success' ? '已复制' : state === 'error' ? '复制失败' : '复制字幕';
      }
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

  function updateVideoButtonTitle() {
    const button = document.querySelector(`.${SCRIPT_PREFIX}-video-button`);
    if (!button) {
      return;
    }

    const shortcut = getShortcut();
    button.title = shortcut ? `复制字幕（${shortcut}）` : '复制字幕';
    button.setAttribute('aria-label', button.title);
  }

  function isVideoLikePage() {
    return Boolean(
      extractBvid(location.href) ||
        /\/video\//.test(location.pathname) ||
        (/\/list\/watchlater/.test(location.pathname) && new URLSearchParams(location.search).has('bvid')) ||
        (/\/medialist\/play\/watchlater/.test(location.pathname) && new URLSearchParams(location.search).has('bvid'))
    );
  }

  function isWatchlaterPage() {
    const path = location.pathname.replace(/\/+$/, '');
    const hash = location.hash || '';
    const searchParams = new URLSearchParams(location.search);

    if (searchParams.has('bvid')) {
      return false;
    }

    return (
      path === '/watchlater' ||
      path === '/watchlater/list' ||
      (/\/watchlater/.test(path) && /\/list/.test(hash)) ||
      (/\/list\/watchlater/.test(path) && !searchParams.has('bvid'))
    );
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
    if (!isDebugEnabled()) {
      return;
    }
    if (payload === undefined) {
      console.debug(`[BWCC] ${message}`);
      return;
    }
    console.debug(`[BWCC] ${message}`, payload);
  }

  function logWarn(message, payload) {
    if (!isDebugEnabled()) {
      return;
    }
    if (payload === undefined) {
      console.warn(`[BWCC] ${message}`);
      return;
    }
    console.warn(`[BWCC] ${message}`, payload);
  }

  function dumpDebugSnapshot() {
    const anchors = Array.from(document.querySelectorAll('a[href]'));
    const videoAnchors = anchors
      .filter(anchor => /BV|\/video\/av|bvid=|aid=|oid=|watchlater/i.test(anchor.href))
      .slice(0, 80)
      .map(anchor => ({
        text: normalizeText(anchor.textContent).slice(0, 80),
        href: sanitizeUrl(anchor.href),
        identity: summarizeIdentity(extractVideoIdentityFromElement(anchor)),
      }));

    console.group('[BWCC] debug snapshot');
    console.log('href:', location.href);
    console.log('isVideoLikePage:', isVideoLikePage());
    console.log('isWatchlaterPage:', isWatchlaterPage());
    console.log('settings:', {
      shortcut: getShortcut(),
      language: getPreferredLanguage(),
      format: getCopyFormat(),
      debug: isDebugEnabled(),
    });
    console.log('__INITIAL_STATE__ keys:', Object.keys(getInitialState() || {}));
    console.log('anchors:', anchors.length);
    console.log('video-like anchors:', videoAnchors);
    console.log('watchlater delete controls:', collectWatchlaterDeleteControls().map(element => ({
      className: String(element.className || ''),
      title: element.getAttribute('title') || '',
      ariaLabel: element.getAttribute('aria-label') || '',
      text: normalizeText(element.textContent).slice(0, 80),
      signal: getElementSignal(element).slice(0, 180),
    })).slice(0, 80));
    console.log('watchlater item candidates:', collectWatchlaterItemCandidates().map(element => ({
      className: String(element.className || ''),
      text: normalizeText(element.textContent).slice(0, 120),
      identity: summarizeIdentity(extractVideoIdentityFromElement(element)),
      hasDelete: Boolean(findDeleteControl(element)),
      hasButton: Boolean(element.querySelector(`.${SCRIPT_PREFIX}-watchlater-button`)),
    })).slice(0, 80));
    console.groupEnd();
  }

  async function copyWatchlaterLocatorReport() {
    showToast('正在收集稍后再看定位信息...');

    const report = {
      version: '0.1.7',
      href: location.href,
      title: document.title,
      isWatchlaterPage: isWatchlaterPage(),
      viewport: {
        width: window.innerWidth,
        height: window.innerHeight,
        scrollX: window.scrollX,
        scrollY: window.scrollY,
      },
      existingButtons: Array.from(document.querySelectorAll(`.${SCRIPT_PREFIX}-watchlater-button`))
        .slice(0, 50)
        .map(describeElement),
      videoAnchors: Array.from(document.querySelectorAll('a[href]'))
        .filter(anchor => /BV|\/video\/av|bvid=|aid=|oid=|watchlater/i.test(anchor.href))
        .slice(0, 80)
        .map(anchor => ({
          ...describeElement(anchor),
          href: sanitizeUrl(anchor.href),
          identity: summarizeIdentity(extractVideoIdentityFromElement(anchor)),
        })),
      deleteControls: collectWatchlaterDeleteControls()
        .slice(0, 80)
        .map(element => ({
          ...describeElement(element),
          likelyItem: describeElement(findLikelyItemFromControl(element)),
        })),
      itemCandidates: collectWatchlaterItemCandidates()
        .slice(0, 80)
        .map(element => ({
          ...describeElement(element),
          identity: summarizeIdentity(extractVideoIdentityFromElement(element)),
          hasDelete: Boolean(findDeleteControl(element)),
          hasButton: Boolean(element.querySelector(`.${SCRIPT_PREFIX}-watchlater-button`)),
        })),
    };

    const text = JSON.stringify(report, null, 2);
    await writeClipboard(text);
    console.log('[BWCC] watchlater locator report copied', report);
    showToast('已复制定位信息，直接粘贴给我即可。');
  }

  function describeElement(element) {
    if (!(element instanceof Element)) {
      return null;
    }

    return {
      path: getElementPath(element),
      tag: element.tagName.toLowerCase(),
      id: element.id || '',
      className: normalizeText(String(element.className || '')).slice(0, 220),
      title: element.getAttribute('title') || '',
      ariaLabel: element.getAttribute('aria-label') || '',
      href: element instanceof HTMLAnchorElement ? sanitizeUrl(element.href) : '',
      text: normalizeText(element.textContent || '').slice(0, 220),
      signal: getElementSignal(element).slice(0, 260),
      rect: getElementRect(element),
      ancestors: getAncestorChain(element),
    };
  }

  function getElementRect(element) {
    const rect = element.getBoundingClientRect();
    return {
      x: Math.round(rect.x),
      y: Math.round(rect.y),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    };
  }

  function getAncestorChain(element) {
    const chain = [];
    let current = element.parentElement;
    for (let depth = 0; depth < 6 && current; depth += 1) {
      chain.push({
        tag: current.tagName.toLowerCase(),
        id: current.id || '',
        className: normalizeText(String(current.className || '')).slice(0, 180),
        text: normalizeText(current.textContent || '').slice(0, 160),
        rect: getElementRect(current),
      });
      current = current.parentElement;
    }
    return chain;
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

  function getShortcut() {
    return normalizeShortcutInput(getValue('shortcut', DEFAULT_SHORTCUT));
  }

  function getPreferredLanguage() {
    return String(getValue('language', DEFAULT_LANGUAGE) || DEFAULT_LANGUAGE).trim();
  }

  function getCopyFormat() {
    return String(getValue('format', DEFAULT_FORMAT) || DEFAULT_FORMAT).trim().toLowerCase();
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
    if (!['Control', 'Alt', 'Shift', 'Meta'].includes(key)) {
      parts.push(key);
    }
    return parts.join('+');
  }

  function normalizeShortcutInput(input) {
    const raw = String(input || '').trim();
    if (!raw) {
      return '';
    }

    const parts = raw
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
