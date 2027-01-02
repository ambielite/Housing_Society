import { useEffect, useMemo, useRef, useState } from 'react'
import { Bell, CheckCircle2, Eye, FileText, ImagePlus, Mail, Plus, Send, Users, X } from 'lucide-react'
import DashboardLayout from '../../layouts/DashboardLayout.jsx'
import { getAdminSession, signOutAdmin } from '../../lib/adminAuth.js'
import { formatAdminDate } from '../../lib/adminDashboardData.js'
import { BlogRichTextEditor, getBlogContentText } from '../../components/BlogRichText.jsx'
import { createBlog, createWebsiteResident, deleteBlog, deleteWebsiteEnquiry, deleteWebsiteResident, getAdminBlogs, getAdminEnquiries, getAdminWebsiteResidents, getWebsiteAssetUrl, updateBlog, updateWebsiteEnquiry, updateWebsiteResident, uploadWebsiteBlogAsset } from '../../lib/websiteContentApi.js'
import ResidentManagement from './ResidentManagement.jsx'

function StatusBadge({ status }) {
  return <span className={`admin-status-badge status-${status.toLowerCase()}`}>{status}</span>
}

function Overview({ posts, enquiries, openEnquiries }) {
  const published = posts.filter((post) => post.status === 'published').length
  const drafts = posts.length - published
  const newEnquiries = enquiries.filter((enquiry) => enquiry.status === 'New').length
  const latest = [...enquiries].sort((a, b) => new Date(b.receivedAt) - new Date(a.receivedAt)).slice(0, 5)
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date()
    date.setDate(date.getDate() - (6 - index))
    const count = enquiries.filter((enquiry) => new Date(enquiry.receivedAt).toDateString() === date.toDateString()).length
    return { label: new Intl.DateTimeFormat('en-IN', { weekday: 'short' }).format(date), count }
  })
  const maxCount = Math.max(1, ...days.map((day) => day.count))
  const stats = [
    { label: 'Total blog posts', value: posts.length, Icon: FileText, detail: `${published} published` },
    { label: 'Published posts', value: published, Icon: CheckCircle2, detail: 'Visible on the website' },
    { label: 'Draft posts', value: drafts, Icon: Send, detail: 'Not published yet' },
    { label: 'New enquiries', value: newEnquiries, Icon: Bell, detail: 'Awaiting follow-up' },
  ]

  return (
    <>
      <div className="admin-kpi-grid">
        {stats.map(({ label, value, Icon, detail }) => <article className="admin-kpi-card" key={label}><span className="admin-kpi-icon"><Icon size={20} /></span><div><strong>{value}</strong><span>{label}</span></div><small>{detail}</small></article>)}
      </div>
      <div className="admin-overview-grid">
        <section className="admin-panel admin-chart-panel">
          <div className="admin-panel-heading"><div><h2>Enquiries</h2><p>Received during the last 7 days</p></div><button className="admin-text-button" type="button" onClick={openEnquiries}>View enquiries</button></div>
          <div className="admin-chart" role="img" aria-label="Enquiries received over the last seven days">
            {days.map((day, index) => <div className="admin-chart-day" key={`${day.label}-${index}`}><b>{day.count}</b><span className="admin-chart-track"><i style={{ height: `${Math.max(7, (day.count / maxCount) * 100)}%` }} /></span><small>{day.label}</small></div>)}
          </div>
        </section>
        <section className="admin-panel">
          <div className="admin-panel-heading"><div><h2>Latest enquiries</h2><p>Most recently received</p></div><button className="admin-text-button" type="button" onClick={openEnquiries}>View all</button></div>
          <div className="admin-latest-list">
            {latest.map((enquiry) => <button className="admin-latest-row" type="button" key={enquiry.id} onClick={openEnquiries}><span className="admin-person-avatar">{enquiry.name.slice(0, 1)}</span><span className="admin-latest-details"><b>{enquiry.name}</b><small>{enquiry.society} · {enquiry.reason}</small></span><StatusBadge status={enquiry.status} /></button>)}
            {!latest.length && <p className="admin-empty-state">No enquiries yet.</p>}
          </div>
        </section>
      </div>
      <section className="admin-shortcuts">
        <button type="button" onClick={() => setSection('blogs')}><span><FileText size={19} /></span><b>Manage blog posts</b><small>Create, edit, and publish website articles</small></button>
        <button type="button" onClick={() => setSection('enquiries')}><span><Users size={19} /></span><b>Review enquiries</b><small>Follow up on society demo requests</small></button>
      </section>
    </>
  )
}

