/* Lightweight safe Markdown + Code Block renderer for Nova AI */

window.NovaMarkdown = (function () {
  function escapeHtml(str) {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderCodeBlock(lang, code) {
    const cleanLang = (lang || "text").trim().toLowerCase();
    const escaped = escapeHtml(code);
    const id = "code_" + Math.random().toString(36).slice(2, 10);
    const canPreview = ["html", "svg", "htm"].includes(cleanLang);
    const previewBtn = canPreview
      ? `<button class="btn-secondary btn-xs preview-code-btn" data-code-id="${id}">▶ Run Preview</button>`
      : "";
    return `
      <div class="code-block-wrap">
        <div class="code-block-header">
          <span>${escapeHtml(cleanLang)}</span>
          <div class="code-block-btns">
            ${previewBtn}
            <button class="btn-secondary btn-xs copy-code-btn" data-code-id="${id}">Copy</button>
          </div>
        </div>
        <pre><code id="${id}">${escaped}</code></pre>
      </div>
    `;
  }

  function renderInline(text) {
    let out = escapeHtml(text);
    // Inline code
    out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
    // Bold
    out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    // Italic
    out = out.replace(/\*([^*]+)\*/g, "<em>$1</em>");
    // Links
    out = out.replace(
      /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
    );
    return out;
  }

  function render(markdown) {
    if (!markdown) return "";
    const parts = [];
    const fenceRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
    let lastIndex = 0;
    let match;

    while ((match = fenceRegex.exec(markdown)) !== null) {
      if (match.index > lastIndex) {
        parts.push({ type: "text", content: markdown.slice(lastIndex, match.index) });
      }
      parts.push({ type: "code", lang: match[1], content: match[2].replace(/\n$/, "") });
      lastIndex = fenceRegex.lastIndex;
    }
    if (lastIndex < markdown.length) {
      parts.push({ type: "text", content: markdown.slice(lastIndex) });
    }

    return parts
      .map((part) => {
        if (part.type === "code") {
          return renderCodeBlock(part.lang, part.content);
        }
        const lines = part.content.split(/\r?\n/);
        let html = "";
        let inUl = false;
        let inOl = false;

        const closeLists = () => {
          if (inUl) { html += "</ul>"; inUl = false; }
          if (inOl) { html += "</ol>"; inOl = false; }
        };

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line) {
            closeLists();
            continue;
          }
          if (/^###\s+/.test(line)) {
            closeLists();
            html += `<h4>${renderInline(line.replace(/^###\s+/, ""))}</h4>`;
          } else if (/^##\s+/.test(line)) {
            closeLists();
            html += `<h3>${renderInline(line.replace(/^##\s+/, ""))}</h3>`;
          } else if (/^#\s+/.test(line)) {
            closeLists();
            html += `<h2>${renderInline(line.replace(/^#\s+/, ""))}</h2>`;
          } else if (/^[-*]\s+/.test(line)) {
            if (inOl) { html += "</ol>"; inOl = false; }
            if (!inUl) { html += "<ul>"; inUl = true; }
            html += `<li>${renderInline(line.replace(/^[-*]\s+/, ""))}</li>`;
          } else if (/^\d+\.\s+/.test(line)) {
            if (inUl) { html += "</ul>"; inUl = false; }
            if (!inOl) { html += "<ol>"; inOl = true; }
            html += `<li>${renderInline(line.replace(/^\d+\.\s+/, ""))}</li>`;
          } else {
            closeLists();
            html += `<p>${renderInline(line)}</p>`;
          }
        }
        closeLists();
        return html;
      })
      .join("");
  }

  return { render };
})();
