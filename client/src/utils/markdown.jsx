// A small Markdown subset for task descriptions. The description is saved as plain
// text (the server strips HTML), and the formatting marks are turned into React
// elements here. Nothing is ever inserted as raw HTML, so nothing a user types can run.
//
//   **bold**   *italic*   [link text](https://example.com)   ![image description](https://example.com/a.png)
//   # Larger text     ## Large text
//   - bullet item     1. numbered item
//
// The editor writes a backslash before characters that would otherwise look like
// formatting (for example \* for a real star), so those are shown as plain characters.
import { useState } from 'react';

const ESCAPED = /^\\([\\`*_{}[\]()#+\-.!>~|<])$/;
const HEADING = /^(#{1,2}) (.*)$/;
const BULLET = /^[-*] (.*)$/;
const NUMBERED = /^\d+\. (.*)$/;

// Links and images only accept http and https addresses, so a "javascript:" link can't be made.
const IMAGE = /^!\[((?:\\.|[^\]\n\\])*)\]\((https?:\/\/[^\s)]+)\)$/;
const LINK = /^\[((?:\\.|[^\]\n\\])+)\]\((https?:\/\/[^\s)]+)\)$/;
const INLINE_PATTERNS = [
  '\\\\[\\\\`*_{}[\\]()#+\\-.!>~|<]', // \* and other escaped characters
  '!\\[(?:\\\\.|[^\\]\\n\\\\])*\\]\\(https?:\\/\\/[^\\s)]+\\)', // ![image](https://...)
  '\\[(?:\\\\.|[^\\]\\n\\\\])+\\]\\(https?:\\/\\/[^\\s)]+\\)', // [link](https://...)
  '\\*\\*(?:\\\\.|[^*\\n\\\\]|\\*[^*\\n]+\\*)+\\*\\*', // **bold**, which may hold *italic*
  '\\*(?:\\\\.|[^*\\n\\\\]|\\*\\*[^*\\n]+\\*\\*)+\\*', // *italic*, which may hold **bold**
];
// One capture group around everything, so split() keeps the formatted parts.
const INLINE = new RegExp(`(${INLINE_PATTERNS.join('|')})`, 'g');

const unescape = (text) => text.replace(/\\([\\`*_{}[\]()#+\-.!>~|<])/g, '$1');

// An image from a web address. If it can't load, a short note shows instead of a broken icon.
function MarkdownImage({ src, alt }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return <span className="md-img-missing">Image couldn't load{alt ? `: ${alt}` : ''}</span>;
  }
  return (
    <img
      className="md-img"
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  );
}

function renderInline(text, key) {
  return text
    .split(INLINE)
    .filter(Boolean)
    .map((part, i) => {
      const k = `${key}-${i}`;
      const escaped = part.match(ESCAPED);
      if (escaped) return escaped[1];
      const image = part.match(IMAGE);
      if (image) {
        return <MarkdownImage key={k} src={image[2]} alt={unescape(image[1])} />;
      }
      const link = part.match(LINK);
      if (link) {
        return (
          <a key={k} href={link[2]} target="_blank" rel="noopener noreferrer">
            {renderInline(link[1], k)}
          </a>
        );
      }
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        return <strong key={k}>{renderInline(part.slice(2, -2), k)}</strong>;
      }
      if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
        return <em key={k}>{renderInline(part.slice(1, -1), k)}</em>;
      }
      return part;
    });
}

// Turns the description into React elements, one block per paragraph, heading or list.
export function renderMarkdown(text = '') {
  const blocks = [];
  let paragraph = [];
  let list = null;

  const flushParagraph = () => {
    if (!paragraph.length) return;
    const key = `p${blocks.length}`;
    blocks.push(
      <p key={key}>
        {paragraph.flatMap((line, i) =>
          i ? [<br key={`${key}-br${i}`} />, ...renderInline(line, `${key}-${i}`)] : renderInline(line, `${key}-${i}`),
        )}
      </p>,
    );
    paragraph = [];
  };
  const flushList = () => {
    if (!list) return;
    const key = `l${blocks.length}`;
    const Tag = list.type;
    blocks.push(
      <Tag key={key}>
        {list.items.map((item, i) => (
          <li key={`${key}-${i}`}>{renderInline(item, `${key}-${i}`)}</li>
        ))}
      </Tag>,
    );
    list = null;
  };
  const addToList = (type, item) => {
    flushParagraph();
    if (list && list.type !== type) flushList();
    if (!list) list = { type, items: [] };
    list.items.push(item);
  };

  for (const line of text.split('\n')) {
    const heading = line.match(HEADING);
    const bullet = line.match(BULLET);
    const numbered = line.match(NUMBERED);

    if (heading) {
      flushParagraph();
      flushList();
      const key = `h${blocks.length}`;
      blocks.push(
        <p key={key} className={heading[1].length === 1 ? 'md-larger' : 'md-large'}>
          {renderInline(heading[2], key)}
        </p>,
      );
    } else if (bullet) {
      addToList('ul', bullet[1]);
    } else if (numbered) {
      addToList('ol', numbered[1]);
    } else if (!line.trim()) {
      flushParagraph();
      flushList();
    } else {
      flushList();
      paragraph.push(line);
    }
  }
  flushParagraph();
  flushList();
  return blocks;
}

// The description without formatting marks, for one-line previews like the dashboard rows.
export function plainText(text = '') {
  return text
    .split('\n')
    .map((line) =>
      line
        .replace(HEADING, '$2')
        .replace(BULLET, '$1')
        .replace(NUMBERED, '$1')
        .replace(/!\[([^\]\n]*)\]\(https?:\/\/[^\s)]+\)/g, (_, alt) => (alt ? `🖼️ ${alt}` : '🖼️'))
        .replace(/\[([^\]\n]+)\]\(https?:\/\/[^\s)]+\)/g, '$1')
        .replace(/\*\*([^*\n]+)\*\*/g, '$1')
        .replace(/\*([^*\n]+)\*/g, '$1')
        .replace(/\\([\\`*_{}[\]()#+\-.!>~|<])/g, '$1')
        .trim(),
    )
    .filter(Boolean)
    .join(' · ');
}