function BlogEditor({ post, onClose, onSave }) {
  const [title, setTitle] = useState(post?.title || '')
  const [slug, setSlug] = useState(post?.slug || '')
  const [slugEdited, setSlugEdited] = useState(Boolean(post?.slug))
  const [seoTitle, setSeoTitle] = useState(post?.seoTitle || post?.title || '')
  const [metaDescription, setMetaDescription] = useState(post?.metaDescription || '')
  const [socialTitle, setSocialTitle] = useState(post?.socialTitle || '')
  const [socialDescription, setSocialDescription] = useState(post?.socialDescription || '')
  const [category, setCategory] = useState(post?.category || 'Community')
  const [imageUrl, setImageUrl] = useState(post?.imageUrl || '')
  const [coverFile, setCoverFile] = useState(null)
  const [coverPreview, setCoverPreview] = useState('')
  const [coverUploading, setCoverUploading] = useState(false)
  const [author, setAuthor] = useState(post?.author || 'ShubhaNivas Team')
  const [content, setContent] = useState(post?.content || '')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!coverFile || coverFile.type === 'application/pdf') {
      setCoverPreview('')
      return undefined
    }
    const previewUrl = URL.createObjectURL(coverFile)
    setCoverPreview(previewUrl)
    return () => URL.revokeObjectURL(previewUrl)
  }, [coverFile])

  const makeSlug = (value) => value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 220).replace(/-+$/g, '')

  const submit = async (status) => {
    if (title.trim().length < 5) return setError('Title must contain at least 5 characters.')
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return setError('Add a URL slug using lowercase letters, numbers, and hyphens.')
    if (seoTitle.trim().length > 70) return setError('SEO title must be 70 characters or fewer.')
    if (metaDescription.trim().length > 160) return setError('Meta description must be 160 characters or fewer.')
    if (getBlogContentText(content).length < 20) return setError('Content must contain at least 20 characters.')
    let savedImageUrl = imageUrl.trim()
    if (coverFile) {
      setCoverUploading(true)
      setError('')
      try {
        const uploadedAsset = await uploadWebsiteBlogAsset(coverFile)
        savedImageUrl = uploadedAsset.url
        setImageUrl(savedImageUrl)
        setCoverFile(null)
      } catch (uploadError) {
        setError(uploadError.message || 'Could not upload this file.')
        setCoverUploading(false)
        return
      }
      setCoverUploading(false)
    }
    onSave({ title: title.trim(), slug, seoTitle: seoTitle.trim(), metaDescription: metaDescription.trim(), socialTitle: socialTitle.trim(), socialDescription: socialDescription.trim(), category, imageUrl: savedImageUrl, author: author.trim() || 'ShubhaNivas Team', content: content.trim(), status })
  }

  return (
    <div className="admin-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="admin-modal" role="dialog" aria-modal="true" aria-labelledby="blog-editor-title">
        <header><div><span className="feature-eyebrow">Blog management</span><h2 id="blog-editor-title">{post ? 'Edit post' : 'Create a blog post'}</h2></div><button className="admin-icon-button" type="button" aria-label="Close" onClick={onClose}>×</button></header>
        <label>Title<input autoFocus value={title} maxLength={180} placeholder="Add a clear, descriptive title" onChange={(event) => { const nextTitle = event.target.value; setTitle(nextTitle); if (!slugEdited) setSlug(makeSlug(nextTitle)); if (!seoTitle || seoTitle === title) setSeoTitle(nextTitle) }} /></label>
        <label>URL slug<input value={slug} maxLength={220} placeholder="society-maintenance-guide" onChange={(event) => { setSlug(makeSlug(event.target.value)); setSlugEdited(true) }} /><small className="admin-field-hint">Short, readable URL made from lowercase letters, numbers, and hyphens.</small></label>
        <details className="blog-seo-guidance"><summary>SEO writing tips</summary><ul><li>Use a unique, clear title that accurately describes the article.</li><li>Write a concise description that helps readers decide whether to open the article.</li><li>Use relevant headings, original article content, and a representative cover image.</li><li>Google may choose a different title or search snippet based on the page and search query.</li></ul><a href="https://developers.google.com/search/docs/fundamentals/seo-starter-guide" target="_blank" rel="noreferrer">Google Search Central SEO guide</a></details>
        <label>SEO title<input value={seoTitle} maxLength={70} placeholder="Search result title (up to 70 characters)" onChange={(event) => setSeoTitle(event.target.value)} /><small className="admin-field-hint">{seoTitle.length}/70 characters. Defaults to the blog title.</small></label>
        <label>Meta description<textarea rows={3} value={metaDescription} maxLength={160} placeholder="Briefly describe this article for search results" onChange={(event) => setMetaDescription(event.target.value)} /><small className="admin-field-hint">{metaDescription.length}/160 characters. If empty, a short description is generated from the article.</small></label>
        <label>Social share title<input value={socialTitle} maxLength={100} placeholder="Optional title for social link previews" onChange={(event) => setSocialTitle(event.target.value)} /><small className="admin-field-hint">{socialTitle.length}/100 characters. Defaults to the SEO title.</small></label>
        <label>Social share description<textarea rows={3} value={socialDescription} maxLength={200} placeholder="Optional description shown when this article is shared" onChange={(event) => setSocialDescription(event.target.value)} /><small className="admin-field-hint">{socialDescription.length}/200 characters. Defaults to the meta description.</small></label>
        <label>Category<select value={category} onChange={(event) => setCategory(event.target.value)}>{['Safety', 'Rules', 'Finance', 'Community', 'Technology'].map((item) => <option key={item}>{item}</option>)}</select></label>
        <div className="admin-cover-upload-field">
          <label htmlFor="blog-cover-file">Cover image or PDF</label>
          <label className="admin-cover-upload-control" htmlFor="blog-cover-file"><ImagePlus size={19} /><span>{coverFile ? coverFile.name : 'Choose a PDF, JPG, JPEG, PNG, or WEBP file'}</span><input id="blog-cover-file" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" onChange={(event) => { const file = event.target.files?.[0] || null; if (file && file.size > 10 * 1024 * 1024) { setError('Choose a file smaller than 10 MB.'); event.target.value = ''; return } setCoverFile(file); setImageUrl(''); setError('') }} /></label>
          <small className="admin-field-hint">Maximum file size: 10 MB. Image files appear as the blog cover; PDFs appear as an attachment link.</small>
          <label className="admin-cover-url-label">Or use an existing image or PDF URL<input type="text" value={imageUrl} placeholder="https://example.com/blog-cover.jpg" onChange={(event) => { setImageUrl(event.target.value); setCoverFile(null) }} /></label>
          {coverFile && coverFile.type === 'application/pdf' && <div className="admin-cover-file-preview"><FileText size={19} /><span>{coverFile.name}</span></div>}
          {!coverFile && imageUrl && (/\.pdf(?:$|[?#])/i.test(imageUrl)
            ? <a className="admin-cover-file-preview" href={getWebsiteAssetUrl(imageUrl)} target="_blank" rel="noreferrer"><FileText size={19} /><span>Open attached PDF</span></a>
            : <img className="admin-cover-image-preview" src={getWebsiteAssetUrl(imageUrl)} alt="Blog cover preview" />)}
          {coverPreview && <img className="admin-cover-image-preview" src={coverPreview} alt="Selected blog cover preview" />}
          {coverFile && <button className="admin-cover-remove-button" type="button" onClick={() => { setCoverFile(null); setCoverPreview('') }}><X size={15} /> Remove selected file</button>}
        </div>
        <label>Author<input value={author} maxLength={80} placeholder="ShubhaNivas Team" onChange={(event) => setAuthor(event.target.value)} /></label>
        <label>Article content<BlogRichTextEditor value={content} onChange={setContent} /></label>
        {error && <p className="admin-form-error" role="alert">{error}</p>}
        <footer><button className="admin-secondary-button" type="button" onClick={onClose} disabled={coverUploading}>Cancel</button><button className="admin-secondary-button" type="button" onClick={() => submit('draft')} disabled={coverUploading}>{coverUploading ? 'Uploading file…' : 'Save draft'}</button><button className="admin-primary-button" type="button" onClick={() => submit('published')} disabled={coverUploading}>{coverUploading ? 'Uploading file…' : post?.status === 'published' ? 'Update post' : 'Publish now'}</button></footer>
      </section>
    </div>
  )
}

function BlogManagement({ posts, onSavePost, onChangePostStatus, onDeletePost, query, notify }) {
  const [filter, setFilter] = useState('all')
  const [editorPost, setEditorPost] = useState(undefined)
  const filtered = posts.filter((post) => (filter === 'all' || post.status === filter) && `${post.title} ${post.category}`.toLowerCase().includes(query.toLowerCase())).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))

  const savePost = async (values) => {
    try {
      await onSavePost(editorPost, values)
      setEditorPost(undefined)
      notify(values.status === 'published' ? 'Blog post published.' : 'Draft saved.')
    } catch (error) { notify(error.message) }
  }

  const toggleStatus = async (post) => {
    const status = post.status === 'draft' ? 'published' : 'draft'
    try {
      await onChangePostStatus(post, status)
      notify(status === 'published' ? 'Blog post published.' : 'Post moved to drafts.')
    } catch (error) { notify(error.message) }
  }

  const deletePost = async (post) => {
    if (!window.confirm(`Delete “${post.title}”?`)) return
    try {
      await onDeletePost(post)
      notify('Blog post deleted.')
    } catch (error) { notify(error.message) }
  }

  return <>
    <div className="admin-list-toolbar"><div className="admin-filter-pills">{[['all', 'All posts'], ['published', 'Published'], ['draft', 'Drafts']].map(([key, label]) => <button type="button" key={key} className={filter === key ? 'is-active' : ''} onClick={() => setFilter(key)}>{label}</button>)}</div><button className="admin-primary-button" type="button" onClick={() => setEditorPost(null)}><Plus size={17} />New post</button></div>
    <section className="admin-panel admin-table-panel"><div className="admin-table-scroll"><table className="admin-table blog-table"><colgroup>{Array.from({ length: 5 }, (_, index) => <col key={index} style={{ width: '20%' }} />)}</colgroup><thead><tr><th>Post</th><th>Category</th><th>Status</th><th>Updated</th><th>Actions</th></tr></thead><tbody>{filtered.map((post) => <tr key={post.id}><td><div className="admin-post-title"><span>{post.category === 'Safety' ? '🛡️' : post.category === 'Finance' ? '💳' : '📝'}</span><b>{post.title}</b></div></td><td>{post.category}</td><td><StatusBadge status={post.status} /></td><td>{formatAdminDate(post.updatedAt)}</td><td><div className="admin-row-actions"><button type="button" onClick={() => setEditorPost(post)}>Edit</button><button type="button" onClick={() => toggleStatus(post)}>{post.status === 'draft' ? 'Publish' : 'Unpublish'}</button><button className="is-danger" type="button" onClick={() => deletePost(post)}>Delete</button></div></td></tr>)}{!filtered.length && <tr><td colSpan="5" className="admin-table-empty">No posts match this filter.</td></tr>}</tbody></table></div></section>
    {editorPost !== undefined && <BlogEditor post={editorPost} onClose={() => setEditorPost(undefined)} onSave={savePost} />}
  </>
}

