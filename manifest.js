import fs from 'node:fs';
const packageJson = JSON.parse(fs.readFileSync('./package.json', 'utf8'));
const huangdouDomains = JSON.parse(fs.readFileSync('./src/pages/content/injected/sites/huangdou/domains.json', 'utf8'));
const huangguoDomains = JSON.parse(fs.readFileSync('./src/pages/content/injected/sites/huangguo/domains.json', 'utf8'));
const hgdjDomains = JSON.parse(fs.readFileSync('./src/pages/content/injected/sites/hgdj/domains.json', 'utf8'));

/**
 * Apex plus subdomains. `https://*.example.com/*` does not match `https://example.com/*`.
 * @param {string[]} domains
 */
function registrableHostMatches(domains) {
  return domains.flatMap(domain => [`https://${domain}/*`, `https://*.${domain}/*`]);
}

/**
 * After changing, please reload the extension at `chrome://extensions`
 * @type {chrome.runtime.ManifestV3}
 */
const manifest = {
  manifest_version: 3,
  default_locale: 'en',
  /**
   * if you want to support multiple languages, you can use the following reference
   * https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Internationalization
   */
  name: '__MSG_extensionName__',
  version: packageJson.version,
  description: '__MSG_extensionDescription__',
  permissions: ['storage', 'downloads', 'offscreen', 'declarativeNetRequest', 'activeTab', 'tabs'],
  host_permissions: ['<all_urls>'],
  // side_panel: {
  //   default_path: 'src/pages/sidepanel/index.html',
  // },
  // options_page: 'src/pages/options/index.html',
  background: {
    service_worker: 'src/pages/background/index.js',
    type: 'module',
  },
  action: {
    default_popup: 'src/pages/popup/index.html',
    default_icon: 'icon-34.png',
  },
  // chrome_url_overrides: {
  //   newtab: 'src/pages/newtab/index.html',
  // },
  icons: {
    128: 'icon-128.png',
  },
  content_scripts: [
    {
      run_at: 'document_start',
      matches: ['http://*/*', 'https://*/*'],
      js: ['src/pages/contentInjected/index.js'],
    },
    {
      // Flow=3 segments. The CDN rejects a websocket opened by the extension origin.
      matches: ['https://av01.media/*', 'https://*.av01.media/*'],
      js: ['src/pages/av01Wss/index.js'],
      run_at: 'document_start',
      world: 'MAIN',
    },
    {
      // Player-frame fetch. Extension service-worker fetches are rejected by helvid.
      matches: ['https://upload18.to/*', 'https://*.upload18.to/*', 'https://helvid.com/*', 'https://*.helvid.com/*'],
      js: ['src/pages/u18Fetch/index.js'],
      run_at: 'document_start',
      all_frames: true,
      world: 'MAIN',
    },
    {
      run_at: 'document_start',
      matches: [
        'https://*.redtube.com/*',
        ...huangdouDomains.map(domain => `https://*.${domain}/*`),
        ...registrableHostMatches(huangguoDomains),
        ...registrableHostMatches(hgdjDomains),
      ],
      js: ['src/pages/injectedMain/index.js'],
      world: 'MAIN',
    },
  ],
  // devtools_page: 'src/pages/devtools/index.html',
  web_accessible_resources: [
    {
      resources: ['assets/js/*.js', 'assets/css/*.css', 'js/*.js', 'icon-128.png', 'icon-34.png'],
      matches: ['*://*/*'],
    },
  ],
};

export default manifest;
