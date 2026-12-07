// Môi trường Google Apps Script giả lập để chạy thử Code.gs trong Node.
const fs = require('fs'), vm = require('vm');

function cellIn(v) {
  if (typeof v === 'string') {
    if (v.startsWith("'")) return v.slice(1);
    if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);   // Sheets tự đổi chuỗi số thành số
  }
  return v;
}
class Sheet {
  constructor(name) { this.name = name; this.rows = []; }
  getLastRow() { return this.rows.length; }
  getLastColumn() { return this.rows.reduce((a, r) => Math.max(a, r.length), 0); }
  getMaxRows() { return 1000; }
  appendRow(r) { this.rows.push(r.map(cellIn)); }
  setFrozenRows() {}
  getRange(a, b, c, d) {
    if (typeof a === 'string') return new Range(this, 1, 1, 1000, 2);
    return new Range(this, a, b, c || 1, d || 1);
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
  setFontWeight() { return this; } setBackground() { return this; } setNumberFormat() { return this; } setDataValidation() { return this; }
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
function makeEnv() {
  const sheets = {}, props = {}, cache = {}, files = [], fetches = [];
  const ss = { getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = new Sheet(n)) };
  const pad = n => ('0' + n).slice(-2);
  const env = {
    SpreadsheetApp: { getActive: () => ss,
      newDataValidation: () => ({ requireValueInList() { return this; }, build() { return {}; } }) },
    CacheService: { getScriptCache: () => ({ get: k => (k in cache ? cache[k] : null), put: (k, v) => { cache[k] = v; } }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: {
      formatDate(d, tz, f) {
        const x = new Date(d.getTime() + 7 * 3600e3);
        return f.replace('yyyy', x.getUTCFullYear()).replace('MM', pad(x.getUTCMonth() + 1)).replace('dd', pad(x.getUTCDate()))
          .replace('HH', pad(x.getUTCHours())).replace('mm', pad(x.getUTCMinutes()));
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
  vm.createContext(env);
  vm.runInContext(fs.readFileSync(__dirname + '/../apps-script/Code.gs', 'utf8'), env);
  env._sheets = sheets; env._props = props; env._cache = cache; env._files = files; env._fetches = fetches;
  return env;
}
module.exports = { makeEnv };
