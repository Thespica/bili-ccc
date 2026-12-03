const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const vm = require('node:vm');
const { randomUUID } = require('node:crypto');

const source = readFileSync(require('node:path').join(__dirname, '..', 'bili-ccc.user.js'), 'utf8');
// Run the real copy pipeline without mounting page buttons or toast DOM.
const testSource = source.replace('  init();\n})();', `
  showToast = (message, duration) => testToasts.push({ message, duration });
  setButtonState = (_button, state) => testStates.push(state);
  globalThis.api = {
    createCopyContext, getCopyContentOptions, runCopy, readBilibiliSubtitles,
    getCurrentVideoIdentity, readYouTubeSubtitles, NoSubtitlesError,
  };
})();`);

function setup(options = {}) {
  const storage = new Map(options.content ? [['copyContentOptions', options.content]] : []);
  const writes = [];
  const requests = [];
  const sandbox = {
    URL, URLSearchParams, AbortSignal, crypto: { randomUUID }, navigator: { platform: 'MacIntel' },
    location: { href: options.href || 'https://www.bilibili.com/video/BV17x411w7KC/' },
    document: { title: 'Video - YouTube', getElementById: () => null, querySelector: () => null },
    unsafeWindow: options.pageWindow || {},
    window: {},
    GM_getValue: (key, fallback) => storage.has(key) ? storage.get(key) : fallback,
    GM_setValue: (key, value) => storage.set(key, value),
    GM_setClipboard: text => writes.push(text),
    fetch: async url => {
      requests.push(url);
      const payload = await options.respond?.(new URL(url));
      if (payload === undefined) throw new Error(`Unexpected request: ${url}`);
      return { status: 200, text: async () => JSON.stringify(payload) };
    },
    testToasts: [], testStates: [],
  };
  vm.runInNewContext(testSource, sandbox, { filename: 'bili-ccc.user.js' });
  return { ...sandbox.api, sandbox, storage, writes, requests,
    toasts: sandbox.testToasts, states: sandbox.testStates };
}

const both = { includeTitle: true, includeDescription: true };
const publishedAt = '2024-01-01 08:00:00（北京时间）';
const video = {
  bvid: 'BV17x411w7KC', aid: 170001, cid: 101, title: '总标题', pubdate: 1704067200,
  desc: '第一行\n\n链接：https://example.com/?a=1&b=2',
  pages: [{ cid: 101, part: '第一讲' }, { cid: 202, part: '第二讲' }],
};

test('publish time is enabled by default and a copy keeps its settings snapshot', () => {
  const app = setup();
  const context = app.createCopyContext('bilibili');
  assert.equal(context.contentOptions.includeTitle, false);
  assert.equal(context.contentOptions.includeDescription, false);
  assert.equal(context.contentOptions.includePublishedAt, true);
  app.storage.set('copyContentOptions', { ...both, includePublishedAt: false });
  assert.equal(context.contentOptions.includePublishedAt, true);
  assert.equal(app.createCopyContext('favorite').contentOptions.includePublishedAt, false);
  assert.equal(context.contentOptions.includeTitle, false);
  assert.equal(app.createCopyContext('favorite').contentOptions.includeTitle, true);
});

for (const [name, content, expected] of [
  ['default', undefined, `发布时间：${publishedAt}\n\n字幕：\n第一句，第二句`],
  ['all off', { includePublishedAt: false }, '第一句，第二句'],
  ['title only', { includeTitle: true, includePublishedAt: false }, '标题：标题\n\n字幕：\n第一句，第二句'],
  ['description only', { includeDescription: true, includePublishedAt: false }, '简介：\n第一行\n\nhttps://example.com\n\n字幕：\n第一句，第二句'],
  ['all fields', both, `标题：标题\n\n发布时间：${publishedAt}\n\n简介：\n第一行\n\nhttps://example.com\n\n字幕：\n第一句，第二句`],
]) {
  test(`copy content: ${name}`, async () => {
    const app = setup({ content });
    let metadataReads = 0;
    await app.runCopy(async () => ({
      body: ['第一句', '第二句'], title: '标题',
      readMetadata: async () => {
        metadataReads += 1;
        return { title: '标题', publishedAt, description: '第一行\n\nhttps://example.com' };
      },
    }), null, app.createCopyContext('bilibili'));
    assert.deepEqual(app.writes, [expected]);
    assert.equal(app.states.at(-1), 'success');
    assert.equal(metadataReads, name === 'all off' ? 0 : 1);
    assert.doesNotMatch(app.toasts.at(-1).message, /未能/);
  });
}

test('empty subtitles leave the clipboard untouched and skip metadata requests', async () => {
  const app = setup({ content: both });
  let metadataReads = 0;
  await app.runCopy(async () => ({
    body: ['  ', '\n'], title: '标题', description: '简介',
    readMetadata: () => { metadataReads += 1; },
  }), null, app.createCopyContext('bilibili'));
  assert.deepEqual(app.writes, []);
  assert.equal(metadataReads, 0);
  assert.equal(app.states.at(-1), 'empty');
  assert.equal(app.toasts.at(-1).message, '此视频暂无可复制的字幕');
});

