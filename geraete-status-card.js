/**
 * Geräte-Status-Card für Home Assistant
 * Zeigt Zigbee2MQTT- und Matter-Geräte ohne Verbindung oder mit schwachem Akku.
 * Design nach den Home Assistant Design-Foundations (Farben, 4px-Spacing, Radius-Skala, Roboto).
 *
 * Konfiguration:
 *   type: custom:geraete-status-card
 *   title: Geräte-Status      # optional
 *   battery_threshold: 20     # optional, in %
 *   offline_hours: 25         # optional, Gerät gilt als offline, wenn so lange nichts kam (0 = aus)
 *   hide_when_ok: false       # optional, Karte ausblenden wenn alles ok
 */

const TOKENS = `
  :host {
    --gs-red: #dc3146;      /* Red 50 */
    --gs-orange: #f36d00;   /* Orange 60 */
    --gs-green: #00ac49;    /* Green 60 */
    --gs-primary: #18bcf2;  /* Primary 50 */
    --gs-space-1: 4px;
    --gs-space-2: 8px;
    --gs-space-3: 12px;
    --gs-space-4: 16px;
    --gs-radius-md: 8px;
    --gs-radius-xl: 16px;
  }
`;

const STYLE = `
  ${TOKENS}
  ha-card {
    padding: var(--gs-space-3) var(--gs-space-4) var(--gs-space-3);
    border-radius: var(--ha-card-border-radius, var(--gs-radius-xl));
    font-family: var(--ha-font-family-body, Roboto, "Noto Sans", sans-serif);
    color: var(--primary-text-color, #141414);
  }
  .header {
    display: flex;
    align-items: center;
    gap: var(--gs-space-2);
    min-height: 28px;
    margin-bottom: var(--gs-space-1);
  }
  .title {
    flex: 1;
    font-size: 16px;
    font-weight: 500;
    line-height: 1.2;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: var(--gs-space-1);
    height: 20px;
    padding: 0 var(--gs-space-2);
    border-radius: 9999px;
    font-size: 12px;
    font-weight: 500;
    line-height: 1;
    white-space: nowrap;
    color: var(--c);
    background: color-mix(in srgb, var(--c) 14%, transparent);
  }
  .chip ha-icon { --mdc-icon-size: 14px; }
  .list { display: flex; flex-direction: column; }
  .row {
    display: flex;
    align-items: center;
    gap: var(--gs-space-3);
    min-height: 40px;
    padding: 0 var(--gs-space-2);
    margin: 0 calc(-1 * var(--gs-space-2));
    border-radius: var(--gs-radius-md);
    cursor: pointer;
    transition: background-color 120ms ease;
  }
  .row:hover { background: color-mix(in srgb, var(--primary-text-color, #141414) 5%, transparent); }
  .row.static { cursor: default; }
  .row.static:hover { background: none; }
  .icon {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    color: var(--c);
    background: color-mix(in srgb, var(--c) 14%, transparent);
  }
  .icon ha-icon { --mdc-icon-size: 16px; }
  .text { flex: 1; min-width: 0; }
  .name {
    font-size: 14px;
    font-weight: 500;
    line-height: 1.2;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .sub {
    font-size: 12px;
    line-height: 1.2;
    margin-top: 2px;
    color: var(--secondary-text-color, #5e5e5e);
  }
  .value {
    flex: none;
    font-size: 12px;
    font-weight: 500;
    color: var(--c);
  }
  .red { --c: var(--gs-red); }
  .orange { --c: var(--gs-orange); }
  .green { --c: var(--gs-green); }
`;

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function fmtAge(ms) {
  const h = ms / 3600e3;
  if (h < 1) return "unter 1 Std.";
  if (h < 48) return `${Math.floor(h)} Std.`;
  return `${Math.floor(h / 24)} Tagen`;
}

function batteryIcon(pct) {
  if (pct == null) return "mdi:battery-alert-variant-outline";
  const step = Math.max(10, Math.round(pct / 10) * 10);
  return step >= 100 ? "mdi:battery" : `mdi:battery-${step}`;
}

