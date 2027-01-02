import { useEffect } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'

export function parseBlogContent(content = '') {
  if (content && typeof content === 'object' && content.type === 'doc') return content

  if (typeof content === 'string') {
    try {
      const parsed = JSON.parse(content)
      if (parsed?.type === 'doc') return parsed
    } catch {
      // Existing posts are plain text; convert each paragraph to an editor node.
    }
  }

  const paragraphs = String(content || '').split(/\n\s*\n/).filter((paragraph) => paragraph.trim())
  return {
    type: 'doc',
    content: paragraphs.length
      ? paragraphs.map((paragraph) => ({ type: 'paragraph', content: [{ type: 'text', text: paragraph.trim() }] }))
      : [{ type: 'paragraph' }],
  }
}

export function getBlogContentText(content = '') {
  const document = parseBlogContent(content)
  const collectText = (node) => {
    if (node.type === 'text') return node.text || ''
    const children = (node.content || []).map(collectText).filter(Boolean)
    if (node.type === 'paragraph' || node.type === 'heading' || node.type?.endsWith('List')) return `${children.join(' ')} `
    return children.join(' ')
  }
  return collectText(document).replace(/\s+/g, ' ').trim()
}

const extensions = [StarterKit]

export function BlogRichTextEditor({ value, onChange }) {
  const editor = useEditor({
    extensions,
    content: parseBlogContent(value),
    immediatelyRender: false,
    onUpdate: ({ editor: activeEditor }) => onChange(JSON.stringify(activeEditor.getJSON())),
    editorProps: { attributes: { 'aria-label': 'Article content editor' } },
  })

  if (!editor) return <div className="blog-rich-editor-loading">Loading editor…</div>

  return (
    <div className="blog-rich-editor">
      <div className="blog-rich-toolbar" role="toolbar" aria-label="Article formatting">
        <button type="button" className={editor.isActive('heading', { level: 2 }) ? 'is-active' : ''} aria-pressed={editor.isActive('heading', { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>H2</button>
        <button type="button" className={editor.isActive('heading', { level: 3 }) ? 'is-active' : ''} aria-pressed={editor.isActive('heading', { level: 3 })} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}>H3</button>
        <button type="button" className={editor.isActive('bold') ? 'is-active' : ''} aria-label="Bold" aria-pressed={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()}><strong>B</strong></button>
        <button type="button" className={editor.isActive('bulletList') ? 'is-active' : ''} aria-label="Bullet list" aria-pressed={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()}>• List</button>
        <button type="button" className={editor.isActive('orderedList') ? 'is-active' : ''} aria-label="Numbered list" aria-pressed={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()}>1. List</button>
        <button type="button" onClick={() => editor.chain().focus().setParagraph().run()}>Paragraph</button>
      </div>
      <EditorContent editor={editor} className="blog-rich-editor-content" />
      <small className="admin-field-hint">Select text and use the toolbar to format headings, bold text, and lists.</small>
    </div>
  )
}

export function BlogRichTextContent({ content }) {
  const editor = useEditor({
    extensions,
    content: parseBlogContent(content),
    editable: false,
    immediatelyRender: false,
    editorProps: { attributes: { 'aria-label': 'Blog article content' } },
  })

  useEffect(() => {
    if (editor) editor.commands.setContent(parseBlogContent(content))
  }, [editor, content])

  return <EditorContent editor={editor} className="blog-article-rich-content" />
}
