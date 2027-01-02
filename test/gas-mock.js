// Môi trường Google Apps Script giả lập để chạy thử Code.gs trong Node.
const fs = require('fs'), vm = require('vm');

function cellIn(v) {
  if (typeof v === 'string') {
    if (v.startsWith("'")) return v.slice(1);
    if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);   // Sheets tự đổi chuỗi số thành số
    const d = /^(\d\d)\/(\d\d)\/(\d{4}) (\d\d):(\d\d):(\d\d)$/.exec(v);   // chuỗi ngày dd/MM/yyyy HH:mm:ss → ngày (locale vi)
    if (d) return new Date(Date.UTC(+d[3], +d[2] - 1, +d[1], +d[4] - 7, +d[5], +d[6]));
  }
  return v;
}
/* Bao một đối tượng: hàm chưa giả lập thì chạy không làm gì và trả lại chính nó (để gọi nối tiếp). */
function boc(t) {
  const p = new Proxy(t, { get(o, k) {
    if (k in o) { const v = o[k]; return typeof v === 'function' ? (...a) => { const r = v.apply(o, a); return r === o ? p : r; } : v; }
    if (k === 'then' || typeof k === 'symbol') return undefined;
    return () => p;
  } });
  return p;
}
const chuoi = () => boc({ build() { return {}; } });
class Sheet {
  constructor(name) { this.name = name; this.rows = []; this.rich = {}; }
  getName() { return this.name; }
  copyTo(ss) { const c = new Sheet(this.name + ' copy'); c.rows = this.rows.map(r => r.slice()); c.hidden = false;
    c.setName = n => { delete ss._reg[c.name]; c.name = n; ss._reg[n] = c; return c; }; c.hideSheet = () => { c.hidden = true; return c; };
    ss._reg[c.name] = c; return boc(c); }
  getMaxColumns() { return 40; }
  insertColumnAfter(c) { this.rows.forEach(r => { while (r.length < c) r.push(''); r.splice(c, 0, ''); }); return this; }
  clear() { this.rows = []; return this; }
  getBandings() { return []; }
  getFilter() { return null; }
  getProtections() { return []; }
  getLastRow() { return this.rows.length; }
  getLastColumn() { return this.rows.reduce((a, r) => Math.max(a, r.length), 0); }
  getMaxRows() { return 1000; }
  appendRow(r) { this.rows.push(r.map(cellIn)); }
  setFrozenRows() {}
  getRange(a, b, c, d) {
    if (typeof a === 'string') return boc(new Range(this, 1, 1, 1000, 2));
    return boc(new Range(this, a, b, c || 1, d || 1));
  }
}
class Range {
  constructor(s, r, c, nr, nc) { Object.assign(this, { s, r, c, nr, nc }); }
  _get(fmt) {
    const out = [];
    for (let i = 0; i < this.nr; i++) {
      const row = this.s.rows[this.r - 1 + i] || [];
      const o = [];
      for (let j = 0; j < this.nc; j++) { const v = row[this.c - 1 + j]; o.push(v === undefined ? '' : fmt(v)); }
      out.push(o);
    }
    return out;
  }
  getValues() { return this._get(v => v); }
  getDisplayValues() { return this._get(v => String(v)); }
  setValues(vs) { vs.forEach((row, i) => row.forEach((v, j) => this._set(this.r + i, this.c + j, v))); return this; }
  setValue(v) { this._set(this.r, this.c, v); return this; }
  _set(r, c, v) { while (this.s.rows.length < r) this.s.rows.push([]); this.s.rows[r - 1][c - 1] = cellIn(v); }
  clearContent() { for (let i = 0; i < this.nr; i++) { const row = this.s.rows[this.r - 1 + i]; if (!row) continue; for (let j = 0; j < this.nc; j++) if (this.c - 1 + j < row.length) row[this.c - 1 + j] = ''; } while (this.s.rows.length && this.s.rows[this.s.rows.length - 1].every(x => x === '' || x === undefined)) this.s.rows.pop(); return this; }
  setFontWeight() { return this; } setBackground() { return this; } setNumberFormat() { return this; } setDataValidation() { return this; }
  setRichTextValues(vs) { vs.forEach((row, i) => { this.s.rich[this.r + i + ',' + this.c] = row[0]; }); return this; }
  createTextFinder(t) {
    const self = this;
    const f = { matchEntireCell() { return f; }, matchCase() { return f; },
      findNext() {
        for (let i = 0; i < self.nr; i++) {
          const v = (self.s.rows[self.r - 1 + i] || [])[self.c - 1];
          if (String(v).toLowerCase() === String(t).toLowerCase()) return { getRow: () => self.r + i };
        }
        return null;
      } };
    return f;
  }
}
function makeEnv(coSan) {   // coSan: { tên sheet: các dòng } đã có trên Sheet trước khi mã chạy
  const sheets = {}, props = {}, cache = {}, files = [], fetches = [];
  const triggers = [];
  const ss = { _reg: sheets, deleteSheet: s => { delete sheets[s.name]; }, getId: () => 'SS1', getSheetByName: n => sheets[n] ? boc(sheets[n]) : null, insertSheet: n => { sheets[n] = new Sheet(n); return boc(sheets[n]); } };
  const pad = n => ('0' + n).slice(-2);
  const env = {
    SpreadsheetApp: { flush() {}, getActive: () => ss, openById: () => ss,
      newDataValidation: () => ({ requireValueInList() { return this; }, requireCheckbox() { return this; }, build() { return {}; } }),
      newConditionalFormatRule: chuoi,
      newRichTextValue: () => { const o = { t: '', links: [] }; return boc(Object.assign(o, { setText(x) { o.t = x; return o; },
        setLinkUrl(a, b, u) { o.links.push(u); return o; }, build() { return { text: o.t, links: o.links }; } })); },
      BandingTheme: { LIGHT_GREY: 'LIGHT_GREY' }, WrapStrategy: { CLIP: 'CLIP' }, BorderStyle: { SOLID: 1, SOLID_MEDIUM: 2 }, ProtectionType: { SHEET: 'SHEET' } },
    ScriptApp: { getProjectTriggers: () => triggers.slice(), deleteTrigger: t => triggers.splice(triggers.indexOf(t), 1),
      newTrigger: fn => ({ forSpreadsheet: id => { const mk = () => ({ create: () => { const t = { fn, id, getHandlerFunction: () => fn }; triggers.push(t); return t; } }); return { onEdit: mk, onChange: mk }; }, timeBased: () => { const b = { everyDays: () => b, atHour: () => b, nearMinute: () => b, inTimezone: () => b, create: () => { const t = { fn, getHandlerFunction: () => fn }; triggers.push(t); return t; } }; return b; } }) },
    CacheService: { getScriptCache: () => ({ get: k => (k in cache ? cache[k] : null), put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; }, removeAll: ks => ks.forEach(k => { delete cache[k]; }) }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); } }) },
    LockService: { getScriptLock: () => ({ waitLock() { if (env._khiChoKhoa) { const f = env._khiChoKhoa; env._khiChoKhoa = null; f(); } }, releaseLock() {} }) },
    Utilities: {
      formatDate(d, tz, f) {
        const x = new Date(d.getTime() + 7 * 3600e3);
        return f.replace('yyyy', x.getUTCFullYear()).replace('MM', pad(x.getUTCMonth() + 1)).replace('dd', pad(x.getUTCDate()))
          .replace('HH', pad(x.getUTCHours())).replace('mm', pad(x.getUTCMinutes())).replace('ss', pad(x.getUTCSeconds()));
      },
      getUuid: () => 'abcdef123456-xyz',
      base64Decode: s => Buffer.from(s, 'base64'),
      newBlob: (bytes, type, name) => ({ bytes, type, name })
    },
    DriveApp: {
      getFolderById: id => { if (id !== 'F1') throw new Error('no'); return env._folder; },
      createFolder: () => env._folder
    },
    _folder: { getId: () => 'F1', createFile: b => { files.push(b); return { getUrl: () => 'https://drive.google.com/file/d/' + b.name }; } },
    UrlFetchApp: { fetch: (u, o) => { fetches.push({ u, o }); return {}; } },
    ContentService: { createTextOutput: s => ({ s, setMimeType() { return this; } }), MimeType: { JSON: 'json' } },
    Logger: { log: m => env._log.push(m) }, _log: [],
    console
  };
  Object.keys(coSan || {}).forEach(n => { sheets[n] = new Sheet(n); sheets[n].rows = coSan[n].map(r => r.slice()); });
  vm.createContext(env);
  vm.runInContext(fs.readFileSync(__dirname + '/../apps-script/Code.gs', 'utf8'), env);
  env._sheets = sheets; env._triggers = triggers; env._props = props; env._cache = cache; env._files = files; env._fetches = fetches;
  return env;
}
module.exports = { makeEnv };
