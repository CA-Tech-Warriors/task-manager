import { useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import HardBreak from '@tiptap/extension-hard-break';
import Image from '@tiptap/extension-image';
import Link from '@tiptap/extension-link';
import { ListItem } from '@tiptap/extension-list';
import { Placeholder } from '@tiptap/extensions';
import { Markdown } from 'tiptap-markdown';
import { BulletListIcon, ImageIcon, LinkIcon, NumberedListIcon, SmileIcon } from './Icons';

// Description field that shows formatting as you type (bold looks bold, lists look like lists).
// Behind the scenes the text is still saved as Markdown (see utils/markdown.jsx), so the
// server keeps stripping HTML exactly as before and older descriptions open fine.

const EMOJIS = [
  ['✅', 'Check mark'],
  ['📌', 'Pin'],
  ['⭐', 'Star'],
  ['🔥', 'Fire'],
  ['⚠️', 'Warning'],
  ['❗', 'Exclamation mark'],
  ['❓', 'Question mark'],
  ['💡', 'Idea'],
  ['🎯', 'Target'],
  ['🚀', 'Rocket'],
  ['📅', 'Calendar'],
  ['⏰', 'Alarm clock'],
  ['⏳', 'Hourglass'],
  ['📝', 'Memo'],
  ['📎', 'Paperclip'],
  ['🐛', 'Bug'],
  ['💼', 'Briefcase'],
  ['📚', 'Books'],
  ['🛒', 'Shopping cart'],
  ['🏠', 'House'],
  ['💬', 'Speech bubble'],
  ['👍', 'Thumbs up'],
  ['🎉', 'Party popper'],
  ['❤️', 'Red heart'],
];

const isWebAddress = (url) => /^https?:\/\//i.test(url);

// Accepts "example.com" or "https://example.com", and only ever returns an http(s) address.
function cleanUrl(input) {
  const url = input.trim();
  if (!url || /\s/.test(url)) return null;
  if (isWebAddress(url)) return url;
  if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return null;
  return `https://${url}`;
}

// Parentheses would end the Markdown link early, so they're encoded.
const safeHref = (href) => href.replace(/\(/g, '%28').replace(/\)/g, '%29');
const markdownText = (text) => text.replace(/[[\]]/g, '');

// The extensions below change how a few things are written as Markdown, so the saved text
// matches what utils/markdown.jsx can read (and what the server's HTML stripping leaves alone).
const LineBreak = HardBreak.extend({
  addStorage() {
    return {
      markdown: {
        serialize(state, node, parent, index) {
          for (let i = index + 1; i < parent.childCount; i += 1) {
            if (parent.child(i).type !== node.type) {
              state.write('\n');
              return;
            }
          }
        },
      },
    };
  },
});

// List items normally use Tab to indent, which would trap keyboard users in the editor
// (and nested lists can't be shown in the preview). Here Tab always moves to the next field.
const FlatListItem = ListItem.extend({
  addKeyboardShortcuts() {
    return {
      Enter: () => this.editor.commands.splitListItem(this.name),
    };
  },
});

const WebLink = Link.extend({
  addStorage() {
    return {
      markdown: {
        // Always [text](address). The default writes <address> for bare links, which looks like an HTML tag.
        serialize: {
          open: '[',
          close: (state, mark) => `](${safeHref(mark.attrs.href)})`,
          mixable: true,
        },
      },
    };
  },
});

const WebImage = Image.extend({
  addStorage() {
    return {
      markdown: {
        serialize(state, node) {
          state.write(`![${markdownText(node.attrs.alt || '')}](${safeHref(node.attrs.src)})`);
          state.closeBlock(node);
        },
      },
    };
  },
});

export default function DescriptionEditor({ id, labelledBy, value, onChange, invalid, describedBy }) {
  const editorRef = useRef(null);
  const [panel, setPanel] = useState(null); // null, 'link', 'image' or 'emoji'
  const [link, setLink] = useState({ text: '', url: '', error: '', editing: false });
  const [image, setImage] = useState({ url: '', alt: '', error: '', status: '' }); // status: '', 'ok' or 'failed'
  const openLinkPanel = useRef(() => {});

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2] },
        blockquote: false,
        code: false,
        codeBlock: false,
        horizontalRule: false,
        strike: false,
        underline: false,
        hardBreak: false,
        link: false,
        listItem: false,
      }),
      FlatListItem,
      LineBreak,
      WebLink.configure({
        openOnClick: false,
        autolink: false,
        defaultProtocol: 'https',
        isAllowedUri: (url) => isWebAddress(url),
        HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' },
      }),
      WebImage.configure({ allowBase64: false }),
      Placeholder.configure({ placeholder: 'Add details, links or notes' }),
      Markdown.configure({ html: false, breaks: true, transformPastedText: true }),
    ],
    content: value,
    editorProps: {
      attributes: {
        id,
        class: 'editor__input',
        role: 'textbox',
        'aria-multiline': 'true',
        ...(labelledBy ? { 'aria-labelledby': labelledBy } : {}),
      },
      handleKeyDown: (view, event) => {
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
          event.preventDefault();
          openLinkPanel.current();
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: e }) => onChange(e.storage.markdown.getMarkdown()),
  });

  // aria-invalid and aria-describedby change with the form's errors, so they're kept in sync here.
  useEffect(() => {
    const el = editor?.view?.dom;
    if (!el) return;
    el.setAttribute('aria-invalid', invalid ? 'true' : 'false');
    if (describedBy) el.setAttribute('aria-describedby', describedBy);
    else el.removeAttribute('aria-describedby');
  }, [editor, invalid, describedBy]);

  // Re-renders the toolbar when the cursor moves, so the buttons show what's active.
  const active =
    useEditorState({
      editor,
      selector: ({ editor: e }) =>
        e
          ? {
              bold: e.isActive('bold'),
              italic: e.isActive('italic'),
              bullets: e.isActive('bulletList'),
              numbers: e.isActive('orderedList'),
              link: e.isActive('link'),
              size: e.isActive('heading', { level: 1 })
                ? 'larger'
                : e.isActive('heading', { level: 2 })
                  ? 'large'
                  : 'normal',
            }
          : {},
    }) || {};

  const closePanel = (refocus = true) => {
    setPanel(null);
    if (refocus) editor?.commands.focus();
  };

  // Escape or a click outside the editor closes the link, image or emoji panel.
  useEffect(() => {
    if (!panel) return undefined;
    const onKey = (event) => event.key === 'Escape' && closePanel();
    const onClick = (event) => !editorRef.current?.contains(event.target) && closePanel(false);
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [panel]);

  const openPanel = (name) => {
    if (!editor) return;
    if (panel === name) {
      closePanel();
      return;
    }
    if (name === 'link') {
      // Inside an existing link, select all of it so it can be changed or removed.
      if (editor.isActive('link')) editor.chain().extendMarkRange('link').run();
      const { from, to } = editor.state.selection;
      setLink({
        text: editor.state.doc.textBetween(from, to, ' '),
        url: editor.getAttributes('link').href || '',
        error: '',
        editing: editor.isActive('link'),
      });
    }
    if (name === 'image') setImage({ url: '', alt: '', error: '', status: '' });
    setPanel(name);
  };
  openLinkPanel.current = () => openPanel('link');

  const addLink = () => {
    const url = cleanUrl(link.url);
    if (!url) {
      setLink((l) => ({ ...l, error: 'Enter a web address, like example.com.' }));
      return;
    }
    const { from, to } = editor.state.selection;
    const selected = editor.state.doc.textBetween(from, to, ' ');
    const text = markdownText(link.text.trim()) || selected || url;
    setPanel(null);
    if (selected && text === selected) {
      editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
    } else {
      editor
        .chain()
        .focus()
        .insertContent({ type: 'text', text, marks: [{ type: 'link', attrs: { href: url } }] })
        .unsetMark('link')
        .run();
    }
  };

  const removeLink = () => {
    setPanel(null);
    editor.chain().focus().extendMarkRange('link').unsetLink().run();
  };

  const addImage = () => {
    const url = cleanUrl(image.url);
    if (!url) {
      setImage((i) => ({ ...i, error: 'Enter the address of an image, like https://example.com/photo.png.' }));
      return;
    }
    setPanel(null);
    editor
      .chain()
      .focus()
      .setImage({ src: url, alt: markdownText(image.alt.trim()) })
      .run();
  };
  const imagePreview = cleanUrl(image.url);

  const addEmoji = (emoji) => {
    setPanel(null);
    editor.chain().focus().insertContent(emoji).run();
  };

  const setSize = (size) => {
    const chain = editor.chain().focus();
    if (size === 'larger') chain.setHeading({ level: 1 }).run();
    else if (size === 'large') chain.setHeading({ level: 2 }).run();
    else chain.setParagraph().run();
  };

  // Keeps the editor's selection when a toolbar button is clicked.
  const keepFocus = (event) => event.preventDefault();

  const tool = (name, label, title, onClick, content, extra = {}) => (
    <button
      type="button"
      className={`editor__tool${active[name] ? ' editor__tool--on' : ''}`}
      onMouseDown={keepFocus}
      onClick={onClick}
      disabled={!editor}
      aria-label={label}
      title={title}
      {...extra}
    >
      {content}
    </button>
  );

  return (
    <div ref={editorRef} className={`editor${invalid ? ' editor--invalid' : ''}`}>
      <div className="editor__bar">
        <div className="editor__tools" role="toolbar" aria-label="Formatting" aria-controls={id}>
          {tool('bold', 'Bold', 'Bold (Cmd+B)', () => editor.chain().focus().toggleBold().run(), <b>B</b>, {
            'aria-pressed': Boolean(active.bold),
          })}
          {tool('italic', 'Italic', 'Italic (Cmd+I)', () => editor.chain().focus().toggleItalic().run(), <i>I</i>, {
            'aria-pressed': Boolean(active.italic),
          })}
          <span className="editor__divider" aria-hidden="true" />
          <select
            className="editor__size"
            value={active.size || 'normal'}
            onChange={(e) => setSize(e.target.value)}
            disabled={!editor}
            aria-label="Text size"
            title="Text size"
          >
            <option value="normal">Normal</option>
            <option value="large">Large</option>
            <option value="larger">Larger</option>
          </select>
          <span className="editor__divider" aria-hidden="true" />
          {tool(
            'bullets',
            'Bulleted list',
            'Bulleted list',
            () => editor.chain().focus().toggleBulletList().run(),
            <BulletListIcon />,
            { 'aria-pressed': Boolean(active.bullets) },
          )}
          {tool(
            'numbers',
            'Numbered list',
            'Numbered list',
            () => editor.chain().focus().toggleOrderedList().run(),
            <NumberedListIcon />,
            { 'aria-pressed': Boolean(active.numbers) },
          )}
          <span className="editor__divider" aria-hidden="true" />
          {tool('link', 'Add link', 'Add link (Cmd+K)', () => openPanel('link'), <LinkIcon />, {
            'aria-expanded': panel === 'link',
            'aria-controls': `${id}-link`,
          })}
          {tool('image', 'Add image', 'Add image from a web address', () => openPanel('image'), <ImageIcon />, {
            'aria-expanded': panel === 'image',
            'aria-controls': `${id}-image`,
          })}
          {tool('emoji', 'Add emoji', 'Add emoji', () => openPanel('emoji'), <SmileIcon />, {
            'aria-expanded': panel === 'emoji',
            'aria-controls': `${id}-emoji`,
          })}
        </div>
      </div>

      {panel === 'link' && (
        <div className="editor__panel editor__link" id={`${id}-link`} role="group" aria-label="Add a link">
          <label className="editor__field">
            <span>Text</span>
            <input
              className="input"
              value={link.text}
              onChange={(e) => setLink((l) => ({ ...l, text: e.target.value }))}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addLink())}
              placeholder="What people will click"
              autoFocus={!link.text}
            />
          </label>
          <label className="editor__field">
            <span>Web address</span>
            <input
              className="input"
              value={link.url}
              onChange={(e) => setLink((l) => ({ ...l, url: e.target.value, error: '' }))}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addLink())}
              placeholder="example.com"
              inputMode="url"
              autoFocus={Boolean(link.text)}
              aria-invalid={Boolean(link.error)}
              aria-describedby={link.error ? `${id}-link-error` : undefined}
            />
          </label>
          <div className="editor__panel-actions">
            {link.editing ? (
              <button type="button" className="btn btn--small btn--secondary" onClick={removeLink}>
                Remove link
              </button>
            ) : (
              <button type="button" className="btn btn--small btn--secondary" onClick={() => closePanel()}>
                Cancel
              </button>
            )}
            <button type="button" className="btn btn--small btn--primary" onClick={addLink}>
              {link.editing ? 'Save link' : 'Add link'}
            </button>
          </div>
          {link.error && (
            <p className="editor__panel-error" id={`${id}-link-error`} role="alert">
              {link.error}
            </p>
          )}
        </div>
      )}

      {panel === 'image' && (
        <div className="editor__panel editor__link" id={`${id}-image`} role="group" aria-label="Add an image">
          <label className="editor__field">
            <span>Image address</span>
            <input
              className="input"
              value={image.url}
              onChange={(e) => setImage((i) => ({ ...i, url: e.target.value, error: '', status: '' }))}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addImage())}
              placeholder="https://example.com/photo.png"
              inputMode="url"
              autoFocus
              aria-invalid={Boolean(image.error)}
              aria-describedby={`${id}-image-help`}
            />
          </label>
          <label className="editor__field">
            <span>What it shows</span>
            <input
              className="input"
              value={image.alt}
              onChange={(e) => setImage((i) => ({ ...i, alt: e.target.value }))}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addImage())}
              placeholder="e.g. Screenshot of the login page"
            />
          </label>
          <div className="editor__panel-actions">
            <button type="button" className="btn btn--small btn--secondary" onClick={() => closePanel()}>
              Cancel
            </button>
            <button type="button" className="btn btn--small btn--primary" onClick={addImage}>
              Add image
            </button>
          </div>
          <div className="editor__image-check" id={`${id}-image-help`} role="status">
            {image.error ? (
              <span className="editor__panel-error">{image.error}</span>
            ) : imagePreview ? (
              <>
                <img
                  key={imagePreview}
                  src={imagePreview}
                  alt=""
                  referrerPolicy="no-referrer"
                  className={image.status === 'ok' ? '' : 'is-hidden'}
                  onLoad={() => setImage((i) => ({ ...i, status: 'ok' }))}
                  onError={() => setImage((i) => ({ ...i, status: 'failed' }))}
                />
                {image.status === 'failed' && (
                  <span className="editor__panel-warning">
                    No image found at that address. Use the image's own address (right-click the image, then Copy Image
                    Address).
                  </span>
                )}
                {!image.status && <span className="muted">Checking the image…</span>}
              </>
            ) : (
              <span className="muted">"What it shows" is read aloud to people using screen readers.</span>
            )}
          </div>
        </div>
      )}

      {panel === 'emoji' && (
        <div className="editor__panel editor__emojis" id={`${id}-emoji`} role="group" aria-label="Emoji">
          {EMOJIS.map(([emoji, name]) => (
            <button
              key={name}
              type="button"
              className="editor__emoji"
              onClick={() => addEmoji(emoji)}
              aria-label={name}
              title={name}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}

      <EditorContent editor={editor} className="editor__content md" />
    </div>
  );
}
