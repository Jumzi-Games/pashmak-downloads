import test from 'node:test';
import assert from 'node:assert/strict';
import { fromRelease, resolveRelease, validManifest } from '../release.js';

const root = 'https://github.com/Jumzi-Games/pashmak-downloads/releases/download/';
function manifest(version = 'v9.0.0', channel = 'stable') {
  const assets = {};
  for (const [platform, name] of Object.entries({
    android: 'pashmak-android.apk',
    windows: 'pashmak-windows-x86_64.zip',
    linux: 'pashmak-linux-x86_64.zip',
  })) {
    assets[platform] = { name, url: root + version + '/' + name, size: 12, sha256: 'a'.repeat(64),
      architectures: [platform === 'android' ? 'arm64-v8a' : 'x86_64'] };
  }
  return { schema: 1, version, channel, published_at: '2025-01-02T03:04:05Z', notes: 'یادداشت نسخه', assets };
}
function published(data) {
  const assets = Object.values(data.assets).map(file => ({ ...file, state: 'uploaded',
    browser_download_url: file.url, digest: 'sha256:' + file.sha256 }));
  for (const name of ['SHA256SUMS', 'manifest.json']) assets.push({ name, state: 'uploaded', size: 24,
    browser_download_url: root + data.version + '/' + name });
  return { draft: false, prerelease: data.channel === 'preview', published_at: data.published_at, tag_name: data.version,
    body: '<!-- pashmak-manifest\n' + JSON.stringify(data) + '\n-->', assets };
}
function mock(snapshot, latestStatus, latest, byTag) {
  return async (url, options) => {
    assert.equal(options.credentials, 'omit');
    const [status, value] = url === './release.json' ? [200, snapshot] :
      url.endsWith('/latest') ? [latestStatus, latest] : [200, byTag];
    if (!status) throw new Error('offline');
    return { status, ok: status === 200, json: async () => value };
  };
}

test('complete live release wins over an older snapshot, with tag-pinned URLs', async () => {
  const old = manifest(), latest = manifest('v9.1.0');
  assert.deepEqual(await resolveRelease(mock(old, 200, published(latest))), { manifest: latest, cached: false });
});
for (const status of [0, 403, 429, 503]) {
  test('last verified snapshot on network status ' + status, async () => {
    const data = manifest();
    assert.deepEqual(await resolveRelease(mock(data, status)), { manifest: data, cached: true });
    assert.equal((await resolveRelease(mock(null, status))).manifest, null);
  });
}
test('retracted or incomplete current tag cannot reuse cached files', async () => {
  const data = manifest(), bad = published(data);
  bad.assets.pop();
  assert.equal((await resolveRelease(mock(data, 404))).manifest, null);
  assert.equal((await resolveRelease(mock(data, 200, bad))).manifest, null);
});
test('incomplete new tag preserves complete previous snapshot', async () => {
  const old = manifest(), bad = published(manifest('v9.1.0'));
  bad.assets.shift();
  assert.deepEqual(await resolveRelease(mock(old, 200, bad)), { manifest: old, cached: true });
});
test('malformed manifest, wrong channel, duplicate or changed files are refused', () => {
  const data = manifest();
  for (const change of [r => r.draft = true, r => r.prerelease = true, r => r.tag_name = 'v8.9.9',
    r => r.assets.push(r.assets[0]), r => r.assets[0].digest = 'bad', r => r.assets[0].size++,
    r => r.assets[0].browser_download_url += '?token=sample', r => r.body = '<span>HTML</span>']) {
    const release = published(data);
    change(release);
    assert.equal(fromRelease(release, 'stable'), null);
  }
  for (const change of [m => m.version = '../file', m => m.assets.linux.url += '/wrong',
    m => delete m.assets.windows, m => m.published_at = 'yesterday', m => m.assets.android.size = 0,
    m => m.assets.linux.architectures = ['arm64-v8a']]) {
    const sample = manifest();
    change(sample);
    assert.equal(validManifest(sample), false);
  }
});
test('only explicitly selected preview is advertised', async () => {
  const stable = manifest(), selected = manifest('v9.1.0-rc.1', 'preview');
  assert.deepEqual(await resolveRelease(mock(selected, 200, published(stable), published(selected))),
    { manifest: selected, cached: false });
  assert.equal((await resolveRelease(mock(null, 200, published(selected)))).manifest, null);
});
