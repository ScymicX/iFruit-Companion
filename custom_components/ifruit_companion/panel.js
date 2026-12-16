const types = {
  heading: ["Heading", 1, 0],
  divider: ["Divider", 1, 0],
  status: [
    "Status",
    2,
    0,
    "sensor binary_sensor climate media_player light switch input_boolean fan vacuum cover person device_tracker",
  ],
  temperature: ["Thermostat", 1, 2, "climate"],
  text: ["Text", 1, 0, "sensor binary_sensor"],
  metric: ["Sensor", 2, 0, "sensor binary_sensor"],
  toggle: ["State pill", 2, 1, "light switch input_boolean"],
  slider: ["Dimmer", 2, 2, "light"],
  switch: ["Switch", 2, 1, "light switch input_boolean"],
  action: ["Toggle with value", 2, 1, "light switch input_boolean"],
  range: ["Dimmer bar", 2, 2, "light"],
  meter: ["Percentage", 2, 0, "sensor"],
  stepper: ["Choice", 1, 2, "input_select select"],
  pair: ["2 columns", 2, 2],
  trio: ["3 columns", 3, 3],
  quad: ["4 columns", 4, 4],
  previous: ["Previous page", 1, 1],
  primary: ["Action", 1, 1, "scene script button input_button"],
  button: ["Next page", 1, 1],
};
function thermostat(s, unit) {
  const a = s?.attributes || {};
  const step = a.target_temp_step || (unit === "°F" ? 1 : 0.5);
  if (
    !s ||
    ["unavailable", "unknown"].includes(s.state) ||
    !(a.supported_features & 1) ||
    ![step, a.min_temp, a.max_temp, a.temperature].every(Number.isFinite) ||
    step <= 0 ||
    a.temperature < a.min_temp ||
    a.temperature > a.max_temp
  )
    return null;
  return { value: a.temperature, step, min: a.min_temp, max: a.max_temp };
}
function statusText(s, id) {
  if (!s || ["unknown", "unavailable"].includes(s.state)) return "Unavailable";
  if (
    s.attributes.device_class === "battery_charging" ||
    /_(is_charging|battery_charging)$/.test(id)
  ) {
    if (s.state === "on") return "Charging";
    if (s.state === "off") return "Not charging";
  }
  return s.state.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
}
const widths = { pair: 2, trio: 3, quad: 4 };
const cells = (row) => row.cells || [row];
const rowName = (row) =>
  cells(row)
    .map((c) => c.label || "…")
    .join(" · ");
