/* Water Services Provider InfoBase - vanilla JS, no dependencies. */
(function () {
  "use strict";
  const DATA = window.INFOBASE;
  const CFG = window.INFOBASE_CONFIG || {};
  // when opened from disk, prefer the local folder; when hosted, use docsBase
  const DOCS_BASE = (location.protocol === "file:" && CFG.localDocsBase) || CFG.docsBase || null;
  const main = document.getElementById("main");
  const tip = document.getElementById("tooltip");

  // ------------------------------------------------------------------ reference data
  const MODELS = [
    { key: "IBU", label: "In-house business unit", short: "IBU", css: "--m-ibu",
      desc: "The council keeps delivering water services itself, through a ring-fenced business unit inside the council." },
    { key: "Single-council WSO", label: "Single-council WSO", short: "Single WSO", css: "--m-single",
      desc: "One council transfers water services to a water services organisation (a council-controlled company) that it owns outright." },
    { key: "Multi-council WSO", label: "Multi-council WSO", short: "Multi WSO", css: "--m-multi",
      desc: "Two or more councils set up a jointly owned water services organisation to deliver services across their districts." }
  ];
  const MODEL = Object.fromEntries(MODELS.map(m => [m.key, m]));
  const CATEGORIES = [
    { key: "Foundation Documents", desc: "Constitutions, shareholders and partners agreements, statements of expectations and transfer agreements that establish each organisation." },
    { key: "Planning and Accountability", desc: "Water Services Delivery Plans, DIA assessment reports, quarterly monitoring reports to DIA, strategies, policies, charges and reporting." },
    { key: "Media Releases", desc: "Announcements from councils and water organisations on decisions, appointments and milestones." },
    { key: "Board and Governance Meetings", desc: "Agendas, board packs and minutes from boards, shareholder forums and council oversight committees." },
    { key: "Directors and Leadership", desc: "Board member profiles and appointment announcements." },
    { key: "Background", desc: "Context pages captured from provider and council websites." }
  ];
  // approximate latitude of each provider's service area (for the north-to-south strip)
  const LAT = {
    "northland-waters": -35.6, "auckland-sw": -36.85, "thames-coromandel": -37.05, "taheke-bay-waters": -37.7, "iawai": -37.78,
    "whakatane": -37.95, "opotiki": -38.0, "waikato-waters": -38.0, "kawerau": -38.09, "rotorua": -38.14, "gisborne": -38.66,
    "taupo": -38.69, "wairoa-water": -39.03, "wai-hononga": -39.06, "stratford": -39.34, "waters-hawkes-bay": -39.55,
    "south-taranaki": -39.59, "ruapehu-whanganui": -39.7, "manawatu": -40.23, "central-districts-water": -40.35,
    "kapiti": -40.91, "waiti-waters": -40.95, "tiaki-wai": -41.2, "nelson": -41.27, "tasman": -41.33, "marlborough-waters": -41.51,
    "coast-waters": -42.45, "kaikoura-hurunui": -42.8, "waimakariri": -43.3, "christchurch": -43.53, "selwyn-water": -43.62,
    "ashburton": -43.9, "central-south-island-water": -44.4, "waimate": -44.73, "alpine-waters": -45.03, "southern-waters": -45.5,
    "dunedin": -45.87, "southland": -46.1, "invercargill": -46.41
  };
  const FY = ["24/25", "25/26", "26/27", "27/28", "28/29", "29/30", "30/31", "31/32", "32/33", "33/34"];

  const providers = DATA.providers.map(p => Object.assign({}, p, { docs: [] }));
  const byId = Object.fromEntries(providers.map(p => [p.id, p]));
  DATA.documents.forEach(d => { if (byId[d.provider]) byId[d.provider].docs.push(d); });
  const docById = Object.fromEntries(DATA.documents.map(d => [d.id, d]));

  // ------------------------------------------------------------------ state
  let modelFilter = localStorage.getItem("ib-model") || "all";
  if (modelFilter !== "all" && !MODEL[modelFilter]) modelFilter = "all";
  const inModel = p => modelFilter === "all" || p.model === modelFilter;

  // ------------------------------------------------------------------ helpers
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const isNum = v => typeof v === "number" && isFinite(v);
  const nf0 = new Intl.NumberFormat("en-NZ", { maximumFractionDigits: 0 });
  const nf1 = new Intl.NumberFormat("en-NZ", { maximumFractionDigits: 1 });
  const num = v => isNum(v) ? nf0.format(v) : null;
  const dollars = v => isNum(v) ? "$" + nf0.format(v) : null;
  const pct = v => isNum(v) ? nf1.format(v) + "%" : null;
  // money given in $000
  const money = v => {
    if (!isNum(v)) return null;
    const d = v * 1000, a = Math.abs(d);
    if (a >= 1e9) return "$" + (d / 1e9).toFixed(a >= 1e10 ? 1 : 2) + "b";
    if (a >= 1e6) return "$" + (d / 1e6).toFixed(a >= 1e8 ? 0 : 1) + "m";
    return "$" + nf0.format(d);
  };
  const na = (v, f) => { const s = f(v); return s == null ? '<span class="na">n/a</span>' : s; };
  const modelColor = k => `var(${(MODEL[k] || MODELS[0]).css})`;
  const dot = k => `<span class="model-dot" style="background:${modelColor(k)}" aria-hidden="true"></span>`;
  const fmtDate = d => {
    if (!d) return "";
    const [y, m, dd] = d.split("-").map(Number);
    const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1];
    return dd ? `${dd} ${mon} ${y}` : `${mon} ${y}`;
  };
  const fileSize = b => b >= 1e6 ? (b / 1e6).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1e3)) + " KB";
  const median = arr => { const a = arr.filter(isNum).sort((x, y) => x - y); if (!a.length) return null; const m = Math.floor(a.length / 2); return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
  const sumOf = arr => arr.filter(isNum).reduce((s, v) => s + v, 0);
  const svgEl = (w, h, inner, label) => `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">${inner}</svg>`;
  const niceMax = v => { if (v <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(v))); const n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; };
  const shortMoneyAxis = v => { const d = v * 1000; if (d >= 1e9) return "$" + (d / 1e9) + "b"; if (d >= 1e6) return "$" + (d / 1e6) + "m"; if (d === 0) return "$0"; return "$" + (d / 1e3) + "k"; };

  function showTip(html, ev) {
    tip.innerHTML = html; tip.hidden = false;
    const pad = 14, r = tip.getBoundingClientRect();
    let x = ev.clientX + pad, y = ev.clientY + pad;
    if (x + r.width > window.innerWidth - 8) x = ev.clientX - r.width - pad;
    if (y + r.height > window.innerHeight - 8) y = ev.clientY - r.height - pad;
    tip.style.left = x + "px"; tip.style.top = y + "px";
  }
  const hideTip = () => { tip.hidden = true; };
  function bindTips(root, fn) {
    root.querySelectorAll("[data-tip]").forEach(el => {
      const h = fn(el.getAttribute("data-tip"), el);
      el.addEventListener("mousemove", e => showTip(h, e));
      el.addEventListener("mouseleave", hideTip);
      el.addEventListener("focus", () => { const b = el.getBoundingClientRect(); showTip(h, { clientX: b.right, clientY: b.top }); });
      el.addEventListener("blur", hideTip);
    });
  }

  // ------------------------------------------------------------------ model filter
  function renderModelFilter() {
    const box = document.getElementById("model-filter");
    const opts = [{ key: "all", short: "All", label: "All models" }].concat(MODELS);
    box.innerHTML = opts.map(o => `<button type="button" data-model="${esc(o.key)}" aria-pressed="${o.key === modelFilter}" title="${esc(o.label)}">${o.css ? `<span class="swatch" style="background:var(${o.css})"></span>` : ""}${esc(o.short)}</button>`).join("");
    box.querySelectorAll("button").forEach(b => b.addEventListener("click", () => {
      modelFilter = b.dataset.model; localStorage.setItem("ib-model", modelFilter);
      renderModelFilter(); route(true);
    }));
  }

  // ------------------------------------------------------------------ router
  function parseHash() {
    const h = location.hash.replace(/^#\/?/, "");
    const [path, qs] = h.split("?");
    const parts = path.split("/").filter(Boolean);
    return { parts, q: new URLSearchParams(qs || "") };
  }
  function setTab(t) { document.querySelectorAll(".tabs a").forEach(a => a.setAttribute("aria-current", a.dataset.tab === t ? "page" : "false")); }
  let lastPath = "";
  function route(keepScroll) {
    hideTip();
    const { parts, q } = parseHash();
    const view = parts[0] || "providers";
    if (view === "provider" && byId[parts[1]]) { setTab("providers"); viewProvider(byId[parts[1]]); }
    else if (view === "analytics") { setTab("analytics"); viewAnalytics(q); }
    else if (view === "documents") { setTab("documents"); viewDocuments(q); }
    else if (view === "about") { setTab("about"); viewAbout(); }
    else { setTab("providers"); viewProviders(q); }
    const path = parts.slice(0, 2).join("/");
    if (!keepScroll && path !== lastPath) { window.scrollTo(0, 0); main.focus({ preventScroll: true }); }
    lastPath = path;
    document.title = (view === "provider" && byId[parts[1]] ? byId[parts[1]].name + " | " : "") + "Water Services Provider InfoBase";
  }
  function setQuery(q) {
    const { parts } = parseHash();
    const s = q.toString();
    history.replaceState(null, "", "#/" + parts.join("/") + (s ? "?" + s : ""));
  }

  // ------------------------------------------------------------------ PROVIDERS
  function viewProviders(q) {
    const list = providers.filter(inModel);
    const group = q.get("group") || "model";
    const conn = sumOf(list.map(p => p.metrics.dw_conn));
    const nModels = MODELS.map(m => providers.filter(p => p.model === m.key).length);
    main.innerHTML = `
      <h1>${modelFilter === "all" ? `${providers.length} water services providers, from Northland to Southland` : `${list.length} ${esc(MODEL[modelFilter].label)} providers`}</h1>
      <p class="lede">${modelFilter === "all"
        ? `Under Local Water Done Well, councils chose how to deliver drinking water, wastewater and stormwater. ${nModels[0]} kept services in house, ${nModels[1]} are setting up their own water organisation, and ${nModels[2]} are joining with neighbours. Together they serve about ${num(Math.round(conn / 1000) * 1000)} drinking water connections.`
        : esc(MODEL[modelFilter].desc) + ` Together these providers serve about ${num(Math.round(conn / 1000) * 1000)} connections.`}</p>
      <div class="strip-wrap">
        <div class="strip" id="strip"></div>
        <div class="legend" aria-hidden="true">${MODELS.map(m => `<span><span class="swatch" style="background:var(${m.css})"></span>${esc(m.label)}</span>`).join("")}<span class="muted">Circle size shows connections. Select a circle to open the provider.</span></div>
      </div>
      <div class="section">
        <div class="section-head">
          <h2>Provider directory</h2>
          <label class="field">Group by
            <select id="grp"><option value="model">Delivery model</option><option value="region">Region</option><option value="az">Name (A to Z)</option></select>
          </label>
        </div>
        <div id="plist"></div>
      </div>`;
    drawStrip(document.getElementById("strip"));
    const sel = document.getElementById("grp"); sel.value = group;
    sel.addEventListener("change", () => { q.set("group", sel.value); setQuery(q); drawList(sel.value); });
    drawList(group);

    function drawList(g) {
      const box = document.getElementById("plist");
      let groups;
      if (g === "region") {
        const regions = [...new Set(list.map(p => p.region))].sort((a, b) => avgLat(b) - avgLat(a));
        groups = regions.map(r => ({ title: r, items: list.filter(p => p.region === r) }));
      } else if (g === "az") {
        groups = [{ title: "All providers", items: list.slice().sort((a, b) => a.name.localeCompare(b.name)) }];
      } else {
        groups = MODELS.filter(m => modelFilter === "all" || m.key === modelFilter)
          .map(m => ({ title: m.label, model: m.key, desc: m.desc, items: list.filter(p => p.model === m.key) }));
      }
      box.innerHTML = groups.map(gr => `
        <h3 class="group-title">${gr.model ? dot(gr.model) : ""}${esc(gr.title)} <span class="count">${gr.items.length} provider${gr.items.length === 1 ? "" : "s"}</span></h3>
        ${gr.desc ? `<p class="group-desc">${esc(gr.desc)}</p>` : ""}
        <table class="plist">
          <thead><tr><th>Provider</th><th class="hide-sm">Model</th><th class="num">Connections</th><th class="num hide-sm">10-year capex</th><th class="num hide-sm">Revenue per connection</th><th class="num hide-sm">Documents</th></tr></thead>
          <tbody>${gr.items.sort((a, b) => g === "az" ? 0 : (b.metrics.connections || 0) - (a.metrics.connections || 0)).map(p => `
            <tr data-id="${p.id}">
              <td><a class="pname" href="#/provider/${p.id}">${esc(p.name)}</a><span class="pcouncils">${p.councils.length > 1 ? esc(p.councils.join(", ")) : esc(p.region)}</span></td>
              <td class="hide-sm">${dot(p.model)}${esc(MODEL[p.model].short)}</td>
              <td class="num">${na(p.metrics.connections, num)}</td>
              <td class="num hide-sm">${na(p.metrics.capex_total && p.metrics.capex_total[3], money)}</td>
              <td class="num hide-sm">${na(p.metrics.revenue_per_conn, dollars)}</td>
              <td class="num hide-sm">${p.docs.length}</td>
            </tr>`).join("")}</tbody>
        </table>`).join("") || `<div class="empty">No providers match this filter.</div>`;
      box.querySelectorAll("tbody tr").forEach(tr => tr.addEventListener("click", e => { if (e.target.tagName !== "A") location.hash = "#/provider/" + tr.dataset.id; }));
    }
    function avgLat(r) { const ps = providers.filter(p => p.region === r); return sumOf(ps.map(p => LAT[p.id] || -40)) / ps.length; }
  }

  // signature: every provider placed by latitude, north (left) to south (right)
  function drawStrip(el) {
    const W = 1180, H = 290, cy = 160, x0 = 30, x1 = W - 30;
    const latN = -34.6, latS = -46.8;
    const xs = lat => x0 + (lat - latN) / (latS - latN) * (x1 - x0);
    const rOf = c => Math.min(34, 5 + 24 * Math.sqrt((c || 2000) / 170000));
    const nodes = providers.map(p => ({ p, x: xs(LAT[p.id] || -40), r: rOf(p.metrics.connections), y: cy }))
      .sort((a, b) => b.r - a.r);
    const placed = [];
    nodes.forEach(n => {
      for (let k = 0; k < 60; k++) {
        const off = k === 0 ? 0 : Math.ceil(k / 2) * 6 * (k % 2 ? -1 : 1);
        n.y = cy + off;
        if (!placed.some(m => Math.hypot(m.x - n.x, m.y - n.y) < m.r + n.r + 2)) break;
      }
      placed.push(n);
    });
    const ticks = [["Northland", -35.7], ["Auckland", -36.9], ["Waikato", -37.9], ["Hawke's Bay", -39.5], ["Wellington", -41.15],
      ["Canterbury", -43.5], ["Otago", -45.3], ["Southland", -46.3]];
    const strait = xs(-41.42);
    let s = `<line x1="${x0}" y1="${H - 34}" x2="${x1}" y2="${H - 34}" class="region-tick"/>`;
    s += ticks.map(([n, l]) => `<line x1="${xs(l)}" y1="${H - 38}" x2="${xs(l)}" y2="${H - 30}" class="region-tick"/><text class="region-label" x="${xs(l)}" y="${H - 16}" text-anchor="middle">${esc(n)}</text>`).join("");
    s += `<line x1="${strait}" y1="8" x2="${strait}" y2="${H - 40}" stroke="var(--rule)" stroke-dasharray="3 4"/>`;
    s += `<text class="axis-label" x="${strait - 8}" y="16" text-anchor="end">Te Ika-a-Māui North Island</text><text class="axis-label" x="${strait + 8}" y="16">Te Waipounamu South Island</text>`;
    placed.slice().sort((a, b) => a.r - b.r);
    s += nodes.map(n => {
      const dim = !inModel(n.p) ? " dim" : "";
      return `<circle class="bubble${dim}" tabindex="${dim ? -1 : 0}" role="link" aria-label="${esc(n.p.name)}" data-tip="${n.p.id}" data-id="${n.p.id}" cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="${n.r.toFixed(1)}" fill="${modelColor(n.p.model)}"/>`;
    }).join("");
    // direct labels for the largest providers only
    // largest providers get a label in a lane above the strip, joined by a leader line
    const big = nodes.filter(n => (n.p.metrics.connections || 0) >= 45000 && inModel(n.p)).sort((a, b) => a.x - b.x);
    const lanes = [44, 60];
    const laneEnd = lanes.map(() => -Infinity);
    big.forEach(n => {
      const label = shortName(n.p), w = label.length * 6.4;
      let li = laneEnd.findIndex(e => n.x - w / 2 > e + 10);
      if (li < 0) return;
      laneEnd[li] = n.x + w / 2;
      const ly = lanes[li];
      s += `<line class="leader" x1="${n.x.toFixed(1)}" y1="${ly + 4}" x2="${n.x.toFixed(1)}" y2="${(n.y - n.r).toFixed(1)}"/>`;
      s += `<text class="bubble-label" x="${n.x.toFixed(1)}" y="${ly}" text-anchor="middle">${esc(label)}</text>`;
    });
    el.innerHTML = svgEl(W, H, s, "Providers arranged north to south, sized by connections");
    bindTips(el, id => provTip(byId[id]));
    el.querySelectorAll(".bubble").forEach(c => {
      c.addEventListener("click", () => { location.hash = "#/provider/" + c.dataset.id; });
      c.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); location.hash = "#/provider/" + c.dataset.id; } });
    });
  }
  const shortName = p => p.name.replace(/ (District|City) Council$/, "").replace(/ Council \(Stormwater\)$/, " (SW)").replace(/ – Flowing Waters$/, "");
  function provTip(p) {
    const m = p.metrics;
    return `<b>${esc(p.name)}</b><br>${esc(MODEL[p.model].label)}<br>
      <div class="t-row"><span>Connections</span><span>${num(m.connections) || "n/a"}</span></div>
      <div class="t-row"><span>10-year capex</span><span>${money(m.capex_total && m.capex_total[3]) || "n/a"}</span></div>
      <div class="t-row"><span>Revenue per connection</span><span>${dollars(m.revenue_per_conn) || "n/a"}</span></div>`;
  }

  // ------------------------------------------------------------------ PROVIDER PAGE
  function viewProvider(p) {
    const m = p.metrics, f = p.finance;
    const capex = m.capex_total || [];
    const yrs = f.years || 10;
    const fact = (k, v, sub) => `<div class="fact"><dt>${esc(k)}</dt><dd${v == null ? ' class="na"' : ""}>${v == null ? "Not available" : v}${sub ? `<small>${sub}</small>` : ""}</dd></div>`;
    const range = (a, b, f2) => (isNum(a) && isNum(b)) ? `${f2(a)} to ${f2(b)}` : null;
    const docsByCat = CATEGORIES.map(c => ({ c, items: p.docs.filter(d => d.category === c.key) })).filter(x => x.items.length);
    main.innerHTML = `
      <a class="back" href="#/providers">Back to all providers</a>
      <div class="phead">
        <div>
          <h1>${esc(p.name)}</h1>
          <div class="meta">
            <div>${esc(p.region)}</div>
            <div>${p.councils.length > 1 ? "Shareholding councils: " : "Council: "}${esc(p.councils.join(", "))}</div>
            <div>Services: ${esc(p.services)}</div>
          </div>
        </div>
        <div class="badge">${dot(p.model)}${esc(MODEL[p.model].label)}</div>
      </div>
      <dl class="facts">
        ${fact("Population", num(m.population), m.population && p.id === "waters-hawkes-bay" || p.id === "wairoa-water" ? "Serviced population" : "")}
        ${fact("Drinking water connections", num(m.dw_conn))}
        ${fact("Wastewater connections", num(m.ww_conn))}
        ${fact("Stormwater connections", num(m.sw_conn))}
        ${fact("Capital expenditure, 10 years", money(capex[3]), m.capex_source)}
        ${fact(`Operating expenditure, ${yrs} years`, money(f.opex), f.opex != null ? "Including depreciation and interest" : (f.note || ""))}
        ${fact(`Revenue, ${yrs} years`, money(f.revenue), f.basis ? esc(shortBasis(f.basis)) : "")}
        ${fact("Revenue per connection", dollars(m.revenue_per_conn), m.revenue_per_conn ? `Average a year, per ${esc(m.connections_label.replace(/s$/, ""))}` : "")}
        ${fact("Operating cost per connection", dollars(m.opex_per_conn_total), m.opex_per_conn_total ? "Average a year, all operating costs" : "")}
        ${fact("Capex per connection", dollars(m.capex_per_conn), m.capex_per_conn ? "Total over 10 years" : "")}
        ${fact("Average charge, first to last year", range(m.charge_y1, m.charge_y10, dollars), "Average projected charge per connection")}
        ${fact("Annual price increase", pct(m.price_increase && m.price_increase[2]), m.price_increase ? "10-year average" : "")}
        ${fact("Charges as share of income", pct(m.charge_pct_income && m.charge_pct_income[1]), m.charge_pct_income ? `Year 10, up from ${pct(m.charge_pct_income[0]) || "n/a"} in year 1` : "")}
        ${fact("Net debt to operating revenue", pct(m.netdebt_rev && m.netdebt_rev[1]), m.netdebt_rev ? `Year 10 (year 1: ${pct(m.netdebt_rev[0]) || "n/a"})` : "")}
        ${fact("FFO to debt", pct(m.ffo_debt && m.ffo_debt[2]), m.ffo_debt ? "10-year average" : "")}
        ${fact("Debt per connection", dollars(m.debt_pc && m.debt_pc[1]), m.debt_pc ? `Year 10 (year 1: ${dollars(m.debt_pc[0])})` : "")}
        ${fact("Water loss", pct(m.water_loss_pct))}
        ${fact("Service performance measures met", pct(m.los_pct))}
        ${fact("Average consumption", m.consumption_lpd ? num(m.consumption_lpd) + " L" : null, m.consumption_lpd ? "Litres per person per day" : "")}
        ${fact("10-year population growth", pct(m.pop_growth_pct))}
      </dl>
      ${p.note ? `<div class="note">${esc(p.note)}</div>` : ""}
      ${f.note ? `<div class="note">${esc(f.note)}</div>` : ""}
      <div class="section two-col">
        <div class="panel chart" id="finchart"></div>
        <div class="panel chart" id="capchart"></div>
      </div>
      ${dsect(p)}
      <div class="section">
        <div class="section-head"><h2>Documents</h2><p>${p.docs.length} documents for this provider. <a href="#/documents?provider=${p.id}">Open in the document library</a>.</p></div>
        ${docsByCat.map(x => `<details class="dgroup" ${x.c.key === "Planning and Accountability" || x.c.key === "Foundation Documents" ? "open" : ""}>
            <summary><h2 style="display:inline">${esc(x.c.key)}</h2> <span class="muted small">${x.items.length}</span></summary>
            ${docList(x.items, false)}
          </details>`).join("") || `<div class="empty">No documents.</div>`}
      </div>`;
    drawFinance(document.getElementById("finchart"), p);
    drawCapex(document.getElementById("capchart"), p);
    bindDocActions(main);
  }
  const shortBasis = b => b.replace(/ \(projected statement of comprehensive revenue and expense\)/, " (incl. capital revenue)");
  function dsect(p) {
    const d = p.dia || {};
    const items = [["Revenue sufficiency", d.revenue_comment], ["Investment sufficiency", d.investment_comment], ["Financing sufficiency", d.financing_comment]]
      .filter(x => x[1] && x[1].length > 60 && !/^Water Services Delivery Plan pages/i.test(x[1]));
    if (!items.length) return "";
    return `<div class="section"><div class="section-head"><h2>What DIA's assessment found</h2><p>From the Department of Internal Affairs' assessment of the Water Services Delivery Plan.</p></div>
      <div class="panel">${items.map(([k, v]) => `<div class="quote"><h4>${esc(k)}</h4><p>${esc(v.replace(/\s+/g, " ").trim())}</p></div>`).join("")}</div></div>`;
  }

  function drawFinance(el, p) {
    const f = p.finance;
    const rev = f.revenue_series, ex = f.opex_series;
    if (!rev || !ex) {
      el.innerHTML = `<div class="chart-title">Revenue and operating expenditure</div><div class="chart-sub">${f.revenue != null ? `A year-by-year series isn't available for this provider. Totals: revenue ${money(f.revenue)}, operating expenditure ${money(f.opex) || "not available"}${f.years !== 10 ? ` over ${f.years} years` : ""}.` : "Not available."}</div>`;
      return;
    }
    const W = 620, H = 290, L = 54, R = 92, T = 16, B = 34;
    const max = niceMax(Math.max(...rev, ...ex) * 1.05);
    const x = i => L + i * (W - L - R) / 9, y = v => T + (1 - v / max) * (H - T - B);
    let s = `<g class="grid">${[0, .25, .5, .75, 1].map(t => `<line x1="${L}" x2="${W - R}" y1="${y(max * t)}" y2="${y(max * t)}"/>`).join("")}</g>`;
    s += [0, .5, 1].map(t => `<text class="axis" x="${L - 8}" y="${y(max * t) + 4}" text-anchor="end">${shortMoneyAxis(max * t)}</text>`).join("");
    s += FY.map((l, i) => i % 3 === 0 || i === 9 ? `<text class="axis" x="${x(i)}" y="${H - 12}" text-anchor="middle">${l}</text>` : "").join("");
    const path = a => a.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
    s += `<path d="${path(ex)}" fill="none" stroke="var(--ink-2)" stroke-width="2" stroke-dasharray="6 4"/>`;
    s += `<path d="${path(rev)}" fill="none" stroke="var(--river)" stroke-width="2"/>`;
    const ly = [y(rev[9]), y(ex[9])]; if (Math.abs(ly[0] - ly[1]) < 16) { const mid = (ly[0] + ly[1]) / 2; ly[0] = mid + (rev[9] >= ex[9] ? -9 : 9); ly[1] = mid + (rev[9] >= ex[9] ? 9 : -9); }
    s += `<text class="lbl" x="${x(9) + 8}" y="${ly[0] + 4}">Revenue</text><text class="lbl-muted" x="${x(9) + 8}" y="${ly[1] + 4}">Opex</text>`;
    s += `<line id="xh" x1="0" x2="0" y1="${T}" y2="${H - B}" stroke="var(--muted)" stroke-width="1" visibility="hidden"/>`;
    s += FY.map((l, i) => `<rect class="hit" x="${x(i) - (W - L - R) / 18}" y="${T}" width="${(W - L - R) / 9}" height="${H - T - B}" data-i="${i}"/>`).join("");
    el.innerHTML = `<div class="chart-title">Revenue and operating expenditure, by year</div>
      <div class="chart-sub">Projected, FY2024/25 to 2033/34. Operating expenditure includes depreciation and interest.</div>
      <div class="legend" style="margin:0 0 6px"><span><svg width="22" height="8" aria-hidden="true"><line x1="0" y1="4" x2="22" y2="4" stroke="var(--river)" stroke-width="2"/></svg>Revenue</span><span><svg width="22" height="8" aria-hidden="true"><line x1="0" y1="4" x2="22" y2="4" stroke="var(--ink-2)" stroke-width="2" stroke-dasharray="6 4"/></svg>Operating expenditure</span></div>
      ${svgEl(W, H, s, `Revenue and operating expenditure for ${p.name}`)}`;
    const xh = el.querySelector("#xh");
    el.querySelectorAll(".hit").forEach(r => {
      const i = +r.dataset.i;
      r.addEventListener("mousemove", e => { xh.setAttribute("x1", x(i)); xh.setAttribute("x2", x(i)); xh.setAttribute("visibility", "visible");
        showTip(`<b>FY20${FY[i]}</b><div class="t-row"><span>Revenue</span><span>${money(rev[i])}</span></div><div class="t-row"><span>Operating expenditure</span><span>${money(ex[i])}</span></div><div class="t-row"><span>Surplus / (deficit)</span><span>${money(rev[i] - ex[i])}</span></div>`, e); });
      r.addEventListener("mouseleave", () => { xh.setAttribute("visibility", "hidden"); hideTip(); });
    });
  }

  function drawCapex(el, p) {
    const c = p.metrics.capex_total || [];
    const parts = [["Growth", c[0]], ["Levels of service", c[1]], ["Renewals", c[2]]];
    const byService = [["Drinking water", (p.metrics.capex_dw || [])[3]], ["Wastewater", (p.metrics.capex_ww || [])[3]], ["Stormwater", (p.metrics.capex_sw || [])[3]]];
    const rows = (arr, label) => {
      const valid = arr.filter(r => isNum(r[1]));
      if (!valid.length) return "";
      const max = Math.max(...valid.map(r => r[1]), 1), W = 460, rowH = 34, L = 128, R = 70;
      const s = arr.map(([k, v], i) => {
        const w = isNum(v) ? Math.max(isNum(v) && v > 0 ? 3 : 0, (v / max) * (W - L - R)) : 0;
        return `<text class="axis" x="0" y="${i * rowH + 19}" style="fill:var(--ink-2);font-size:12.5px">${esc(k)}</text>
          ${w ? `<path class="bar" data-tip="${esc(k)}|${v}" d="M${L},${i * rowH + 6}h${(w - 4).toFixed(1)}a4,4 0 0 1 4,4v10a4,4 0 0 1 -4,4h${-(w - 4).toFixed(1)}z" fill="var(--river)"/>` : ""}
          <text class="lbl" x="${L + w + 6}" y="${i * rowH + 19}">${isNum(v) ? money(v) : "n/a"}</text>`;
      }).join("");
      return `<div class="chart-sub" style="margin:10px 0 4px">${label}</div>` + svgEl(W, arr.length * rowH, s, label);
    };
    const inner = rows(parts, "By purpose") + rows(byService, "By water service");
    el.innerHTML = `<div class="chart-title">Capital expenditure over 10 years${isNum(c[3]) ? `: ${money(c[3])}` : ""}</div>
      <div class="chart-sub">${esc(p.metrics.capex_source || "")}</div>${inner || `<p class="muted">A breakdown isn't available for this provider.</p>`}`;
    bindTips(el, t => { const [k, v] = t.split("|"); return `<b>${esc(k)}</b><br>${money(+v)} over 10 years${isNum(c[3]) && c[3] ? ` (${(100 * v / c[3]).toFixed(0)}% of total)` : ""}`; });
  }

  // ------------------------------------------------------------------ ANALYTICS
  const METRICS = [
    { k: "population", label: "Population", get: p => p.metrics.population, fmt: num },
    { k: "dw", label: "Drinking water connections", get: p => p.metrics.dw_conn, fmt: num },
    { k: "ww", label: "Wastewater connections", get: p => p.metrics.ww_conn, fmt: num },
    { k: "sw", label: "Stormwater connections", get: p => p.metrics.sw_conn, fmt: num },
    { k: "capex", label: "Capex, 10 years", get: p => (p.metrics.capex_total || [])[3], fmt: money, rank: true },
    { k: "opex", label: "Opex, 10 years", get: p => p.finance.years === 10 ? p.finance.opex : null, fmt: money, rank: true },
    { k: "revenue", label: "Revenue, 10 years", get: p => p.finance.years === 10 ? p.finance.revenue : null, fmt: money, rank: true },
    { k: "rpc", label: "Revenue per connection (a year)", get: p => p.metrics.revenue_per_conn, fmt: dollars, rank: true },
    { k: "opc", label: "Opex per connection (a year)", get: p => p.metrics.opex_per_conn_total, fmt: dollars, rank: true },
    { k: "cpc", label: "Capex per connection (10 years)", get: p => p.metrics.capex_per_conn, fmt: dollars, rank: true },
    { k: "ch1", label: "Average charge, year 1", get: p => p.metrics.charge_y1, fmt: dollars, rank: true },
    { k: "ch10", label: "Average charge, year 10", get: p => p.metrics.charge_y10, fmt: dollars, rank: true },
    { k: "pi", label: "Annual price increase (10-yr avg)", get: p => (p.metrics.price_increase || [])[2], fmt: pct, rank: true },
    { k: "inc", label: "Charges as % of income (yr 10)", get: p => (p.metrics.charge_pct_income || [])[1], fmt: pct, rank: true },
    { k: "nd", label: "Net debt to revenue (yr 10)", get: p => (p.metrics.netdebt_rev || [])[1], fmt: pct, rank: true },
    { k: "dpc", label: "Debt per connection (yr 10)", get: p => (p.metrics.debt_pc || [])[1], fmt: dollars, rank: true },
    { k: "ffo", label: "FFO to debt (10-yr avg)", get: p => (p.metrics.ffo_debt || [])[2], fmt: pct, rank: true },
    { k: "loss", label: "Water loss", get: p => p.metrics.water_loss_pct, fmt: pct, rank: true },
    { k: "los", label: "Performance measures met", get: p => p.metrics.los_pct, fmt: pct, rank: true },
    { k: "docs", label: "Documents", get: p => p.docs.length, fmt: num }
  ];
  const MET = Object.fromEntries(METRICS.map(m => [m.k, m]));

  function viewAnalytics(q) {
    const list = providers.filter(inModel);
    const rankKey = MET[q.get("rank")] ? q.get("rank") : "rpc";
    const capex = sumOf(list.map(p => (p.metrics.capex_total || [])[3]));
    const opex10 = list.filter(p => p.finance.years === 10);
    const totalTile = (ps, get, label) => `<div class="total"><div class="v">${money(sumOf(ps.map(get)))}</div><div class="k">${label}${ps.length < list.length ? `, ${ps.length} of ${list.length} providers` : ""}</div></div>`;
    const scopeNote = modelFilter === "all" ? `all ${providers.length} providers` : `${list.length} ${MODEL[modelFilter].label} providers`;
    main.innerHTML = `
      <h1>Analytics</h1>
      <p class="lede">Key water metrics drawn from each Water Services Delivery Plan and DIA's assessment of it, for ${esc(scopeNote)}. Use the delivery model switch at the top to compare groups.</p>
      <div class="section totals">
        <div class="total"><div class="v">${list.length}</div><div class="k">Providers</div></div>
        <div class="total"><div class="v">${num(sumOf(list.map(p => p.metrics.dw_conn)))}</div><div class="k">Drinking water connections</div></div>
        <div class="total"><div class="v">${money(capex)}</div><div class="k">Capex planned over 10 years</div></div>
        ${totalTile(opex10.filter(p => isNum(p.finance.opex)), p => p.finance.opex, "Opex over 10 years")}
        ${totalTile(opex10.filter(p => isNum(p.finance.revenue)), p => p.finance.revenue, "Revenue over 10 years")}
      </div>
      ${modelFilter === "all" ? `<div class="section"><div class="section-head"><h2>How the delivery models compare</h2><p>Medians across providers in each group, so a few large providers don't dominate.</p></div>
        <div class="panel" style="overflow-x:auto">${compareTable()}</div></div>` : ""}
      <div class="section">
        <div class="section-head"><h2>Ranking</h2>
          <label class="field">Metric<select id="rank">${METRICS.filter(m => m.rank).map(m => `<option value="${m.k}">${esc(m.label)}</option>`).join("")}</select></label>
        </div>
        <div class="panel chart" id="rankchart"></div>
      </div>
      <div class="section">
        <div class="section-head"><h2>Investment against revenue</h2><p>Each circle is a provider. Further right means more capital investment per connection; higher means more revenue per connection. Circle size shows connections.</p></div>
        <div class="panel chart" id="scatter"></div>
      </div>
      <div class="section">
        <div class="section-head"><h2>All metrics</h2><p>Select a column heading to sort. <button class="btn" id="csv" type="button">Download CSV</button></p></div>
        <div class="mtable-wrap" id="mtable"></div>
      </div>`;
    const sel = document.getElementById("rank"); sel.value = rankKey;
    sel.addEventListener("change", () => { q.set("rank", sel.value); setQuery(q); drawRank(sel.value); });
    drawRank(rankKey);
    drawScatter(document.getElementById("scatter"), list);
    let sort = { k: q.get("sort") || "capex", dir: q.get("dir") === "asc" ? 1 : -1 };
    drawTable();
    document.getElementById("csv").addEventListener("click", () => downloadCSV(list));

    function drawRank(k) {
      const m = MET[k];
      const rows = list.map(p => ({ p, v: m.get(p) })).filter(r => isNum(r.v)).sort((a, b) => b.v - a.v);
      const missing = list.length - rows.length;
      const el = document.getElementById("rankchart");
      if (!rows.length) { el.innerHTML = `<div class="empty">No values for this metric.</div>`; return; }
      const W = 1100, rowH = 22, L = 250, R = 90, H = rows.length * rowH + 8;
      const max = Math.max(...rows.map(r => r.v)), min = Math.min(0, ...rows.map(r => r.v));
      const sx = v => L + (v - min) / (max - min || 1) * (W - L - R);
      let s = rows.map((r, i) => {
        const y = i * rowH + 4, x0 = sx(0), x1 = sx(r.v), w = Math.abs(x1 - x0);
        const left = Math.min(x0, x1);
        const d = w > 5 ? (r.v >= 0 ? `M${left},${y + 3}h${w - 4}a4,4 0 0 1 4,4v6a4,4 0 0 1 -4,4h${-(w - 4)}z` : `M${left + 4},${y + 3}h${w - 4}v14h${-(w - 4)}a4,4 0 0 1 -4,-4v-6a4,4 0 0 1 4,-4z`) : `M${left},${y + 3}h${Math.max(w, 1.5)}v14h${-Math.max(w, 1.5)}z`;
        return `<a href="#/provider/${r.p.id}"><text class="axis" x="${L - 10}" y="${y + 14}" text-anchor="end" style="fill:var(--ink-2);font-size:12.5px">${esc(r.p.name)}</text></a>
          <path class="bar" d="${d}" fill="${modelColor(r.p.model)}" data-tip="${r.p.id}"/>
          <text class="lbl" x="${Math.max(x1, x0) + 6}" y="${y + 14}" style="font-size:11.5px">${m.fmt(r.v)}</text>`;
      }).join("");
      if (min < 0) s += `<line x1="${sx(0)}" x2="${sx(0)}" y1="0" y2="${H}" class="baseline" stroke="var(--rule)"/>`;
      el.innerHTML = `<div class="chart-title">${esc(m.label)}</div><div class="chart-sub">Bar colour shows delivery model.${missing ? ` ${missing} provider${missing === 1 ? " has" : "s have"} no value and ${missing === 1 ? "is" : "are"} left out.` : ""}</div>
        <div class="legend" style="margin:0 0 8px">${MODELS.filter(mm => list.some(p => p.model === mm.key)).map(mm => `<span><span class="swatch" style="background:var(${mm.css})"></span>${esc(mm.label)}</span>`).join("")}</div>
        ${svgEl(W, H, s, "Ranking of providers by " + m.label)}`;
      bindTips(el, id => { const p = byId[id]; return `<b>${esc(p.name)}</b><br>${esc(MODEL[p.model].label)}<div class="t-row"><span>${esc(m.label)}</span><span>${m.fmt(m.get(p))}</span></div>`; });
    }

    function drawTable() {
      const cols = [{ k: "name", label: "Provider" }, { k: "model", label: "Model" }].concat(METRICS);
      const val = (p, k) => k === "name" ? p.name : k === "model" ? MODEL[p.model].short : MET[k].get(p);
      const rows = list.slice().sort((a, b) => {
        const va = val(a, sort.k), vb = val(b, sort.k);
        if (typeof va === "string" || typeof vb === "string") return sort.dir * String(va || "").localeCompare(String(vb || ""));
        if (!isNum(va)) return 1; if (!isNum(vb)) return -1; return sort.dir * (va - vb);
      });
      const box = document.getElementById("mtable");
      box.innerHTML = `<table class="mtable"><thead><tr>${cols.map(c => `<th scope="col" ${c.k === sort.k ? `aria-sort="${sort.dir > 0 ? "ascending" : "descending"}"` : ""}><button type="button" data-k="${c.k}">${esc(c.label)}</button></th>`).join("")}</tr></thead>
        <tbody>${rows.map(p => `<tr><td><a href="#/provider/${p.id}">${esc(p.name)}</a></td><td>${dot(p.model)}${esc(MODEL[p.model].short)}</td>${METRICS.map(m => `<td>${na(m.get(p), m.fmt)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
      box.querySelectorAll("th button").forEach(b => b.addEventListener("click", () => {
        const k = b.dataset.k; sort = { k, dir: sort.k === k ? -sort.dir : (k === "name" || k === "model" ? 1 : -1) };
        q.set("sort", sort.k); q.set("dir", sort.dir > 0 ? "asc" : "desc"); setQuery(q); drawTable();
        box.querySelector(`th button[data-k="${k}"]`).focus();
      }));
    }
  }

  function compareTable() {
    const rows = [["rpc", "Revenue per connection (a year)"], ["opc", "Opex per connection (a year)"], ["cpc", "Capex per connection (10 years)"],
      ["ch10", "Average charge, year 10"], ["pi", "Annual price increase"], ["nd", "Net debt to revenue, year 10"], ["dpc", "Debt per connection, year 10"], ["loss", "Water loss"]];
    const groups = MODELS.map(m => providers.filter(p => p.model === m.key));
    return `<table class="compare"><thead><tr><th>Median</th>${MODELS.map((m, i) => `<th>${dot(m.key)}${esc(m.label)} <span class="muted">(${groups[i].length})</span></th>`).join("")}<th>All providers</th></tr></thead>
      <tbody>${rows.map(([k, l]) => `<tr><td>${esc(l)}</td>${groups.map(g => `<td>${na(median(g.map(MET[k].get)), MET[k].fmt)}</td>`).join("")}<td>${na(median(providers.map(MET[k].get)), MET[k].fmt)}</td></tr>`).join("")}
      <tr><td>Connections, total</td>${groups.map(g => `<td>${num(sumOf(g.map(p => p.metrics.dw_conn)))}</td>`).join("")}<td>${num(sumOf(providers.map(p => p.metrics.dw_conn)))}</td></tr></tbody></table>`;
  }

  function drawScatter(el, list) {
    const pts = list.filter(p => isNum(p.metrics.capex_per_conn) && isNum(p.metrics.revenue_per_conn));
    const W = 1100, H = 440, L = 70, R = 30, T = 20, B = 46;
    const xmax = niceMax(Math.max(...pts.map(p => p.metrics.capex_per_conn)) * 1.05);
    const ymax = niceMax(Math.max(...pts.map(p => p.metrics.revenue_per_conn)) * 1.08);
    const sx = v => L + v / xmax * (W - L - R), sy = v => T + (1 - v / ymax) * (H - T - B);
    const r = c => Math.min(30, 4.5 + 20 * Math.sqrt((c || 2000) / 170000));
    let s = `<g class="grid">${[0, .25, .5, .75, 1].map(t => `<line x1="${L}" x2="${W - R}" y1="${sy(ymax * t)}" y2="${sy(ymax * t)}"/><line y1="${T}" y2="${H - B}" x1="${sx(xmax * t)}" x2="${sx(xmax * t)}"/>`).join("")}</g>`;
    s += [0, .25, .5, .75, 1].map(t => `<text class="axis" x="${L - 8}" y="${sy(ymax * t) + 4}" text-anchor="end">$${nf0.format(ymax * t)}</text><text class="axis" x="${sx(xmax * t)}" y="${H - B + 18}" text-anchor="middle">$${nf0.format(xmax * t)}</text>`).join("");
    s += `<text class="axis" x="${(L + W - R) / 2}" y="${H - 6}" text-anchor="middle">Capex per connection over 10 years</text>`;
    s += `<text class="axis" transform="translate(16 ${(T + H - B) / 2}) rotate(-90)" text-anchor="middle">Revenue per connection a year</text>`;
    const sorted = pts.slice().sort((a, b) => (b.metrics.connections || 0) - (a.metrics.connections || 0));
    s += sorted.map(p => `<circle class="dot" data-tip="${p.id}" cx="${sx(p.metrics.capex_per_conn).toFixed(1)}" cy="${sy(p.metrics.revenue_per_conn).toFixed(1)}" r="${r(p.metrics.connections).toFixed(1)}" fill="${modelColor(p.model)}" fill-opacity="0.85" stroke="var(--surface)" stroke-width="2" style="cursor:pointer"/>`).join("");
    // label the notable points: highest on either axis
    const notable = new Set([...pts].sort((a, b) => b.metrics.capex_per_conn - a.metrics.capex_per_conn).slice(0, 3)
      .concat([...pts].sort((a, b) => b.metrics.revenue_per_conn - a.metrics.revenue_per_conn).slice(0, 3)).map(p => p.id));
    s += pts.filter(p => notable.has(p.id)).map(p => `<text class="lbl" x="${(sx(p.metrics.capex_per_conn) + r(p.metrics.connections) + 4).toFixed(1)}" y="${(sy(p.metrics.revenue_per_conn) + 4).toFixed(1)}" style="font-size:11.5px">${esc(shortName(p))}</text>`).join("");
    el.innerHTML = `<div class="legend" style="margin:0 0 8px">${MODELS.filter(mm => pts.some(p => p.model === mm.key)).map(mm => `<span><span class="swatch" style="background:var(${mm.css})"></span>${esc(mm.label)}</span>`).join("")}</div>` +
      svgEl(W, H, s, "Scatter of capex per connection against revenue per connection");
    bindTips(el, id => provTip(byId[id]) + `<div class="t-row"><span>Capex per connection</span><span>${dollars(byId[id].metrics.capex_per_conn)}</span></div>`);
    el.querySelectorAll(".dot").forEach(c => c.addEventListener("click", () => { location.hash = "#/provider/" + c.dataset.tip; }));
  }

  function downloadCSV(list) {
    const cols = [["Provider", p => p.name], ["Delivery model", p => p.model], ["Region", p => p.region], ["Councils", p => p.councils.join("; ")]]
      .concat(METRICS.map(m => [m.label, m.get]))
      .concat([["Finance years", p => p.finance.years], ["Revenue basis", p => p.finance.basis], ["Revenue, all years ($000)", p => p.finance.revenue], ["Opex, all years ($000)", p => p.finance.opex]]);
    const cell = v => v == null ? "" : /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v);
    const csv = [cols.map(c => cell(c[0])).join(",")].concat(list.map(p => cols.map(c => cell(c[1](p))).join(","))).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv" }));
    a.download = "water-services-providers.csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // ------------------------------------------------------------------ DOCUMENTS
  function viewDocuments(q) {
    const cat = q.get("cat") || "all", prov = q.get("provider") || "", type = q.get("type") || "", text = q.get("q") || "", group = q.get("group") || "category";
    const pool = DATA.documents.filter(d => inModel(byId[d.provider]));
    const provOpts = providers.filter(inModel).sort((a, b) => a.name.localeCompare(b.name));
    main.innerHTML = `
      <h1>Document library</h1>
      <p class="lede">${num(pool.length)} documents ${modelFilter === "all" ? "across all providers" : `for ${esc(MODEL[modelFilter].label)} providers`}, organised by category. Search covers titles and the opening text of each document.</p>
      <div class="controls section" style="margin-top:22px">
        <label class="field">Search<input type="search" id="dq" placeholder="For example: constitution, chief executive, LGFA" value="${esc(text)}"></label>
        <label class="field">Provider<select id="dp"><option value="">All providers</option>${provOpts.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join("")}</select></label>
        <label class="field">Document type<select id="dt"></select></label>
        <label class="field">Group by<select id="dg"><option value="category">Category</option><option value="provider">Provider</option></select></label>
      </div>
      <div class="cat-tabs" id="cats" role="group" aria-label="Category"></div>
      <div id="dresults"></div>`;
    const dq = document.getElementById("dq"), dp = document.getElementById("dp"), dt = document.getElementById("dt"), dg = document.getElementById("dg");
    dp.value = byId[prov] && inModel(byId[prov]) ? prov : ""; dg.value = group;
    let state = { cat, prov: dp.value, type, text, group };
    const apply = () => {
      const t = state.text.trim().toLowerCase().split(/\s+/).filter(Boolean);
      const base = pool.filter(d => (!state.prov || d.provider === state.prov) &&
        (!t.length || t.every(w => (d.title + " " + d.excerpt + " " + d.file + " " + byId[d.provider].name).toLowerCase().includes(w))));
      // category chips with counts
      const counts = Object.fromEntries(CATEGORIES.map(c => [c.key, base.filter(d => d.category === c.key).length]));
      document.getElementById("cats").innerHTML = `<button type="button" data-c="all" aria-pressed="${state.cat === "all"}">All categories<span class="n">${base.length}</span></button>` +
        CATEGORIES.map(c => `<button type="button" data-c="${esc(c.key)}" aria-pressed="${state.cat === c.key}">${esc(c.key)}<span class="n">${counts[c.key]}</span></button>`).join("");
      document.querySelectorAll("#cats button").forEach(b => b.addEventListener("click", () => { state.cat = b.dataset.c; state.type = ""; sync(); apply(); }));
      const inCat = base.filter(d => state.cat === "all" || d.category === state.cat);
      const types = [...new Set(inCat.map(d => d.type))].sort();
      dt.innerHTML = `<option value="">All types</option>` + types.map(t2 => `<option>${esc(t2)}</option>`).join("");
      if (!types.includes(state.type)) state.type = "";
      dt.value = state.type;
      const shown = inCat.filter(d => !state.type || d.type === state.type);
      renderResults(shown, state);
    };
    const sync = () => {
      const nq = new URLSearchParams();
      if (state.cat !== "all") nq.set("cat", state.cat); if (state.prov) nq.set("provider", state.prov);
      if (state.type) nq.set("type", state.type); if (state.text) nq.set("q", state.text); if (state.group !== "category") nq.set("group", state.group);
      setQuery(nq);
    };
    let timer;
    dq.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => { state.text = dq.value; sync(); apply(); }, 180); });
    dp.addEventListener("change", () => { state.prov = dp.value; sync(); apply(); });
    dt.addEventListener("change", () => { state.type = dt.value; sync(); apply(); });
    dg.addEventListener("change", () => { state.group = dg.value; sync(); apply(); });
    apply();
  }

  function renderResults(docs, state) {
    const box = document.getElementById("dresults");
    if (!docs.length) { box.innerHTML = `<div class="empty">No documents match. Try a shorter search, or choose All categories.</div>`; return; }
    let html = "";
    const LIMIT = 12;
    if (state.group === "provider") {
      const ids = [...new Set(docs.map(d => d.provider))].sort((a, b) => byId[a].name.localeCompare(byId[b].name));
      html = ids.map(id => {
        const items = docs.filter(d => d.provider === id), p = byId[id];
        return `<section class="dgroup"><h2>${dot(p.model)}<a href="#/provider/${id}" style="color:inherit;text-decoration:none">${esc(p.name)}</a> <span class="count">${items.length}</span></h2>
          ${CATEGORIES.filter(c => items.some(d => d.category === c.key)).map(c => `<div class="dsub">${esc(c.key)}</div>${docList(items.filter(d => d.category === c.key), false)}`).join("")}</section>`;
      }).join("");
    } else {
      html = CATEGORIES.filter(c => docs.some(d => d.category === c.key)).map(c => {
        const items = docs.filter(d => d.category === c.key);
        const one = state.cat !== "all";
        const lim = one ? 60 : LIMIT;
        const subtypes = c.key === "Planning and Accountability" && one && !state.type ? [...new Set(items.map(d => d.type))] : null;
        const listHtml = subtypes
          ? subtypeOrder(subtypes).map(t => `<div class="dsub">${esc(t)} <span class="muted small">${items.filter(d => d.type === t).length}</span></div>${docList(items.filter(d => d.type === t), true, 25)}`).join("")
          : docList(items, true, lim);
        return `<section class="dgroup"><h2>${esc(c.key)} <span class="count">${items.length}</span></h2><p>${esc(c.desc)}</p>${listHtml}</section>`;
      }).join("");
    }
    box.innerHTML = html;
    box.querySelectorAll("[data-more]").forEach(b => b.addEventListener("click", () => {
      const ul = b.previousElementSibling; ul.querySelectorAll("li[hidden]").forEach(li => li.hidden = false); b.remove();
    }));
    bindDocActions(box);
  }
  const TYPE_ORDER = ["Water services delivery plan", "DIA assessment report", "Quarterly monitoring report", "Strategy", "Annual and interim reports", "Policy", "Fees and charges", "Information disclosure and performance", "Asset and risk management", "Consultation and engagement", "Council decisions", "Advice and analysis"];
  const subtypeOrder = ts => ts.sort((a, b) => (TYPE_ORDER.indexOf(a) + 99) % 99 - (TYPE_ORDER.indexOf(b) + 99) % 99);

  function docList(items, showProvider, limit) {
    limit = limit || 9999;
    const sorted = items.slice().sort((a, b) => (b.date || "").localeCompare(a.date || "") || a.title.localeCompare(b.title));
    return `<ul class="dlist">${sorted.map((d, i) => {
      const p = byId[d.provider];
      const fileLink = DOCS_BASE ? `<a class="btn" href="${esc(DOCS_BASE + d.path.split("/").map(encodeURIComponent).join("/"))}" target="_blank" rel="noopener">Open file</a>` : "";
      return `<li ${i >= limit ? "hidden" : ""}>
        <div>
          <div class="dtitle">${esc(d.title)}</div>
          <div class="dmeta">
            ${showProvider ? `<span>${dot(p.model)}<a href="#/provider/${p.id}">${esc(p.name)}</a></span>` : ""}
            <span>${esc(d.type)}</span>
            ${d.date ? `<span>${fmtDate(d.date)}</span>` : d.captured ? `<span>Captured ${fmtDate(d.captured)}</span>` : ""}
            <span>${d.ext.toUpperCase()}, ${fileSize(d.size)}</span>
          </div>
        </div>
        <div class="dactions">
          ${d.body ? `<button class="btn" type="button" data-read="${d.id}">Read</button>` : ""}
          ${d.url ? `<a class="btn" href="${esc(d.url)}" target="_blank" rel="noopener">Source page</a>` : ""}
          ${fileLink}
        </div>
        <div class="dexcerpt">${esc(d.excerpt)}</div>
      </li>`;
    }).join("")}</ul>${sorted.length > limit ? `<button class="btn more" type="button" data-more>Show all ${sorted.length}</button>` : ""}`;
  }
  function bindDocActions(root) {
    root.querySelectorAll("[data-read]").forEach(b => b.addEventListener("click", () => openReader(docById[b.dataset.read])));
  }
  function openReader(d) {
    const p = byId[d.provider];
    document.getElementById("reader-body").innerHTML = `
      <p class="muted small" style="margin-top:14px">${esc(p.name)}, ${esc(d.category)}${d.date ? ", " + fmtDate(d.date) : ""}</p>
      <h2>${esc(d.title)}</h2>
      ${d.url ? `<p class="small"><a href="${esc(d.url)}" target="_blank" rel="noopener">View the original page</a></p>` : ""}
      <div class="rtext">${esc(d.body)}</div>`;
    const dlg = document.getElementById("reader");
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
  }

  // ------------------------------------------------------------------ ABOUT
  function viewAbout() {
    const gaps = providers.filter(p => p.finance.note || p.note || p.finance.years !== 10);
    const counts = CATEGORIES.map(c => [c.key, DATA.documents.filter(d => d.category === c.key).length]);
    main.innerHTML = `<div class="prose">
      <h1>Sources and method</h1>
      <p class="lede">The InfoBase brings together ${num(DATA.documents.length)} documents for ${providers.length} water services providers, and pulls comparable figures out of the plans councils submitted under the Local Government (Water Services Preliminary Arrangements) Act 2024.</p>
      <h2>Where the figures come from</h2>
      <ul>
        <li><b>Population, connections, per-connection measures, charges, debt ratios, water loss and capex by category</b> come from the standard summary page in each Department of Internal Affairs (DIA) assessment report. DIA prepared those summaries from each council's Water Services Delivery Plan (WSDP).</li>
        <li><b>Revenue and operating expenditure over 10 years</b> come from the projected financial statements in each WSDP. Revenue is total revenue, which includes capital revenue such as development contributions and subsidies; where only operating revenue was available that is stated on the provider page. Operating expenditure is total expenses, including depreciation and interest.</li>
        <li><b>Capex over 10 years</b> is DIA's total from its summary page. Where DIA did not publish one, the WSDP's own capital expenditure tables are used and the provider page says so.</li>
        <li><b>Revenue per connection</b> is average annual revenue divided by drinking water connections (wastewater connections where there are none; stormwater connections for Auckland's stormwater plan). It is a broad measure, not the charge a household pays: see the average charge figures for that.</li>
        <li>Multi-council figures are for the combined organisation where a joint plan exists. Where councils filed separate plans, their figures are added together.</li>
      </ul>
      <h2>Known gaps</h2>
      <table><tbody>${gaps.map(p => `<tr><td><a href="#/provider/${p.id}">${esc(p.name)}</a></td><td>${esc([p.note, p.finance.note, p.finance.years !== 10 ? `Revenue and opex cover ${p.finance.years} years: ${p.finance.basis}.` : ""].filter(Boolean).join(" "))}</td></tr>`).join("")}</tbody></table>
      <p>Values were extracted automatically from PDF text and checked by hand against the source tables where layouts differed. Treat them as a guide and confirm against the source document before relying on a single figure.</p>
      <h2>How documents are organised</h2>
      <table><tbody>${counts.map(([k, n]) => `<tr><td>${esc(k)}</td><td>${n}</td><td>${esc(CATEGORIES.find(c => c.key === k).desc)}</td></tr>`).join("")}</tbody></table>
      <p>Statements of expectations, constitutions and agreements are filed as foundation documents wherever they sat in the source folders. Dates come from file names or, failing that, the first date in the document. Background pages show the date they were captured.</p>
      <h2>Delivery models</h2>
      <ul>${MODELS.map(m => `<li>${dot(m.key)}<b>${esc(m.label)}</b>: ${esc(m.desc)}</li>`).join("")}</ul>
      <p class="muted small">Data generated ${esc(DATA.generated)}.</p>
    </div>`;
  }

  // ------------------------------------------------------------------ boot
  renderModelFilter();
  window.addEventListener("hashchange", () => route(false));
  route(false);
})();