function EnquiryDetails({ enquiry, onClose, onSave, onDelete }) {
  const [status, setStatus] = useState(enquiry.status)
  const [notes, setNotes] = useState(enquiry.notes || '')
  return <div className="admin-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="admin-modal admin-enquiry-modal" role="dialog" aria-modal="true" aria-labelledby="enquiry-title"><header><div><span className="feature-eyebrow">Society enquiry</span><h2 id="enquiry-title">{enquiry.name}</h2></div><button className="admin-icon-button" type="button" aria-label="Close" onClick={onClose}>×</button></header><dl className="admin-enquiry-details"><div><dt>Society</dt><dd>{enquiry.society}, {enquiry.city}</dd></div><div><dt>Phone</dt><dd><a href={`tel:${enquiry.phone}`}>{enquiry.phone}</a></dd></div><div><dt>Interested in</dt><dd>{enquiry.reason}</dd></div><div><dt>Received</dt><dd>{formatAdminDate(enquiry.receivedAt, { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</dd></div><div className="is-wide"><dt>Message</dt><dd>{enquiry.message}</dd></div></dl><label>Status<select value={status} onChange={(event) => setStatus(event.target.value)}>{['New', 'Contacted', 'Closed'].map((item) => <option key={item}>{item}</option>)}</select></label><label>Internal notes<textarea rows={4} value={notes} placeholder="Add follow-up notes for your team" onChange={(event) => setNotes(event.target.value)} /></label><footer><button className="admin-danger-button" type="button" onClick={() => onDelete(enquiry)}>Delete enquiry</button><span /><button className="admin-secondary-button" type="button" onClick={onClose}>Cancel</button><button className="admin-primary-button" type="button" onClick={() => onSave({ status, notes })}>Save changes</button></footer></section></div>
}

