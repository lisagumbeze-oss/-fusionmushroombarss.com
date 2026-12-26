import prisma from '@/lib/prisma';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { ChevronLeft, ArrowRight, Clock, Calendar, User } from 'lucide-react';
import Link from 'next/link';
import type { Metadata } from 'next';
import CommentForm from '@/components/CommentForm';
import RelatedLinksBand from '@/components/RelatedLinks/RelatedLinksBand';
import QuickAnswer from '@/components/QuickAnswer/QuickAnswer';
import { buildBlogQuickAnswer } from '@/lib/quick-answer';
import ShareBar from './ShareBar';
import styles from './post.module.css';

export const revalidate = 3600;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
    const { slug } = await params;
    const post = await (prisma as any).blogPost.findUnique({
        where: { slug, isPublic: true },
    });

    if (!post) {
        return { title: 'Post Not Found | Fusion Mushroom Bars' };
    }

    return {
        title: post.seoTitle || `${post.title} | Official Fusion Mushroom Bars`,
        description: post.seoDescription || post.excerpt || post.content.substring(0, 160),
        keywords: post.seoKeywords || undefined,
        alternates: {
            canonical: `https://fusionmushroombarss.com/blog/${slug}`,
        },
        openGraph: {
            title: post.seoTitle || post.title,
            description: post.seoDescription || post.excerpt || post.content.substring(0, 160),
            images: post.image ? [post.image] : [],
            type: 'article',
            publishedTime: post.createdAt.toISOString(),
            authors: ['Fusion Editorial Team'],
            tags: post.tags ? JSON.parse(post.tags) : [],
        },
    };
}

function estimateReadMinutes(html: string): number {
    const plain = (html || '').replace(/<[^>]+>/g, ' ').trim();
    const words = plain ? plain.split(/\s+/).length : 0;
    return Math.max(2, Math.round(words / 220));
}