test('an absent subtitle track leaves the clipboard untouched', async () => {
  const app = setup({ content: both });
  await app.runCopy(async () => { throw new app.NoSubtitlesError(); }, null, app.createCopyContext('youtube'));
  assert.deepEqual(app.writes, []);
  assert.equal(app.states.at(-1), 'empty');
});

test('an empty description is omitted without a failure warning', async () => {
  const app = setup({ content: { includeDescription: true, includePublishedAt: false } });
  await app.runCopy(async () => ({ body: ['正文'], title: '标题', description: '' }), null,
    app.createCopyContext('bilibili'));
  assert.deepEqual(app.writes, ['正文']);
  assert.doesNotMatch(app.toasts.at(-1).message, /未能/);
});

test('a long description keeps every line and URL', async () => {
  const app = setup({ content: { includeDescription: true, includePublishedAt: false } });
  const description = '完整简介 https://example.com/?x=1&y=2\n'.repeat(500).trim();
  await app.runCopy(async () => ({ body: ['正文'], title: '标题', description }), null,
    app.createCopyContext('youtube'));
  assert.deepEqual(app.writes, [`简介：\n${description}\n\n字幕：\n正文`]);
});

test('a part title identical to the video title is omitted', async () => {
  const app = setup({ content: { includeTitle: true } });
  await app.runCopy(async () => ({ body: ['正文'], title: '标题', partTitle: '标题' }), null,
    app.createCopyContext('bilibili'));
  assert.deepEqual(app.writes, ['标题：标题\n\n字幕：\n正文']);
});

test('missing metadata still copies subtitles and identifies what is missing', async () => {
  const app = setup({ content: both });
  await app.runCopy(async () => ({ body: ['正文'], title: '' }), null, app.createCopyContext('youtube'));
  assert.deepEqual(app.writes, ['正文']);
  assert.match(app.toasts.at(-1).message, /标题、简介、发布时间未能读取/);
  assert.equal(app.toasts.at(-1).duration, 5000);
});

test('navigation during metadata loading prevents copying the previous video', async () => {
  const app = setup({ content: both });
  const context = app.createCopyContext('bilibili');
  await app.runCopy(async () => ({
    body: ['正文'], title: '旧标题',
    readMetadata: async () => {
      app.sandbox.location.href = 'https://www.bilibili.com/video/BV1xx411c7mD/';
      return { description: '旧简介' };
    },
  }), null, context);
  assert.deepEqual(app.writes, []);
  assert.match(app.toasts.at(-1).message, /页面已切换/);
});

function biliResponse(url) {
  if (url.pathname === '/x/web-interface/view') return { code: 0, data: video };
  if (url.pathname === '/x/player/wbi/v2') {
    return { code: 0, data: { subtitle: { subtitles: [{ lan: 'zh', subtitle_url: 'https://example.com/subtitle' }] } } };
  }
  if (url.pathname === '/subtitle') return { body: [{ from: 300, content: '字幕正文' }] };
}

test('Bilibili current part uses the matching cid and reuses page metadata', async () => {
  const app = setup({ content: both, href: 'https://www.bilibili.com/video/BV17x411w7KC/?p=2',
    pageWindow: { __INITIAL_STATE__: { videoData: video } }, respond: biliResponse });
  const context = app.createCopyContext('bilibili');
  await app.runCopy(async () => app.readBilibiliSubtitles(await app.getCurrentVideoIdentity(context), context), null, context);
  assert.deepEqual(app.writes, [`标题：总标题\n分 P：第二讲\n\n发布时间：${publishedAt}\n\n简介：\n${video.desc}\n\n字幕：\n字幕正文`]);
  assert.equal(app.requests.filter(url => url.includes('/x/web-interface/view')).length, 0);
  assert.match(app.requests[0], /cid=202/);
});

for (const content of [undefined, both]) {
  test(`Bilibili missing title does not block subtitles (${content ? 'with title and description' : 'default'})`, async () => {
    const app = setup({ content,
      pageWindow: { __INITIAL_STATE__: { videoData: { ...video, title: '' } } },
      respond: url => url.pathname === '/x/web-interface/view'
        ? { code: -403, message: 'metadata denied' } : biliResponse(url) });
    const context = app.createCopyContext('bilibili');
    await app.runCopy(async () => app.readBilibiliSubtitles(await app.getCurrentVideoIdentity(context), context), null, context);
    assert.deepEqual(app.writes, [`发布时间：${publishedAt}\n\n${content ? `简介：\n${video.desc}\n\n` : ''}字幕：\n字幕正文`]);
    assert.equal(app.states.at(-1), 'success');
    if (content) assert.match(app.toasts.at(-1).message, /未能完整读取/);
    else assert.equal(app.requests.filter(url => url.includes('/x/web-interface/view')).length, 0);
  });
}

