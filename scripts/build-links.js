#!/usr/bin/env node
/**
 * Internal Linking + Anchor Engine — Build & Validate
 * Usage:
 *   node scripts/build-links.js build
 *   node scripts/build-links.js check
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = process.cwd();
const SEO_DIR = path.join(ROOT, 'seo');
const KEYWORDS_PATH = path.join(SEO_DIR, 'keywords.json');
const OUTBOUND_PATH = path.join(SEO_DIR, 'outbound-sources.json');
const PLAN_PATH = path.join(SEO_DIR, 'link-plan.json');

const PAGES = [
  { path: '/', type: 'home', topics: ['chocolate_craft', 'lab_testing', 'clinical_science'] },
  { path: '/shop', type: 'category', topics: ['chocolate_craft', 'lab_testing'] },
  { path: '/wholesale', type: 'wholesale', topics: ['lab_testing', 'safety_compliance'] },
  { path: '/deals', type: 'promo', topics: ['chocolate_craft', 'nutrition_cacao'] },
  { path: '/faq', type: 'faq', topics: ['safety_compliance', 'clinical_science', 'lab_testing'] },
  { path: '/about', type: 'about', topics: ['lab_testing', 'chocolate_craft', 'nutrition_cacao'] },
  { path: '/contact', type: 'contact', topics: ['safety_compliance', 'lab_testing'] },
  { path: '/blog', type: 'blog', topics: ['psilocybin_research', 'clinical_science', 'nutrition_cacao'] },
  { path: '/mushroom-chocolate-bars', type: 'guide', topics: ['chocolate_craft', 'psilocybin_research', 'nutrition_cacao'] },
  { path: '/buy-shroom-bars', type: 'guide', topics: ['safety_compliance', 'lab_testing'] },
  { path: '/microdosing-chocolate', type: 'guide', topics: ['psilocybin_research', 'clinical_science'] },
  { path: '/neau-tropics', type: 'guide', topics: ['chocolate_craft', 'nutrition_cacao'] },
  { path: '/shop/[product]', type: 'product', topics: ['lab_testing', 'chocolate_craft'] },
  { path: '/blog/[slug]', type: 'article', topics: ['psilocybin_research', 'clinical_science'] },
];

function hashFile(p) {
  return crypto.createHash('sha256').update(fs.readFileSync(p, 'utf8')).digest('hex').slice(0, 16);
}

// Deterministic anchor rotation: ~45% primary keyword, ~55% variants so no exact phrase dominates
function pickAnchor(entry, sourceIdx) {
  const pool = [entry.keyword, ...(entry.variants || [])];
  if (pool.length === 1) return entry.keyword;
  if (sourceIdx % 2 === 0) return entry.keyword;
  const variantIdx = Math.floor(sourceIdx / 2) % (pool.length - 1);
  return pool[variantIdx + 1];
}

function buildPlan() {
  const kwData = JSON.parse(fs.readFileSync(KEYWORDS_PATH, 'utf8'));
  const obData = JSON.parse(fs.readFileSync(OUTBOUND_PATH, 'utf8'));
  const keywordsHash = hashFile(KEYWORDS_PATH);

  // Check for cannibalization (same exact keyword mapped to >1 target)
  const seenKw = new Map();
  for (const k of kwData.keywords) {
    const key = k.keyword.toLowerCase().trim();
    if (seenKw.has(key) && seenKw.get(key) !== k.target) {
      throw new Error(`Keyword cannibalization detected for "${key}": ${seenKw.get(key)} vs ${k.target}`);
    }
    seenKw.set(key, k.target);
  }

  const sortedKeywords = [...kwData.keywords].sort(
    (a, b) => a.priority - b.priority || (b.volume || 0) - (a.volume || 0)
  );

  const pagesPlan = {};

  PAGES.forEach((page, pageIdx) => {
    const internalLinks = [];
    const usedTargets = new Set([page.path]);

    // Always include homepage backlink on deep pages using brand head keyword
    if (page.path !== '/') {
      const homeKw = sortedKeywords.find((k) => k.target === '/');
      if (homeKw) {
        internalLinks.push({
          target: '/',
          anchor: pickAnchor(homeKw, pageIdx),
          keywordPrimary: homeKw.keyword,
          type: 'related',
        });
        usedTargets.add('/');
      }
    }

    // Add up to 6 total contextual/related links (respecting 3-6 cap, no self-links, no duplicate targets)
    for (const kw of sortedKeywords) {
      if (internalLinks.length >= 6) break;
      if (!kw.target || usedTargets.has(kw.target)) continue;
      // Rotate selection slightly per page so link equity distributes across all targets
      if ((pageIdx + sortedKeywords.indexOf(kw)) % 2 === 0 || kw.priority === 1) {
        internalLinks.push({
          target: kw.target,
          anchor: pickAnchor(kw, pageIdx + internalLinks.length),
          keywordPrimary: kw.keyword,
          type: 'related',
        });
        usedTargets.add(kw.target);
      }
    }

    // Fill to at least 4 internal links if needed
    for (const kw of sortedKeywords) {
      if (internalLinks.length >= 4) break;
      if (!kw.target || usedTargets.has(kw.target)) continue;
      internalLinks.push({
        target: kw.target,
        anchor: pickAnchor(kw, pageIdx + internalLinks.length),
        keywordPrimary: kw.keyword,
        type: 'related',
      });
      usedTargets.add(kw.target);
    }

    // Pick strictly 2 to 3 vetted outbound links matched by topic
    const matchedOutbound = obData.sources.filter((s) => page.topics.includes(s.topic));
    const fallbackOutbound = obData.sources.filter((s) => !page.topics.includes(s.topic));
    const outboundLinks = [...matchedOutbound, ...fallbackOutbound]
      .slice(0, Math.min(3, Math.max(2, matchedOutbound.length)))
      .map((s) => ({
        url: s.url,
        anchor: s.anchor,
        domain: s.domain,
        rel: 'noopener noreferrer',
      }));

    pagesPlan[page.path] = {
      type: page.type,
      internalLinks,
      outboundLinks,
    };
  });

  const plan = {
    generatedAt: new Date().toISOString(),
    mode: kwData.mode,
    keywordsHash,
    totalKeywords: kwData.keywords.length,
    pages: pagesPlan,
  };

  fs.writeFileSync(PLAN_PATH, JSON.stringify(plan, null, 2), 'utf8');
  console.log(`Built seo/link-plan.json (mode=${plan.mode}, hash=${keywordsHash}, pages=${Object.keys(pagesPlan).length})`);
  return plan;
}

function checkPlan() {
  if (!fs.existsSync(PLAN_PATH)) {
    throw new Error('seo/link-plan.json missing. Run: npm run links:build');
  }
  const plan = JSON.parse(fs.readFileSync(PLAN_PATH, 'utf8'));
  const inboundCounts = {};
  let issues = 0;

  for (const [pagePath, data] of Object.entries(plan.pages)) {
    if (data.outboundLinks.length < 2 || data.outboundLinks.length > 3) {
      console.error(`[FAIL] ${pagePath}: outboundLinks=${data.outboundLinks.length} (must be 2-3)`);
      issues++;
    }
    const seen = new Set();
    for (const link of data.internalLinks) {
      if (link.target === pagePath) {
        console.error(`[FAIL] ${pagePath}: self-link detected`);
        issues++;
      }
      if (seen.has(link.target)) {
        console.error(`[FAIL] ${pagePath}: duplicate target ${link.target}`);
        issues++;
      }
      seen.add(link.target);
      inboundCounts[link.target] = (inboundCounts[link.target] || 0) + 1;
    }
  }

  console.log('Inbound link counts by target:', inboundCounts);
  if (issues > 0) {
    process.exitCode = 1;
    console.error(`Link validation FAILED with ${issues} issue(s).`);
  } else {
    console.log('Link validation PASSED: 0 self-links, 0 duplicates, all pages have 2-3 vetted outbound links.');
  }
}

const cmd = process.argv[2] || 'build';
if (cmd === 'build') buildPlan();
else if (cmd === 'check') checkPlan();
else {
  console.error('Unknown command:', cmd);
  process.exitCode = 1;
}