function EnquiryReports({ enquiries, onUpdateEnquiry, onDeleteEnquiry, query, notify }) {
  const [filter, setFilter] = useState('all')
  const [selected, setSelected] = useState(null)
  const filtered = enquiries.filter((enquiry) => (filter === 'all' || enquiry.status === filter) && `${enquiry.name} ${enquiry.society} ${enquiry.reason}`.toLowerCase().includes(query.toLowerCase())).sort((a, b) => new Date(b.receivedAt) - new Date(a.receivedAt))

  const saveEnquiry = async (enquiry, values) => {
    try {
      await onUpdateEnquiry(enquiry, values)
      setSelected(null)
      notify('Enquiry updated.')
    } catch (error) { notify(error.message) }
  }
  const deleteEnquiry = async (enquiry) => {
    if (!window.confirm(`Delete the enquiry from ${enquiry.name}?`)) return
    try {
      await onDeleteEnquiry(enquiry)
      setSelected(null)
      notify('Enquiry deleted.')
    } catch (error) { notify(error.message) }
  }
  const exportCsv = () => {
    const columns = ['Name', 'Phone', 'Society', 'City', 'Reason', 'Status', 'Message', 'Notes']
    const rows = [columns, ...filtered.map((item) => [item.name, item.phone, item.society, item.city, item.reason, item.status, item.message, item.notes || ''])]
    const csv = rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(',')).join('\r\n')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    link.download = 'shubhanivas-enquiries.csv'
    link.click()
    URL.revokeObjectURL(link.href)
    notify('Enquiries exported to CSV.')
  }

  return <>
    <div className="admin-list-toolbar"><div className="admin-filter-pills">{[['all', 'All'], ['New', 'New'], ['Contacted', 'Contacted'], ['Closed', 'Closed']].map(([key, label]) => <button type="button" key={key} className={filter === key ? 'is-active' : ''} onClick={() => setFilter(key)}>{label}</button>)}</div><button className="admin-secondary-button" type="button" onClick={exportCsv}>Export CSV</button></div>
    <section className="admin-panel admin-table-panel"><div className="admin-table-scroll"><table className="admin-table enquiry-table"><colgroup>{Array.from({ length: 6 }, (_, index) => <col key={index} style={{ width: `${100 / 6}%` }} />)}</colgroup><thead><tr><th>Contact</th><th>Society</th><th>Interested in</th><th>Status</th><th>Received</th><th>Action</th></tr></thead><tbody>{filtered.map((enquiry) => <tr key={enquiry.id}><td><b>{enquiry.name}</b><small className="admin-table-subtext">{enquiry.phone}</small></td><td>{enquiry.society}<small className="admin-table-subtext">{enquiry.city}</small></td><td>{enquiry.reason}</td><td><StatusBadge status={enquiry.status} /></td><td>{formatAdminDate(enquiry.receivedAt)}</td><td><button className="admin-link-button enquiry-view-button" type="button" onClick={() => setSelected(enquiry)}><Eye size={15} aria-hidden="true" />View details</button></td></tr>)}{!filtered.length && <tr><td colSpan="6" className="admin-table-empty">No enquiries match this filter.</td></tr>}</tbody></table></div></section>
    {selected && <EnquiryDetails enquiry={selected} onClose={() => setSelected(null)} onSave={(values) => saveEnquiry(selected, values)} onDelete={deleteEnquiry} />}
  </>
}

