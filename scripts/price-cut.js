#!/usr/bin/env node
/**
 * Catalog Price Cut Engine — Dry-Run, Apply (with Backup & Idempotency), and Rollback
 * Usage:
 *   node scripts/price-cut.js dry-run
 *   node scripts/price-cut.js apply
 *   node scripts/price-cut.js rollback <path-to-backup.json>
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { PrismaClient } = require('@prisma/client');

const ROOT = process.cwd();
const SEO_DIR = path.join(ROOT, 'seo');
const CONFIG_PATH = path.join(SEO_DIR, 'price-cut.config.json');
const LEDGER_PATH = path.join(SEO_DIR, 'price-adjustments.json');

function loadConfig() {
  return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
}

// Deterministic hash -> [0, 1)
function seededUnit(seed, key) {
  const hash = crypto.createHash('sha256').update(`${seed}::${key}`).digest();
  const num = hash.readUInt32BE(0);
  return num / 0x100000000;
}

// Derive a stable family key so closely related variants/packs share the same cut
function deriveGroupKey(product) {
  const slug = product.slug || product.id;
  return slug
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
  const rawCents = Math.round(origCents * (1 - targetPercent / 100));
  const minAllowedCents = Math.ceil(origCents * (1 - maxP / 100));
  const maxAllowedCents = Math.floor(origCents * (1 - minP / 100));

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

  // Fallback: clamp plain rounded cents inside [minAllowedCents, maxAllowedCents]
  return Math.max(minAllowedCents, Math.min(maxAllowedCents, rawCents));
}

function formatCents(c) {
  return Number((c / 100).toFixed(2));
}

function escapeCsv(val) {
  const s = String(val ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

async function buildPlan(prisma, config) {
  const products = await prisma.product.findMany({
    orderBy: [{ category: 'asc' }, { name: 'asc' }],
  });

  const ledger = fs.existsSync(LEDGER_PATH)
    ? JSON.parse(fs.readFileSync(LEDGER_PATH, 'utf8'))
    : { adjustments: {} };

  const rows = [];
  for (const p of products) {
    const flags = [];
    const existingAdj = ledger.adjustments[p.id];

    // Idempotency: always calculate from stored originalPrice if already adjusted
    const basePrice = existingAdj ? existingAdj.originalPrice : p.price;
    const baseRegularPrice =
      existingAdj && existingAdj.originalRegularPrice !== undefined
        ? existingAdj.originalRegularPrice
        : p.regularPrice;

    if (existingAdj && existingAdj.seed === config.seed) {
      flags.push('already_adjusted');
    }

    if (
      !p.isActive ||
      basePrice <= 0 ||
      p.isSubscribable ||
      config.excludeCategories.includes(p.category) ||
      config.excludeProducts.includes(p.id) ||
      config.excludeProducts.includes(p.slug)
    ) {
      flags.push('skipped');
      rows.push({
        product: p,
        groupKey: deriveGroupKey(p),
        skipped: true,
        oldPrice: basePrice,
        oldRegularPrice: baseRegularPrice,
        percent: 0,
        newPrice: basePrice,
        newRegularPrice: baseRegularPrice,
        effectivePercent: 0,
        flags,
      });
      continue;
    }

    const isOnSale = baseRegularPrice != null && baseRegularPrice > basePrice;
    if (isOnSale) flags.push('on_sale');

    const groupKey = deriveGroupKey(p);
    const percent = choosePercent(
      config.seed,
      groupKey,
      config.minPercent,
      config.maxPercent,
      config.stepPercent
    );

    const origCents = Math.round(basePrice * 100);
    const preferEnding = origCents % 100 === 99 ? '.99' : '.00';
    let newCents = computeNewCents(
      origCents,
      percent,
      config.minPercent,
      config.maxPercent,
      preferEnding
    );

    const minCents = Math.round((config.minimumPrice || 1) * 100);
    if (newCents < minCents) {
      newCents = minCents;
      flags.push('price_floor');
    }

    const newPrice = formatCents(newCents);
    const effectivePercent = Number((((origCents - newCents) / origCents) * 100).toFixed(2));

    let newRegularPrice = baseRegularPrice;
    if (isOnSale && config.onSaleProducts === 'adjustBoth') {
      const regCents = Math.round(baseRegularPrice * 100);
      const regEnding = regCents % 100 === 99 ? '.99' : '.00';
      const newRegCents = computeNewCents(
        regCents,
        percent,
        config.minPercent,
        config.maxPercent,
        regEnding
      );
      newRegularPrice = formatCents(newRegCents);
    }

    rows.push({
      product: p,
      groupKey,
      skipped: false,
      oldPrice: basePrice,
      oldRegularPrice: baseRegularPrice,
      percent,
      newPrice,
      newRegularPrice,
      effectivePercent,
      flags,
    });
  }

  return { rows, ledger };
}

function summarize(rows) {
  const changed = rows.filter((r) => !r.skipped);
  const skipped = rows.filter((r) => r.skipped);
  const effs = changed.map((r) => r.effectivePercent).sort((a, b) => a - b);
  const avg = effs.reduce((a, b) => a + b, 0) / (effs.length || 1);
  const median = effs.length ? effs[Math.floor(effs.length / 2)] : 0;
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
    skippedCount: skipped.length,
    onSaleCount: changed.filter((r) => r.flags.includes('on_sale')).length,
    avgEffectivePercent: Number(avg.toFixed(2)),
    medianEffectivePercent: Number(median.toFixed(2)),
    minEffectivePercent: effs[0] || 0,
    maxEffectivePercent: effs[effs.length - 1] || 0,
    totalBefore: Number(totalBefore.toFixed(2)),
    totalAfter: Number(totalAfter.toFixed(2)),
    totalSavings: Number((totalBefore - totalAfter).toFixed(2)),
    outOfRangeCount: outOfRange.length,
    histogram,
  };
}

async function runDryRun(prisma, config) {
  const { rows } = await buildPlan(prisma, config);
  const stats = summarize(rows);
  const dateStr = new Date().toISOString().slice(0, 10);
  const csvPath = path.join(SEO_DIR, `price-cut-preview-${dateStr}.csv`);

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
        r.oldRegularPrice != null ? r.oldRegularPrice.toFixed(2) : '',
        r.newRegularPrice != null ? r.newRegularPrice.toFixed(2) : '',
        r.flags.join('|'),
      ]
        .map(escapeCsv)
        .join(',')
    );
  }
  fs.writeFileSync(csvPath, lines.join('\n'), 'utf8');

  console.log('=== DRY-RUN PREVIEW REPORT (NO CHANGES APPLIED) ===');
  console.log('Preview CSV:', csvPath);
  console.log('Seed:', config.seed);
  console.log('Stats:', JSON.stringify(stats, null, 2));
  console.log('\nSample 10 products:');
  for (const r of rows.slice(0, 10)) {
    console.log(
      `  ${r.product.name.slice(0, 42).padEnd(42)} | $${r.oldPrice.toFixed(2).padStart(7)} -> $${r.newPrice.toFixed(2).padStart(7)} (-${r.effectivePercent.toFixed(2)}%, target ${r.percent.toFixed(1)}%)`
    );
  }
}

async function runApply(prisma, config) {
  const { rows, ledger } = await buildPlan(prisma, config);
  const toApply = rows.filter((r) => !r.skipped && !r.flags.includes('already_adjusted'));

  if (toApply.length === 0) {
    console.log('Idempotency check: All eligible products are already adjusted for this seed. No-op.');
    return;
  }

  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const adjustmentId = `adj-${ts}`;
  const backupPath = path.join(SEO_DIR, `price-backup-${ts}.json`);

  const backup = {
    adjustmentId,
    createdAt: new Date().toISOString(),
    seed: config.seed,
    mode: config.mode,
    products: toApply.map((r) => ({
      id: r.product.id,
      slug: r.product.slug,
      name: r.product.name,
      originalPrice: r.oldPrice,
      originalRegularPrice: r.oldRegularPrice,
    })),
  };
  fs.writeFileSync(backupPath, JSON.stringify(backup, null, 2), 'utf8');
  console.log('Backup written:', backupPath);

  const batchSize = 20;
  let updatedCount = 0;
  for (let i = 0; i < toApply.length; i += batchSize) {
    const batch = toApply.slice(i, i + batchSize);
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
    updatedCount += batch.length;
    console.log(`  Applied batch ${Math.floor(i / batchSize) + 1}: ${updatedCount}/${toApply.length}`);
  }

  const appliedAt = new Date().toISOString();
  for (const r of toApply) {
    ledger.adjustments[r.product.id] = {
      adjustmentId,
      productId: r.product.id,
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
  fs.writeFileSync(LEDGER_PATH, JSON.stringify(ledger, null, 2), 'utf8');

  console.log(`\nApplied ${updatedCount} product price updates. Ledger saved to ${LEDGER_PATH}`);
  console.log(`Rollback command: node scripts/price-cut.js rollback "${path.relative(ROOT, backupPath)}"`);
}

async function runRollback(prisma, backupArg) {
  if (!backupArg) {
    throw new Error('Please pass the backup JSON file path: node scripts/price-cut.js rollback <backup.json>');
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
            regularPrice: item.originalRegularPrice,
          },
        })
      )
    );
    restored += batch.length;
  }

  if (fs.existsSync(LEDGER_PATH)) {
    const ledger = JSON.parse(fs.readFileSync(LEDGER_PATH, 'utf8'));
    for (const item of backup.products) {
      delete ledger.adjustments[item.id];
    }
    fs.writeFileSync(LEDGER_PATH, JSON.stringify(ledger, null, 2), 'utf8');
  }

  console.log(`Rolled back ${restored} products to original prices from ${backupPath}.`);
}

(async () => {
  const cmd = process.argv[2] || 'dry-run';
  const prisma = new PrismaClient();
  try {
    const config = loadConfig();
    if (cmd === 'dry-run') {
      await runDryRun(prisma, config);
    } else if (cmd === 'apply') {
      await runApply(prisma, config);
    } else if (cmd === 'rollback') {
      await runRollback(prisma, process.argv[3]);
    } else {
      console.error('Unknown command:', cmd);
      process.exitCode = 1;
    }
  } finally {
    await prisma.$disconnect();
  }
})();
