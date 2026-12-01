const repository = 'Jumzi-Games/pashmak-downloads';
const releases = 'https://github.com/' + repository + '/releases/download/';
const api = 'https://api.github.com/repos/' + repository + '/releases/';
const filenames = {
  android: 'pashmak-android.apk',
  windows: 'pashmak-windows-x86_64.zip',
  linux: 'pashmak-linux-x86_64.zip',
};
const versionPattern = /^v[0-9]+(?:\.[0-9]+){2}(?:[-+][A-Za-z0-9.-]+)*$/;
const digestPattern = /^[a-f0-9]{64}$/;
const timePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
const downloadBase = version => releases + encodeURIComponent(version) + '/';

export function validManifest(data) {
  if (!data || data.schema !== 1 || typeof data.version !== 'string' ||
      !versionPattern.test(data.version) || !['stable', 'preview'].includes(data.channel) ||
      !timePattern.test(data.published_at) || !Number.isFinite(Date.parse(data.published_at)) ||
      typeof data.notes !== 'string' || !data.notes.trim() || data.notes.length > 4000 ||
      !data.assets || Object.keys(data.assets).length !== 3) return false;

  return Object.entries(filenames).every(([platform, name]) => {
    const file = data.assets[platform];
    const supported = platform === 'android' ? ['arm64-v8a', 'armeabi-v7a', 'x86_64', 'x86'] : ['x86_64'];
    return file && file.name === name && file.url === downloadBase(data.version) + name &&
      Number.isSafeInteger(file.size) && file.size > 0 && digestPattern.test(file.sha256) &&
      Array.isArray(file.architectures) && file.architectures.length > 0 &&
      new Set(file.architectures).size === file.architectures.length &&
      file.architectures.every(arch => supported.includes(arch));
  });
}

export function fromRelease(release, channel, tag) {
  if (!release || release.draft !== false || release.prerelease !== (channel === 'preview') ||
      !release.published_at || !Array.isArray(release.assets) || typeof release.body !== 'string') return null;
  const marker = /<!-- pashmak-manifest\r?\n([\s\S]+?)\r?\n-->\s*$/.exec(release.body);
  if (!marker) return null;
  let data;
  try { data = JSON.parse(marker[1]); } catch { return null; }
  if (!validManifest(data) || data.version !== release.tag_name || data.channel !== channel ||
      (tag && data.version !== tag)) return null;

  const files = new Map(release.assets.map(file => [file.name, file]));
  function uploaded(name) {
    const file = files.get(name);
    return file && file.state === 'uploaded' && Number.isSafeInteger(file.size) && file.size > 0 &&
      file.browser_download_url === downloadBase(data.version) + name;
  }
  if (files.size !== release.assets.length || !['manifest.json', 'SHA256SUMS'].every(uploaded)) return null;
  for (const asset of Object.values(data.assets)) {
    const file = files.get(asset.name);
    if (!uploaded(asset.name) || file.size !== asset.size || file.digest !== 'sha256:' + asset.sha256) return null;
  }
  return data;
}

async function fetchJSON(url, request) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5500);
  try {
    const response = await request(url, { signal: controller.signal, credentials: 'omit', cache: 'no-cache' });
    return { status: response.status, data: response.ok ? await response.json() : null };
  } catch {
    return { status: 0, data: null };
  } finally { clearTimeout(timeout); }
}

export async function resolveRelease(request = fetch) {
  const [snapshot, latest] = await Promise.all([
    fetchJSON('./release.json', request), fetchJSON(api + 'latest', request),
  ]);
  const saved = validManifest(snapshot.data) ? snapshot.data : null;
  const preview = saved?.channel === 'preview';
  const remote = preview ? await fetchJSON(api + 'tags/' + encodeURIComponent(saved.version), request) : latest;
  const live = fromRelease(remote.data, preview ? 'preview' : 'stable', preview ? saved.version : null);
  if (live) return { manifest: live, cached: false };
  if (!saved) return { manifest: null };

  // A positive retraction or an incomplete release invalidates the snapshot for that tag.
  if (remote.status === 404 || remote.status === 410 ||
      (remote.data && (preview || remote.data.tag_name === saved.version))) return { manifest: null };
  return { manifest: saved, cached: true };
}

