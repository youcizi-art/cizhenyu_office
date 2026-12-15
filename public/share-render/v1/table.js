/**
 * Official data-table share renderer (schemaVersion 1).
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

  function normalizeDoc(raw) {
    var payload = raw;
    if (raw && raw.payload != null) payload = raw.payload;
    if (typeof payload === "string") {
      try {
        payload = JSON.parse(payload);
      } catch (_e) {
        payload = null;
      }
    }
    if (!payload || typeof payload !== "object") {
      return { version: 1, activeView: "table", columns: [], rows: [] };
    }
    var columns = Array.isArray(payload.columns) ? payload.columns : [];
    var rows = Array.isArray(payload.rows) ? payload.rows : [];
    return {
      version: 1,
      activeView: payload.activeView === "board" ? "board" : "table",
      boardColumnId:
        typeof payload.boardColumnId === "string"
          ? payload.boardColumnId
          : undefined,
      columns: columns,
      rows: rows,
    };
  }

  function listSelectColumns(columns) {
    return columns.filter(function (c) {
      return c && c.type === "select";
    });
  }

  function resolveBoardColumn(columns, boardColumnId) {
    if (boardColumnId) {
      for (var i = 0; i < columns.length; i += 1) {
        if (columns[i].id === boardColumnId && columns[i].type === "select") {
          return columns[i];
        }
      }
    }
    return listSelectColumns(columns)[0] || null;
  }

  function titleColumn(columns) {
    for (var i = 0; i < columns.length; i += 1) {
      if (columns[i] && columns[i].type === "text") return columns[i];
    }
    return columns[0] || null;
  }

  function findOption(column, value) {
    if (!column || !Array.isArray(column.options)) return null;
    for (var i = 0; i < column.options.length; i += 1) {
      if (column.options[i].id === value) return column.options[i];
    }
    return null;
  }

  function cellDisplay(column, value) {
    if (!column) return escapeHtml(value || "");
    if (column.type === "select") {
      var opt = findOption(column, value);
      if (!opt) return escapeHtml(value || "—");
      return (
        '<span class="cz-share-table__badge" data-color="' +
        escapeHtml(opt.color || "gray") +
        '">' +
        escapeHtml(opt.label) +
        "</span>"
      );
    }
    return escapeHtml(value || "—");
  }

  function renderNotePreview(noteContent) {
    if (typeof API.renderNoteBlocks === "function") {
      return API.renderNoteBlocks(noteContent || []);
    }
    if (!Array.isArray(noteContent) || !noteContent.length) {
      return '<p class="cz-share-table__empty">No row note</p>';
    }
    var parts = [];
    for (var i = 0; i < noteContent.length; i += 1) {
      var b = noteContent[i];
      if (!b) continue;
      var text = "";
      if (typeof b.content === "string") text = b.content;
      else if (Array.isArray(b.content)) {
        text = b.content
          .map(function (n) {
            return (n && n.text) || "";
          })
          .join("");
      }
      if (text) parts.push("<p>" + escapeHtml(text) + "</p>");
    }
    return parts.length
      ? parts.join("")
      : '<p class="cz-share-table__empty">No row note</p>';
  }

  function mountTable(container, data, options) {
    var theme = resolveTheme(options.theme);
    var doc = normalizeDoc(data);
    var view = doc.activeView;
    var activeRowId = null;

    container.classList.add("cz-share-table");
    container.setAttribute("data-theme", theme);
    container.style.height = container.style.height || "100%";
    container.style.position = "relative";

    container.innerHTML =
      '<header class="cz-share-table__header">' +
      '  <div><h1 class="cz-share-table__title"></h1><div class="cz-share-table__meta"></div></div>' +
      '  <div class="cz-share-table__toolbar">' +
      '    <button type="button" class="cz-share-table__btn" data-view="table">Table</button>' +
      '    <button type="button" class="cz-share-table__btn" data-view="board">Board</button>' +
      "  </div>" +
      "</header>" +
      '<div class="cz-share-table__body"></div>' +
      '<div class="cz-share-table__drawer-backdrop" data-close="1"></div>' +
      '<aside class="cz-share-table__drawer">' +
      '  <div class="cz-share-table__drawer-head"><span class="cz-share-table__drawer-title">Row</span>' +
      '    <button type="button" class="cz-share-table__btn" data-close="1">Close</button></div>' +
      '  <div class="cz-share-table__drawer-body"></div>' +
      "</aside>";

    container.querySelector(".cz-share-table__title").textContent =
      (data && data.name) || "Data Table";
    container.querySelector(".cz-share-table__meta").textContent =
      "Data Table Preview · " +
      doc.rows.length +
      " rows · " +
      doc.columns.length +
      " columns";

    var bodyEl = container.querySelector(".cz-share-table__body");
    var drawerBody = container.querySelector(".cz-share-table__drawer-body");
    var drawerTitle = container.querySelector(".cz-share-table__drawer-title");

    function setView(next) {
      view = next === "board" ? "board" : "table";
      var buttons = container.querySelectorAll(".cz-share-table__toolbar .cz-share-table__btn");
      for (var i = 0; i < buttons.length; i += 1) {
        buttons[i].classList.toggle(
          "is-active",
          buttons[i].getAttribute("data-view") === view
        );
      }
      renderBody();
    }

    function openDetail(rowId) {
      activeRowId = rowId;
      var row = null;
      for (var i = 0; i < doc.rows.length; i += 1) {
        if (doc.rows[i].id === rowId) {
          row = doc.rows[i];
          break;
        }
      }
      if (!row) return;
      container.classList.add("is-detail-open");
      var titleCol = titleColumn(doc.columns);
      drawerTitle.textContent =
        (titleCol && row.cells && row.cells[titleCol.id]) || "Row detail";

      var html = "";
      for (var c = 0; c < doc.columns.length; c += 1) {
        var col = doc.columns[c];
        html +=
          '<div class="cz-share-table__field"><div class="cz-share-table__field-label">' +
          escapeHtml(col.name) +
          "</div><div>" +
          cellDisplay(col, row.cells ? row.cells[col.id] : "") +
          "</div></div>";
      }
      html +=
        '<div class="cz-share-table__field"><div class="cz-share-table__field-label">Row note</div><div>' +
        renderNotePreview(row.noteContent) +
        "</div></div>";
      drawerBody.innerHTML = html;
    }

    function closeDetail() {
      activeRowId = null;
      container.classList.remove("is-detail-open");
      drawerBody.innerHTML = "";
    }

    function renderGrid() {
      if (!doc.columns.length) {
        bodyEl.innerHTML =
          '<div class="cz-share-table__empty">No columns in this table</div>';
        return;
      }
      var html = '<table class="cz-share-table__grid"><thead><tr>';
      for (var c = 0; c < doc.columns.length; c += 1) {
        html += "<th>" + escapeHtml(doc.columns[c].name) + "</th>";
      }
      html += "</tr></thead><tbody>";
      if (!doc.rows.length) {
        html +=
          '<tr><td colspan="' +
          doc.columns.length +
          '"><div class="cz-share-table__empty">No rows</div></td></tr>';
      } else {
        for (var r = 0; r < doc.rows.length; r += 1) {
          var row = doc.rows[r];
          html += '<tr data-row-id="' + escapeHtml(row.id) + '">';
          for (var i = 0; i < doc.columns.length; i += 1) {
            var col = doc.columns[i];
            html +=
              "<td>" +
              cellDisplay(col, row.cells ? row.cells[col.id] : "") +
              "</td>";
          }
          html += "</tr>";
        }
      }
      html += "</tbody></table>";
      bodyEl.innerHTML = html;
    }

    function renderBoard() {
      var boardCol = resolveBoardColumn(doc.columns, doc.boardColumnId);
      if (!boardCol || !Array.isArray(boardCol.options) || !boardCol.options.length) {
        bodyEl.innerHTML =
          '<div class="cz-share-table__empty">Board view needs a select column</div>';
        return;
      }
      var titleCol = titleColumn(doc.columns);
      var html = '<div class="cz-share-table__board">';
      for (var o = 0; o < boardCol.options.length; o += 1) {
        var opt = boardCol.options[o];
        var laneRows = doc.rows.filter(function (row) {
          return row.cells && row.cells[boardCol.id] === opt.id;
        });
        html +=
          '<div class="cz-share-table__lane"><div class="cz-share-table__lane-head"><span class="cz-share-table__badge" data-color="' +
          escapeHtml(opt.color || "gray") +
          '">' +
          escapeHtml(opt.label) +
          "</span><span>" +
          laneRows.length +
          "</span></div>";
        for (var r = 0; r < laneRows.length; r += 1) {
          var row = laneRows[r];
          var title =
            (titleCol && row.cells && row.cells[titleCol.id]) ||
            "Untitled";
          html +=
            '<div class="cz-share-table__card" data-row-id="' +
            escapeHtml(row.id) +
            '"><div class="cz-share-table__card-title">' +
            escapeHtml(title) +
            '</div><div class="cz-share-table__card-meta">Click for details</div></div>';
        }
        html += "</div>";
      }
      html += "</div>";
      bodyEl.innerHTML = html;
    }

    function renderBody() {
      if (view === "board") renderBoard();
      else renderGrid();
    }

    container.querySelectorAll(".cz-share-table__toolbar .cz-share-table__btn").forEach(
      function (btn) {
        btn.addEventListener("click", function () {
          setView(btn.getAttribute("data-view"));
        });
      }
    );

    container.querySelectorAll("[data-close]").forEach(function (el) {
      el.addEventListener("click", closeDetail);
    });

    bodyEl.addEventListener("click", function (e) {
      var target = e.target;
      while (target && target !== bodyEl) {
        var rowId = target.getAttribute && target.getAttribute("data-row-id");
        if (rowId) {
          openDetail(rowId);
          return;
        }
        target = target.parentNode;
      }
    });

    setView(view);

    return {
      dispose: function () {
        closeDetail();
      },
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
      if (data && data.type && data.type !== "table") {
        var err = new Error(
          "This renderer only supports type=table (got " + data.type + ")"
        );
        container.classList.add("cz-share-table");
        container.innerHTML = '<div class="cz-share-table__error"></div>';
        container.querySelector(".cz-share-table__error").textContent =
          err.message;
        if (typeof options.onError === "function") options.onError(err);
        return {
          unmount: function () {
            cancelled = true;
            container.innerHTML = "";
            container.classList.remove("cz-share-table", "is-detail-open");
            container.removeAttribute("data-theme");
          },
        };
      }

      var mounted = mountTable(container, data || {}, options);
      return {
        unmount: function () {
          cancelled = true;
          if (mounted && mounted.dispose) mounted.dispose();
          container.innerHTML = "";
          container.classList.remove("cz-share-table", "is-detail-open");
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

    container.classList.add("cz-share-table");
    container.innerHTML =
      '<div class="cz-share-table__meta" style="padding:16px">Loading…</div>';

    var handle = {
      unmount: function () {
        cancelled = true;
        container.innerHTML = "";
        container.classList.remove("cz-share-table", "is-detail-open");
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
        container.innerHTML = '<div class="cz-share-table__error"></div>';
        container.querySelector(".cz-share-table__error").textContent =
          err && err.message ? err.message : "Failed to load";
        if (typeof options.onError === "function") options.onError(err);
      });

    return handle;
  };
})(typeof window !== "undefined" ? window : globalThis);