export default function Dashboard() {
  const [session, setSession] = useState(getAdminSession)
  const [section, setSection] = useState('overview')
  const [query, setQuery] = useState('')
  const [posts, setPosts] = useState([])
  const [enquiries, setEnquiries] = useState([])
  const [residents, setResidents] = useState([])
  const [residentsLoading, setResidentsLoading] = useState(false)
  const residentsLoaded = useRef(false)
  const [lastEnquiriesViewedAt, setLastEnquiriesViewedAt] = useState(() => window.localStorage.getItem('website-enquiries-last-viewed-at'))
  const [toast, setToast] = useState('')

  useEffect(() => {
    let mounted = true
    Promise.all([getAdminBlogs(), getAdminEnquiries()])
      .then(([blogRows, enquiryRows]) => {
        if (!mounted) return
        setPosts(blogRows)
        setEnquiries(enquiryRows)
      })
      .catch((error) => { if (mounted) setToast(error.message) })
    return () => { mounted = false }
  }, [])
  useEffect(() => {
    if (section !== 'residents') return undefined
    let mounted = true
    if (!residentsLoaded.current) setResidentsLoading(true)
    getAdminWebsiteResidents()
      .then((rows) => {
        if (!mounted) return
        setResidents(rows)
        residentsLoaded.current = true
      })
      .catch((error) => { if (mounted) setToast(error.message) })
      .finally(() => { if (mounted) setResidentsLoading(false) })
    return () => { mounted = false }
  }, [section])
  useEffect(() => {
    const refreshEnquiries = () => getAdminEnquiries().then(setEnquiries).catch(() => {})
    const interval = window.setInterval(refreshEnquiries, 20000)
    return () => window.clearInterval(interval)
  }, [])
  useEffect(() => {
    if (!toast) return undefined
    const timeout = window.setTimeout(() => setToast(''), 2600)
    return () => window.clearTimeout(timeout)
  }, [toast])

  const notify = (message) => setToast(message)
  const openEnquiries = () => {
    const viewedAt = new Date().toISOString()
    window.localStorage.setItem('website-enquiries-last-viewed-at', viewedAt)
    setLastEnquiriesViewedAt(viewedAt)
    setSection('enquiries')
  }
  const enquiryCutoff = lastEnquiriesViewedAt ? new Date(lastEnquiriesViewedAt).getTime() : 0
  const newEnquiryCount = enquiries.filter((enquiry) => enquiry.status === 'New' && new Date(enquiry.receivedAt).getTime() > enquiryCutoff).length
  const persistPost = async (existingPost, values) => {
    const saved = existingPost ? await updateBlog(existingPost.id, values) : await createBlog(values)
    setPosts((current) => existingPost
      ? current.map((post) => post.id === saved.id ? saved : post)
      : [saved, ...current])
  }
  const changePostStatus = async (post, status) => {
    const saved = await updateBlog(post.id, { ...post, status })
    setPosts((current) => current.map((item) => item.id === saved.id ? saved : item))
  }
  const removePost = async (post) => {
    await deleteBlog(post.id)
    setPosts((current) => current.filter((item) => item.id !== post.id))
  }
  const persistEnquiry = async (enquiry, values) => {
    const saved = await updateWebsiteEnquiry(enquiry.id, values)
    setEnquiries((current) => current.map((item) => item.id === saved.id ? saved : item))
  }
  const removeEnquiry = async (enquiry) => {
    await deleteWebsiteEnquiry(enquiry.id)
    setEnquiries((current) => current.filter((item) => item.id !== enquiry.id))
  }
  const persistResident = async (values) => {
    const saved = await createWebsiteResident(values)
    setResidents((current) => [saved, ...current])
    return saved
  }
  const updateResident = async (id, values) => {
    const saved = await updateWebsiteResident(id, values)
    setResidents((current) => current.map((resident) => resident.id === saved.id ? saved : resident))
    return saved
  }
  const removeResident = async (id) => {
    await deleteWebsiteResident(id)
    setResidents((current) => current.filter((resident) => resident.id !== id))
  }
  const handleLogout = async () => {
    await signOutAdmin()
    setSession(null)
    window.location.hash = '#admin-login'
  }

  const activeView = useMemo(() => {
    if (section === 'blogs') return <BlogManagement posts={posts} onSavePost={persistPost} onChangePostStatus={changePostStatus} onDeletePost={removePost} query={query} notify={notify} />
    if (section === 'enquiries') return <EnquiryReports enquiries={enquiries} onUpdateEnquiry={persistEnquiry} onDeleteEnquiry={removeEnquiry} query={query} notify={notify} />
      if (section === 'residents') return <ResidentManagement residents={residents} loading={residentsLoading} onCreateResident={persistResident} onUpdateResident={updateResident} onDeleteResident={removeResident} query={query} notify={notify} />
    return <Overview posts={posts} enquiries={enquiries} openEnquiries={openEnquiries} />
  }, [section, posts, enquiries, residents, residentsLoading, query])

  return <>
    <DashboardLayout activeSection={section} onSelect={(value) => { if (value === 'enquiries') openEnquiries(); else setSection(value); setQuery('') }} onLogout={handleLogout} user={session?.user} searchValue={query} onSearchChange={setQuery} enquiryCount={newEnquiryCount}>
      {activeView}
    </DashboardLayout>
    {toast && <div className="admin-toast" role="status">{toast}</div>}
  </>
}
