/**
 * Official smart-note share renderer (schemaVersion 1).
 * Global entry: CizhenyuShareRender.mount(container, options)
 */
(function (global) {
  "use strict";

  var API = global.CizhenyuShareRender || (global.CizhenyuShareRender = {});

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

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

  function resolveMediaUrl(url) {
    if (!url) return "";
    if (/^https?:\/\//i.test(url) || url.indexOf("data:") === 0) return url;
    if (url.charAt(0) === "/") {
      try {
        return new URL(url, resolveAssetOrigin() || global.location.origin).href;
      } catch (_e) {
        return url;
      }
    }
    return url;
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

  function formatSize(bytes) {
    if (typeof bytes !== "number" || !isFinite(bytes)) return "";
    if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + " MB";
    if (bytes >= 1024) return (bytes / 1024).toFixed(1) + " KB";
    return bytes + " B";
  }

  function loadShareJson(apiUrl, shareKey) {
    var headers = { Accept: "application/json" };
    if (shareKey) headers["X-Share-Key"] = shareKey;
    var url = apiUrl;
    if (shareKey && url.indexOf("key=") === -1 && url.indexOf("pwd=") === -1) {
      url +=
        (url.indexOf("?") === -1 ? "?" : "&") +
        "key=" +
        encodeURIComponent(shareKey);
    }
    return fetch(url, { headers: headers, credentials: "omit" }).then(
      function (res) {
        if (!res.ok) {
          return res
            .json()
            .catch(function () {
              return {};
            })
            .then(function (body) {
              throw new Error(
                (body && body.error) ||
                  "Failed to load share JSON (" + res.status + ")"
              );
            });
        }
        return res.json();
      }
    );
  }

  function extractBlocks(data) {
    var payload = data && data.payload != null ? data.payload : data;
    if (!payload) return [];
    if (typeof payload === "string") {
      try {
        payload = JSON.parse(payload);
      } catch (_e) {
        return [{ type: "paragraph", content: payload.slice(0, 8000) }];
      }
    }
    if (Array.isArray(payload)) return payload;
    if (payload && Array.isArray(payload.blocks)) return payload.blocks;
    return [];
  }

  function renderInline(content) {
    if (content == null) return "";
    if (typeof content === "string") return escapeHtml(content);
    if (!Array.isArray(content)) return "";
    var html = "";
    for (var i = 0; i < content.length; i += 1) {
      var node = content[i];
      if (!node || typeof node !== "object") continue;
      if (node.type === "link") {
        var href = escapeHtml(node.href || "#");
        html +=
          '<a href="' +
          href +
          '" target="_blank" rel="noopener noreferrer">' +
          renderInline(node.content) +
          "</a>";
        continue;
      }
      var text = escapeHtml(node.text || "");
      var styles = node.styles || {};
      if (styles.bold) text = "<strong>" + text + "</strong>";
      if (styles.italic) text = "<em>" + text + "</em>";
      if (styles.underline) text = "<u>" + text + "</u>";
      if (styles.strike) text = "<s>" + text + "</s>";
      if (styles.code) text = "<code>" + text + "</code>";
      html += text;
    }
    return html;
  }

  function renderBlocks(blocks) {
    if (!Array.isArray(blocks) || !blocks.length) {
      return '<p class="cz-share-note__empty">Empty note</p>';
    }
    var html = "";
    var i = 0;
    while (i < blocks.length) {
      var block = blocks[i];
      var type = (block && block.type) || "paragraph";

      if (type === "bulletListItem" || type === "numberedListItem") {
        var listTag = type === "numberedListItem" ? "ol" : "ul";
        html += "<" + listTag + ">";
        while (
          i < blocks.length &&
          blocks[i] &&
          blocks[i].type === type
        ) {
          html +=
            "<li>" +
            renderInline(blocks[i].content) +
            renderChildren(blocks[i].children) +
            "</li>";
          i += 1;
        }
        html += "</" + listTag + ">";
        continue;
      }

      if (type === "checkListItem") {
        html += '<ul class="cz-share-note__check">';
        while (
          i < blocks.length &&
          blocks[i] &&
          blocks[i].type === "checkListItem"
        ) {
          var checked =
            blocks[i].props && blocks[i].props.checked ? " checked" : "";
          html +=
            "<li><label><input type=\"checkbox\" disabled" +
            checked +
            " />" +
            renderInline(blocks[i].content) +
            "</label>" +
            renderChildren(blocks[i].children) +
            "</li>";
          i += 1;
        }
        html += "</ul>";
        continue;
      }

      if (type === "toggleListItem") {
        html +=
          '<details class="cz-share-note__toggle" open><summary>' +
          renderInline(blocks[i].content) +
          "</summary>" +
          renderChildren(blocks[i].children) +
          "</details>";
        i += 1;
        continue;
      }

      html += renderOneBlock(block);
      i += 1;
    }
    return html;
  }

  function renderChildren(children) {
    if (!Array.isArray(children) || !children.length) return "";
    return '<div class="cz-share-note__children">' + renderBlocks(children) + "</div>";
  }

  function renderOneBlock(block) {
    if (!block || typeof block !== "object") return "";
    var type = block.type || "paragraph";
    var props = block.props || {};
    var contentHtml = renderInline(block.content);
    var kids = renderChildren(block.children);

    if (type === "heading") {
      var level = parseInt(props.level, 10);
      if (!(level >= 1 && level <= 6)) level = 2;
      var heading =
        "<h" + level + ">" + contentHtml + "</h" + level + ">" + kids;
      if (props.isToggleable) {
        return (
          '<details class="cz-share-note__toggle" open><summary>' +
          contentHtml +
          "</summary>" +
          kids +
          "</details>"
        );
      }
      return heading;
    }
    if (type === "paragraph") {
      return "<p>" + contentHtml + "</p>" + kids;
    }
    if (type === "quote") {
      return "<blockquote>" + contentHtml + kids + "</blockquote>";
    }
    if (type === "callout") {
      var calloutType = escapeHtml(props.calloutType || "info");
      return (
        '<div class="cz-share-note__callout" data-callout-type="' +
        calloutType +
        '">' +
        contentHtml +
        kids +
        "</div>"
      );
    }
    if (type === "bookmark") {
      var bUrl = escapeHtml(resolveMediaUrl(props.url || ""));
      var bTitle = escapeHtml(props.title || props.url || "Bookmark");
      var bDesc = escapeHtml(props.description || "");
      var bImage = escapeHtml(resolveMediaUrl(props.image || ""));
      var bFav = escapeHtml(resolveMediaUrl(props.favicon || ""));
      var bSite = escapeHtml(props.siteName || "");
      if (!bUrl) {
        return '<div class="cz-share-note__embed">Bookmark</div>';
      }
      return (
        '<a class="cz-share-note__bookmark" href="' +
        bUrl +
        '" target="_blank" rel="noopener noreferrer">' +
        (bImage
          ? '<img class="cz-share-note__bookmark-image" src="' +
            bImage +
            '" alt="" loading="lazy" />'
          : "") +
        '<div class="cz-share-note__bookmark-body"><div class="cz-share-note__bookmark-title">' +
        bTitle +
        "</div>" +
        (bDesc
          ? '<div class="cz-share-note__bookmark-desc">' + bDesc + "</div>"
          : "") +
        '<div class="cz-share-note__bookmark-meta">' +
        (bFav
          ? '<img src="' + bFav + '" alt="" />'
          : "") +
        "<span>" +
        (bSite || bUrl) +
        "</span></div></div></a>"
      );
    }
    if (type === "columns") {
      var count = props.count === "3" ? 3 : 2;
      var colsHtml = "";
      for (var ci = 0; ci < count; ci += 1) {
        var colKey = "col" + ci;
        var colText = escapeHtml(props[colKey] || "").replace(/\n/g, "<br />");
        colsHtml +=
          '<div class="cz-share-note__column">' + colText + "</div>";
      }
      return (
        '<div class="cz-share-note__columns" data-count="' +
        count +
        '">' +
        colsHtml +
        "</div>"
      );
    }
    if (type === "codeBlock") {
      var code =
        typeof block.content === "string"
          ? escapeHtml(block.content)
          : contentHtml;
      return "<pre><code>" + code + "</code></pre>" + kids;
    }
    if (type === "image") {
      var src = escapeHtml(resolveMediaUrl(props.url || props.src || ""));
      var alt = escapeHtml(props.name || props.caption || "image");
      if (!src) return kids;
      return (
        '<figure class="cz-share-note__media"><img src="' +
        src +
        '" alt="' +
        alt +
        '" loading="lazy" /></figure>' +
        kids
      );
    }
    if (type === "video") {
      var vsrc = escapeHtml(resolveMediaUrl(props.url || props.src || ""));
      if (!vsrc) return kids;
      return (
        '<figure class="cz-share-note__media"><video src="' +
        vsrc +
        '" controls playsinline preload="metadata"></video></figure>' +
        kids
      );
    }
    if (type === "audio") {
      var asrc = escapeHtml(resolveMediaUrl(props.url || props.src || ""));
      if (!asrc) return kids;
      return (
        '<figure class="cz-share-note__media"><audio src="' +
        asrc +
        '" controls preload="metadata"></audio></figure>' +
        kids
      );
    }
    if (type === "file") {
      var fsrc = escapeHtml(resolveMediaUrl(props.url || props.src || ""));
      var fname = escapeHtml(props.name || "Download file");
      if (!fsrc) return kids;
      return (
        '<p class="cz-share-note__file"><a href="' +
        fsrc +
        '" target="_blank" rel="noopener noreferrer">' +
        fname +
        "</a></p>" +
        kids
      );
    }
    if (type === "divider" || type === "horizontalRule") {
      return "<hr />";
    }
    if (type === "embeddedTable") {
      var name = escapeHtml(props.tableName || "Embedded data table");
      var id = escapeHtml(props.tableFileId || "");
      return (
        '<div class="cz-share-note__embed"><strong>' +
        name +
        "</strong>" +
        (id ? "<div>ID: " + id + "</div>" : "") +
        "<div>Embedded table — use the official table share-render kit or the share page preview.</div></div>"
      );
    }
    if (type === "table") {
      return renderNoteTable(block) + kids;
    }
    return "<p>" + contentHtml + "</p>" + kids;
  }

  function renderNoteTable(block) {
    var content = block.content;
    if (!content || typeof content !== "object") {
      return '<div class="cz-share-note__embed">Table</div>';
    }
    var rows = content.rows || (content.tableContent && content.tableContent.rows);
    if (!Array.isArray(rows) || !rows.length) {
      return '<div class="cz-share-note__embed">Empty table</div>';
    }
    var html = '<div class="cz-share-note__table-wrap"><table>';
    for (var r = 0; r < rows.length; r += 1) {
      var cells = rows[r].cells || rows[r];
      if (!Array.isArray(cells)) continue;
      html += "<tr>";
      for (var c = 0; c < cells.length; c += 1) {
        var cell = cells[c];
        var tag = r === 0 || (cell && cell.props && cell.props.isHeader) ? "th" : "td";
        var cellHtml = "";
        if (cell && Array.isArray(cell.content)) {
          cellHtml = renderBlocks(cell.content);
        } else if (typeof cell === "string") {
          cellHtml = escapeHtml(cell);
        } else if (cell && cell.content) {
          cellHtml = renderInline(cell.content);
        }
        html += "<" + tag + ">" + cellHtml + "</" + tag + ">";
      }
      html += "</tr>";
    }
    html += "</table></div>";
    return html;
  }

  // Expose for table.js row-detail reuse when both kits are present.
  API.renderNoteBlocks = renderBlocks;

  function mountNote(container, data, options) {
    var theme = resolveTheme(options.theme);
    var blocks = extractBlocks(data);
    container.classList.add("cz-share-note");
    container.setAttribute("data-theme", theme);
    container.style.height = container.style.height || "100%";

    var sizeLabel = formatSize(data && data.size);
    container.innerHTML =
      '<header class="cz-share-note__header">' +
      '  <div class="cz-share-note__title-wrap">' +
      '    <h1 class="cz-share-note__title"></h1>' +
      '    <div class="cz-share-note__meta"></div>' +
      "  </div>" +
      "</header>" +
      '<main class="cz-share-note__main"><article class="cz-share-note__article"></article></main>';

    container.querySelector(".cz-share-note__title").textContent =
      (data && data.name) || "Smart Note";
    if (sizeLabel) {
      container.querySelector(".cz-share-note__meta").textContent =
        "Smart Note Preview · " + sizeLabel;
    } else {
      container.querySelector(".cz-share-note__meta").textContent =
        "Smart Note Preview";
    }
    container.querySelector(".cz-share-note__article").innerHTML =
      renderBlocks(blocks);

    return {
      dispose: function () {},
    };
  }

  API.mount = function mount(container, options) {
    options = options || {};
    if (!container || !(container instanceof HTMLElement)) {
      throw new Error("CizhenyuShareRender.mount requires a container element");
    }

    var cancelled = false;

    function finishWithData(data) {
      if (cancelled) return { unmount: function () {} };
      if (data && data.type && data.type !== "note") {
        var err = new Error(
          "This renderer only supports type=note (got " + data.type + ")"
        );
        container.classList.add("cz-share-note");
        container.innerHTML = '<div class="cz-share-note__error"></div>';
        container.querySelector(".cz-share-note__error").textContent = err.message;
        if (typeof options.onError === "function") options.onError(err);
        return {
          unmount: function () {
            cancelled = true;
            container.innerHTML = "";
            container.classList.remove("cz-share-note");
            container.removeAttribute("data-theme");
          },
        };
      }

      var mounted = mountNote(container, data || {}, options);
      return {
        unmount: function () {
          cancelled = true;
          if (mounted && mounted.dispose) mounted.dispose();
          container.innerHTML = "";
          container.classList.remove("cz-share-note");
          container.removeAttribute("data-theme");
        },
      };
    }

    if (options.data) return finishWithData(options.data);

    if (!options.apiUrl) {
      throw new Error(
        "CizhenyuShareRender.mount requires options.data or options.apiUrl"
      );
    }

    container.classList.add("cz-share-note");
    container.innerHTML =
      '<div class="cz-share-note__meta" style="padding:16px">Loading…</div>';

    var handle = {
      unmount: function () {
        cancelled = true;
        container.innerHTML = "";
        container.classList.remove("cz-share-note");
        container.removeAttribute("data-theme");
      },
    };

    loadShareJson(options.apiUrl, options.shareKey)
      .then(function (data) {
        if (cancelled) return;
        handle.unmount = finishWithData(data).unmount;
      })
      .catch(function (err) {
        if (cancelled) return;
        container.innerHTML = '<div class="cz-share-note__error"></div>';
        container.querySelector(".cz-share-note__error").textContent =
          err && err.message ? err.message : "Failed to load";
        if (typeof options.onError === "function") options.onError(err);
      });

    return handle;
  };
})(typeof window !== "undefined" ? window : globalThis);