const colors = {
  blue: "#285acf",
  purple: "#6832af",
  green: "#188456",
  amber: "#eba52c",
  red: "#d12443",
  accent: "#ffa3c7",
  secondary: "#51cec4",
};
const palette = {
  ...colors,
  night: "#110d0e",
  charcoal: "#332d2e",
  white: "#f4edef",
  mist: "#ded6d8",
  black: "#000000",
  paper: "#efeff4",
  silver: "#d3d4db",
  ink: "#20212a",
  slate: "#666779",
};
const defaults = {
  background: "night",
  header: "charcoal",
  title: "white",
  surface: "charcoal",
  text: "white",
  muted: "mist",
  radius: 24,
  gap: 12,
};
const esc = (x) =>
  String(x ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;")
    .replaceAll(">", "&gt;");
const initial = () => ({
  color: "accent",
  pages: [
    ["heading", "switch", "switch", "range"].map((type, i) => ({
      type,
      label: ["Living room", "Side table", "Dining table", "Brightness"][i],
      id: "",
    })),
  ],
});
const style = `
:host{display:block;height:100%;overflow:auto;background:var(--primary-background-color,#10161e);color:var(--primary-text-color,#eaf2fa);font:14px/1.5 system-ui;--a:var(--primary-color,#53c7fb)}
*{box-sizing:border-box}main{max-width:1280px;margin:auto;padding:24px}header,.bar,.line{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
h1,h2,p{margin:0}h1{font-size:23px;letter-spacing:-.7px}h2{font-size:16px;margin-bottom:12px}
p,small,label{color:var(--secondary-text-color,#a2b3c5)}small{font-size:12px}label{display:block;margin:14px 0 5px}
.upgrade{padding:14px 18px;margin-bottom:16px;border-left:4px solid var(--a);border-radius:8px;background:var(--card-background-color,#19222e)}
.upgrade p{margin:4px 0 10px}.upgrade a{color:var(--a);font-weight:600;margin-right:12px}
.report{color:inherit;text-decoration:none;padding:9px 12px;border:1px solid var(--divider-color,#415366);border-radius:10px}.report:hover,.report:focus-visible{border-color:var(--a)}
header{margin-bottom:20px}.sp{flex:1}.grid{display:grid;grid-template-columns:1fr minmax(295px,1.08fr) 1fr;gap:16px;margin:16px 0;align-items:start}
section,.bar,details{background:var(--card-background-color,#19222e);border:1px solid var(--divider-color,#324150);border-radius:18px;padding:18px}
button,input,select{font:inherit;background:var(--secondary-background-color,#253447);border:1px solid transparent;color:inherit;padding:9px 12px;border-radius:10px;max-width:100%;min-width:0}
input,select{width:100%;border-color:var(--divider-color,#415366)}
button,summary{cursor:pointer;font-weight:600}button:hover,button.sel{border-color:var(--a);color:var(--a)}
button:disabled{opacity:.42;cursor:default}.save{background:#0878ab;color:white!important}
.row{display:flex;gap:4px;margin:5px 0}.row button{padding:7px}.row button:first-child{text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}
.add{display:grid;grid-template-columns:1fr 1fr;gap:5px}.add button{font-size:12px;padding:9px 4px}
.phone{--bg:#110d0e;--surface:#332d2e;--fg:#f4edef;background:var(--bg);color:var(--fg);border:7px solid #080a10;max-width:318px;min-height:565px;margin:0 auto 15px;border-radius:32px;overflow:hidden;box-shadow:0 12px 24px #0003;font:600 13px/1.2 Arial,sans-serif}
.phone>b{display:block;background:var(--header);color:var(--title);padding:13px;border-radius:10px;font-size:15px}
#screen{display:grid;gap:var(--gap);padding:8px 21px;text-align:left}
.phone button,.metric,.meter,.group,.adjust{display:flex;align-items:center;justify-content:space-between;gap:6px;min-width:0;overflow-wrap:anywhere}
.phone button,.metric,.meter{border-radius:var(--radius);padding:0 11px;background:var(--surface);color:inherit;border:0;min-height:39px;font:inherit;text-align:left}
.phone button:is(:hover,:focus-visible,.active){outline:2px solid var(--fg);outline-offset:-1px}
.phone .heading,.phone .text{padding:3px 10px;overflow-wrap:anywhere}
.phone .heading{font-size:15px;color:var(--accent)}
.phone .text{font-size:12px;color:var(--muted);padding-left:2px}
.phone .primary,.phone .button,.phone .previous,.group button{justify-content:center;text-align:center}
.phone .primary{background:var(--accent);color:var(--contrast)}
.group button{flex:1;padding:2px;font-size:12px}
.pill{background:var(--bg);padding:5px 10px;min-width:60px;text-align:center;border-radius:20px}
.pill,.value{color:var(--accent)}
.track{display:inline-flex;vertical-align:middle;align-items:center;background:var(--bg);border:1px solid currentColor;width:33px;padding:2px;border-radius:12px;height:19px;margin-left:6px}
.track:not(.unknown)::after{content:"";background:currentColor;border-radius:50%;width:13px;height:13px}
.track.on{background:var(--accent);justify-content:flex-end}
.track.on::after{background:var(--bg)}
.adjust{padding:2px 0;gap:12px}.adjust button{flex:none;width:31px;min-height:31px;border-radius:50%;padding:0;justify-content:center;font-size:16px}
.readout{flex:1;display:flex;justify-content:space-between;gap:5px;flex-wrap:wrap}
.segments{display:flex;gap:2px;width:100%}.segments i{flex:1;height:5px;background:var(--surface);border-radius:4px}.segments .lit{background:var(--accent)}
.divider{display:flex;align-items:center;gap:7px;color:var(--muted);font-size:11px;padding:4px 0}
.divider:before,.divider:after{content:"";flex:1;height:1px;background:currentColor;opacity:.5}
.phone .status{color:var(--accent);text-align:right}
.center{text-align:center}.bad{color:#e77b64}.good{color:var(--a)}#msg{padding-top:8px;overflow-wrap:anywhere}
hr{border:none;border-top:1px solid var(--divider-color,#324150);margin:18px 0}
summary{font-size:15px}details p{margin:12px 0}details button{margin:4px}#secret{font-family:monospace}
@media(max-width:980px){.grid{grid-template-columns:1fr 1fr}.settings{grid-column:1/-1}}
@media(max-width:650px){main{padding:12px}.grid{grid-template-columns:1fr}.settings{grid-column:auto}.phone{min-height:380px}}
`;
class IFruitEditor extends HTMLElement {
  constructor() {
    super();
    this.root = this.attachShadow({ mode: "open" });
    this.n = 0;
    this.i = 1;
    this.col = 0;
    this.mock = {};
    this.note = "";
  }
  set hass(h) {
    this.h = h;
    if (!this.loading) {
      this.loading = true;
      this.load();
    } else if (this.cfg && this.states !== h.states) this.preview();
    this.states = h.states;
  }
  async api(op, extra = {}) {
    return this.h.callWS({ type: "ifruit_companion/editor", op, ...extra });
  }
  async load() {
    try {
      this.status = await this.api("get");
      this.cfg = this.status.config || initial();
      this.cfg.pageButtons ??= this.cfg.pages.map(() =>
        structuredClone(this.cfg.theme?.buttons || {}),
      );
      if (this.cfg.theme) delete this.cfg.theme.buttons;
      this.draw();
    } catch (e) {
      this.loading = false;
      this.root.textContent = "Could not load the editor. " + e.message;
    }
  }
  get rows() {
    return this.cfg.pages[this.n];
  }
  $(s) {
    return this.root.querySelector(s);
  }
  bind(s, fn) {
    const el = this.$(s);
    if (el) el.onclick = fn;
  }
  change() {
    this.note = "Unsaved changes";
    this.mock = {};
    this.draw();
  }
  count() {
    return [1, 2].map((j) =>
      this.rows.reduce((a, r) => a + types[r.type][j], 0),
    );
  }
  autoNext(page) {
    return this.cfg.pages.length > 1 && !page.flatMap(cells).some((r) => r.type === "button");
  }
  upgradeNotice() {
    if (this.status.verified && !this.status.pending) return "";
    const pending = this.status.pending;
    return `<section class="upgrade" role="status">
      <strong>${pending ? "Waiting for your Windows setup" : "Independent pages require iFruit Store v0.2.1 or later"}</strong>
      <p>HACS updates the editor. If you have an older DLL, close GTA and VODKA and replace <code>mods/ifruit_store.dll</code>. After saving your pages, run <code>mods/ifruit/apps/ha_companion/Setup.cmd</code>, press Enter to reuse your pairing and open Home Assistant in GTA.</p>
      <a href="https://github.com/ScymicX/iFruit-Store/releases/download/v0.2.1/ifruit_store.dll" target="_blank" rel="noopener noreferrer">Download DLL (v0.2.1 preview)</a>
      ${pending ? '<button id="verify">Check Windows setup</button>' : ""}
    </section>`;
  }
  draw() {
    this.i = Math.max(0, Math.min(this.i, this.rows.length - 1));
    if (!this.rows[this.i]?.cells?.[this.col]) this.col = 0;
    const [f, a] = this.count(),
      p = this.cfg.pages,
      row = this.rows[this.i],
      r = row?.cells?.[this.col] || row,
      domains = r && types[r.type][3];
    const theme = { ...this.cfg.theme, buttons: this.cfg.pageButtons[this.n] };
    const appearance = {
      ...defaults,
      onAccent: this.cfg.color === "amber" ? "black" : "white",
      ...theme,
    };
    const colorSelect = (
      key,
      value,
      attr,
    ) => `<label>${key}<select data-${attr}="${key}">
      <option value="">Default</option>${Object.keys(palette)
        .map((c) => `<option ${c === value ? "selected" : ""}>${c}</option>`)
        .join("")}</select></label>`;
    const start = this.rows
      .slice(0, this.i)
      .reduce((sum, x) => sum + types[x.type][2], 0);
    const indices = row?.cells
      ? [start + this.col]
      : Array.from(
          { length: row ? types[row.type][2] : 0 },
          (_, i) => start + i,
        );
    const was = this.$("#pairing")?.open;
    this.root.innerHTML = `<style>${style}</style><main><header><button id="menu" aria-label="Menu">☰</button><div><h1>iFruit Companion</h1><p>Home Assistant · Phone editor</p></div><div class="sp"></div><small>${this.status.online ? "Recently connected" : this.status.paired ? "Key active" : "Not paired"}</small><a href="https://github.com/ScymicX/iFruit-Companion/issues/new" target="_blank" rel="noopener noreferrer" class="report">Report an issue ↗</a><button class="save" id="save">Save</button></header>
 ${this.upgradeNotice()}
 <div class="bar">${p.map((_, j) => `<button data-page="${j}" class="${j === this.n ? "sel" : ""}">${j + 1}</button>`).join("")}<button id="new" ${p.length >= 16 ? "disabled" : ""}>+ New page</button><button id="dup" ${p.length >= 16 ? "disabled" : ""}>+ Duplicate</button><button id="del" ${p.length === 1 ? "disabled" : ""}>Delete page</button><div class="sp"></div><strong>${f}/16 fields　 ${a + Number(this.autoNext(this.rows))}/12 actions　 ${p.length}/16 pages</strong></div>
 <div id="msg" role="status">${esc(this.note)}</div>
 <div class="grid"><section><h2>Layout</h2><p>Page ${this.n + 1} · Edit this page only.${this.autoNext(this.rows) ? " Next page uses one action automatically." : ""}</p>
 ${this.rows.map((x, j) => `<div class="row"><button data-row="${j}" class="${j === this.i ? "sel" : ""}">${esc(rowName(x)) || "…"}</button><button aria-label="Move up" data-up="${j}" ${j ? "" : "disabled"}>↑</button><button aria-label="Move down" data-down="${j}" ${j === this.rows.length - 1 ? "disabled" : ""}>↓</button><button aria-label="Remove row" data-remove="${j}">×</button></div>`).join("")}
 <hr><h2>Add row</h2><div class="add">${Object.entries(types)
   .map(
     ([k, [name, x, y]]) =>
       `<button data-add="${k}" title="${x} fields, ${y} actions" ${f + x > 16 || a + y + Number(k !== "button" && this.autoNext(this.rows)) > 12 || this.rows.length >= 16 ? "disabled" : ""}>+ ${name}</button>`,
   )
   .join(
     "",
   )}</div><p><small>Disabled rows exceed the remaining capacity.</small></p></section>
 <div class="center"><div class="phone" style="--accent:${colors[this.cfg.color]};--contrast:${this.cfg.color === "amber" ? "black" : "white"}"><b>Home Assistant</b><div id="screen"></div></div><p>Simulation · Page ${this.n + 1}</p><small>Preview only. Text may wrap differently in the game.</small><br><button id="reset">Restore live values</button></div>
 <section class="settings"><h2>${r ? types[r.type][0] : "Select a row"}</h2><p>Page ${this.n + 1} · Page settings</p>
 ${
   row?.cells
     ? `<div class="line">${row.cells.map((_, k) => `<button data-col="${k}" class="${this.col === k ? "sel" : ""}">${k + 1}</button>`).join("")}</div>
 <label for="kind">Column ${this.col + 1} action</label><select id="kind">${["primary", "toggle", "previous", "button"].map((t) => `<option value="${t}" ${r.type === t ? "selected" : ""}>${t === "toggle" ? "Toggle device" : types[t][0]}</option>`).join("")}</select>`
     : ""
 }
 ${
   r
     ? `<label for="label">Display name</label><input id="label" maxlength="32" value="${esc(r.label)}">
 ${
   domains
     ? `<label for="entity">Entity ${r.type === "text" ? "(optional)" : ""}</label><input type="search" id="entity" list="ids" autocomplete="off" placeholder="Search by name or entity ID" value="${esc(r.id)}"><datalist id="ids">${Object.keys(
         this.h.states,
       )
         .filter((e) => domains.split(" ").includes(e.split(".")[0]))
         .sort()
         .map(
           (e) =>
             `<option value="${esc(e)}">${esc(this.h.states[e].attributes.friendly_name)}</option>`,
         )
         .join("")}</datalist><small id="friendly"></small>`
     : ""
 }
 ${r.type === "status" ? "<p>Choose the phone battery state or charging sensor, not the battery level. Other devices show their current state.</p>" : ""}
 ${r.type === "temperature" ? "<p>Adjust the target temperature with minus and plus. Select a climate entity with a single target. A temperature sensor is read-only.</p>" : ""}
 ${r.type === "divider" ? "<p>Keep Divider for a plain line or give the section a short title.</p>" : ""}
 ${["range", "slider"].includes(r.type) ? `<label>Step size</label><select id="step">${[5, 10, 20, 25].map((x) => `<option value="${x}" ${x === (r.step || 10) ? "selected" : ""}>${x}%</option>`).join("")}</select><small>Choose a dimmable light. Set it to 0% to turn it off.</small>` : ""}`
     : ""
 }
 <hr><h2>Accent color</h2><div class="line">${Object.entries(colors)
   .map(
     ([c, v]) =>
       `<button data-color="${c}" aria-label="${c}" style="background:${v};color:white;width:34px;height:34px;padding:0">${this.cfg.color === c ? "✓" : ""}</button>`,
   )
   .join("")}</div>
 <hr><details id="appearance" ${this.$("#appearance")?.open ? "open" : ""}><summary>Appearance</summary>
 <div class="add">${Object.keys(appearance)
   .filter((k) => !["buttons", "radius", "gap"].includes(k))
   .map((k) => colorSelect(k, theme[k], "theme"))
   .join("")}
 ${["radius", "gap"].map((k) => `<label>${k}<input type="number" min="0" max="${k === "gap" ? 32 : 48}" data-size="${k}" value="${appearance[k]}"></label>`).join("")}</div>
 ${indices
   .map(
     (
       i,
     ) => `<hr><strong>Button ${i + 1} · All pages</strong><div class="add">${["fill", "text"].map((k) => colorSelect(k, theme.buttons?.[i]?.[k], "key" + i)).join("")}
 <label>radius<input type="number" min="0" max="48" placeholder="Default" data-radius="${i}" value="${theme.buttons?.[i]?.radius ?? ""}"></label></div>`,
   )
   .join("")}
 </details><hr><p>Independent pages require iFruit Store v0.2.1 or later. After changing rows, appearance or the page count, close VODKA and run Setup.cmd in mods/ifruit/apps/ha_companion. Other changes sync automatically.</p></section></div>
 <details id="pairing" ${was ? "open" : ""}><summary>Pair Windows client</summary><p>Save your pages first. Use your HTTPS address if available. Generating a new key revokes the previous one.</p><input id="url" aria-label="Home Assistant URL" value="${esc(this.url || location.origin)}"><button id="key">Generate pairing string</button><button id="revoke">Revoke access</button><button id="check">Check connection</button><div id="out"></div></details></main>`;
    const each = (k, cb) =>
      this.root
        .querySelectorAll("[data-" + k + "]")
        .forEach((el) => (el.onclick = () => cb(el.dataset[k])));
    const updateStyle = (target, key, value) => {
      if (value === "") delete target[key];
      else target[key] = value;
      this.change();
    };
    const settings = () => (this.cfg.theme ??= {});
    const buttonStyle = (i) => (this.cfg.pageButtons[this.n][i] ??= {});
    for (const [attr, target] of [
      ["theme", settings],
      ...indices.map((i) => ["key" + i, () => buttonStyle(i)]),
    ])
      this.root.querySelectorAll("[data-" + attr + "]").forEach((el) => {
        el.onchange = () => updateStyle(target(), el.dataset[attr], el.value);
      });
    this.root.querySelectorAll("[data-size],[data-radius]").forEach((el) => {
      el.onchange = () => {
        if (!el.reportValidity()) return;
        const key = el.dataset.size;
        updateStyle(
          key ? settings() : buttonStyle(el.dataset.radius),
          key || "radius",
          el.value === "" ? "" : +el.value,
        );
      };
    });
    const restyleRows = (index, delta) => {
      if (!theme.buttons) return;
      let id = 0;
      const styles = this.rows.map((r) =>
        Array.from({ length: types[r.type][2] }, () => theme.buttons[id++]),
      );
      const removed = styles.splice(index, 1)[0];
      if (delta) styles.splice(index + delta, 0, removed);
      this.cfg.pageButtons[this.n] = Object.fromEntries(
        styles
          .flat()
          .map((v, i) => [i, v])
          .filter(([, v]) => v),
      );
    };
    each("page", (j) => {
      this.n = +j;
      this.draw();
    });
    each("col", (k) => {
      this.col = +k;
      this.draw();
    });
    if (row?.cells)
      this.$("#kind").onchange = (e) => {
        const type = e.target.value;
        row.cells[this.col] = { type, label: types[type][0], id: "" };
        this.change();
      };
    each("row", (j) => {
      this.col = 0;
      this.i = +j;
      this.draw();
    });
    each("color", (c) => {
      this.cfg.color = c;
      this.change();
    });
    each("add", (t) => {
      this.col = 0;
      this.rows.push(
        widths[t]
          ? {
              type: t,
              cells: Array.from({ length: widths[t] }, (_, k) => ({
                type: "primary",
                label: "Key " + (k + 1),
                id: "",
              })),
            }
          : { type: t, label: types[t][0], id: "" },
      );
      this.i = this.rows.length - 1;
      this.change();
    });
    for (const [k, d] of [
      ["up", -1],
      ["down", 1],
    ])
      each(k, (j) => {
        j = +j;
        restyleRows(j, d);
        this.rows.splice(j + d, 0, this.rows.splice(j, 1)[0]);
        this.col = 0;
        this.i = j + d;
        this.change();
      });
    each("remove", (j) => {
      restyleRows(+j, 0);
      this.rows.splice(+j, 1);
      this.col = 0;
      this.i = Math.max(0, Math.min(+j, this.rows.length - 1));
      this.change();
    });
    const addPage = (duplicate) => {
      if (p.length >= 16) return;
      this.cfg.pageButtons.push(duplicate ? structuredClone(this.cfg.pageButtons[this.n]) : {});
      p.push(duplicate ? structuredClone(this.rows) : []);
      this.i = this.col = 0;
      this.n = p.length - 1;
      this.change();
    };
    this.bind("#new", () => addPage(false));
    this.bind("#dup", () => addPage(true));
    this.bind("#del", () => {
      if (confirm("Delete this page?")) {
        this.cfg.pageButtons.splice(this.n, 1);
        p.splice(this.n, 1);
        this.n = 0;
        this.change();
      }
    });
    this.bind("#menu", () =>
      this.dispatchEvent(
        new CustomEvent("hass-toggle-menu", { bubbles: true, composed: true }),
      ),
    );
    this.bind("#reset", () => {
      this.mock = {};
      this.preview();
    });
    for (const [s, k] of [
      ["label", "label"],
      ["entity", "id"],
      ["step", "step"],
    ]) {
      const el = this.$("#" + s);
      if (el)
        el.oninput = () => {
          r[k] = s === "step" ? +el.value : el.value;
          this.mock = {};
          this.note = "Unsaved changes";
          this.$("#msg").textContent = this.note;
          this.preview();
          if (k === "label") this.$(".row .sel").textContent = rowName(row);
        };
    }
    this.bind("#verify", async () => {
      try {
        this.status = await this.api("get");
        this.note = this.status.pending ? "Waiting for the in-game phone to connect." : "Windows setup checked.";
        this.draw();
      } catch (e) {
        this.$("#msg").textContent = e.message;
      }
    });
    this.bind("#save", () => this.save());
    this.$("#url").oninput = (e) => (this.url = e.target.value);
    for (const op of ["key", "revoke", "check"])
      this.bind("#" + op, () => this.pair(op));
    this.preview();
  }
  async save() {
    try {
      for (const [j, page] of this.cfg.pages.entries()) {
        const actions = page.reduce((a, r) => a + types[r.type][2], Number(this.autoNext(page)));
        if (!page.length || !actions || actions > 12) {
          this.n = j;
          this.draw();
          if (!page.length) throw Error("Add a row to page " + (j + 1) + ".");
          if (!actions) throw Error("Add at least one interactive row.");
          throw Error("Free one action on page " + (j + 1) + " for navigation.");
        }
      }
      for (const [j, page] of this.cfg.pages.entries())
        for (const [i, row] of page.entries())
          for (const [col, r] of cells(row).entries()) {
            r.label = r.label.trim();
            if (
              r.id &&
              !types[r.type][3]?.split(" ").includes(r.id.split(".")[0])
            ) {
              this.col = col;
              this.i = i;
              this.n = j;
              this.draw();
              throw Error("Choose a compatible entity");
            }
            if (
              !r.label ||
              r.label.startsWith("IFRUIT_") ||
              (types[r.type][3] &&
                ((!r.id && r.type !== "text") ||
                  (r.id && !this.h.states[r.id])))
            ) {
              this.col = col;
              this.i = i;
              this.n = j;
              this.draw();
              throw Error(
                "Check the label and entity on page " +
                  (j + 1) +
                  ", row " +
                  (i + 1),
              );
            }
          }
      this.status = await this.api("save", { config: this.cfg });
      this.note = this.status.pending
        ? "Saved. Sync your pages with Setup.cmd before restarting GTA."
        : "Saved in Home Assistant";
      this.draw();
    } catch (e) {
      this.$("#msg").textContent = e.message;
    }
  }
  async pair(op) {
    const out = this.$("#out");
    try {
      if (op === "key" && !this.status.config)
        throw Error("Save your pages first.");
      if (
        op !== "check" &&
        this.status.paired &&
        !confirm("Revoke the current key?")
      )
        return;
      const url = this.$("#url").value.trim();
      if (
        op === "key" &&
        (!/^https?:\/\/[^/|\s]+\/?$/.test(url) || new URL(url).username)
      )
        throw Error("Enter a base URL without a path or username.");
      this.status = await this.api(op === "check" ? "get" : op);
      out.textContent = this.status.online
        ? "Connected within the last 20 seconds"
        : this.status.paired
          ? "No recent connection"
          : "Access revoked";
      if (this.status.key) {
        out.innerHTML =
          '<p>Keep this secret. Paste it into Setup.cmd inside ha_companion, then clear your clipboard.</p><input id="secret" readonly><button id="hide">Hide</button>';
        const el = this.$("#secret");
        el.value = url + "|" + this.status.key;
        delete this.status.key;
        el.select();
        this.bind("#hide", () => this.draw());
      }
    } catch (e) {
      out.textContent = e.message;
    }
  }
  preview() {
    const box = this.$("#screen");
    if (!box) return;
    const row = this.rows[this.i];
    const selected = this.h.states[(row?.cells?.[this.col] || row)?.id];
    if (this.$("#friendly"))
      this.$("#friendly").textContent =
        selected?.attributes.friendly_name || "";
    const theme = {
      ...defaults,
      onAccent: this.cfg.color === "amber" ? "black" : "white",
      ...this.cfg.theme,
      buttons: this.cfg.pageButtons[this.n],
    };
    const phone = this.$(".phone");
    for (const [name, key] of Object.entries({
      bg: "background",
      fg: "text",
      surface: "surface",
      muted: "muted",
      title: "title",
      header: "header",
      contrast: "onAccent",
    }))
      phone.style.setProperty("--" + name, palette[theme[key]]);
    phone.style.setProperty("--gap", theme.gap / 2 + "px");
    phone.style.setProperty("--radius", theme.radius / 2 + "px");
    let actionId = 0;
    const render = (r, j, k = 0) => {
      const s = this.h.states[r.id],
        m = this.mock[r.id] || {};
      const ok = s && !["unknown", "unavailable"].includes(s.state);
      const val = ok
        ? esc((s.state + " " + (s.attributes.unit_of_measurement || "")).trim())
        : "—";
      const label = esc(r.label),
        t = r.type;
      const key = (content, d = 0) => {
        const style = theme.buttons?.[actionId++] || {};
        const css =
          (style.fill ? "background:" + palette[style.fill] + ";" : "") +
          (style.text ? "color:" + palette[style.text] + ";" : "") +
          (style.radius != null
            ? "border-radius:" + style.radius / 2 + "px;"
            : "");
        const active = j === this.i && k === this.col && d <= 0;
        return `<button style="${css}" data-j="${j}" data-k="${k}" data-d="${d}" class="${this.rows[j].cells ? "cell" : t} ${active ? "active" : ""}">${content}</button>`;
      };
      if (this.rows[j].cells) return key(label);
      if (t === "divider")
        return `<div class="divider">${label === "Divider" ? "" : label}</div>`;
      if (t === "status")
        return `<div class="metric"><span>${label}</span><span class="status">${esc(statusText(s, r.id))}</span></div>`;
      if (t === "temperature") {
        const unit = this.h.config?.unit_system?.temperature || "°C";
        const target = thermostat(s, unit);
        const value = target
          ? (m.target ?? target.value) + " " + esc(unit)
          : "Unavailable";
        return `<div class="adjust">${key("−", -1)}<span>${label} <span class="value">${value}</span></span>${key("+", 1)}</div>`;
      }
      if (t === "heading" || t === "text")
        return `<div class="${t}">${label}${r.id ? " " + val : ""}</div>`;
      if (t === "metric" || t === "meter") {
        const n = Number(s?.state);
        const pct = ok && n >= 0 && n <= 100 ? Math.round(n) + "%" : "—";
        return `<div class="${t}"><span>${label}</span><span>${t === "meter" ? pct : val}</span></div>`;
      }
      if (["toggle", "switch", "action"].includes(t)) {
        const on = m.on ?? (ok ? s.state === "on" : null);
        const state = on === null ? "Unknown" : on ? "On" : "Off";
        const thumb =
          t === "switch" ? `<i class="track ${state.toLowerCase()}"></i>` : "";
        return key(
          `<span>${label}</span><span class="${t === "toggle" ? "pill" : "value"}">${state}${thumb}</span>`,
        );
      }
      if (["slider", "range", "stepper"].includes(t)) {
        const choice = t === "stepper";
        const b = ok && s.state === "off" ? 0 : s?.attributes.brightness;
        const pct =
          m.pct ??
          (ok && Number.isFinite(b) ? Math.round((b * 100) / 255) : null);
        const bar =
          t === "range"
            ? `<span class="segments">${Array.from({ length: 10 }, (_, i) => `<i class="${i * 10 < pct ? "lit" : ""}"></i>`).join("")}</span>`
            : "";
        const value = choice
          ? esc(m.option ?? (ok ? s.state : "—"))
          : pct === null
            ? "—"
            : pct + "%";
        return `<div class="adjust">${key(choice ? "‹" : "−", -1)}<div class="readout"><span>${label}</span><span class="value">${value}</span>${bar}</div>${key(choice ? "›" : "+", 1)}</div>`;
      }
      return key(label);
    };
    box.innerHTML = this.rows
      .map((r, j) =>
        r.cells
          ? `<div class="group">${r.cells.map((c, k) => render(c, j, k)).join("")}</div>`
          : render(r, j),
      )
      .join("");
    if (this.autoNext(this.rows))
      box.insertAdjacentHTML("afterbegin", '<button class="button" data-next>Next page</button>');
    box.querySelectorAll("button").forEach((el) => {
      el.onclick = () => {
        if (el.hasAttribute("data-next")) {
          this.n = (this.n + 1) % this.cfg.pages.length;
          this.draw();
          return;
        }
        const { j, k, d } = el.dataset;
        const r = cells(this.rows[j])[k],
          s = this.h.states[r.id];
        const m = (this.mock[r.id] ??= {});
        if (["button", "previous"].includes(r.type)) {
          const n = this.cfg.pages.length;
          this.n = (this.n + n + (r.type === "button" ? 1 : -1)) % n;
          this.draw();
          return;
        }
        if (["toggle", "switch", "action"].includes(r.type)) {
          if (["on", "off"].includes(s?.state))
            m.on = !(m.on ?? s.state === "on");
          if (this.rows[j].cells)
            this.$("#msg").textContent =
              "Simulation · " +
              r.label +
              (m.on == null ? " unavailable" : m.on ? " on" : " off");
        }
        if (["slider", "range"].includes(r.type)) {
          const b = s?.state === "off" ? 0 : s?.attributes.brightness;
          if (!Number.isFinite(b)) return;
          m.pct = Math.min(
            100,
            Math.max(
              0,
              (m.pct ?? Math.round((b * 100) / 255)) +
                (r.step || 10) * Number(d),
            ),
          );
          m.on = m.pct > 0;
        }
        if (r.type === "temperature") {
          const t = thermostat(
            s,
            this.h.config?.unit_system?.temperature || "°C",
          );
          if (t)
            m.target = +Math.min(
              t.max,
              Math.max(t.min, (m.target ?? t.value) + Number(d) * t.step),
            ).toFixed(3);
        }
        if (r.type === "stepper") {
          const options = s?.attributes.options || [];
          const pos = options.indexOf(m.option ?? s?.state);
          if (pos >= 0)
            m.option =
              options[(pos + options.length + Number(d)) % options.length];
        }
        if (r.type === "primary")
          this.$("#msg").textContent = "Simulation · " + r.label;
        this.preview();
        box
          .querySelector(`[data-j="${j}"][data-k="${k}"][data-d="${d}"]`)
          ?.focus({ preventScroll: true });
      };
    });
  }
}
if (!customElements.get("ifruit-editor"))
  customElements.define("ifruit-editor", IFruitEditor);