test('Bilibili bvid and cid are sufficient when aid is unavailable', async () => {
  const app = setup({
    pageWindow: { __INITIAL_STATE__: { videoData: { ...video, aid: 0 } } },
    respond: url => url.pathname === '/x/web-interface/view'
      ? { code: -403, message: 'metadata denied' } : biliResponse(url),
  });
  const context = app.createCopyContext('bilibili');
  await app.runCopy(async () => app.readBilibiliSubtitles(await app.getCurrentVideoIdentity(context), context), null, context);
  assert.deepEqual(app.writes, [`发布时间：${publishedAt}\n\n字幕：\n字幕正文`]);
  assert.equal(app.requests.filter(url => url.includes('/x/web-interface/view')).length, 0);
});

for (const source of ['watchlater', 'favorite']) {
  test(`Bilibili ${source} copies first part and reuses the video-info response`, async () => {
    const app = setup({ content: both, respond: biliResponse });
    const context = app.createCopyContext(source);
    await app.runCopy(() => app.readBilibiliSubtitles({ bvid: video.bvid, title: '卡片标题' }, context), null, context);
    assert.deepEqual(app.writes, [`标题：总标题\n分 P：第一讲\n\n发布时间：${publishedAt}\n\n简介：\n${video.desc}\n\n字幕：\n字幕正文`]);
    assert.equal(app.requests.filter(url => url.includes('/x/web-interface/view')).length, 1);
  });
}

test('Bilibili optional metadata request failure still copies the known title and subtitles', async () => {
  const app = setup({ content: both, respond: url => url.pathname === '/x/web-interface/view'
    ? { code: -403, message: 'metadata denied' } : biliResponse(url) });
  const context = app.createCopyContext('bilibili');
  await app.runCopy(() => app.readBilibiliSubtitles({ bvid: video.bvid, cid: 202, title: '已知标题' }, context), null, context);
  assert.deepEqual(app.writes, ['标题：已知标题\n\n字幕：\n字幕正文']);
  assert.match(app.toasts.at(-1).message, /附加信息未能完整读取/);
  assert.equal(app.states.at(-1), 'success');
});

test('Bilibili no tracks does not fetch optional metadata', async () => {
  const app = setup({ content: both, respond: () => ({ code: 0, data: { subtitle: { subtitles: [] } } }) });
  const context = app.createCopyContext('bilibili');
  await app.runCopy(() => app.readBilibiliSubtitles({ bvid: video.bvid, cid: 101, title: video.title }, context), null, context);
  assert.deepEqual(app.writes, []);
  assert.equal(app.requests.length, 1);
});

for (const [publishDate, expected] of [
  ['2024-03-12', '2024-03-12'],
  ['2023-12-31T16:00:00-08:00', publishedAt],
]) {
  test(`YouTube copies the exact publication precision supplied by the current video (${publishDate})`, async () => {
    const playerResponse = {
      videoDetails: { videoId: 'abcdefghijk', title: 'YouTube 标题', shortDescription: video.desc },
      captions: { playerCaptionsTracklistRenderer: { captionTracks: [{ languageCode: 'zh', baseUrl: 'https://www.youtube.com/api/timedtext' }] } },
    };
    const app = setup({ content: both, href: 'https://www.youtube.com/watch?v=abcdefghijk',
      pageWindow: {
        document: { getElementById: () => ({ getPlayerResponse: () => playerResponse }) },
        ytInitialPlayerResponse: { ...playerResponse,
          microformat: { playerMicroformatRenderer: { publishDate, uploadDate: '2023-01-06' } } },
      },
      respond: () => ({ events: [{ tStartMs: 300000, segs: [{ utf8: '字幕正文' }] }] }) });
    const context = app.createCopyContext('youtube');
    await app.runCopy(() => app.readYouTubeSubtitles(context), null, context);
    assert.deepEqual(app.writes, [`标题：YouTube 标题\n\n发布时间：${expected}\n\n简介：\n${video.desc}\n\n字幕：\n字幕正文`]);
  });
}

test('missing page publication time is filled by the Bilibili video-info response', async () => {
  const app = setup({ pageWindow: { __INITIAL_STATE__: { videoData: { ...video, pubdate: 0 } } },
    respond: biliResponse });
  const context = app.createCopyContext('bilibili');
  await app.runCopy(async () => app.readBilibiliSubtitles(await app.getCurrentVideoIdentity(context), context), null, context);
  assert.deepEqual(app.writes, [`发布时间：${publishedAt}\n\n字幕：\n字幕正文`]);
  assert.equal(app.requests.filter(url => url.includes('/x/web-interface/view')).length, 1);
});

test('a missing publication time preserves the subtitle text and skips duplicate API requests', async () => {
  const app = setup({ respond: url => url.pathname === '/x/web-interface/view'
    ? { code: 0, data: { ...video, pubdate: null } } : biliResponse(url) });
  const context = app.createCopyContext('favorite');
  await app.runCopy(() => app.readBilibiliSubtitles({ bvid: video.bvid }, context), null, context);
  assert.deepEqual(app.writes, ['字幕正文']);
  assert.equal(app.requests.filter(url => url.includes('/x/web-interface/view')).length, 1);
  assert.match(app.toasts.at(-1).message, /发布时间未能读取/);
});
