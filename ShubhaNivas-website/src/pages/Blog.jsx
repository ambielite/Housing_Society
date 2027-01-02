import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, FileText } from 'lucide-react'
import { formatAdminDate } from '../lib/adminDashboardData.js'
import { getPublishedBlogs, getWebsiteAssetUrl } from '../lib/websiteContentApi.js'
import { BlogRichTextContent, getBlogContentText } from '../components/BlogRichText.jsx'
import Breadcrumbs from '../components/Breadcrumbs.jsx'

const getPostIdFromHash = () => window.location.hash.startsWith('#blog-post/') ? decodeURIComponent(window.location.hash.slice('#blog-post/'.length)) : null

function BlogCover({ post, detail = false }) {
  const isPdf = /\.pdf(?:$|[?#])/i.test(post.imageUrl || '')
  return (
    <div className={`public-blog-cover${detail ? ' is-detail' : ''}`}>
      {post.imageUrl && !isPdf ? <img src={getWebsiteAssetUrl(post.imageUrl)} alt={post.title} onError={(event) => { event.currentTarget.style.display = 'none' }} /> : null}
      <div className="public-blog-cover-fallback"><BookOpen size={detail ? 46 : 34} /><span>{post.category}</span><b>{post.title}</b>{detail && isPdf && <a className="public-blog-pdf-link" href={getWebsiteAssetUrl(post.imageUrl)} target="_blank" rel="noreferrer"><FileText size={16} />View attached PDF</a>}</div>
    </div>
  )
}

export default function Blog() {
  const [posts, setPosts] = useState([])
  const [selectedPostId, setSelectedPostId] = useState(getPostIdFromHash)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    let active = true
    const loadPosts = async () => {
      try {
        const blogRows = await getPublishedBlogs()
        if (active) { setPosts(blogRows); setLoadError('') }
      } catch (error) {
        if (active) setLoadError(error.message)
      } finally {
        if (active) setLoading(false)
      }
    }
    const updateSelected = () => setSelectedPostId(getPostIdFromHash())
    loadPosts()
    window.addEventListener('hashchange', updateSelected)
    return () => {
      active = false
      window.removeEventListener('hashchange', updateSelected)
    }
  }, [])

  const sortedPosts = [...posts].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
  const selectedPost = sortedPosts.find((post) => String(post.id) === selectedPostId)
  const selectedPostHasImage = selectedPost?.imageUrl && !/\.pdf(?:$|[?#])/i.test(selectedPost.imageUrl)

  useEffect(() => {
    if (!selectedPost) return undefined
    const previousTitle = document.title
    let descriptionTag = document.querySelector('meta[name="description"]')
    const createdDescriptionTag = !descriptionTag
    if (!descriptionTag) {
      descriptionTag = document.createElement('meta')
      descriptionTag.name = 'description'
      document.head.appendChild(descriptionTag)
    }
    const previousDescription = descriptionTag.content
    const pageTitle = `${selectedPost.seoTitle || selectedPost.title} | ShubhaNivas`
    const pageDescription = selectedPost.metaDescription || getBlogContentText(selectedPost.content).slice(0, 160)
    const socialTitle = selectedPost.socialTitle || selectedPost.seoTitle || selectedPost.title
    const socialDescription = selectedPost.socialDescription || pageDescription
    const metaTags = [
      ['property', 'og:title', socialTitle],
      ['property', 'og:description', socialDescription],
      ['property', 'og:type', 'article'],
      ['property', 'og:url', window.location.href],
      ['name', 'twitter:card', selectedPostHasImage ? 'summary_large_image' : 'summary'],
      ['name', 'twitter:title', socialTitle],
      ['name', 'twitter:description', socialDescription],
    ]
    if (selectedPostHasImage) {
      const imageUrl = getWebsiteAssetUrl(selectedPost.imageUrl)
      metaTags.push(['property', 'og:image', imageUrl], ['name', 'twitter:image', imageUrl])
    }
    const previousMeta = metaTags.map(([attribute, key, content]) => {
      const selector = `meta[${attribute}="${key}"]`
      let element = document.querySelector(selector)
      const created = !element
      if (!element) {
        element = document.createElement('meta')
        element.setAttribute(attribute, key)
        document.head.appendChild(element)
      }
      const previousContent = element.content
      element.content = content
      return { element, created, previousContent }
    })
    const structuredData = {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: selectedPost.title,
      description: pageDescription,
      datePublished: selectedPost.publishedAt || selectedPost.createdAt,
      dateModified: selectedPost.updatedAt,
      author: {
        '@type': (selectedPost.author || 'ShubhaNivas Team') === 'ShubhaNivas Team' ? 'Organization' : 'Person',
        name: selectedPost.author || 'ShubhaNivas Team',
      },
      publisher: {
        '@type': 'Organization',
        name: 'ShubhaNivas',
        logo: { '@type': 'ImageObject', url: new URL('/images/branding/logo.png', window.location.origin).href },
      },
      mainEntityOfPage: window.location.href,
      ...(selectedPostHasImage ? { image: [getWebsiteAssetUrl(selectedPost.imageUrl)] } : {}),
    }
    const schemaScript = document.createElement('script')
    schemaScript.type = 'application/ld+json'
    schemaScript.textContent = JSON.stringify(structuredData)
    document.head.appendChild(schemaScript)
    document.title = pageTitle
    descriptionTag.content = pageDescription
    return () => {
      document.title = previousTitle
      if (createdDescriptionTag) descriptionTag.remove()
      else descriptionTag.content = previousDescription
      previousMeta.forEach(({ element, created, previousContent }) => {
        if (created) element.remove()
        else element.content = previousContent
      })
      schemaScript.remove()
    }
  }, [selectedPost])

  if (selectedPost) {
    return (
      <main className="blog-page">
        <Breadcrumbs items={[{ label: 'Home', href: '#home' }, { label: 'About us', href: '#about' }, { label: 'Blog', href: '#blog' }, { label: selectedPost.title }]} />
        <article className="blog-article page-width">
          <button className="blog-back-button" type="button" onClick={() => { window.location.hash = '#blog' }}><ArrowLeft size={17} /> All articles</button>
          <BlogCover post={selectedPost} detail />
          <div className="blog-article-content">
            <span className="public-blog-category">{selectedPost.category}</span>
            <h1>{selectedPost.title}</h1>
            <div className="blog-article-meta"><span>{selectedPost.author || 'ShubhaNivas Team'}</span><span>{formatAdminDate(selectedPost.updatedAt)}</span></div>
            <div className="blog-article-body"><BlogRichTextContent content={selectedPost.content} /></div>
            <a className="button button-gold" href="#demo">Book a free demo <ArrowRight size={17} /></a>
          </div>
        </article>
      </main>
    )
  }

  return (
    <main className="blog-page">
      <Breadcrumbs items={[{ label: 'Home', href: '#home' }, { label: 'About us', href: '#about' }, { label: 'Blog' }]} />
      <section className="blog-hero">
        <div className="page-width blog-hero-content">
          <span className="feature-eyebrow">ShubhaNivas journal</span>
          <h1>Ideas for better community living</h1>
          <p>Guides, practical advice and updates for residents and society management teams.</p>
        </div>
      </section>
      <section className="blog-list-section page-width" aria-label="Published blog posts">
        <div className="blog-list-heading">
          <div><span className="feature-eyebrow">From our team</span><h2>Latest articles</h2></div>
          <span>{sortedPosts.length} {sortedPosts.length === 1 ? 'article' : 'articles'}</span>
        </div>
        {loading ? <div className="public-blog-empty"><p>Loading articles…</p></div> : loadError ? <div className="public-blog-empty"><h2>Articles could not be loaded</h2><p>{loadError}</p></div> : sortedPosts.length ? (
          <div className="public-blog-grid">
            {sortedPosts.map((post) => (
              <article className="public-blog-card" key={post.id}>
                <a className="public-blog-card-link" href={`#blog-post/${encodeURIComponent(post.id)}`} aria-label={`Read ${post.title}`}>
                  <BlogCover post={post} />
                  <span className="public-blog-category">{post.category}</span>
                  <h3>{post.title}</h3>
                </a>
                <p>{post.metaDescription || getBlogContentText(post.content).slice(0, 160)}</p>
                <footer><span>{formatAdminDate(post.updatedAt)} | {post.author || 'ShubhaNivas Team'}</span><a href={`#blog-post/${encodeURIComponent(post.id)}`}>Read article <ArrowRight size={15} /></a></footer>
              </article>
            ))}
          </div>
        ) : (
          <div className="public-blog-empty"><BookOpen size={30} /><h2>New articles are on the way</h2><p>Published ShubhaNivas articles will appear here.</p></div>
        )}
      </section>
    </main>
  )
}
