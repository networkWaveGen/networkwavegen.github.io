"use strict";

const showPapers = (() => {
  const text = (zh, en) => document.documentElement.lang === "en" ? en : zh;
  let references, loading;

  function citation(paper) {
    const box = el("details", "pub-citation ui-disclosure");
    const summary = el("summary");
    summary.append(icon("chevron"), "BibTeX");
    const panel = el("div", "pub-panel");
    const code = el("pre", "", paper.reference.bibtex);
    code.translate = false;
    const copy = el("button", "pub-copy ui-press", text("复制 BibTeX", "Copy BibTeX"));
    copy.type = "button";
    const feedback = el("span", "pub-feedback");
    feedback.setAttribute("role", "status");
    const toolbar = el("div", "pub-toolbar");
    toolbar.append(copy, feedback);
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(paper.reference.bibtex);
        feedback.textContent = text("已复制", "Copied");
      } catch {
        const range = document.createRange();
        range.selectNodeContents(code);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        feedback.textContent = text("已选中引用，请手动复制。", "Citation selected. Copy it manually.");
      }
    };
    box.ontoggle = () => { feedback.textContent = ""; };
    panel.append(toolbar, code);
    box.append(summary, panel);
    return box;
  }

  function paperRow(paper) {
    const row = el("article", "pub-row");
    const meta = el("div", "pub-meta");
    meta.append(el("span", "pub-venue", paper.reference.abbr + " " + paper.year));
    if (paper.ccfA) meta.append(el("span", "pub-rank", "CCF-A"));

    const body = el("div", "pub-body");
    const heading = el("h2");
    const title = el("a", "pub-link", paper.title);
    title.href = paper.url;
    title.target = "_blank";
    title.rel = "noopener noreferrer";
    title.lang = "en";
    title.append("\u00a0", icon("external"));
    heading.append(title);

    const authors = el("p", "pub-authors", paper.authors.join(", "));
    const basis = el("p", "pub-basis", text(paper.reference.zh, paper.reference.en));
    const actions = el("div", "pub-actions");
    if (paper.pdf) {
      const pdf = el("a", "pub-pdf ui-press");
      pdf.href = "./static/papers/" + paper.file;
      pdf.download = paper.pdf;
      pdf.setAttribute("aria-label", text("下载 PDF：", "Download PDF: ") + paper.title);
      pdf.append(icon("download"), "PDF");
      actions.append(pdf);
    }
    const repo = el("a", "pub-code ui-press");
    repo.href = paper.reference.code;
    repo.target = "_blank";
    repo.rel = "noopener noreferrer";
    repo.setAttribute("aria-label", text("代码仓库：", "Code repository: ") + paper.title);
    repo.append(icon("code"), "Code");
    actions.append(repo, citation(paper));
    body.append(heading, authors, basis, actions);
    row.append(meta, body);
    return row;
  }

  return async function showPapers() {
    const list = byId("pub-list");
    if (!references) {
      list.replaceChildren(skeleton(text("正在加载论文…", "Loading papers…")));
      if (loading) return;
      loading = true;
      try {
        const papers = await json("./static/papers.json?v=foundations3");
        references = papers.filter(paper => paper.reference).sort((a, b) => a.year - b.year);
      } catch {
        list.replaceChildren(failure(text("无法加载论文列表。", "Could not load papers."), showPapers));
        return;
      } finally {
        loading = false;
      }
    }
    list.replaceChildren(...references.map(paperRow));
  };
})();
