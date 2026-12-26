import fs from 'fs';
import path from 'path';
import type { Metadata } from 'next';
import Link from 'next/link';
import styles from '../admin.module.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Auto Blog Content Calendar | Admin',
  robots: { index: false, follow: false },
};

function readJsonSafe(relPath: string, fallback: any) {
  try {
    const full = path.join(process.cwd(), relPath);
    if (!fs.existsSync(full)) return fallback;
    return JSON.parse(fs.readFileSync(full, 'utf8'));
  } catch {
    return fallback;
  }
}

export default async function AdminContentCalendarPage() {
  const config = readJsonSafe('seo/blog.config.json', { enabled: false, postsPerWeek: 3, publishDays: [] });
  const queue = readJsonSafe('seo/topic-queue.json', { totalTopics: 0, topics: [] });
  const calendar = readJsonSafe('seo/content-calendar.json', { updatedAt: null, entries: [] });

  const topics: any[] = queue.topics || [];
  const entries: any[] = calendar.entries || [];
  const publishedCount = topics.filter((t) => t.status === 'published').length;
  const scheduledCount = topics.filter((t) => t.status === 'scheduled').length;
  const quarantined = topics.filter((t) => t.status === 'quarantined');
  const killSwitchOff = process.env.BLOG_AUTOMATION_ENABLED === 'false' || !config.enabled;

  return (
    <div className={styles.adminContainer}>
      <header className={styles.adminHeader} style={{ textAlign: 'left', marginBottom: '1.75rem' }}>
        <h1>Auto Blog 12-Week Content Calendar</h1>
        <p>
          Cadence: <strong>{config.postsPerWeek} posts/week</strong> ({(config.publishDays || []).join(', ')} · {config.publishTime} {config.timezone}) · Status:{' '}
          <strong style={{ color: killSwitchOff ? '#dc2626' : '#15803d' }}>
            {killSwitchOff ? 'PAUSED (Kill Switch Active)' : 'ACTIVE'}
          </strong>
        </p>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem', marginBottom: '2rem' }}>
        <div className={styles.card}>
          <div style={{ fontSize: '0.8rem', opacity: 0.7 }}>Total Queued Topics</div>
          <div style={{ fontSize: '1.75rem', fontWeight: 700 }}>{queue.totalTopics || 0}</div>
        </div>
        <div className={styles.card}>
          <div style={{ fontSize: '0.8rem', opacity: 0.7 }}>Scheduled (12 Weeks)</div>
          <div style={{ fontSize: '1.75rem', fontWeight: 700 }}>{scheduledCount}</div>
        </div>
        <div className={styles.card}>
          <div style={{ fontSize: '0.8rem', opacity: 0.7 }}>Auto-Published</div>
          <div style={{ fontSize: '1.75rem', fontWeight: 700 }}>{publishedCount}</div>
        </div>
        <div className={styles.card}>
          <div style={{ fontSize: '0.8rem', opacity: 0.7 }}>Quarantined</div>
          <div style={{ fontSize: '1.75rem', fontWeight: 700, color: quarantined.length ? '#dc2626' : 'inherit' }}>
            {quarantined.length}
          </div>
        </div>
      </div>

      {quarantined.length > 0 && (
        <div className={styles.card} style={{ marginBottom: '2rem', borderColor: '#dc2626' }}>
          <h2 style={{ marginBottom: '0.75rem' }}>Quarantined Posts (Failed Quality Gates)</h2>
          {quarantined.map((q) => (
            <div key={q.id} style={{ padding: '0.6rem 0', borderBottom: '1px solid rgba(128,128,128,0.2)' }}>
              <strong>{q.workingTitle}</strong> — <span style={{ color: '#dc2626' }}>{q.quarantineReason}</span>
            </div>
          ))}
        </div>
      )}

      <div className={styles.card} style={{ overflowX: 'auto' }}>
        <h2 style={{ marginBottom: '1rem' }}>Upcoming 12-Week Schedule</h2>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem' }}>
          <thead>
            <tr style={{ textAlign: 'left', borderBottom: '1px solid rgba(128,128,128,0.25)' }}>
              <th style={{ padding: '0.65rem' }}>Week</th>
              <th style={{ padding: '0.65rem' }}>Date</th>
              <th style={{ padding: '0.65rem' }}>Working Title</th>
              <th style={{ padding: '0.65rem' }}>Keyword</th>
              <th style={{ padding: '0.65rem' }}>Type</th>
              <th style={{ padding: '0.65rem' }}>Target</th>
              <th style={{ padding: '0.65rem' }}>Status</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e, i) => (
              <tr key={`${e.publishDate}-${i}`} style={{ borderBottom: '1px solid rgba(128,128,128,0.12)' }}>
                <td style={{ padding: '0.6rem' }}>W{e.week}</td>
                <td style={{ padding: '0.6rem', whiteSpace: 'nowrap' }}>{e.publishDate}</td>
                <td style={{ padding: '0.6rem' }}>
                  {e.url ? <Link href={e.url}>{e.title}</Link> : e.title}
                </td>
                <td style={{ padding: '0.6rem' }}>{e.primaryKeyword}</td>
                <td style={{ padding: '0.6rem' }}>{e.contentType}</td>
                <td style={{ padding: '0.6rem' }}><code>{e.targetPage}</code></td>
                <td style={{ padding: '0.6rem', textTransform: 'uppercase', fontSize: '0.75rem', fontWeight: 600 }}>
                  {e.status}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
