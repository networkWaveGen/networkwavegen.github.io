"use strict";

const showPapers = (() => {
  const labels = {
    year: ["按年份", "By year"], topic: ["按主题", "By topic"], type: ["按发表类别", "By publication"],
    platform: ["平台与评测", "Platforms & benchmarks"], traffic: ["交通预测", "Traffic forecasting"],
    map: ["地图实体表示", "Map representation"], route: ["出行时间与路径", "Travel time & routing"],
    trajectory: ["轨迹建模", "Trajectory modeling"], urban: ["城市时空分析", "Urban analytics"],
    conference: ["会议", "Conference"], journal: ["期刊", "Journal"], preprint: ["预印本", "Preprint"]
  };
  const modes = ["year", "topic", "type"];
  const getMode = params => modes.includes(params.get("by")) ? params.get("by") : "year";
  const text = (zh, en) => document.documentElement.lang === "en" ? en : zh;
  const label = key => Object.hasOwn(labels, key) ? text(...labels[key]) : key;
  const search = document.getElementById("pub-search");
  const list = document.getElementById("pub-list");
  const controls = document.getElementById("pub-controls");
  let papers, loading;

  function paperRow(paper) {
    const row = el("article", "pub-row");
    const meta = el("div", "pub-meta");
    const badge = el("span", "pub-venue", paper.abbr + " " + paper.year);
    meta.append(badge);
    if (paper.ccfA) meta.append(el("span", "pub-rank", "CCF-A"));

    const copy = el("div", "pub-copy");
    const heading = el("h2");
    const title = el("a", "pub-link", paper.title);
    title.href = paper.url;
    title.target = "_blank";
    title.rel = "noopener noreferrer";
    title.lang = "en";
    title.append("\u00a0", icon("external"));
    heading.append(title);

    const authors = el("p", "pub-authors", paper.authors.join(", "));
    const details = el("div", "pub-details");
    if (paper.pdf) {
      const pdf = el("a", "pub-pdf ui-press");
      pdf.href = "./static/papers/" + paper.file;
      pdf.download = paper.pdf;
      pdf.title = text("下载 PDF", "Download PDF");
      pdf.setAttribute("aria-label", pdf.title + ": " + paper.title);
      pdf.append(icon("download"), "PDF");
      details.append(pdf);
    } else {
      const missing = el("span", "pub-no-pdf");
      missing.title = text("PDF 暂缺", "PDF unavailable");
      missing.setAttribute("role", "img");
      missing.setAttribute("aria-label", missing.title);
      missing.append(icon("download"), "PDF");
      details.append(missing);
    }
    details.append(el("span", "pub-type", label(paper.type)), el("span", "pub-topic", label(paper.topic)));
    copy.append(heading, authors, details);
    row.append(meta, copy);
    return row;
  }

  function results() {
    const params = new URLSearchParams(location.search);
    const mode = getMode(params);
    const filter = params.get("filter");
    const author = params.get("author");
    const terms = search.value.trim().toLowerCase().split(/\s+/);
    const matches = papers.filter(paper => {
      if (filter && String(paper[mode]) !== filter) return false;
      if (author && !paper.authors.includes(author)) return false;
      const haystack = [paper.title, paper.alias, paper.year, paper.abbr, paper.venue, paper.ccfA ? "CCF-A" : "", ...paper.authors,
        ...labels[paper.topic], ...labels[paper.type]].join(" ").toLowerCase();
      return terms.every(term => haystack.includes(term));
    });
    byId("pub-count").textContent = text(matches.length + " 篇", matches.length + (matches.length === 1 ? " paper" : " papers"));
    if (matches.length) list.replaceChildren(...matches.map(paperRow));
    else {
      const box = el("div", "blank");
      const reset = el("button", "button secondary ui-press", text("清除筛选", "Clear filters"));
      reset.type = "button";
      reset.onclick = () => {
        history.replaceState(null, "", "?view=papers");
        render();
        search.focus();
      };
      box.append(el("p", "", text("没有匹配的论文。", "No matching papers.")), reset);
      list.replaceChildren(box);
    }
  }

  function update(changes) {
    const params = new URLSearchParams(location.search);
    for (const [key, value] of Object.entries(changes)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    history.replaceState(null, "", "?" + params);
  }

  function choices(group, keys, selected, change) {
    const container = byId(group);
    const buttons = keys.map(key => {
      const btn = el("button", "ui-press", key ? label(key) : text("全部", "All"));
      btn.type = "button";
      btn.setAttribute("aria-pressed", String(key === selected));
      btn.onclick = () => {
        if (key === selected) return;
        change(key);
        render();
        container.children[keys.indexOf(key)].focus({preventScroll: true});
      };
      return btn;
    });
    container.replaceChildren(...buttons);
  }

  function render() {
    const params = new URLSearchParams(location.search);
    const mode = getMode(params);
    const author = params.get("author");
    const clear = byId("pub-author");
    clear.hidden = !author;
    clear.textContent = author ? author + " ×" : "";
    clear.setAttribute("aria-label", text("取消作者筛选", "Remove author filter") + ": " + (author || ""));
    clear.onclick = () => {
      update({author: null});
      render();
      search.focus();
    };
    search.value = params.get("q") || "";
    search.placeholder = text("搜索题名、作者或会议期刊", "Search titles, authors or venues");
    search.setAttribute("aria-label", search.placeholder);
    const values = [...new Set(papers.map(paper => String(paper[mode])))];
    choices("pub-modes", modes, mode, by => update({by, filter: null}));
    choices("pub-filters", ["", ...values], params.get("filter") || "", filter => update({filter}));
    controls.hidden = false;
    results();
  }

  search.addEventListener("input", () => {
    update({q: search.value});
    results();
  });

  return async function showPapers() {
    if (papers) return render();
    list.replaceChildren(skeleton(text("正在加载论文…", "Loading papers…")));
    if (loading) return;
    loading = true;
    try {
      papers = (await json("./static/papers.json")).sort((a, b) => b.year - a.year);
    } catch {
      list.replaceChildren(failure(text("无法加载论文列表。", "Could not load papers."), showPapers));
      return;
    } finally {
      loading = false;
    }
    if (currentPage === "papers") render();
  };
})();
