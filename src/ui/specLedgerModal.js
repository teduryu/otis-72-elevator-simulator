import {
  BUILDING_SPEC,
  MACHINE_72_SPEC,
  POWER_CONTROL_SPEC,
  SAFETY_HOISTWAY_SPEC,
  CAR_LANDING_SPEC,
} from '../specs/index.js';

const ROOT_SPECS = {
  building: BUILDING_SPEC,
  machine72: MACHINE_72_SPEC,
  powerControl: POWER_CONTROL_SPEC,
  safetyHoistway: SAFETY_HOISTWAY_SPEC,
  carLanding: CAR_LANDING_SPEC,
};

const STATUS_LABELS = {
  verified: '一次資料',
  estimated: '推定値',
  derived: '算出値',
};

/**
 * Flattens the nested src/specs/ SSOT parameter ledger into display rows
 * preserving provenance status (verified / estimated / derived), value, unit, and source.
 */
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function flattenSpecLedger(rootObj = ROOT_SPECS) {
  const rows = [];
  function walk(obj, pathParts) {
    if (!obj || typeof obj !== 'object') return;
    if ('value' in obj && 'status' in obj && 'source' in obj) {
      rows.push({
        key: pathParts.join('.'),
        value: typeof obj.value === 'number' ? Number(obj.value.toFixed(4)) : String(obj.value),
        unit: obj.unit || '',
        status: obj.status,
        source: obj.source,
      });
      return;
    }
    for (const [k, v] of Object.entries(obj)) {
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        walk(v, [...pathParts, k]);
      }
    }
  }
  walk(rootObj, []);
  return rows;
}

/**
 * Interactive SSOT Provenance Spec Ledger Modal (filterable by verified / estimated / derived).
 */
export class SpecLedgerModal {
  constructor() {
    this.rows = flattenSpecLedger(ROOT_SPECS);
    this.filter = 'all';
    this.overlay = document.getElementById('spec-modal');
    this.tbody = document.getElementById('spec-tbody');
    this.countEl = document.getElementById('spec-count');
    this._bind();
  }

  _bind() {
    if (!this.overlay) return;
    const closeBtn = document.getElementById('btn-spec-close');
    if (closeBtn) closeBtn.addEventListener('click', () => this.close());
    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay) this.close();
    });
    const filterBtns = this.overlay.querySelectorAll('[data-spec-filter]');
    filterBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        filterBtns.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.filter = btn.dataset.specFilter;
        this._render();
      });
    });
  }

  open() {
    if (!this.overlay) return;
    this.overlay.classList.remove('hidden');
    this._render();
  }

  close() {
    if (!this.overlay) return;
    this.overlay.classList.add('hidden');
  }

  _render() {
    if (!this.tbody) return;
    const filtered = this.filter === 'all' ? this.rows : this.rows.filter((r) => r.status === this.filter);
    if (this.countEl) {
      this.countEl.textContent = `${filtered.length} / ${this.rows.length} 件の仕様パラメータ`;
    }
    this.tbody.innerHTML = filtered
      .map(
        (r) =>
          `<tr>
            <td class="mono">${escapeHtml(r.key)}</td>
            <td class="mono">${escapeHtml(r.value)} ${escapeHtml(r.unit)}</td>
            <td><span class="tag tag-${escapeHtml(r.status)}">${escapeHtml(STATUS_LABELS[r.status] || r.status)}</span></td>
            <td>${escapeHtml(r.source)}</td>
          </tr>`
      )
      .join('');
  }
}
