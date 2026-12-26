'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import {
    Plus,
    Trash2,
    Edit,
    X,
    ArrowLeft,
    Image as ImageIcon,
    Calendar,
    Layers,
    CheckCircle2,
    Clock,
    Search,
    Copy,
    ExternalLink,
    Tag,
    Sparkles,
    Save,
} from 'lucide-react';
import MediaPicker from '@/components/admin/MediaPicker';
import RichTextEditor from '@/components/admin/RichTextEditor';
import styles from './blog-admin.module.css';

const DEFAULT_CATEGORIES = [
    'Guides & Reviews',
    'Wellness & Microdosing',
    'Safety',
    'Wellness',
    'Legal Guide',
    'Brand Story',
    'Product Launch',
    'Science & Research',
    'Community Stories',
    'Lifestyle',
];

export default function BlogManagement() {
    const [posts, setPosts] = useState<any[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [view, setView] = useState<'list' | 'editor'>('list');
    const [editingPost, setEditingPost] = useState<any>(null);
    const [isSaving, setIsSaving] = useState(false);

    // Form State
    const [formData, setFormData] = useState({
        title: '',
        excerpt: '',
        content: '',
        image: '',
        category: 'Guides & Reviews',
        tags: ['Fusion Bars'],
        isPublic: true,
        allowComments: true,
        targetKeyword: '',
        seoTitle: '',
        seoDescription: '',
        imageAlt: '',
    });
    const [tagInput, setTagInput] = useState('');
    const [isMediaPickerOpen, setIsMediaPickerOpen] = useState(false);
    const [mediaTarget, setMediaTarget] = useState<'featured' | 'content'>('featured');
    const editorRef = useRef<any>(null);

    // List Filtering State
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('All');
    const [statusFilter, setStatusFilter] = useState<'all' | 'live' | 'draft'>('all');
    const [currentPage, setCurrentPage] = useState(1);
    const postsPerPage = 10;

    useEffect(() => {
        fetchPosts();
    }, []);

    const fetchPosts = async () => {
        setIsLoading(true);
        setErrorMsg(null);
        try {
            const res = await fetch('/api/admin/blog', { cache: 'no-store' });
            if (!res.ok) throw new Error('Failed to load blog posts.');
            const data = await res.json();
            setPosts(Array.isArray(data) ? data : []);
        } catch (error: any) {
            console.error('Error fetching posts:', error);
            setErrorMsg(error?.message || 'Unable to fetch blog posts.');
        } finally {
            setIsLoading(false);
        }
    };

    // Dynamically build category pills from actual posts so every category works
    const categoryCounts = useMemo(() => {
        const map = new Map<string, number>();
        for (const post of posts) {
            const cat = (post.category || 'Uncategorized').trim();
            map.set(cat, (map.get(cat) || 0) + 1);
        }
        return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
    }, [posts]);

    const editorCategories = useMemo(() => {
        const set = new Set<string>(DEFAULT_CATEGORIES);
        for (const [cat] of categoryCounts) set.add(cat);
        if (formData.category) set.add(formData.category);
        return Array.from(set);
    }, [categoryCounts, formData.category]);

    const handleSubmit = async (publishOverride?: boolean) => {
        if (!formData.title.trim() || !formData.content.trim()) {
            alert('Title and Content are required.');
            return;
        }
        setIsSaving(true);
        const targetIsPublic = publishOverride !== undefined ? publishOverride : formData.isPublic;
        const method = editingPost ? 'PUT' : 'POST';
        const body = { ...formData, isPublic: targetIsPublic, id: editingPost?.id };

        try {
            const res = await fetch('/api/admin/blog', {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            if (res.ok) {
                await fetchPosts();
                setView('list');
                setEditingPost(null);
            } else {
                const errorData = await res.json();
                alert(`Error: ${errorData.error || 'Failed to save'}`);
            }
        } catch (error) {
            console.error('Submit error:', error);
            alert('Failed to save post.');
        } finally {
            setIsSaving(false);
        }
    };

    const handleDelete = async (id: string, e: React.MouseEvent) => {
        e.stopPropagation();
        if (!confirm('Are you sure you want to permanently delete this blog post?')) return;
        try {
            const res = await fetch(`/api/admin/blog?id=${id}`, { method: 'DELETE' });
            if (res.ok) fetchPosts();
        } catch {
            alert('Delete failed');
        }
    };

    const handleDuplicate = async (post: any, e: React.MouseEvent) => {
        e.stopPropagation();
        let parsedTags: string[] = [];
        try {
            parsedTags = typeof post.tags === 'string' ? JSON.parse(post.tags) : post.tags || [];
        } catch {
            parsedTags = [];
        }
        const body = {
            ...post,
            id: undefined,
            slug: undefined,
            title: `${post.title} (Copy)`,
            tags: parsedTags,
            isPublic: false,
        };
        setIsSaving(true);
        try {
            const res = await fetch('/api/admin/blog', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            if (res.ok) fetchPosts();
        } catch {
            console.error('Duplicate failed');
        } finally {
            setIsSaving(false);
        }
    };

    const openEditor = (post: any = null) => {
        if (post) {
            setEditingPost(post);
            let parsedTags = ['Fusion Bars'];
            try {
                if (typeof post.tags === 'string') parsedTags = JSON.parse(post.tags);
                else if (Array.isArray(post.tags)) parsedTags = post.tags;
            } catch {}

            setFormData({
                title: post.title || '',
                excerpt: post.excerpt || '',
                content: post.content || '',
                image: post.image || '',
                category: post.category || 'Guides & Reviews',
                tags: parsedTags,
                isPublic: post.isPublic ?? true,
                allowComments: post.allowComments ?? true,
                targetKeyword: post.targetKeyword || '',
                seoTitle: post.seoTitle || '',
                seoDescription: post.seoDescription || '',
                imageAlt: post.imageAlt || '',
            });
        } else {
            setEditingPost(null);
            setFormData({
                title: '',
                excerpt: '',
                content: '',
                image: '',
                category: 'Guides & Reviews',
                tags: ['Fusion Bars'],
                isPublic: false,
                allowComments: true,
                targetKeyword: '',
                seoTitle: '',
                seoDescription: '',
                imageAlt: '',
            });
        }
        setView('editor');
    };

    const addTag = () => {
        const clean = tagInput.trim();
        if (clean && !formData.tags.includes(clean)) {
            setFormData({ ...formData, tags: [...formData.tags, clean] });
            setTagInput('');
        }
    };

    const removeTag = (tag: string) => {
        setFormData({ ...formData, tags: formData.tags.filter((t) => t !== tag) });
    };

    const handleMediaSelect = (url: string) => {
        if (mediaTarget === 'featured') {
            setFormData({ ...formData, image: url });
        } else {
            editorRef.current?.insertImage(url);
        }
        setIsMediaPickerOpen(false);
    };

    // --- LIST VIEW ---
    if (view === 'list') {
        const publicPosts = posts.filter((p) => p.isPublic).length;
        const drafts = posts.filter((p) => !p.isPublic).length;

        const filtered = posts.filter((post) => {
            const q = searchQuery.trim().toLowerCase();
            const matchesSearch =
                !q ||
                post.title?.toLowerCase().includes(q) ||
                post.excerpt?.toLowerCase().includes(q) ||
                post.slug?.toLowerCase().includes(q) ||
                post.category?.toLowerCase().includes(q);

            const matchesCategory =
                selectedCategory === 'All' ||
                (post.category || 'Uncategorized').trim() === selectedCategory;

            const matchesStatus =
                statusFilter === 'all' ||
                (statusFilter === 'live' && post.isPublic) ||
                (statusFilter === 'draft' && !post.isPublic);

            return matchesSearch && matchesCategory && matchesStatus;
        });

        const totalPages = Math.max(1, Math.ceil(filtered.length / postsPerPage));
        const safePage = Math.min(currentPage, totalPages);
        const startIndex = (safePage - 1) * postsPerPage;
        const paginated = filtered.slice(startIndex, startIndex + postsPerPage);

        return (
            <div className={styles.page}>
                {/* Header */}
                <header className={styles.header}>
                    <div className={styles.headerTitleGroup}>
                        <span className={styles.eyebrow}>
                            <Sparkles size={13} /> Fusion CMS
                        </span>
                        <h1 className={styles.title}>Content Library</h1>
                        <p className={styles.subtitle}>
                            Manage, refine, and publish your brand stories and SEO guides.
                        </p>
                    </div>

                    <div className={styles.headerActions}>
                        <Link href="/admin/calendar" className={styles.secondaryBtn}>
                            <Calendar size={15} />
                            Editorial Calendar
                        </Link>
                        <Link href="/blog" target="_blank" className={styles.secondaryBtn}>
                            <ExternalLink size={15} />
                            View Live Blog
                        </Link>
                        <button
                            type="button"
                            onClick={() => openEditor()}
                            className={styles.primaryBtn}
                        >
                            <Plus size={16} />
                            Create New Post
                        </button>
                    </div>
                </header>

                {/* Stats Row */}
                <section className={styles.statsGrid}>
                    <div className={styles.statCard}>
                        <div className={`${styles.statIcon} ${styles.statIconPurple}`}>
                            <Layers size={20} />
                        </div>
                        <div>
                            <p className={styles.statLabel}>Total Posts</p>
                            <p className={styles.statValue}>{posts.length}</p>
                        </div>
                    </div>

                    <div className={styles.statCard}>
                        <div className={`${styles.statIcon} ${styles.statIconGreen}`}>
                            <CheckCircle2 size={20} />
                        </div>
                        <div>
                            <p className={styles.statLabel}>Published</p>
                            <p className={styles.statValue}>{publicPosts}</p>
                        </div>
                    </div>

                    <div className={styles.statCard}>
                        <div className={`${styles.statIcon} ${styles.statIconAmber}`}>
                            <Clock size={20} />
                        </div>
                        <div>
                            <p className={styles.statLabel}>Drafts</p>
                            <p className={styles.statValue}>{drafts}</p>
                        </div>
                    </div>

                    <div className={styles.statCard}>
                        <div className={`${styles.statIcon} ${styles.statIconBlue}`}>
                            <Tag size={20} />
                        </div>
                        <div>
                            <p className={styles.statLabel}>Categories</p>
                            <p className={styles.statValue}>{categoryCounts.length}</p>
                        </div>
                    </div>
                </section>

                {/* Search + Status + Dynamic Category Filters */}
                <section className={styles.toolbar}>
                    <div className={styles.toolbarTop}>
                        <div className={styles.searchWrap}>
                            <Search size={16} className={styles.searchIcon} />
                            <input
                                type="text"
                                className={styles.searchInput}
                                placeholder="Search title, excerpt, slug, or category..."
                                value={searchQuery}
                                onChange={(e) => {
                                    setSearchQuery(e.target.value);
                                    setCurrentPage(1);
                                }}
                            />
                        </div>

                        <div className={styles.statusToggleGroup}>
                            {(
                                [
                                    { id: 'all', label: `All (${posts.length})` },
                                    { id: 'live', label: `Live (${publicPosts})` },
                                    { id: 'draft', label: `Drafts (${drafts})` },
                                ] as const
                            ).map((tab) => (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => {
                                        setStatusFilter(tab.id);
                                        setCurrentPage(1);
                                    }}
                                    className={`${styles.statusToggle} ${
                                        statusFilter === tab.id ? styles.statusToggleActive : ''
                                    }`}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className={styles.categoryRow}>
                        <button
                            type="button"
                            onClick={() => {
                                setSelectedCategory('All');
                                setCurrentPage(1);
                            }}
                            className={`${styles.categoryPill} ${
                                selectedCategory === 'All' ? styles.categoryPillActive : ''
                            }`}
                        >
                            <span>All Categories</span>
                            <span className={styles.pillCount}>{posts.length}</span>
                        </button>
                        {categoryCounts.map(([cat, count]) => (
                            <button
                                key={cat}
                                type="button"
                                onClick={() => {
                                    setSelectedCategory(cat);
                                    setCurrentPage(1);
                                }}
                                className={`${styles.categoryPill} ${
                                    selectedCategory === cat ? styles.categoryPillActive : ''
                                }`}
                            >
                                <span>{cat}</span>
                                <span className={styles.pillCount}>{count}</span>
                            </button>
                        ))}
                    </div>
                </section>

                {/* Table Card */}
                <section className={styles.tableCard}>
                    {isLoading ? (
                        <div className={styles.stateBox}>
                            <div className={styles.spinner} />
                            <p>Loading your blog posts...</p>
                        </div>
                    ) : errorMsg ? (
                        <div className={styles.stateBox}>
                            <p style={{ color: '#fca5a5' }}>{errorMsg}</p>
                            <button type="button" onClick={fetchPosts} className={styles.secondaryBtn}>
                                Try Again
                            </button>
                        </div>
                    ) : filtered.length === 0 ? (
                        <div className={styles.stateBox}>
                            <Layers size={36} />
                            <p style={{ color: '#ffffff', fontWeight: 700, margin: 0 }}>
                                {posts.length === 0 ? 'No blog posts yet' : 'No matching posts found'}
                            </p>
                            <p style={{ margin: 0, fontSize: '0.86rem' }}>
                                {posts.length === 0
                                    ? 'Create your first article to start publishing.'
                                    : 'Try clearing your search or selecting another category.'}
                            </p>
                            {posts.length > 0 ? (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSearchQuery('');
                                        setSelectedCategory('All');
                                        setStatusFilter('all');
                                    }}
                                    className={styles.secondaryBtn}
                                >
                                    Reset Filters
                                </button>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => openEditor()}
                                    className={styles.primaryBtn}
                                >
                                    <Plus size={15} /> Create First Post
                                </button>
                            )}
                        </div>
                    ) : (
                        <>
                            <div className={styles.tableWrap}>
                                <table className={styles.table}>
                                    <thead>
                                        <tr>
                                            <th>Post Detail</th>
                                            <th>Category</th>
                                            <th>Published</th>
                                            <th>Status</th>
                                            <th>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {paginated.map((post) => (
                                            <tr key={post.id} onClick={() => openEditor(post)}>
                                                <td>
                                                    <div className={styles.postCell}>
                                                        <div className={styles.thumb}>
                                                            {post.image ? (
                                                                <img src={post.image} alt={post.title} loading="lazy" />
                                                            ) : (
                                                                <ImageIcon size={20} />
                                                            )}
                                                        </div>
                                                        <div className={styles.postMeta}>
                                                            <p className={styles.postTitle}>{post.title}</p>
                                                            <p className={styles.postExcerpt}>
                                                                {post.excerpt || 'No excerpt provided.'}
                                                            </p>
                                                            <p className={styles.postSlug}>/blog/{post.slug}</p>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td>
                                                    <span className={styles.categoryBadge}>
                                                        {post.category || 'Uncategorized'}
                                                    </span>
                                                </td>
                                                <td>
                                                    <span className={styles.dateCell}>
                                                        <Calendar size={14} color="#a855f7" />
                                                        {new Date(post.createdAt).toLocaleDateString('en-US', {
                                                            month: 'short',
                                                            day: 'numeric',
                                                            year: 'numeric',
                                                        })}
                                                    </span>
                                                </td>
                                                <td>
                                                    <span
                                                        className={`${styles.statusBadge} ${
                                                            post.isPublic ? styles.statusLive : styles.statusDraft
                                                        }`}
                                                    >
                                                        <span className={styles.statusDot} />
                                                        {post.isPublic ? 'Live' : 'Draft'}
                                                    </span>
                                                </td>
                                                <td>
                                                    <div className={styles.actionsCell}>
                                                        {post.isPublic && post.slug && (
                                                            <a
                                                                href={`/blog/${post.slug}`}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                onClick={(e) => e.stopPropagation()}
                                                                className={styles.iconBtn}
                                                                title="View live post"
                                                            >
                                                                <ExternalLink size={15} />
                                                            </a>
                                                        )}
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                openEditor(post);
                                                            }}
                                                            className={styles.iconBtn}
                                                            title="Edit post"
                                                        >
                                                            <Edit size={15} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={(e) => handleDuplicate(post, e)}
                                                            className={styles.iconBtn}
                                                            title="Duplicate as draft"
                                                        >
                                                            <Copy size={15} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={(e) => handleDelete(post.id, e)}
                                                            className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
                                                            title="Delete post"
                                                        >
                                                            <Trash2 size={15} />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            <div className={styles.paginationBar}>
                                <p className={styles.paginationInfo}>
                                    Showing {startIndex + 1}–{Math.min(startIndex + postsPerPage, filtered.length)} of{' '}
                                    {filtered.length} {filtered.length === 1 ? 'post' : 'posts'}
                                </p>
                                {totalPages > 1 && (
                                    <div className={styles.paginationBtns}>
                                        <button
                                            type="button"
                                            disabled={safePage <= 1}
                                            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                            className={styles.secondaryBtn}
                                        >
                                            Previous
                                        </button>
                                        <button
                                            type="button"
                                            disabled={safePage >= totalPages}
                                            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                                            className={styles.secondaryBtn}
                                        >
                                            Next
                                        </button>
                                    </div>
                                )}
                            </div>
                        </>
                    )}
                </section>
            </div>
        );
    }

    // --- EDITOR VIEW ---
    return (
        <div className={styles.page}>
            <header className={styles.editorHeader}>
                <div className={styles.editorHeaderLeft}>
                    <button
                        type="button"
                        onClick={() => setView('list')}
                        className={styles.secondaryBtn}
                    >
                        <ArrowLeft size={16} /> Back to Library
                    </button>
                    <div>
                        <h1 className={styles.title} style={{ fontSize: '1.35rem' }}>
                            {editingPost ? 'Edit Post' : 'Create New Post'}
                        </h1>
                        {editingPost?.slug && (
                            <p className={styles.postSlug} style={{ marginTop: 2 }}>
                                /blog/{editingPost.slug}
                            </p>
                        )}
                    </div>
                </div>

                <div className={styles.headerActions}>
                    <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => handleSubmit(false)}
                        className={styles.secondaryBtn}
                    >
                        <Save size={15} /> Save Draft
                    </button>
                    <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => handleSubmit(true)}
                        className={styles.primaryBtn}
                    >
                        <CheckCircle2 size={15} />
                        {isSaving ? 'Saving...' : 'Publish Post'}
                    </button>
                </div>
            </header>

            <div className={styles.editorGrid}>
                <div className={styles.editorMain}>
                    <div className={styles.field}>
                        <label className={styles.fieldLabel}>Post Title</label>
                        <input
                            className={styles.titleInput}
                            placeholder="Enter a clear, compelling title..."
                            value={formData.title}
                            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                        />
                    </div>

                    <div className={styles.field}>
                        <label className={styles.fieldLabel}>Article Content</label>
                        <div className={styles.richEditorShell}>
                            <RichTextEditor
                                ref={editorRef}
                                content={formData.content}
                                onChange={(content) => setFormData({ ...formData, content })}
                                onImageClick={() => {
                                    setMediaTarget('content');
                                    setIsMediaPickerOpen(true);
                                }}
                            />
                        </div>
                    </div>

                    <div className={styles.field}>
                        <label className={styles.fieldLabel}>Excerpt / Summary</label>
                        <textarea
                            rows={3}
                            className={styles.textarea}
                            placeholder="Short 1–2 sentence summary shown on the blog index and search cards..."
                            value={formData.excerpt}
                            onChange={(e) => setFormData({ ...formData, excerpt: e.target.value })}
                        />
                    </div>
                </div>

                <aside className={styles.editorSidebar}>
                    <div className={styles.panel}>
                        <h3 className={styles.panelTitle}>Publication Details</h3>

                        <div className={styles.field}>
                            <label className={styles.fieldLabel}>Featured Image</label>
                            <div
                                className={styles.coverDropzone}
                                onClick={() => {
                                    setMediaTarget('featured');
                                    setIsMediaPickerOpen(true);
                                }}
                            >
                                {formData.image ? (
                                    <img src={formData.image} alt="Featured cover" />
                                ) : (
                                    <>
                                        <ImageIcon size={24} />
                                        <span>Click to choose featured image</span>
                                    </>
                                )}
                            </div>
                        </div>

                        <div className={styles.field}>
                            <label className={styles.fieldLabel}>Category</label>
                            <select
                                className={styles.select}
                                value={formData.category}
                                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                            >
                                {editorCategories.map((c) => (
                                    <option key={c} value={c}>
                                        {c}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className={styles.field}>
                            <label className={styles.fieldLabel}>Tags (press Enter to add)</label>
                            {formData.tags.length > 0 && (
                                <div className={styles.tagList}>
                                    {formData.tags.map((t) => (
                                        <span key={t} className={styles.tagChip}>
                                            {t}
                                            <button
                                                type="button"
                                                onClick={() => removeTag(t)}
                                                className={styles.tagRemove}
                                                aria-label={`Remove ${t}`}
                                            >
                                                <X size={12} />
                                            </button>
                                        </span>
                                    ))}
                                </div>
                            )}
                            <input
                                className={styles.input}
                                placeholder="Add a tag..."
                                value={tagInput}
                                onChange={(e) => setTagInput(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        addTag();
                                    }
                                }}
                            />
                        </div>

                        <div
                            className={styles.toggleRow}
                            onClick={() => setFormData({ ...formData, isPublic: !formData.isPublic })}
                        >
                            <div>
                                <div className={styles.fieldLabel}>Public Post</div>
                                <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>Visible on /blog</div>
                            </div>
                            <button
                                type="button"
                                className={`${styles.toggleSwitch} ${formData.isPublic ? styles.toggleSwitchOn : ''}`}
                                aria-pressed={formData.isPublic}
                            >
                                <span className={styles.toggleKnob} />
                            </button>
                        </div>

                        <div
                            className={styles.toggleRow}
                            onClick={() =>
                                setFormData({ ...formData, allowComments: !formData.allowComments })
                            }
                        >
                            <div>
                                <div className={styles.fieldLabel}>Allow Comments</div>
                                <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>Enable reader discussion</div>
                            </div>
                            <button
                                type="button"
                                className={`${styles.toggleSwitch} ${
                                    formData.allowComments ? styles.toggleSwitchOn : ''
                                }`}
                                aria-pressed={formData.allowComments}
                            >
                                <span className={styles.toggleKnob} />
                            </button>
                        </div>
                    </div>

                    <div className={styles.panel}>
                        <h3 className={styles.panelTitle}>SEO Configuration</h3>
                        <div className={styles.field}>
                            <label className={styles.fieldLabel}>Meta Title</label>
                            <input
                                className={styles.input}
                                placeholder="Title for search results..."
                                value={formData.seoTitle}
                                onChange={(e) => setFormData({ ...formData, seoTitle: e.target.value })}
                            />
                        </div>
                        <div className={styles.field}>
                            <label className={styles.fieldLabel}>Meta Description</label>
                            <textarea
                                rows={3}
                                className={styles.textarea}
                                placeholder="Description for search results..."
                                value={formData.seoDescription}
                                onChange={(e) =>
                                    setFormData({ ...formData, seoDescription: e.target.value })
                                }
                            />
                        </div>
                    </div>
                </aside>
            </div>

            <MediaPicker
                isOpen={isMediaPickerOpen}
                onClose={() => setIsMediaPickerOpen(false)}
                onSelect={handleMediaSelect}
            />
        </div>
    );
}
