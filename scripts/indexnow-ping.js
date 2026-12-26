#!/usr/bin/env node
/**
 * Notify Bing / Copilot / Yandex via IndexNow of updated URLs.
 * Usage:
 *   node scripts/indexnow-ping.js
 *   node scripts/indexnow-ping.js https://fusionmushroombarss.com/blog/my-new-post
 */

const HOST = 'fusionmushroombarss.com';
const KEY = 'fusionmushroombarss-indexnow-2026';
const KEY_LOCATION = `https://${HOST}/${KEY}.txt`;

const DEFAULT_URLS = [
  `https://${HOST}/`,
  `https://${HOST}/shop`,
  `https://${HOST}/wholesale`,
  `https://${HOST}/deals`,
  `https://${HOST}/blog`,
  `https://${HOST}/faq`,
  `https://${HOST}/about`,
  `https://${HOST}/contact`,
  `https://${HOST}/mushroom-chocolate-bars`,
  `https://${HOST}/buy-shroom-bars`,
  `https://${HOST}/microdosing-chocolate`,
  `https://${HOST}/neau-tropics`,
];

async function main() {
  const cliUrls = process.argv.slice(2).filter((u) => u.startsWith('https://'));
  const urlList = cliUrls.length > 0 ? cliUrls : DEFAULT_URLS;

  const payload = {
    host: HOST,
    key: KEY,
    keyLocation: KEY_LOCATION,
    urlList,
  };

  const res = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(payload),
  });

  console.log(`IndexNow response: HTTP ${res.status} (${urlList.length} URLs submitted)`);
  if (!res.ok) {
    console.error(await res.text());
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('IndexNow ping failed:', err);
  process.exit(1);
});