export default async function BlogPost({ params }: { params: Promise<{ slug: string }> }) {
    const { slug } = await params;
    let post: any = null;

    try {
        post = await (prisma as any).blogPost.findUnique({
            where: { slug, isPublic: true },
            include: {
                comments: {
                    orderBy: { createdAt: 'desc' },
                },
            },
        });
    } catch (error) {
        console.error('[BlogPost] Database error:', error);
    }

    if (!post) notFound();

    let relatedPosts: any[] = [];
    try {
        relatedPosts = await (prisma as any).blogPost.findMany({
            where: { isPublic: true, slug: { not: slug } },
            take: 3,
            orderBy: { createdAt: 'desc' },
        });
    } catch {
        /* non-critical */
    }

    const publishedDate = new Date(post.createdAt).toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
    });
    const readMinutes = estimateReadMinutes(post.content);
    const articleUrl = `https://fusionmushroombarss.com/blog/${post.slug}`;

    let parsedTags: string[] = [];
    try {
        const t = post.tags ? JSON.parse(post.tags) : [];
        if (Array.isArray(t)) parsedTags = t;
    } catch {
        /* ignore malformed tags */
    }

    const jsonLd = {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'BlogPosting',
                headline: post.title,
                image: post.image?.startsWith('http')
                    ? post.image
                    : `https://fusionmushroombarss.com${post.image || '/images/blogs/blog-guide.jpg'}`,
                datePublished: post.createdAt.toISOString(),
                dateModified: post.updatedAt.toISOString(),
                author: {
                    '@type': 'Organization',
                    name: 'Fusion Mushroom Bars',
                    url: 'https://fusionmushroombarss.com',
                },
                publisher: { '@id': 'https://fusionmushroombarss.com/#organization' },
                description: post.excerpt || post.content.replace(/<[^>]+>/g, '').substring(0, 160),
                mainEntityOfPage: {
                    '@type': 'WebPage',
                    '@id': articleUrl,
                },
            },
            {
                '@type': 'BreadcrumbList',
                itemListElement: [
                    { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://fusionmushroombarss.com' },
                    { '@type': 'ListItem', position: 2, name: 'Journal', item: 'https://fusionmushroombarss.com/blog' },
                    { '@type': 'ListItem', position: 3, name: post.title, item: articleUrl },
                ],
            },
        ],
    };

    return (
        <div className={styles.postPage}>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
            />

            {/* Editorial Magazine Header */}
            <header className={styles.editorialHeader}>
                <nav className={styles.breadcrumbs} aria-label="Breadcrumb">
                    <Link href="/blog">
                        <ChevronLeft size={14} />
                        Journal
                    </Link>
                    <span aria-hidden="true">/</span>
                    <span>{post.category || 'Editorial'}</span>
                </nav>

                {post.category && (
                    <div>
                        <span className={styles.categoryTag}>{post.category}</span>
                    </div>
                )}

                <h1 className={styles.title}>{post.title}</h1>

                {post.excerpt && <p className={styles.leadExcerpt}>{post.excerpt}</p>}

                <div className={styles.bylineBar}>
                    <span className={styles.bylineItem}>
                        <User size={13} aria-hidden="true" />
                        <strong>{post.author || 'Fusion Editorial Team'}</strong>
                    </span>
                    <span className={styles.bylineItem}>
                        <Calendar size={13} aria-hidden="true" />
                        <time dateTime={post.createdAt.toISOString()}>{publishedDate}</time>
                    </span>
                    <span className={styles.bylineItem}>
                        <Clock size={13} aria-hidden="true" />
                        {readMinutes} min read
                    </span>
                </div>
            </header>

            {/* Framed Cover Image */}
            <div className={styles.coverWrap}>
                <div className={styles.coverFrame}>
                    <Image
                        src={post.image || '/images/blogs/blog-guide.jpg'}
                        alt={post.imageAlt || post.title}
                        fill
                        priority
                        className={styles.coverImage}
                    />
                </div>
            </div>

            {/* Article Reading Column */}
            <div className={styles.mainContent}>
                <QuickAnswer {...buildBlogQuickAnswer(post)} compact includeSchema />

                <article
                    className={styles.articleBody}
                    dangerouslySetInnerHTML={{ __html: post.content }}
                />

                {parsedTags.length > 0 && (
                    <div className={styles.tagRow}>
                        {parsedTags.map((tag) => (
                            <span key={tag} className={styles.tagPill}>
                                #{tag}
                            </span>
                        ))}
                    </div>
                )}

                <ShareBar title={post.title} url={articleUrl} />

                {/* Editorial Storefront CTA */}
                <aside className={styles.editorialCta}>
                    <div>
                        <span className={styles.editorialCtaEyebrow}>Official Fusion Collection</span>
                        <h3>Experience lab-tested Belgian craft</h3>
                        <p>
                            Explore our full line of precision-dosed chocolate bars, gummies, and
                            mix-and-match wholesale tiers.
                        </p>
                    </div>
                    <div className={styles.editorialCtaActions}>
                        <Link href="/shop" className={styles.ctaPrimary}>
                            Shop collection <ArrowRight size={15} />
                        </Link>
                        <Link href="/wholesale" className={styles.ctaSecondary}>
                            Wholesale (up to 30% off)
                        </Link>
                    </div>
                </aside>

                {/* Discussion */}
                <section className={styles.commentsSection}>
                    <span className={styles.sectionLabel}>Discussion</span>
                    <h2 className={styles.sectionTitle}>
                        Reader reflections ({post.comments?.length || 0})
                    </h2>

                    <div className={styles.commentList}>
                        {post.comments && post.comments.length > 0 ? (
                            post.comments.map((c: any) => (
                                <div key={c.id} className={styles.commentCard}>
                                    <div className={styles.commentHeader}>
                                        <div className={styles.commentAuthorWrap}>
                                            <span className={styles.commentAvatar} aria-hidden="true">
                                                {(c.name || 'F').slice(0, 1).toUpperCase()}
                                            </span>
                                            <span className={styles.commentAuthor}>{c.name}</span>
                                        </div>
                                        <time
                                            className={styles.commentDate}
                                            dateTime={new Date(c.createdAt).toISOString()}
                                        >
                                            {new Date(c.createdAt).toLocaleDateString('en-US', {
                                                month: 'short',
                                                day: 'numeric',
                                                year: 'numeric',
                                            })}
                                        </time>
                                    </div>
                                    <p className={styles.commentText}>{c.content}</p>
                                </div>
                            ))
                        ) : (
                            <div className={styles.noComments}>
                                No reflections yet. Share your thoughts below.
                            </div>
                        )}
                    </div>

                    <CommentForm blogPostId={post.id} />
                </section>
            </div>

            {/* Further Reading */}
            {relatedPosts.length > 0 && (
                <section className={styles.relatedSection}>
                    <div className={styles.relatedInner}>
                        <div className={styles.relatedHeader}>
                            <div>
                                <span className={styles.sectionLabel}>Continue reading</span>
                                <h2 className={styles.relatedTitle}>Further reading</h2>
                            </div>
                            <Link href="/blog" className={styles.viewAllLink}>
                                Journal archive <ArrowRight size={15} />
                            </Link>
                        </div>

                        <div className={styles.relatedGrid}>
                            {relatedPosts.map((rPost: any) => (
                                <Link
                                    key={rPost.id}
                                    href={`/blog/${rPost.slug}`}
                                    className={styles.relatedCard}
                                >
                                    <div className={styles.relatedImage}>
                                        <Image
                                            src={rPost.image || '/images/blogs/blog-guide.jpg'}
                                            alt={rPost.title}
                                            fill
                                            className={styles.relatedImg}
                                        />
                                    </div>
                                    <div className={styles.relatedContent}>
                                        <h3 className={styles.relatedCardTitle}>{rPost.title}</h3>
                                        <p className={styles.relatedCardExcerpt}>{rPost.excerpt}</p>
                                        <span className={styles.relatedLink}>
                                            Read article <ArrowRight size={13} />
                                        </span>
                                    </div>
                                </Link>
                            ))}
                        </div>
                    </div>
                </section>
            )}

            <RelatedLinksBand pagePath="/blog/[slug]" />
        </div>
    );
}
