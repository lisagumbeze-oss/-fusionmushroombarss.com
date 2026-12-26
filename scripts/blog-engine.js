#!/usr/bin/env node
/**
 * Auto Blog Engine — 12-Week Planner, Quality Gates, LLM Publisher, and Unpublish Rollback
 * Usage:
 *   node scripts/blog-engine.js plan
 *   node scripts/blog-engine.js generate [--dry-run]
 *   node scripts/blog-engine.js check
 *   node scripts/blog-engine.js unpublish <slug>
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { PrismaClient } = require('@prisma/client');

const ROOT = process.cwd();
const SEO_DIR = path.join(ROOT, 'seo');
const CONFIG_PATH = path.join(SEO_DIR, 'blog.config.json');
const KEYWORDS_PATH = path.join(SEO_DIR, 'keywords.json');
const FACTS_PATH = path.join(SEO_DIR, 'facts.json');
const OUTBOUND_PATH = path.join(SEO_DIR, 'outbound-sources.json');
const PROMPT_PATH = path.join(SEO_DIR, 'prompts', 'blog-writer.md');
const QUEUE_PATH = path.join(SEO_DIR, 'topic-queue.json');
const CALENDAR_JSON = path.join(SEO_DIR, 'content-calendar.json');
const CALENDAR_MD = path.join(ROOT, 'CONTENT_CALENDAR.md');
const KW_LOG = path.join(SEO_DIR, 'keyword-changes.log');

// Load .env if present
const envPath = path.join(ROOT, '.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  }
}

function loadJson(p, fallback = null) {
  return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : fallback;
}

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 72);
}

function hashFile(p) {
  return crypto.createHash('sha256').update(fs.readFileSync(p, 'utf8')).digest('hex').slice(0, 16);
}

const ANGLE_TEMPLATES = [
  { type: 'buying-guide', intent: 'commercial', prefix: 'Complete Buying Guide:', category: 'Buying Guides' },
  { type: 'how-to', intent: 'informational', prefix: 'How to Choose & Use:', category: 'Wellness & Microdosing' },
  { type: 'comparison', intent: 'commercial', prefix: 'Comparison & Quality Standards:', category: 'Science & Research' },
  { type: 'faq-explainer', intent: 'informational', prefix: 'Everything You Need to Know About', category: 'Lifestyle' },
];

function getNextPublishDates(count) {
  // Mon (1), Wed (3), Fri (5) starting next scheduled slot
  const targetDays = new Set([1, 3, 5]);
  const dates = [];
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 1);
  while (dates.length < count) {
    if (targetDays.has(d.getUTCDay())) {
      dates.push(d.toISOString().slice(0, 10));
    }
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return dates;
}

function runQualityGates(draft, existingSlugs, config) {
  const failures = [];
  const plainText = String(draft.bodyHtml || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const wordCount = plainText ? plainText.split(' ').length : 0;

  if (!draft.title || draft.title.length < 20 || draft.title.length > 75) {
    failures.push(`Title length out of range (${draft.title?.length || 0} chars)`);
  }
  if (!draft.slug || existingSlugs.has(draft.slug)) {
    failures.push(`Duplicate or missing slug: ${draft.slug}`);
  }
  if (wordCount < (config.minWords || 900)) {
    failures.push(`Word count too low (${wordCount} < ${config.minWords || 900})`);
  }
  if (/<h1[\s>]/i.test(draft.bodyHtml || '')) {
    failures.push('Body HTML must not contain <h1> (template renders the single H1)');
  }
  if (Array.isArray(draft.claimsToVerify) && draft.claimsToVerify.length > 0) {
    failures.push(`Unverified claims flagged: ${draft.claimsToVerify.join('; ')}`);
  }
  for (const pat of config.prohibitedClaimPatterns || []) {
    if (new RegExp(pat, 'i').test(plainText)) {
      failures.push(`Sensitive/prohibited claim matched: /${pat}/`);
    }
  }
  const outboundMatches = (draft.bodyHtml || '').match(/href=["']https?:\/\/(?!fusionmushroombarss\.com)/gi) || [];
  if (outboundMatches.length < 2 || outboundMatches.length > 4) {
    failures.push(`Outbound link count must be 2-3 (found ${outboundMatches.length})`);
  }

  return { passed: failures.length === 0, failures, wordCount };
}

async function runPlan() {
  const prisma = new PrismaClient();
  try {
    const kwData = loadJson(KEYWORDS_PATH);
    const prevQueue = loadJson(QUEUE_PATH, { keywordsHash: null, topics: [] });
    const kwHash = hashFile(KEYWORDS_PATH);

    const existingPosts = await prisma.blogPost.findMany({ select: { slug: true, title: true } });
    const existingSlugs = new Set(existingPosts.map((p) => p.slug));
    const existingTopicIds = new Set(prevQueue.topics.map((t) => t.id));

    const topics = [...prevQueue.topics];
    let added = 0;

    for (const kw of kwData.keywords) {
      const variants = [kw.keyword, ...(kw.variants || [])];
      for (let i = 0; i < ANGLE_TEMPLATES.length; i++) {
        const ang = ANGLE_TEMPLATES[i];
        const phrase = variants[i % variants.length];
        const workingTitle = `${ang.prefix} ${phrase.replace(/\b\w/g, (c) => c.toUpperCase())}`;
        const slug = slugify(`${phrase}-${ang.type}`);
        const id = `topic-${slug.slice(0, 48)}`;

        if (existingTopicIds.has(id) || existingSlugs.has(slug)) continue;

        topics.push({
          id,
          keyword: kw.keyword,
          secondaryKeywords: variants.slice(0, 3),
          intent: kw.intent || ang.intent,
          contentType: ang.type,
          category: ang.category,
          workingTitle,
          slug,
          targetPage: kw.target || '/shop',
          priority: kw.priority || 2,
          status: 'queued',
          publishAt: null,
          url: null,
          quarantineReason: null,
        });
        existingTopicIds.add(id);
        added++;
      }
    }

    // Sort queued topics by priority and schedule 12 weeks (36 slots: Mon/Wed/Fri)
    const publishDates = getNextPublishDates(36);
    const schedulable = topics
      .filter((t) => t.status === 'queued' || t.status === 'scheduled')
      .sort((a, b) => a.priority - b.priority);

    schedulable.slice(0, 36).forEach((t, idx) => {
      t.status = 'scheduled';
      t.publishAt = publishDates[idx];
    });

    if (prevQueue.keywordsHash !== kwHash) {
      fs.appendFileSync(
        KW_LOG,
        `[${new Date().toISOString()}] keywords.json hash ${prevQueue.keywordsHash || 'init'} -> ${kwHash} (+${added} topics)\n`,
        'utf8'
      );
    }

    const queueOut = {
      updatedAt: new Date().toISOString(),
      mode: kwData.mode,
      keywordsHash: kwHash,
      totalTopics: topics.length,
      topics,
    };
    fs.writeFileSync(QUEUE_PATH, JSON.stringify(queueOut, null, 2), 'utf8');

    const calendarEntries = topics
      .filter((t) => t.publishAt || t.status === 'published' || t.status === 'quarantined')
      .sort((a, b) => String(a.publishAt || '').localeCompare(String(b.publishAt || '')))
      .slice(0, 36)
      .map((t, i) => ({
        week: Math.floor(i / 3) + 1,
        publishDate: t.publishAt,
        title: t.workingTitle,
        primaryKeyword: t.keyword,
        contentType: t.contentType,
        targetPage: t.targetPage,
        status: t.status,
        url: t.url,
        quarantineReason: t.quarantineReason,
      }));

    fs.writeFileSync(
      CALENDAR_JSON,
      JSON.stringify({ updatedAt: new Date().toISOString(), weeks: 12, entries: calendarEntries }, null, 2),
      'utf8'
    );

    const mdLines = [
      '# 12-Week Auto Blog Content Calendar',
      '',
      `**Updated:** ${new Date().toISOString().slice(0, 10)} | **Cadence:** 3 posts/week (Mon, Wed, Fri at 09:00 PST) | **Keyword Mode:** \`${kwData.mode}\``,
      '',
      '| Week | Publish Date | Primary Keyword | Content Type | Target Page | Status |',
      '| ---: | :--- | :--- | :--- | :--- | :--- |',
      ...calendarEntries.map(
        (e) => `| W${e.week} | ${e.publishDate} | ${e.primaryKeyword} | ${e.contentType} | \`${e.targetPage}\` | ${e.status} |`
      ),
      '',
    ];
    fs.writeFileSync(CALENDAR_MD, mdLines.join('\n'), 'utf8');

    console.log(`Planned 12-week calendar: totalTopics=${topics.length}, scheduledNext12Weeks=${calendarEntries.length}, newlyAdded=${added}`);
  } finally {
    await prisma.$disconnect();
  }
}

async function callLlm(topic, facts, outboundSources, systemPrompt, config) {
  const openaiKey = process.env.OPENAI_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;

  const userPrompt = JSON.stringify({
    topic,
    verifiedFacts: facts,
    vettedOutboundSources: outboundSources.sources.slice(0, 4),
    requirements: {
      minWords: config.minWords,
      maxWords: config.maxWords,
      mustIncludeInternalLinkTo: topic.targetPage,
      outboundLinkCount: '2 to 3',
    },
  });

  if (openaiKey) {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${openaiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: config.llmModel || 'gpt-4o-mini',
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) throw new Error(`OpenAI API HTTP ${res.status}`);
    const data = await res.json();
    return JSON.parse(data.choices[0].message.content);
  }

  if (geminiKey) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: `${systemPrompt}\n\nINPUT:\n${userPrompt}` }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      }
    );
    if (!res.ok) throw new Error(`Gemini API HTTP ${res.status}`);
    const data = await res.json();
    const raw = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    return JSON.parse(raw);
  }

  throw new Error('No LLM API key found. Set OPENAI_API_KEY or GEMINI_API_KEY in environment secrets.');
}

async function runGenerate(dryRun = false) {
  if (process.env.BLOG_AUTOMATION_ENABLED === 'false') {
    console.log('Kill switch active (BLOG_AUTOMATION_ENABLED=false). Exiting cleanly.');
    return;
  }
  const config = loadJson(CONFIG_PATH);
  if (!config.enabled) {
    console.log('Kill switch active in seo/blog.config.json (enabled=false). Exiting cleanly.');
    return;
  }

  const queue = loadJson(QUEUE_PATH);
  const facts = loadJson(FACTS_PATH);
  const outbound = loadJson(OUTBOUND_PATH);
  const systemPrompt = fs.readFileSync(PROMPT_PATH, 'utf8');

  const nextTopic = queue.topics.find((t) => t.status === 'scheduled');
  if (!nextTopic) {
    console.log('No scheduled topics left. Run: npm run blog:plan');
    return;
  }

  const prisma = new PrismaClient();
  try {
    const existing = await prisma.blogPost.findMany({ select: { slug: true } });
    const existingSlugs = new Set(existing.map((e) => e.slug));

    console.log(`Generating post for topic: ${nextTopic.workingTitle} (dryRun=${dryRun})`);
    const draft = await callLlm(nextTopic, facts, outbound, systemPrompt, config);
    const gate = runQualityGates(draft, existingSlugs, config);

    if (!gate.passed) {
      nextTopic.status = 'quarantined';
      nextTopic.quarantineReason = gate.failures.join(' | ');
      fs.writeFileSync(QUEUE_PATH, JSON.stringify(queue, null, 2), 'utf8');
      console.error('QUALITY GATE FAILED — Topic quarantined:', gate.failures);
      process.exitCode = 1;
      return;
    }

    if (dryRun) {
      console.log(`DRY-RUN PASSED quality gates! Words=${gate.wordCount}, Slug=${draft.slug}`);
      return;
    }

    const fallbackImg =
      config.fallbackImages[Math.floor(Math.random() * config.fallbackImages.length)] ||
      '/images/blogs/blog-guide.jpg';

    const created = await prisma.blogPost.create({
      data: {
        title: draft.title,
        slug: draft.slug,
        excerpt: draft.excerpt,
        content: draft.bodyHtml,
        image: fallbackImg,
        category: draft.category || nextTopic.category || 'Wellness & Microdosing',
        tags: JSON.stringify(draft.tags || nextTopic.secondaryKeywords || []),
        isPublic: !config.requireApproval,
        author: config.author || 'Fusion Editorial Team',
        seoTitle: draft.title,
        seoDescription: draft.metaDescription || draft.excerpt,
        targetKeyword: nextTopic.keyword,
        seoKeywords: (nextTopic.secondaryKeywords || []).join(', '),
      },
    });

    nextTopic.status = 'published';
    nextTopic.url = `/blog/${created.slug}`;
    fs.writeFileSync(QUEUE_PATH, JSON.stringify(queue, null, 2), 'utf8');
    console.log(`Published post to Neon: /blog/${created.slug} (${gate.wordCount} words)`);
  } finally {
    await prisma.$disconnect();
  }
}

function runGateTests() {
  const config = loadJson(CONFIG_PATH);
  const existingSlugs = new Set(['existing-post']);

  // 1. Flawed draft with prohibited medical claim + duplicate slug -> MUST fail & quarantine
  const badDraft = {
    title: 'This Bar Cures Cancer Guaranteed',
    slug: 'existing-post',
    bodyHtml: '<h1>Bad</h1><p>This cures cancer and is 100% legal everywhere.</p>',
    claimsToVerify: ['unverified stat'],
  };
  const badRes = runQualityGates(badDraft, existingSlugs, config);
  if (badRes.passed) {
    throw new Error('Gate test failed: bad draft should have been quarantined!');
  }

  // 2. Clean draft -> MUST pass
  const filler = 'Official Fusion Mushroom Bars crafts triple lab-tested Belgian chocolate bars in Los Angeles. '.repeat(90);
  const goodDraft = {
    title: 'How to Store Fusion Mushroom Chocolate Bars Safely',
    slug: 'how-to-store-fusion-mushroom-bars',
    bodyHtml: `<h2>Storage Guidelines</h2><p>${filler}</p><p>Learn more at <a href="https://en.wikipedia.org/wiki/Belgian_chocolate">Belgian chocolate standards</a> and <a href="https://www.fda.gov/food">FDA food resources</a>.</p>`,
    claimsToVerify: [],
  };
  const goodRes = runQualityGates(goodDraft, existingSlugs, config);
  if (!goodRes.passed) {
    throw new Error(`Gate test failed: clean draft was rejected: ${goodRes.failures.join(', ')}`);
  }

  console.log(`Auto-blog quality gate tests PASSED (badDraft blocked with ${badRes.failures.length} catches; cleanDraft passed with ${goodRes.wordCount} words).`);
}

async function runUnpublish(slug) {
  if (!slug) throw new Error('Usage: node scripts/blog-engine.js unpublish <slug>');
  const prisma = new PrismaClient();
  try {
    const res = await prisma.blogPost.updateMany({ where: { slug }, data: { isPublic: false } });
    console.log(`Unpublished ${res.count} post(s) with slug "${slug}".`);
  } finally {
    await prisma.$disconnect();
  }
}

(async () => {
  const cmd = process.argv[2] || 'plan';
  if (cmd === 'plan') await runPlan();
  else if (cmd === 'generate') await runGenerate(process.argv.includes('--dry-run'));
  else if (cmd === 'check') runGateTests();
  else if (cmd === 'unpublish') await runUnpublish(process.argv[3]);
  else {
    console.error('Unknown command:', cmd);
    process.exitCode = 1;
  }
})();