class GeraeteStatusCard extends HTMLElement {
  setConfig(config) {
    this._config = {
      title: "Geräte-Status",
      battery_threshold: 20,
      offline_hours: 25,
      hide_when_ok: false,
      ...config,
    };
    this._last = null;
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    if (this._hass) this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  getCardSize() {
    return 1 + Math.ceil((this._count || 1) / 1.5);
  }

  static getStubConfig() {
    return { battery_threshold: 20 };
  }

  _collect() {
    const hass = this._hass;
    const limit = Number(this._config.battery_threshold);
    const maxAge = Number(this._config.offline_hours) * 3600e3;
    const now = Date.now();
    const devs = new Map(); // device_id -> gesammelte Infos

    for (const [entityId, reg] of Object.entries(hass.entities || {})) {
      const platform = reg.platform;
      if (platform !== "mqtt" && platform !== "matter") continue;
      const devId = reg.device_id;
      if (!devId) continue;
      const dev = hass.devices?.[devId];
      if (!dev) continue;

      if (platform === "mqtt" && Array.isArray(dev.identifiers)) {
        const isZ2M = dev.identifiers.some((id) => String(id?.[1] ?? id).includes("zigbee2mqtt"));
        if (!isZ2M) continue;
      }

      const st = hass.states[entityId];
      if (!st) continue;
      let d = devs.get(devId);
      if (!d) {
        d = {
          devId,
          entityId,
          name: dev.name_by_user || dev.name || entityId,
          source: platform === "matter" ? "Matter" : "Zigbee",
          unavailable: false,
          unavailableSince: null,
          lastSeen: null, // aus dem Zigbee2MQTT-Sensor "last_seen"
          lastUpdate: null, // jüngste Aktualisierung irgendeiner Entität
          hasBattery: false,
          pct: undefined,
          batteryEntity: null,
        };
        devs.set(devId, d);
      }

      const ts = (v) => {
        const t = Date.parse(v);
        return isNaN(t) ? null : t;
      };

      if (st.state === "unavailable") {
        d.unavailable = true;
        d.entityId = entityId;
        const since = ts(st.last_changed);
        if (since && (!d.unavailableSince || since < d.unavailableSince)) d.unavailableSince = since;
        continue;
      }

      if (/last_?seen/i.test(entityId)) {
        const seen = ts(st.state);
        if (seen && (!d.lastSeen || seen > d.lastSeen)) d.lastSeen = seen;
        continue;
      }

      if (st.state !== "unknown") {
        const upd = ts(st.last_updated);
        if (upd && (!d.lastUpdate || upd > d.lastUpdate)) d.lastUpdate = upd;
      }

      if (st.attributes?.device_class !== "battery") continue;
      d.hasBattery = true;
      if (entityId.startsWith("sensor.")) {
        const v = parseFloat(st.state);
        if (!isNaN(v)) {
          d.batteryEntity = entityId;
          if (v < limit) d.pct = Math.round(v);
        }
      } else if (entityId.startsWith("binary_sensor.") && st.state === "on" && d.pct === undefined) {
        d.batteryEntity = entityId;
        d.pct = null;
      }
    }

    const offline = [];
    const low = [];
    for (const d of devs.values()) {
      // Zuletzt gesehen: bevorzugt der last_seen-Sensor, sonst (nur bei Zigbee-Akkugeräten)
      // die jüngste Aktualisierung einer Entität.
      let seen = d.lastSeen;
      if (seen == null && d.source === "Zigbee" && d.hasBattery) seen = d.lastUpdate;
      const stale = maxAge > 0 && seen != null && now - seen > maxAge;

      if (d.unavailable || stale) {
        const since = d.lastSeen ?? (d.unavailable ? d.unavailableSince : seen);
        offline.push({ devId: d.devId, entityId: d.entityId, name: d.name, source: d.source, ago: since ? fmtAge(now - since) : null });
      } else if (d.pct !== undefined) {
        low.push({ devId: d.devId, entityId: d.batteryEntity, name: d.name, source: d.source, pct: d.pct });
      }
    }

    const byName = (a, b) => a.name.localeCompare(b.name, "de");
    return { offline: offline.sort(byName), low: low.sort(byName) };
  }

  _render() {
    if (!this._hass || !this._config || !this.shadowRoot) return;
    const { offline, low } = this._collect();
    const key = JSON.stringify([offline, low, this._config]);
    if (key === this._last) return;
    this._last = key;
    this._count = offline.length + low.length;

    const ok = this._count === 0;
    this.style.display = ok && this._config.hide_when_ok ? "none" : "";

    const chips = [
      offline.length ? `<span class="chip red"><ha-icon icon="mdi:lan-disconnect"></ha-icon>${offline.length}</span>` : "",
      low.length ? `<span class="chip orange"><ha-icon icon="mdi:battery-low"></ha-icon>${low.length}</span>` : "",
    ].join("");

    const rows = ok
      ? `<div class="row static green">
           <div class="icon"><ha-icon icon="mdi:check"></ha-icon></div>
           <div class="text"><div class="name">Alles in Ordnung</div>
           <div class="sub">Alle Geräte online · Akkus über ${esc(this._config.battery_threshold)} %</div></div>
         </div>`
      : [
          ...offline.map(
            (d) => `<div class="row red" data-entity="${esc(d.entityId)}">
              <div class="icon"><ha-icon icon="mdi:lan-disconnect"></ha-icon></div>
              <div class="text"><div class="name">${esc(d.name)}</div>
              <div class="sub">${d.source} · ${d.ago ? "Offline seit " + d.ago : "Keine Verbindung"}</div></div>
            </div>`
          ),
          ...low.map(
            (d) => `<div class="row orange" data-entity="${esc(d.entityId)}">
              <div class="icon"><ha-icon icon="${batteryIcon(d.pct)}"></ha-icon></div>
              <div class="text"><div class="name">${esc(d.name)}</div>
              <div class="sub">${d.source} · Akku schwach</div></div>
              <div class="value">${d.pct == null ? "niedrig" : d.pct + " %"}</div>
            </div>`
          ),
        ].join("");

    const title = this._config.title
      ? `<div class="header"><div class="title">${esc(this._config.title)}</div>${chips}</div>`
      : "";

    this.shadowRoot.innerHTML = `<style>${STYLE}</style><ha-card>${title}<div class="list">${rows}</div></ha-card>`;

    this.shadowRoot.querySelectorAll(".row[data-entity]").forEach((el) =>
      el.addEventListener("click", () => {
        const ev = new Event("hass-more-info", { bubbles: true, composed: true });
        ev.detail = { entityId: el.dataset.entity };
        this.dispatchEvent(ev);
      })
    );
  }
}

customElements.define("geraete-status-card", GeraeteStatusCard);
window.customCards = window.customCards || [];
window.customCards.push({
  type: "geraete-status-card",
  name: "Geräte-Status",
  description: "Zigbee2MQTT- und Matter-Geräte ohne Verbindung oder mit schwachem Akku",
});
