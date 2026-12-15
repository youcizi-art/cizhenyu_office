/**
 * Official markdown share renderer (schemaVersion 1).
 * Global entry: CizhenyuShareRender.mount(container, options)
 */
(function (global) {
  "use strict";

  var API = global.CizhenyuShareRender || (global.CizhenyuShareRender = {});

  function resolveAssetOrigin() {
    var scripts = document.getElementsByTagName("script");
    for (var i = scripts.length - 1; i >= 0; i -= 1) {
      var src = scripts[i].src || "";
      if (src.indexOf("/share-render/") !== -1) {
        try {
          return new URL(src).origin;
        } catch (_e) {
          /* ignore */
        }
      }
    }
    return global.location ? global.location.origin : "";
  }

  function extractText(data) {
    if (!data) return "";
    if (typeof data === "string") return data;
    var payload = data.payload;
    if (typeof payload === "string") return payload;
    if (payload && typeof payload.text === "string") return payload.text;
    return "";
  }

  function extractHeadings(mdText, idPrefix) {
    if (!mdText) return [];
    var lines = mdText.split("\n");
    var items = [];
    var inCode = false;
    var index = 0;
    for (var i = 0; i < lines.length; i += 1) {
      var line = lines[i].trim();
      if (line.indexOf("```") === 0 || line.indexOf("~~~") === 0) {
        inCode = !inCode;
        continue;
      }
      if (inCode) continue;
      var m = line.match(/^(#{1,6})\s+(.+)$/);
      if (!m) continue;
      var text = m[2]
        .replace(/[*`_~\[\]]/g, "")
        .replace(/\(https?:\/\/[^\)]+\)/g, "")
        .trim();
      if (!text) continue;
      items.push({
        id: idPrefix + index,
        text: text,
        level: m[1].length,
      });
      index += 1;
    }
    return items;
  }

  function findHeading(previewEl, id) {
    if (!previewEl || !id) return null;
    try {
      return previewEl.querySelector("#" + CSS.escape(id));
    } catch (_e) {
      return previewEl.querySelector('[id="' + id.replace(/"/g, "") + '"]');
    }
  }

  function formatSize(bytes) {
    if (typeof bytes !== "number" || !isFinite(bytes)) return "";
    return (bytes / 1024).toFixed(1) + " KB";
  }

  function resolveTheme(theme) {
    if (theme === "light" || theme === "dark") return theme;
    if (
      global.document &&
      global.document.documentElement &&
      global.document.documentElement.classList.contains("dark")
    ) {
      return "dark";
    }
    if (
      global.matchMedia &&
      global.matchMedia("(prefers-color-scheme: dark)").matches
    ) {
      return "dark";
    }
    return "light";
  }

  function loadShareJson(apiUrl, shareKey) {
    var headers = { Accept: "application/json" };
    if (shareKey) headers["X-Share-Key"] = shareKey;
    var url = apiUrl;
    if (shareKey && url.indexOf("key=") === -1 && url.indexOf("pwd=") === -1) {
      url += (url.indexOf("?") === -1 ? "?" : "&") + "key=" + encodeURIComponent(shareKey);
    }
    return fetch(url, { headers: headers, credentials: "omit" }).then(function (res) {
      if (!res.ok) {
        return res.json().catch(function () {
          return {};
        }).then(function (body) {
          throw new Error((body && body.error) || "Failed to load share JSON (" + res.status + ")");
        });
      }
      return res.json();
    });
  }

  function ensureVditor(vditorCdn) {
    if (global.Vditor && typeof global.Vditor.preview === "function") {
      return Promise.resolve(global.Vditor);
    }
    return new Promise(function (resolve, reject) {
      var existing = document.querySelector('script[data-cz-vditor="1"]');
      if (existing) {
        existing.addEventListener("load", function () {
          if (global.Vditor) resolve(global.Vditor);
          else reject(new Error("Vditor failed to initialize"));
        });
        existing.addEventListener("error", function () {
          reject(new Error("Failed to load Vditor"));
        });
        return;
      }
      var script = document.createElement("script");
      script.src = vditorCdn.replace(/\/$/, "") + "/dist/method.min.js";
      script.async = true;
      script.setAttribute("data-cz-vditor", "1");
      script.onload = function () {
        if (global.Vditor) resolve(global.Vditor);
        else reject(new Error("Vditor failed to initialize"));
      };
      script.onerror = function () {
        reject(new Error("Failed to load Vditor"));
      };
      document.head.appendChild(script);
    });
  }

  function buildShell(root, meta) {
    root.innerHTML =
      '<header class="cz-share-md__header">' +
      '  <div class="cz-share-md__title-wrap">' +
      '    <h1 class="cz-share-md__title"></h1>' +
      '    <div class="cz-share-md__meta"></div>' +
      "  </div>" +
      '  <div class="cz-share-md__actions">' +
      '    <button type="button" class="cz-share-md__btn cz-share-md__toc-toggle" hidden>Contents</button>' +
      '    <button type="button" class="cz-share-md__btn cz-share-md__copy">Copy</button>' +
      "  </div>" +
      "</header>" +
      '<div class="cz-share-md__body">' +
      '  <main class="cz-share-md__main">' +
      '    <div class="cz-share-md__article">' +
      '      <div class="cz-share-md__preview vditor-reset markdown-body"></div>' +
      "    </div>" +
      "  </main>" +
      '  <aside class="cz-share-md__aside">' +
      '    <div class="cz-share-md__aside-head"><span>On this page</span><span class="cz-share-md__toc-count"></span></div>' +
      '    <nav class="cz-share-md__toc" aria-label="Table of contents"></nav>' +
      "  </aside>" +
      '  <div class="cz-share-md__drawer-backdrop" data-cz-close-toc="1"></div>' +
      '  <div class="cz-share-md__drawer">' +
      '    <div class="cz-share-md__aside-head"><span>Table of Contents</span>' +
      '      <button type="button" class="cz-share-md__btn cz-share-md__btn--ghost" data-cz-close-toc="1">Close</button>' +
      "    </div>" +
      '    <nav class="cz-share-md__toc cz-share-md__toc--mobile" aria-label="Mobile table of contents"></nav>' +
      "  </div>" +
      '  <button type="button" class="cz-share-md__top" title="Back to top" aria-label="Back to top">↑</button>' +
      "</div>";

    root.querySelector(".cz-share-md__title").textContent = meta.name || "Markdown";
    var metaBits = [];
    var sizeLabel = formatSize(meta.size);
    if (sizeLabel) metaBits.push(sizeLabel);
    if (metaBits.length) {
      root.querySelector(".cz-share-md__meta").textContent = metaBits.join(" · ");
    }
  }

  function renderToc(navs, items, activeId, onSelect) {
    for (var n = 0; n < navs.length; n += 1) {
      var nav = navs[n];
      nav.innerHTML = "";
      if (!items.length) {
        nav.innerHTML = '<div class="cz-share-md__toc-empty">No headings found</div>';
        continue;
      }
      for (var i = 0; i < items.length; i += 1) {
        var item = items[i];
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className =
          "cz-share-md__toc-item" + (item.id === activeId ? " is-active" : "");
        btn.style.paddingLeft = 8 + (item.level - 1) * 12 + "px";
        btn.textContent = item.text;
        btn.setAttribute("data-toc-id", item.id);
        btn.addEventListener("click", onSelect.bind(null, item.id));
        nav.appendChild(btn);
      }
    }
  }

  function syncDomHeadingIds(previewEl, idPrefix, fallbackItems) {
    var headings = previewEl.querySelectorAll("h1, h2, h3, h4, h5, h6");
    if (!headings.length) return fallbackItems;
    var items = [];
    for (var i = 0; i < headings.length; i += 1) {
      var id = idPrefix + i;
      headings[i].setAttribute("id", id);
      items.push({
        id: id,
        text: (headings[i].textContent || "").trim() || "Section " + (i + 1),
        level: parseInt(headings[i].tagName.substring(1), 10) || 1,
      });
    }
    return items;
  }

  function rewriteMediaUrls(root, origin) {
    if (!root || !origin) return;
    var nodes = root.querySelectorAll("img[src], video[src], audio[src], a[href], source[src]");
    for (var i = 0; i < nodes.length; i += 1) {
      var el = nodes[i];
      var attr = el.hasAttribute("href") ? "href" : "src";
      var value = el.getAttribute(attr) || "";
      if (value.charAt(0) === "/") {
        el.setAttribute(attr, origin.replace(/\/$/, "") + value);
      }
    }
    var videos = root.querySelectorAll("video");
    for (var v = 0; v < videos.length; v += 1) {
      videos[v].setAttribute("controls", "");
      videos[v].setAttribute("playsinline", "");
      videos[v].style.maxWidth = "100%";
      videos[v].style.height = "auto";
      videos[v].style.borderRadius = "12px";
      videos[v].style.display = "block";
      videos[v].style.margin = "0.85em auto";
    }
  }

  var mountSeq = 0;

  function mountMarkdown(container, data, options) {
    var assetOrigin = resolveAssetOrigin();
    var vditorCdn = assetOrigin + "/vditor";
    var theme = resolveTheme(options.theme);
    var text = extractText(data);
    var idPrefix = "cz-md-" + String(++mountSeq) + "-h-";
    var tocItems = extractHeadings(text, idPrefix);
    var activeId = tocItems[0] ? tocItems[0].id : "";
    var disposed = false;

    container.classList.add("cz-share-md");
    container.setAttribute("data-theme", theme);
    container.style.height = container.style.height || "100%";
    buildShell(container, {
      name: data && data.name,
      size: data && data.size,
    });

    var mainEl = container.querySelector(".cz-share-md__main");
    var previewEl = container.querySelector(".cz-share-md__preview");
    var tocNavs = container.querySelectorAll(".cz-share-md__toc");
    var tocToggle = container.querySelector(".cz-share-md__toc-toggle");
    var copyBtn = container.querySelector(".cz-share-md__copy");
    var topBtn = container.querySelector(".cz-share-md__top");
    var countEl = container.querySelector(".cz-share-md__toc-count");

    function setTocOpen(open) {
      container.classList.toggle("is-toc-open", !!open);
    }

    function selectHeading(id) {
      var el = findHeading(previewEl, id);
      if (mainEl && el) {
        var mainRect = mainEl.getBoundingClientRect();
        var elRect = el.getBoundingClientRect();
        var top = elRect.top - mainRect.top + mainEl.scrollTop - 24;
        mainEl.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
      }
      activeId = id;
      renderToc(tocNavs, tocItems, activeId, selectHeading);
      setTocOpen(false);
    }

    function refreshTocUi() {
      if (countEl) countEl.textContent = tocItems.length ? String(tocItems.length) : "";
      if (tocToggle) {
        tocToggle.hidden = tocItems.length === 0;
        tocToggle.textContent = "Contents (" + tocItems.length + ")";
      }
      renderToc(tocNavs, tocItems, activeId, selectHeading);
    }

    refreshTocUi();

    tocToggle.addEventListener("click", function () {
      setTocOpen(!container.classList.contains("is-toc-open"));
    });
    container.querySelectorAll("[data-cz-close-toc]").forEach(function (el) {
      el.addEventListener("click", function () {
        setTocOpen(false);
      });
    });

    copyBtn.addEventListener("click", function () {
      var done = function () {
        copyBtn.textContent = "Copied";
        setTimeout(function () {
          copyBtn.textContent = "Copy";
        }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(function () {
          copyBtn.textContent = "Copy failed";
        });
      } else {
        copyBtn.textContent = "Copy failed";
      }
    });

    topBtn.addEventListener("click", function () {
      mainEl.scrollTo({ top: 0, behavior: "smooth" });
    });

    mainEl.addEventListener("scroll", function () {
      topBtn.classList.toggle("is-visible", mainEl.scrollTop > 300);
      if (!tocItems.length) return;
      var mainRect = mainEl.getBoundingClientRect();
      var current = tocItems[0].id;
      for (var i = 0; i < tocItems.length; i += 1) {
        var heading = findHeading(previewEl, tocItems[i].id);
        if (!heading) continue;
        if (heading.getBoundingClientRect().top - mainRect.top <= 120) {
          current = tocItems[i].id;
        } else {
          break;
        }
      }
      if (current !== activeId) {
        activeId = current;
        renderToc(tocNavs, tocItems, activeId, selectHeading);
      }
    });

    var previewPromise = ensureVditor(vditorCdn)
      .then(function (Vditor) {
        if (disposed) return;
        return Vditor.preview(previewEl, text || "", {
          cdn: vditorCdn,
          mode: theme === "dark" ? "dark" : "light",
          theme: { current: theme === "dark" ? "dark" : "light" },
          hljs: {
            style: theme === "dark" ? "vs2015" : "github",
            lineNumber: true,
          },
          markdown: {
            toc: true,
            mark: true,
            footnotes: true,
            autoSpace: true,
          },
          math: { engine: "KaTeX" },
          after: function () {
            if (disposed) return;
            tocItems = syncDomHeadingIds(previewEl, idPrefix, tocItems);
            activeId = tocItems[0] ? tocItems[0].id : "";
            refreshTocUi();
            rewriteMediaUrls(previewEl, assetOrigin);
          },
        }).then(function () {
          if (disposed) return;
          tocItems = syncDomHeadingIds(previewEl, idPrefix, tocItems);
          activeId = tocItems[0] ? tocItems[0].id : "";
          refreshTocUi();
          rewriteMediaUrls(previewEl, assetOrigin);
        });
      })
      .catch(function (err) {
        if (disposed) return;
        previewEl.textContent = text || "";
        if (typeof options.onError === "function") options.onError(err);
      });

    return {
      promise: previewPromise,
      dispose: function () {
        disposed = true;
      },
    };
  }

  /**
   * @param {HTMLElement} container
   * @param {{
   *   data?: object,
   *   apiUrl?: string,
   *   shareKey?: string,
   *   theme?: 'light'|'dark'|'system',
   *   onError?: (err: Error) => void
   * }} options
   */
  API.mount = function mount(container, options) {
    options = options || {};
    if (!container || !(container instanceof HTMLElement)) {
      throw new Error("CizhenyuShareRender.mount requires a container element");
    }

    var cancelled = false;
    var innerCleanup = null;

    function finishWithData(data) {
      if (cancelled) return { unmount: function () {} };
      if (data && data.type && data.type !== "md") {
        var err = new Error("This renderer only supports type=md (got " + data.type + ")");
        container.classList.add("cz-share-md");
        container.innerHTML = '<div class="cz-share-md__error"></div>';
        container.querySelector(".cz-share-md__error").textContent = err.message;
        if (typeof options.onError === "function") options.onError(err);
        return {
          unmount: function () {
            cancelled = true;
            container.innerHTML = "";
            container.classList.remove("cz-share-md", "is-toc-open");
            container.removeAttribute("data-theme");
          },
        };
      }

      var mounted = mountMarkdown(container, data || {}, options);
      innerCleanup = function () {
        cancelled = true;
        if (mounted && mounted.dispose) mounted.dispose();
        container.innerHTML = "";
        container.classList.remove("cz-share-md", "is-toc-open");
        container.removeAttribute("data-theme");
      };

      return {
        unmount: function () {
          if (innerCleanup) innerCleanup();
        },
      };
    }

    if (options.data) {
      return finishWithData(options.data);
    }

    if (!options.apiUrl) {
      throw new Error("CizhenyuShareRender.mount requires options.data or options.apiUrl");
    }

    container.classList.add("cz-share-md");
    container.innerHTML = '<div class="cz-share-md__meta" style="padding:16px">Loading…</div>';

    var handle = {
      unmount: function () {
        cancelled = true;
        container.innerHTML = "";
        container.classList.remove("cz-share-md", "is-toc-open");
        container.removeAttribute("data-theme");
      },
    };

    loadShareJson(options.apiUrl, options.shareKey)
      .then(function (data) {
        if (cancelled) return;
        var next = finishWithData(data);
        handle.unmount = next.unmount;
      })
      .catch(function (err) {
        if (cancelled) return;
        container.innerHTML = '<div class="cz-share-md__error"></div>';
        container.querySelector(".cz-share-md__error").textContent =
          err && err.message ? err.message : "Failed to load";
        if (typeof options.onError === "function") options.onError(err);
      });

    return handle;
  };
})(typeof window !== "undefined" ? window : globalThis);