function put(selector, value, root = document) {
  for (const element of root.querySelectorAll(selector)) element.textContent = value;
}

function platformOf(ua) {
  if (/android/i.test(ua)) return 'android';
  if (/windows/i.test(ua)) return 'windows';
  if (/linux/i.test(ua) && !/cros/i.test(ua)) return 'linux';
  return '';
}

function render({ manifest, cached }) {
  const platform = platformOf(navigator.userAgent);
  for (const card of document.querySelectorAll('[data-platform]')) {
    if (card.dataset.platform === platform) card.querySelector('[data-recommended]').hidden = false;
  }
  if (!manifest) {
    put('[data-version]', 'در انتظار انتشار');
    put('[data-channel]', 'در انتظار انتشار');
    put('[data-release-status]', 'در حال حاضر نسخهٔ تأییدشده‌ای برای دانلود در دسترس نیست.');
    put('[data-release-notes]', 'اطلاعات و فایل‌های هر سه سیستم‌عامل پس از تأیید نسخه در اینجا قرار می‌گیرند.');
    put('[data-release-date]', '—');
    return;
  }
  put('[data-version]', manifest.version);
  put('[data-channel]', manifest.channel === 'preview' ? 'پیش‌نمایش' : 'کانال پایدار');
  put('[data-release-date]', new Intl.DateTimeFormat('fa-IR', { dateStyle: 'long', timeZone: 'Asia/Tehran' }).format(new Date(manifest.published_at)));
  put('[data-release-notes]', manifest.notes);
  put('[data-release-status]', cached ? 'اطلاعات ذخیره‌شدهٔ آخرین بررسی موفق نمایش داده می‌شود. ممکن است نسخهٔ تازه‌تری منتشر شده باشد.' : 'فایل‌ها و مشخصات این نسخه آمادهٔ دانلود هستند.');
  for (const card of document.querySelectorAll('[data-platform]')) {
    const asset = manifest.assets[card.dataset.platform];
    const exact = asset.size.toLocaleString('fa-IR') + ' بایت';
    const size = card.querySelector('[data-size]');
    size.textContent = (asset.size / 1000000).toLocaleString('fa-IR', { maximumFractionDigits: 1 }) + ' مگابایت';
    size.title = exact;
    put('[data-bytes]', 'اندازهٔ دقیق فایل ' + exact, card);
    put('[data-architecture]', asset.architectures.join(' / '), card);
    put('[data-format]', asset.name.split('.').pop().toUpperCase(), card);
    put('[data-sha256]', asset.sha256, card);
    const link = card.querySelector('[data-download]');
    link.href = asset.url;
    link.removeAttribute('aria-disabled');
    link.removeAttribute('tabindex');
    if (card.dataset.platform !== 'android') {
      const windows = card.dataset.platform === 'windows';
      const binary = 'pashmak-' + manifest.version + (windows ? '.exe' : '.x86_64');
      const install = card.querySelector('[data-install]');
      const code = document.createElement('bdi');
      code.dir = 'ltr';
      code.textContent = binary;
      install.replaceChildren('فایل ZIP را از حالت فشرده خارج کنید. ', code, windows
        ? ' را اجرا کنید.' : ' را از ویژگی‌های فایل قابل اجرا کنید و آن را باز کنید.');
      if (!windows) {
        const command = document.createElement('code');
        command.dir = 'ltr';
        command.className = 'launch-command';
        command.textContent = 'chmod +x ./' + binary + '\n./' + binary;
        install.append(' در ترمینالِ همان پوشه نیز می‌توانید این دو خط را اجرا کنید.', command);
      }
    }
  }
  const link = document.querySelector('[data-manifest]');
  link.href = downloadBase(manifest.version) + 'manifest.json';
  link.hidden = false;
}

if (typeof document !== 'undefined') resolveRelease().then(render);
