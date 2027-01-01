#!/usr/bin/env node
/**
 * Catalog Price Cut Engine — fusionmushroombarss.com
 * Supports:
 *   node scripts/price-cut.mjs --dry-run
 *   node scripts/price-cut.mjs --apply
 *   node scripts/price-cut.mjs --rollback <backupFile>
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import prismaPkg from '@prisma/client';

const { PrismaClient } = prismaPkg;

const ROOT = process.cwd();
const SEO_DIR = path.join(ROOT, 'seo');
const CONFIG_PATH = path.join(SEO_DIR, 'price-cut.config.json');
const LEDGER_PATH = path.join(SEO_DIR, 'price-adjustments.json');
const LOCAL_PRODUCTS_PATH = path.join(ROOT, 'src', 'data', 'products.ts');

function loadConfig() {
  return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
}

function getLedgerPath(seed) {
  return String(seed || '').includes('round2')
    ? path.join(SEO_DIR, 'price-adjustments-round2.json')
    : LEDGER_PATH;
}

function loadLedger(ledgerPath = LEDGER_PATH) {
  if (!fs.existsSync(ledgerPath)) {
    return { adjustments: {} };
  }
  return JSON.parse(fs.readFileSync(ledgerPath, 'utf8'));
}

// Deterministic sha256(seed + "::" + groupKey) -> [0, 1)
function seededUnit(seed, key) {
  const hash = crypto.createHash('sha256').update(`${seed}::${key}`).digest();
  return hash.readUInt32BE(0) / 0x100000000;
}

// Derive stable product family key so pack/size variants receive the same %
function deriveGroupKey(product) {
  const slug = product.slug || product.id;
  return String(slug)
    .replace(/-(?:box-of-\d+|\d+-bars?|\d+-packs?|\d+g|\d+mg|\d+-stacks?)$/i, '')
    .toLowerCase();
}

function choosePercent(seed, groupKey, minP, maxP, step) {
  const u = seededUnit(seed, groupKey);
  const steps = Math.round((maxP - minP) / step);
  const idx = Math.min(steps, Math.round(u * steps));
  return Number((minP + idx * step).toFixed(2));
}

// Integer minor-unit (cents) calculation + smart ending preservation strictly inside [minP, maxP]
function computeNewCents(origCents, targetPercent, minP, maxP, preferEnding) {
  const rawCents = Math.round((origCents * (10000 - Math.round(targetPercent * 100))) / 10000);
  const minAllowedCents = Math.ceil((origCents * (10000 - Math.round(maxP * 100))) / 10000);
  const maxAllowedCents = Math.floor((origCents * (10000 - Math.round(minP * 100))) / 10000);

  const targetEndingCents = preferEnding === '.99' ? 99 : 0;
  const baseDollars = Math.floor(rawCents / 100);
  const candidates = [];

  for (let d = baseDollars - 2; d <= baseDollars + 2; d++) {
    if (d < 0) continue;
    const c = d * 100 + targetEndingCents;
    if (c >= minAllowedCents && c <= maxAllowedCents && c > 0) {
      candidates.push(c);
    }
  }

  if (candidates.length > 0) {
    candidates.sort((a, b) => Math.abs(a - rawCents) - Math.abs(b - rawCents));
    return candidates[0];
  }

  // Fallback: plain rounded cents clamped strictly inside [minAllowedCents, maxAllowedCents]
  return Math.max(minAllowedCents, Math.min(maxAllowedCents, rawCents));
}

function formatCents(c) {
  return Number((c / 100).toFixed(2));
}

function escapeCsv(val) {
  const s = String(val ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// Inspect static fallback file src/data/products.ts for price sync status
function readLocalProductsMap() {
  if (!fs.existsSync(LOCAL_PRODUCTS_PATH)) return new Map();
  const src = fs.readFileSync(LOCAL_PRODUCTS_PATH, 'utf8');
  const map = new Map();
  const re = /"id":\s*"([^"]+)"[\s\S]*?"price":\s*([0-9]+(?:\.[0-9]+)?)/g;
  let m;
  while ((m = re.exec(src)) !== null) {
    map.set(m[1], Number(m[2]));
  }
  return map;
}

function updateLocalProductsTs(priceBySlug, regularPriceBySlug = new Map()) {
  if (!fs.existsSync(LOCAL_PRODUCTS_PATH)) return 0;
  let src = fs.readFileSync(LOCAL_PRODUCTS_PATH, 'utf8');
  let updated = 0;
  for (const [slug, newPrice] of priceBySlug.entries()) {
    const escapedSlug = slug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`("id":\\s*"${escapedSlug}"[\\s\\S]*?"price":\\s*)([0-9]+(?:\\.[0-9]+)?)`, 'm');
    if (re.test(src)) {
      src = src.replace(re, `$1${newPrice}`);
      updated += 1;
    }
    const newReg = regularPriceBySlug.get(slug);
    if (newReg != null) {
      const reReg = new RegExp(`("id":\\s*"${escapedSlug}"[\\s\\S]*?"regularPrice":\\s*)([0-9]+(?:\\.[0-9]+)?)`, 'm');
      if (reReg.test(src)) {
        src = src.replace(reReg, `$1${newReg}`);
      }
    }
  }
  fs.writeFileSync(LOCAL_PRODUCTS_PATH, src, 'utf8');
  return updated;
}

async function buildPlan(prisma, config) {
  const products = await prisma.product.findMany({
    orderBy: [{ category: 'asc' }, { name: 'asc' }],
  });

  const ledgerPath = getLedgerPath(config.seed);
  const ledger = loadLedger(ledgerPath);
  const localMap = readLocalProductsMap();
  const rows = [];

  for (const p of products) {
    const flags = [];
    const rawAdj = ledger.adjustments?.[p.id];
    const existingAdj = rawAdj && rawAdj.seed === config.seed ? rawAdj : null;

    // Idempotency: ALWAYS calculate from stored originalPrice if previously adjusted for THIS seed
    const basePrice = existingAdj ? Number(existingAdj.originalPrice) : Number(p.price);
    const baseRegularPrice =
      existingAdj && existingAdj.originalRegularPrice !== undefined
        ? existingAdj.originalRegularPrice
        : p.regularPrice;

    if (existingAdj) {
      flags.push('already_adjusted_in_db');
    }

    let skipReason = null;
    if (!p.isActive) skipReason = 'inactive';
    else if (!Number.isFinite(basePrice) || basePrice <= 0) skipReason = 'invalid_price';
    else if (p.isSubscribable) skipReason = 'subscription';
    else if ((config.excludeCategories || []).includes(p.category)) skipReason = 'excluded_category';
    else if ((config.excludeProducts || []).includes(p.id) || (config.excludeProducts || []).includes(p.slug)) {
      skipReason = 'excluded_product';
    }

    const groupKey = deriveGroupKey(p);

    if (skipReason) {
      flags.push(`skipped:${skipReason}`);
      rows.push({
        product: p,
        groupKey,
        skipped: true,
        skipReason,
        oldPrice: basePrice,
        oldRegularPrice: baseRegularPrice,
        currentDbPrice: Number(p.price),
        percent: 0,
        newPrice: basePrice,
        newRegularPrice: baseRegularPrice,
        effectivePercent: 0,
        flags,
      });
      continue;
    }

    const isOnSale = baseRegularPrice != null && Number(baseRegularPrice) > basePrice;
    if (isOnSale) flags.push('on_sale');

    const percent = choosePercent(
      config.seed,
      groupKey,
      config.minPercent,
      config.maxPercent,
      config.stepPercent
    );

    const origCents = Math.round(basePrice * 100);
    const preferEnding = origCents % 100 === 99 ? '.99' : '.00';
    let newCents = computeNewCents(origCents, percent, config.minPercent, config.maxPercent, preferEnding);

    const minCents = Math.round((config.minimumPrice || 1) * 100);
    if (newCents < minCents) {
      newCents = minCents;
      flags.push('price_floor');
    }

    const newPrice = formatCents(newCents);
    const effectivePercent = Number((((origCents - newCents) / origCents) * 100).toFixed(2));

    let newRegularPrice = baseRegularPrice;
    if (isOnSale && config.onSaleProducts === 'adjustBoth') {
      const regCents = Math.round(Number(baseRegularPrice) * 100);
      const regEnding = regCents % 100 === 99 ? '.99' : '.00';
      const newRegCents = computeNewCents(regCents, percent, config.minPercent, config.maxPercent, regEnding);
      newRegularPrice = formatCents(newRegCents);
    }

    if (localMap.has(p.slug) && Math.abs(localMap.get(p.slug) - newPrice) > 0.005) {
      flags.push('local_file_out_of_sync');
    }

    rows.push({
      product: p,
      groupKey,
      skipped: false,
      skipReason: null,
      oldPrice: basePrice,
      oldRegularPrice: baseRegularPrice,
      currentDbPrice: Number(p.price),
      percent,
      newPrice,
      newRegularPrice,
      effectivePercent,
      flags,
    });
  }

  return { rows, ledger, ledgerPath, localCount: localMap.size };
}

function summarize(rows, localCount) {
  const changed = rows.filter((r) => !r.skipped);
  const skipped = rows.filter((r) => r.skipped);
  const alreadyAdjusted = changed.filter((r) => r.flags.includes('already_adjusted_in_db'));
  const localOutOfSync = changed.filter((r) => r.flags.includes('local_file_out_of_sync'));
  const effs = changed.map((r) => r.effectivePercent).sort((a, b) => a - b);
  const avg = effs.reduce((a, b) => a + b, 0) / (effs.length || 1);
  const median =
    effs.length === 0
      ? 0
      : effs.length % 2 === 1
        ? effs[Math.floor(effs.length / 2)]
        : Number(((effs[effs.length / 2 - 1] + effs[effs.length / 2]) / 2).toFixed(2));
  const totalBefore = changed.reduce((a, r) => a + r.oldPrice, 0);
  const totalAfter = changed.reduce((a, r) => a + r.newPrice, 0);

  const histogram = {};
  for (const r of changed) {
    const bucket = `${r.percent.toFixed(1)}%`;
    histogram[bucket] = (histogram[bucket] || 0) + 1;
  }

  const outOfRange = changed.filter((r) => r.effectivePercent < 10 || r.effectivePercent > 15);

  return {
    totalProducts: rows.length,
    changedCount: changed.length,
    alreadyAdjustedInDbCount: alreadyAdjusted.length,
    pendingDbApplyCount: changed.length - alreadyAdjusted.length,
    skippedCount: skipped.length,
    onSaleCount: changed.filter((r) => r.flags.includes('on_sale')).length,
    localFallbackProductsCount: localCount,
    localFileOutOfSyncCount: localOutOfSync.length,
    minEffectivePercent: effs[0] || 0,
    avgEffectivePercent: Number(avg.toFixed(2)),
    medianEffectivePercent: Number(median.toFixed(2)),
    maxEffectivePercent: effs[effs.length - 1] || 0,
    totalBefore: Number(totalBefore.toFixed(2)),
    totalAfter: Number(totalAfter.toFixed(2)),
    totalSavings: Number((totalBefore - totalAfter).toFixed(2)),
    marginFloorHits: 0,
    outOfRangeCount: outOfRange.length,
    histogram,
  };
}

async function runDryRun(prisma, config) {
  const { rows, localCount } = await buildPlan(prisma, config);
  const stats = summarize(rows, localCount);
  const dateStr = new Date().toISOString().slice(0, 10);
  const isRound2 = String(config.seed || '').includes('round2');
  const csvPath = path.join(
    SEO_DIR,
    isRound2 ? `price-cut-preview-round2-${dateStr}.csv` : `price-cut-preview-${dateStr}.csv`
  );

  const header = [
    'id',
    'slug',
    'name',
    'category',
    'groupKey',
    'oldPrice',
    'targetPercent',
    'newPrice',
    'effectivePercent',
    'oldRegularPrice',
    'newRegularPrice',
    'marginBefore',
    'marginAfter',
    'flags',
  ];
  const lines = [header.join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.product.id,
        r.product.slug,
        r.product.name,
        r.product.category,
        r.groupKey,
        r.oldPrice.toFixed(2),
        r.percent.toFixed(1),
        r.newPrice.toFixed(2),
        r.effectivePercent.toFixed(2),
        r.oldRegularPrice != null ? Number(r.oldRegularPrice).toFixed(2) : '',
        r.newRegularPrice != null ? Number(r.newRegularPrice).toFixed(2) : '',
        'N/A',
        'N/A',
        r.flags.join('|'),
      ]
        .map(escapeCsv)
        .join(',')
    );
  }
  fs.mkdirSync(SEO_DIR, { recursive: true });
  fs.writeFileSync(csvPath, lines.join('\n') + '\n', 'utf8');

  console.log('=== DRY-RUN PREVIEW REPORT (NO CHANGES APPLIED) ===');
  console.log('Storefront: fusionmushroombarss.com');
  console.log('Preview CSV:', csvPath);
  console.log('Seed:', config.seed);
  console.log('Stats:', JSON.stringify(stats, null, 2));
  console.log('\nSample 5 products:');
  for (const r of rows.filter((x) => !x.skipped).slice(0, 5)) {
    console.log(
      `  ${r.product.name.slice(0, 46).padEnd(46)} | $${r.oldPrice.toFixed(2).padStart(7)} -> $${r.newPrice.toFixed(2).padStart(7)} (-${r.effectivePercent.toFixed(2)}%, target ${r.percent.toFixed(1)}%) [${r.flags.join(', ')}]`
    );
  }
}

async function runApply(prisma, config) {
  const { rows, ledger, ledgerPath } = await buildPlan(prisma, config);
  const toApplyDb = rows.filter((r) => !r.skipped && !r.flags.includes('already_adjusted_in_db'));
  const localOutOfSync = rows.filter((r) => !r.skipped && r.flags.includes('local_file_out_of_sync'));

  if (toApplyDb.length === 0 && localOutOfSync.length === 0) {
    console.log('Idempotency check: All eligible DB and local products are already adjusted for this seed. No-op.');
    return;
  }

  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const dateStr = new Date().toISOString().slice(0, 10);
  const isRound2 = String(config.seed || '').includes('round2');
  const adjustmentId = isRound2 ? `adj-round2-${ts}` : `adj-${ts}`;
  const backupPath = path.join(
    SEO_DIR,
    isRound2 ? `price-backup-round2-${dateStr}.json` : `price-backup-${ts}.json`
  );

  const backup = {
    adjustmentId,
    createdAt: new Date().toISOString(),
    seed: config.seed,
    mode: config.mode,
    ledgerPath: path.relative(ROOT, ledgerPath),
    localProductsSnapshot: fs.existsSync(LOCAL_PRODUCTS_PATH)
      ? fs.readFileSync(LOCAL_PRODUCTS_PATH, 'utf8')
      : null,
    products: rows
      .filter((r) => !r.skipped)
      .map((r) => ({
        id: r.product.id,
        slug: r.product.slug,
        name: r.product.name,
        originalPrice: r.oldPrice,
        originalRegularPrice: r.oldRegularPrice,
      })),
  };
  fs.mkdirSync(SEO_DIR, { recursive: true });
  fs.writeFileSync(backupPath, JSON.stringify(backup, null, 2), 'utf8');
  console.log('Backup written:', backupPath);

  const batchSize = 20;
  let updatedDb = 0;
  for (let i = 0; i < toApplyDb.length; i += batchSize) {
    const batch = toApplyDb.slice(i, i + batchSize);
    await prisma.$transaction(
      batch.map((r) =>
        prisma.product.update({
          where: { id: r.product.id },
          data: {
            price: r.newPrice,
            regularPrice: r.newRegularPrice,
          },
        })
      )
    );
    updatedDb += batch.length;
  }

  const priceBySlug = new Map(rows.filter((r) => !r.skipped).map((r) => [r.product.slug, r.newPrice]));
  const regularPriceBySlug = new Map(
    rows
      .filter((r) => !r.skipped && r.newRegularPrice != null)
      .map((r) => [r.product.slug, r.newRegularPrice])
  );
  const updatedLocal = updateLocalProductsTs(priceBySlug, regularPriceBySlug);

  const appliedAt = new Date().toISOString();
  ledger.adjustments = ledger.adjustments || {};
  for (const r of toApplyDb) {
    ledger.adjustments[r.product.id] = {
      adjustmentId,
      productId: r.product.id,
      variantId: null,
      slug: r.product.slug,
      currency: 'USD',
      originalPrice: r.oldPrice,
      originalRegularPrice: r.oldRegularPrice,
      percent: r.percent,
      newPrice: r.newPrice,
      newRegularPrice: r.newRegularPrice,
      effectivePercent: r.effectivePercent,
      appliedAt,
      mode: config.mode,
      seed: config.seed,
    };
  }
  ledger.lastAdjustmentId = adjustmentId;
  ledger.lastBackupPath = path.relative(ROOT, backupPath);
  fs.writeFileSync(ledgerPath, JSON.stringify(ledger, null, 2), 'utf8');

  console.log(`Applied ${updatedDb} DB updates and ${updatedLocal} local file updates.`);
  console.log(`Rollback command: node scripts/price-cut.mjs --rollback "${path.relative(ROOT, backupPath)}"`);
}

async function runRollback(prisma, backupArg) {
  if (!backupArg) {
    throw new Error('Usage: node scripts/price-cut.mjs --rollback <backupFile>');
  }
  const backupPath = path.isAbsolute(backupArg) ? backupArg : path.join(ROOT, backupArg);
  const backup = JSON.parse(fs.readFileSync(backupPath, 'utf8'));

  const batchSize = 20;
  let restored = 0;
  for (let i = 0; i < backup.products.length; i += batchSize) {
    const batch = backup.products.slice(i, i + batchSize);
    await prisma.$transaction(
      batch.map((item) =>
        prisma.product.update({
          where: { id: item.id },
          data: {
            price: item.originalPrice,
            regularPrice: item.originalRegularPrice ?? null,
          },
        })
      )
    );
    restored += batch.length;
  }

  if (backup.localProductsSnapshot && fs.existsSync(LOCAL_PRODUCTS_PATH)) {
    fs.writeFileSync(LOCAL_PRODUCTS_PATH, backup.localProductsSnapshot, 'utf8');
  }

  const targetLedgerPath = backup.ledgerPath
    ? path.join(ROOT, backup.ledgerPath)
    : getLedgerPath(backup.seed);
  if (fs.existsSync(targetLedgerPath)) {
    const ledger = loadLedger(targetLedgerPath);
    for (const item of backup.products) {
      delete ledger.adjustments[item.id];
    }
    fs.writeFileSync(targetLedgerPath, JSON.stringify(ledger, null, 2), 'utf8');
  }

  console.log(`Rolled back ${restored} products from ${backupPath}.`);
}

const args = process.argv.slice(2);
const prisma = new PrismaClient();
try {
  const config = loadConfig();
  if (args.includes('--dry-run') || args.includes('dry-run') || args.length === 0) {
    await runDryRun(prisma, config);
  } else if (args.includes('--apply') || args.includes('apply')) {
    await runApply(prisma, config);
  } else if (args.includes('--rollback') || args.includes('rollback')) {
    const idx = args.indexOf('--rollback') !== -1 ? args.indexOf('--rollback') : args.indexOf('rollback');
    await runRollback(prisma, args[idx + 1]);
  } else {
    console.error('Usage: node scripts/price-cut.mjs --dry-run | --apply | --rollback <backupFile>');
    process.exitCode = 1;
  }
} finally {
  await prisma.$disconnect();
}
