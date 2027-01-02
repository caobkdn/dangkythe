/**
 * ĐĂNG KÝ THẺ CƯ DÂN & GỬI XE – WEST SKY
 * Máy chủ Google Apps Script, gắn với một Google Sheet riêng.
 *
 * Cách cài: xem README.md trong repo (mục "Triển khai Apps Script").
 * Khóa bí mật đặt trong Project Settings → Script properties:
 *   ADMIN_KEY          mật khẩu trang quản lý (bắt buộc, ít nhất 8 ký tự)
 *   TELEGRAM_TOKEN     token bot Telegram (không bắt buộc)
 *   TELEGRAM_CHAT_ID   mã nhóm Telegram nhận báo phiếu mới (không bắt buộc)
 *   FOLDER_ID          thư mục Drive lưu ảnh (tự tạo nếu để trống)
 */

/** ID của Google Sheet lưu dữ liệu. Để trống nếu dự án Apps Script được mở từ chính Sheet đó
 *  (Tiện ích mở rộng → Apps Script). Nếu dự án tạo riêng, dán ID Sheet vào đây:
 *  docs.google.com/spreadsheets/d/<ID>/edit */
const SHEET_ID = '';

function bangTinh() {
  if (SHEET_ID) return SpreadsheetApp.openById(SHEET_ID);
  const ss = SpreadsheetApp.getActive();
  if (!ss) throw new Error('Dự án Apps Script chưa gắn với Google Sheet: hãy dán ID Sheet vào biến SHEET_ID.');
  return ss;
}

const SH = { PHIEU: 'Phiếu', XE: 'Xe', CAN: 'Căn hộ', CH: 'Cấu hình', NK: 'Nhật ký', KHO: 'Kho thẻ', VGX: 'Việc gắn xe' };

const VIEC = {
  LAM_THE:  'Làm thẻ cư dân',
  GAN_XE:   'Gắn xe vào thẻ đang dùng',
  HUY_THE:  'Hủy thẻ cư dân',
  GUI_XE:   'Đăng ký gửi xe mới',
  DOI_XE:   'Thay đổi thông tin xe',
  NGUNG_XE: 'Ngừng gửi xe'
};
const TRANG_THAI = ['Mới', 'Đã tiếp nhận', 'Đã chuyển BPKT', 'Đã hoàn thành', 'Đã báo nhận thẻ', 'Đã nhận thẻ', 'Từ chối'];
/** Trạng thái cũ (trước 21/12/2026) → trạng thái mới. */
const TT_CU = { 'Đang xử lý': 'Đã chuyển BPKT', 'Hoàn thành': 'Đã hoàn thành', 'Cần bổ sung': 'Đã tiếp nhận' };
const TU_CACH = ['Chủ sở hữu', 'Người được ủy quyền', 'Người thuê'];
const LY_DO_THE = ['Làm thẻ lần đầu', 'Làm thêm thẻ', 'Thay thẻ bị mất', 'Thay thẻ bị hỏng'];
const LY_DO_HUY = ['Chuyển nhượng / chuyển đi', 'Hết hợp đồng thuê', 'Mất thẻ', 'Thẻ hỏng, không dùng nữa'];
const LOAI_XE = ['Ô tô (đỗ trong nhà)', 'Ô tô (đỗ ngoài trời)', 'Xe máy', 'Xe máy điện / xe đạp điện', 'Xe đạp'];

/** Thứ tự cột mặc định của sheet Phiếu (dùng khi tạo mới hoặc chuyển cấu trúc). Thứ tự thật đọc từ hàng tiêu đề, xem COT_PHIEU. */
const COT_PHIEU_CHUAN = ['Mã phiếu', 'Thời gian gửi', 'Tòa', 'Căn', 'Mã căn',
  'Việc cần làm', 'Lý do làm thẻ', 'Số thẻ', 'Tên chủ nhà', 'Gắn xe vào thẻ',
  'Số điện thoại', 'Trạng thái', 'Thẻ đã cấp', 'Họ tên', 'Phí thực thu', 'Tư cách', 'Người dùng thẻ',
  'Số xe', 'Xe đăng ký mới', 'Thay đổi thông tin xe', 'Ngừng gửi xe', 'Hủy thẻ',
  'Phí dự kiến', 'Hình thức thanh toán', 'Tình trạng thanh toán', 'Báo đã chuyển khoản', 'Ảnh biên lai',
  'Phản hồi cho cư dân', 'Ghi chú nội bộ', 'Người xử lý', 'Cập nhật lúc', 'Ảnh',
  'Tóm tắt', 'Chi tiết (JSON)'];
const HTTT = ['Chuyển khoản', 'Tiền mặt tại VP CSKH'];
/** Tên hiện trên hàng tiêu đề sheet Phiếu khác tên dùng trong mã. */
const TEN_COT_PHIEU = { 'Họ tên': 'Họ tên người đăng ký' };
const tuTenCot = t => { const k = Object.keys(TEN_COT_PHIEU).find(x => TEN_COT_PHIEU[x] === t); return k || t; };
/** Thứ tự cột thật trên sheet Phiếu, đọc từ hàng tiêu đề mỗi lần chạy: kéo cột sang chỗ khác thì hệ thống vẫn ghi đúng cột.
 *  Chưa có sheet, hoặc tiêu đề thiếu / lạ tên (sheet mới, cấu trúc cũ) thì dùng thứ tự mặc định. */
function docThuTuCot() {
  const s = bangTinh().getSheetByName(SH.PHIEU), n = COT_PHIEU_CHUAN.length;
  if (!s || s.getLastRow() < 1 || s.getLastColumn() < n) return COT_PHIEU_CHUAN;
  const td = s.getRange(1, 1, 1, n).getValues()[0].map(x => tuTenCot(String(x).trim()));
  return COT_PHIEU_CHUAN.every(k => td.indexOf(k) >= 0) ? td : COT_PHIEU_CHUAN;
}
const COT_PHIEU = docThuTuCot();
const TD_PHIEU = COT_PHIEU.map(k => TEN_COT_PHIEU[k] || k);
const COT_XE = ['Mã phiếu', 'Thời gian gửi', 'Tòa', 'Căn', 'Việc', 'Loại xe', 'Biển số', 'Thẻ gắn',
  'Ngày áp dụng', 'Ghi chú', 'Trạng thái', 'Họ tên', 'Tên trên thẻ', 'Mã thẻ', 'Đã tích hợp'];
const C_TT_XE = COT_XE.indexOf('Trạng thái') + 1;
const COT_NK = ['Thời gian', 'Mã phiếu', 'Người xử lý', 'Nội dung'];
/** Kho thẻ: mỗi thẻ vật lý một dòng, gộp W1–W4. Hệ thống đọc theo tên cột. */
const COT_KHO = ['Tòa', 'Số thẻ', 'Tình trạng', 'Căn', 'Tên chủ nhà', 'Thẻ thứ', 'Tên trên danh sách', 'Mã thẻ 8 số', 'Mã thẻ 10 số',
  'Biển số xe', 'Chưa nhận thẻ', 'Ngày cấp', 'Mã phiếu', 'Ghi chú', 'Tên cũ (gốc)', 'Căn cũ (gốc)'];
/** Cột thêm sau, tự tạo ở cuối Kho thẻ nếu chưa có. */
const C_KHO_LUC = 'Cập nhật lúc';
/** Cột "Mã căn" (W1.0312) ngay sau cột Căn, để tìm nhanh. Tự tạo và tự cập nhật. */
const C_KHO_MACAN = 'Mã căn';
/** Cột ô tích "Đã làm thẻ" (sau cột Chưa nhận thẻ): kỹ thuật tích khi đã cài thẻ trên phần mềm.
 *  Đủ thẻ của một phiếu được tích → phiếu tự sang Đã hoàn thành. */
const C_KHO_XONG = 'Đã làm thẻ', C_KHO_BAO = 'Đã báo nhận thẻ', C_KHO_NHAN = 'Đã nhận thẻ';
/** Ba cột ô tích theo thứ tự bước, mỗi bước tương ứng một trạng thái phiếu. */
const O_TICH = [[C_KHO_XONG, 'Đã hoàn thành'], [C_KHO_BAO, 'Đã báo nhận thẻ'], [C_KHO_NHAN, 'Đã nhận thẻ']];
function damBaoCotXong(s) {
  let td = s.getRange(1, 1, 1, s.getLastColumn()).getValues()[0].map(tenCotKho);
  let sau = td.indexOf('Chưa nhận thẻ') + 1 || td.length;
  O_TICH.forEach(([cot]) => {
    const co = td.indexOf(cot) + 1;
    if (co) { sau = co; return; }
    s.insertColumnAfter(sau); s.getRange(1, sau + 1).setValue(cot); sau++;
    td = s.getRange(1, 1, 1, s.getLastColumn()).getValues()[0].map(tenCotKho);
  });
  return td;
}
const daTich = x => x === true || String(x).toUpperCase() === 'TRUE';
const maCan = (toa, can) => { const t = String(toa || '').trim().toUpperCase(), c = String(can || '').trim(); return t && c ? t + '.' + c : ''; };
/** Thêm cột Mã căn sau cột Căn (nếu chưa có) và ghi lại toàn bộ. Trả về danh sách tiêu đề mới. */
function damBaoMaCan(s) {
  let td = s.getRange(1, 1, 1, s.getLastColumn()).getValues()[0].map(tenCotKho);
  const cCan = td.indexOf('Căn') + 1;
  if (!cCan) return td;
  let cMa = td.indexOf(C_KHO_MACAN) + 1;
  if (!cMa) { s.insertColumnAfter(cCan); cMa = cCan + 1; s.getRange(1, cMa).setValue(C_KHO_MACAN);
    td = s.getRange(1, 1, 1, s.getLastColumn()).getValues()[0].map(tenCotKho); }
  const n = s.getLastRow() - 1;
  if (n > 0) {
    const cToa = td.indexOf('Tòa') + 1, v = s.getRange(2, 1, n, td.length).getValues();
    const moi = v.map(x => [maCan(x[cToa - 1], x[cCan - 1])]);
    if (moi.some((m, i) => String(v[i][cMa - 1] || '') !== m[0])) s.getRange(2, cMa, n, 1).setNumberFormat('@').setValues(moi);
  }
  return td;
}
/** Tên cột Kho thẻ chỉ tính dòng đầu: "Mã thẻ 10 số\n(W3)" vẫn là cột "Mã thẻ 10 số" (BQL ghi chú thêm dưới tiêu đề). */
function tenCotKho(x) { return String(x).split('\n')[0].replace(/\s+/g, ' ').trim(); }
const TT_KHO = ['Trống', 'Đã cấp', 'Cần xem', 'Không dùng'];
/** Từ các trạng thái này trở đi, phiếu làm thẻ được tự cấp thẻ trống (nếu chưa cấp). */
const TT_CAP_THE = ['Đã chuyển BPKT', 'Đã hoàn thành', 'Đã báo nhận thẻ', 'Đã nhận thẻ'];
/** Nguồn thẻ trống của từng tòa (theo BQLTN 21/12/2026): mỗi tòa lấy thẻ "Trống" trong danh sách tòa nào, mã thẻ 10 số bắt đầu bằng gì.
 *  W2 lấy thẻ của danh sách W3 có mã 10 số bắt đầu bằng 4. W3 lấy thẻ W3 còn trống, hết thì lấy của danh sách W4. Tòa không ghi ở đây: lấy danh sách của chính tòa. */
const NGUON_THE = {
  W2: [{ ds: 'W3', dau10: '4' }],
  W3: [{ ds: 'W4' }]   // 24/12/2026: W3 hết thẻ, dùng thẻ trống của danh sách W4
};

const MAC_DINH = {
  'Tên BQL': 'Ban Quản lý tòa nhà West Sky',
  'Đơn vị': '',
  'Hotline': '036 94 98 968',
  'Tòa': 'W1,W2,W3,W4',
  'Phí làm thẻ (đ/thẻ)': 100000,
  'Phí xe tháng: Xe đạp': 60000,
  'Phí xe tháng: Xe máy': 80000,
  'Phí xe tháng: Xe máy điện / xe đạp điện': 120000,
  'Phí xe tháng: Ô tô (đỗ ngoài trời)': 500000,
  'Phí xe tháng: Ô tô (đỗ trong nhà)': 1000000,
  'Phí xe tháng: Ô tô (đỗ trong nhà) – W2': 700000,
  'Phí xe tháng: Ô tô (đỗ trong nhà) – W3': 700000,
  'Thời gian xử lý': '3–5 ngày làm việc',
  'Báo trước ngừng gửi xe (ngày làm việc)': 3,
  'Link trang quản lý': ''
};

const TZ = 'Asia/Ho_Chi_Minh';
const MAX_ANH = 6;

/* ======================= CỔNG VÀO ======================= */

const CONG_KHAI = { boot: boot, guiPhieu: guiPhieu, traCuu: traCuu, baoDaCK: baoDaCK, theCuaCan: theCuaCan,
  qlDangNhap: qlDangNhap, qlDanhSach: qlDanhSach, qlCapNhat: qlCapNhat, qlCapThe: qlCapThe };

function doPost(e) {
  let out;
  try {
    const req = JSON.parse(e && e.postData && e.postData.contents || '{}');
    const fn = CONG_KHAI[req.fn];
    if (!fn) throw new Error('Yêu cầu không hợp lệ.');
    out = { ok: true, data: fn.apply(null, Array.isArray(req.args) ? req.args : []) };
  } catch (err) {
    out = { ok: false, error: String(err && err.message || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return ContentService.createTextOutput('Máy chủ đăng ký thẻ cư dân West Sky đang chạy.');
}

/* ======================= CÀI ĐẶT ======================= */

/** Chạy một lần sau khi dán code: tạo các trang tính và cấu hình mặc định. */
function caiDat() {
  const ss = bangTinh();
  const cu = ss.getSheetByName(SH.PHIEU);
  if (cu && cu.getLastRow() > 0 && cu.getRange(1, 1, 1, cu.getLastColumn()).getValues()[0].map(String).join('|') !== TD_PHIEU.join('|')) {
    chuyenCauTrucPhieu();   // Phiếu cấu trúc cũ: chuyển theo tên cột, không ghi đè tiêu đề
  }
  taoSheet(SH.PHIEU, TD_PHIEU);
  taoSheet(SH.XE, COT_XE);
  taoSheet(SH.NK, COT_NK);
  const can = taoSheet(SH.CAN, ['Tòa', 'Căn']);
  can.getRange('A:B').setNumberFormat('@');
  const ch = taoSheet(SH.CH, ['Khóa', 'Giá trị']);
  const daCo = ch.getLastRow() > 1 ? ch.getRange(2, 1, ch.getLastRow() - 1, 1).getValues().map(r => r[0]) : [];
  Object.keys(MAC_DINH).forEach(k => { if (daCo.indexOf(k) < 0) ch.appendRow([k, MAC_DINH[k]]); });
  const p = ss.getSheetByName(SH.PHIEU);
  p.getRange(2, COT_PHIEU.indexOf('Trạng thái') + 1, p.getMaxRows() - 1, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(TRANG_THAI, true).build());
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('ADMIN_KEY')) props.setProperty('ADMIN_KEY', Utilities.getUuid().slice(0, 12));
  thuMucAnh();
  lamDepXe();
  lamDepKho();   // Kho thẻ: chỉ định dạng nếu đã nhập file Kho-the-W1-W4.xlsx
  doiTrangThaiCu();
  try { caiTriggerSua(); } catch (e) { Logger.log('Chưa cài được trigger khi sửa Sheet: ' + e); }
  Logger.log('Đã cài đặt. Mật khẩu trang quản lý (ADMIN_KEY): ' + props.getProperty('ADMIN_KEY'));
}

function taoSheet(ten, cot) {
  const ss = bangTinh();
  let s = ss.getSheetByName(ten);
  if (!s) s = ss.insertSheet(ten);
  if (s.getLastRow() > 0 && s.getLastColumn() < cot.length) {   // thêm cột mới vào trang tính cũ
    s.getRange(1, 1, 1, cot.length).setValues([cot]).setFontWeight('bold').setBackground('#eaf2fc');
  }
  if (s.getLastRow() === 0) {
    s.appendRow(cot);
    s.getRange(1, 1, 1, cot.length).setFontWeight('bold').setBackground('#eaf2fc');
    s.setFrozenRows(1);
  }
  return s;
}

function sheet(ten) {
  const s = bangTinh().getSheetByName(ten);
  if (!s) throw new Error('Chưa cài đặt máy chủ (thiếu trang tính "' + ten + '"). Hãy chạy hàm caiDat.');
  return s;
}

function cauHinh() {
  const c = CacheService.getScriptCache().get('cauhinh');
  if (c) return JSON.parse(c);
  const out = Object.assign({}, MAC_DINH);
  const s = bangTinh().getSheetByName(SH.CH);
  if (s && s.getLastRow() > 1) {
    s.getRange(2, 1, s.getLastRow() - 1, 2).getValues().forEach(r => { if (r[0]) out[String(r[0]).trim()] = r[1]; });
  }
  CacheService.getScriptCache().put('cauhinh', JSON.stringify(out), 300);
  return out;
}

/** Phí gửi xe tháng theo loại xe và tòa. Dòng "Phí xe tháng: <loại> – <tòa>" trong Cấu hình (nếu có) được ưu tiên. */
function phiXe(loai, toa) {
  const c = cauHinh(), rieng = c['Phí xe tháng: ' + loai + ' – ' + toa];
  return Number(rieng !== undefined && rieng !== '' ? rieng : c['Phí xe tháng: ' + loai]) || 0;
}

function dsToa() {
  return String(cauHinh()['Tòa']).split(/[,;\s]+/).map(t => t.trim().toUpperCase()).filter(Boolean);
}

/** Danh sách căn theo tòa, lấy từ trang tính "Căn hộ". Căn ghi dạng tầng + số căn, ví dụ 1205, 12A03. */
function dsCan() {
  const cache = CacheService.getScriptCache(), c = cache.get('dscan');
  if (c) return JSON.parse(c);
  const out = {};
  const them = (t, can) => { t = String(t || '').trim().toUpperCase(); if (/^W[1-4]$/.test(t) && canHopLe(can) && (out[t] = out[t] || []).indexOf(can) < 0) out[t].push(can); };
  const ss = bangTinh(), s = ss.getSheetByName(SH.CAN);
  if (s && s.getLastRow() > 1)   // danh sách thêm tay (căn mới chưa có thẻ nào)
    s.getRange(2, 1, s.getLastRow() - 1, 2).getDisplayValues().forEach(r => them(r[0], chuanCan(r[1])));
  const sk = ss.getSheetByName(SH.KHO);   // căn đã có thẻ trong Kho thẻ: cột Tòa + Căn và cột Mã căn (W1.0312)
  if (sk && sk.getLastRow() > 1) {
    const td = sk.getRange(1, 1, 1, sk.getLastColumn()).getValues()[0].map(tenCotKho);
    const cT = td.indexOf('Tòa'), cC = td.indexOf('Căn'), cM = td.indexOf(C_KHO_MACAN);
    sk.getRange(2, 1, sk.getLastRow() - 1, td.length).getDisplayValues().forEach(r => {
      if (cT >= 0 && cC >= 0) them(r[cT], chuanCan(r[cC]));
      const m = cM >= 0 && /^(W[1-4])[.\-](.+)$/i.exec(String(r[cM]).trim());
      if (m) them(m[1], chuanCan(m[2]));
    });
  }
  try { cache.put('dscan', JSON.stringify(out), 600); } catch (e) { /* quá lớn: bỏ qua bộ nhớ đệm */ }
  return out;
}

/** Chuẩn hóa số căn: bỏ tiền tố tòa, bỏ dấu; căn tầng 1–9 ghi thiếu số 0 đầu (102) được hiểu là 0102. */
function chuanCan(v) {
  const c = String(v || '').toUpperCase().replace(/\s/g, '').replace(/^W0?\d[-.]?/, '').replace(/[^0-9A-Z]/g, '');
  const m = /^(\d{1,2}|12[AB])(\d{2}[AB]?)$/.exec(c);   // tầng (02, 12A…) + căn (05, 12A…)
  return m ? (/^\d$/.test(m[1]) ? '0' + m[1] : m[1]) + m[2] : c;
}
/** Căn đúng dạng: tầng 2 số hoặc 12A/12B, căn 2 số có thể thêm A/B. Ví dụ 1205, 12A03, 0212A. */
function canHopLe(c) { return /^(\d{2}|12[AB])\d{2}[AB]?$/.test(c); }

function thuMucAnh() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { /* tạo lại bên dưới */ } }
  const f = DriveApp.createFolder('Đăng ký thẻ cư dân – ảnh giấy tờ');
  props.setProperty('FOLDER_ID', f.getId());
  return f;
}

/* ======================= CƯ DÂN ======================= */

function boot() {
  const c = cauHinh();
  return {
    tenBQL: c['Tên BQL'], donVi: c['Đơn vị'], hotline: String(c['Hotline']),
    toaMo: dsToa(), can: dsCan(),
    phiThe: Number(c['Phí làm thẻ (đ/thẻ)']) || 0,
    phiXe: dsToa().reduce((o, t) => { o[t] = {}; LOAI_XE.forEach(l => o[t][l] = phiXe(l, t)); return o; }, {}),
    thoiGian: c['Thời gian xử lý'],
    baoTruoc: Number(c['Báo trước ngừng gửi xe (ngày làm việc)']) || 0,
    viec: VIEC, tuCach: TU_CACH, lyDoThe: LY_DO_THE, lyDoHuy: LY_DO_HUY, loaiXe: LOAI_XE, maxAnh: MAX_ANH
  };
}

function guiPhieu(d) {
  d = d || {};
  const c = cauHinh();
  const loi = m => { throw new Error(m); };

  /* --- người đăng ký --- */
  const toa = chu(d.toa, 5).toUpperCase();
  if (dsToa().indexOf(toa) < 0) loi('Vui lòng chọn tòa.');
  const can = chuanCan(d.can);
  const canToa = dsCan()[toa];
  if (!can) loi('Vui lòng nhập số căn hộ.');
  if (canToa && canToa.length && canToa.indexOf(can) < 0) loi('Không có căn ' + can + ' trong tòa ' + toa + '.');
  if (!canToa || !canToa.length) { if (!canHopLe(can)) loi('Số căn chưa đúng dạng, ví dụ 1205 hoặc 12A03.'); }
  const ten = chu(d.ten, 60);
  if (ten.length < 4) loi('Vui lòng nhập họ và tên đầy đủ.');
  const sdt = chuanSdt(d.sdt);
  if (!sdt) loi('Số điện thoại chưa đúng (10 số, ví dụ 0905123456).');
  let tuCach = chu(d.tuCach, 60);
  if (TU_CACH.indexOf(tuCach) < 0) {
    const khac = chu(d.tuCachKhac, 60);
    if (!khac) loi('Vui lòng chọn tư cách đăng ký.');
    tuCach = 'Khác: ' + khac;
  }

  /* --- việc cần làm --- */
  const viec = (Array.isArray(d.viec) ? d.viec : []).filter(v => VIEC[v]);
  if (!viec.length) loi('Vui lòng chọn ít nhất một việc cần làm.');
  if (!d.camKet || d.camKet.length !== 3 || d.camKet.some(x => x !== true)) loi('Vui lòng tích đủ 3 ô xác nhận.');

  const ct = {}, xe = [], tt = [];
  let phi = 0;
  const phiThe = Number(c['Phí làm thẻ (đ/thẻ)']) || 0;

  if (viec.indexOf('LAM_THE') >= 0) {
    const x = d.lamThe || {};
    const lyDo = LY_DO_THE.indexOf(x.lyDo) >= 0 ? x.lyDo : loi('Làm thẻ: vui lòng chọn lý do.');
    const so = Math.round(Number(x.soThe));
    if (!(so >= 1 && so <= 5)) loi('Làm thẻ: số thẻ từ 1 đến 5.');
    const nguoi = (Array.isArray(x.nguoiDung) ? x.nguoiDung : []).slice(0, so).map(n => chu(n, 60));
    const bienCu = dsBien(x.xeCu);
    if (x.ganXeCu && !bienCu.length) loi('Làm thẻ: vui lòng ghi biển số xe đã gửi tháng cần gắn vào thẻ mới.');
    const phiLam = so * phiThe;   // đồng giá mọi thẻ
    phi += phiLam;
    const theCu = /^Thay/.test(lyDo) ? chu(x.theCu, 120) : '';
    ct.LAM_THE = { lyDo: lyDo, soThe: so, nguoiDung: nguoi, xeCu: x.ganXeCu ? bienCu : [], theCu: theCu };
    tt.push('Làm ' + so + ' thẻ (' + lyDo.toLowerCase() + (theCu ? ', thẻ cũ ' + theCu : '') + ')' + (phiLam ? ' – ' + tien(phiLam) : '') + (x.ganXeCu ? ', gắn xe cũ: ' + bienCu.join(', ') : ''));
    if (x.ganXeCu) bienCu.forEach(b => xe.push(['Gắn vào thẻ mới', '', b, 'Thẻ mới', '', '']));
  }

  if (viec.indexOf('GAN_XE') >= 0) {
    const x = d.ganXe || {};
    const the = chu(x.maThe, 120) || loi('Gắn xe: vui lòng ghi mã số thẻ đang dùng.');
    const bien = dsBien(x.bien);
    if (!bien.length) loi('Gắn xe: vui lòng ghi biển số xe đã gửi tháng.');
    ct.GAN_XE = { maThe: the, bien: bien, ghiChu: chu(x.ghiChu, 300) };
    tt.push('Gắn xe ' + bien.join(', ') + ' vào thẻ ' + the);
    bien.forEach(b => xe.push(['Gắn vào thẻ đang dùng', '', b, the, '', ct.GAN_XE.ghiChu]));
  }

  if (viec.indexOf('HUY_THE') >= 0) {
    const x = d.huyThe || {};
    const the = chu(x.maThe, 120) || loi('Hủy thẻ: vui lòng ghi mã số thẻ cần hủy.');
    let lyDo = chu(x.lyDo, 60);
    if (LY_DO_HUY.indexOf(lyDo) < 0) {
      const khac = chu(x.lyDoKhac, 120);
      if (!khac) loi('Hủy thẻ: vui lòng chọn hoặc ghi lý do.');
      lyDo = 'Khác: ' + khac;
    }
    const ngay = chuanNgay(x.ngay) || loi('Hủy thẻ: vui lòng chọn ngày hủy có hiệu lực.');
    const coXe = ['Có', 'Không', 'Không biết'].indexOf(x.coXe) >= 0 ? x.coXe : loi('Hủy thẻ: thẻ có đang gắn xe gửi tháng không?');
    ct.HUY_THE = { maThe: the, lyDo: lyDo, ngay: ngay, coXe: coXe };
    tt.push('Hủy thẻ ' + the + ' từ ' + ngay + ' (' + lyDo + ')');
    xe.push(['Hủy thẻ', '', '', the, ngay, lyDo + (coXe === 'Có' ? ' · đang gắn xe' : '')]);
  }

  if (viec.indexOf('GUI_XE') >= 0) {
    const ds = (Array.isArray(d.guiXe) ? d.guiXe : []).slice(0, 5);
    if (!ds.length) loi('Đăng ký gửi xe: vui lòng khai ít nhất một xe.');
    ct.GUI_XE = ds.map((x, i) => {
      const loai = LOAI_XE.indexOf(x.loai) >= 0 ? x.loai : loi('Xe ' + (i + 1) + ': vui lòng chọn loại xe.');
      const bien = chu(x.bien, 40).toUpperCase() || loi('Xe ' + (i + 1) + ': vui lòng ghi biển số (xe đạp ghi màu xe).');
      const the = chu(x.the, 120) || loi('Xe ' + (i + 1) + ': vui lòng ghi thẻ cần gắn xe.');
      const r = { loai: loai, bien: bien, the: the, ghiChu: chu(x.ghiChu, 200), phi: phiXe(loai, toa) };
      phi += r.phi;
      xe.push(['Đăng ký gửi mới', loai, bien, the, '', r.ghiChu]);
      return r;
    });
    tt.push('Gửi xe mới: ' + ct.GUI_XE.map(x => x.bien + ' (' + x.loai + (x.phi ? ', ' + tien(x.phi) + '/tháng' : '') + ')').join(', '));
  }

  if (viec.indexOf('DOI_XE') >= 0) {
    const x = d.doiXe || {};
    const bien = chu(x.bien, 40).toUpperCase() || loi('Thay đổi thông tin xe: vui lòng ghi biển số đang gửi.');
    const nd = chu(x.noiDung, 500);
    if (nd.length < 5) loi('Thay đổi thông tin xe: vui lòng ghi rõ nội dung cần thay đổi.');
    const theDx = chu(x.maThe, 120);
    ct.DOI_XE = { bien: bien, noiDung: nd, maThe: theDx };
    tt.push('Đổi thông tin xe ' + bien + (theDx ? ' (thẻ ' + theDx + ')' : '') + ': ' + nd);
    xe.push(['Thay đổi thông tin', '', bien, theDx, '', nd]);
  }

  if (viec.indexOf('NGUNG_XE') >= 0) {
    const x = d.ngungXe || {};
    const bien = dsBien(x.bien);
    if (!bien.length) loi('Ngừng gửi xe: vui lòng ghi biển số các xe.');
    const ngay = chuanNgay(x.ngay) || loi('Ngừng gửi xe: vui lòng chọn ngày ngừng gửi.');
    ct.NGUNG_XE = { bien: bien, maThe: chu(x.maThe, 120), ngay: ngay, ghiChu: chu(x.ghiChu, 300) };
    tt.push('Ngừng gửi ' + bien.join(', ') + ' từ ' + ngay);
    bien.forEach(b => xe.push(['Ngừng gửi', '', b, ct.NGUNG_XE.maThe, ngay, ct.NGUNG_XE.ghiChu]));
  }

  const anh = (Array.isArray(d.anh) ? d.anh : []).slice(0, MAX_ANH);
  anh.forEach(a => { if (!/^data:image\/(jpeg|png);base64,/.test(a) || a.length > 2000000) loi('Ảnh không hợp lệ hoặc quá lớn.'); });
  /* gửi xe mới: mỗi xe (trừ xe đạp) phải có ít nhất 1 ảnh giấy tờ xe */
  const canAnh = (ct.GUI_XE || []).filter(x => x.loai !== 'Xe đạp').length;
  if (anh.length < canAnh) loi('Mục 3: còn thiếu ' + (canAnh - anh.length) + ' ảnh giấy tờ xe. Mỗi xe đăng ký gửi cần 1 ảnh (trừ xe đạp).');

  const httt = HTTT.indexOf(d.thanhToan) >= 0 ? d.thanhToan : '';
  if (phi > 0 && !httt) loi('Vui lòng chọn hình thức thanh toán: chuyển khoản hoặc tiền mặt tại VP CSKH.');

  /* --- chống gửi dồn dập: tối đa 5 phiếu/giờ cho mỗi số điện thoại --- */
  const cache = CacheService.getScriptCache(), kSpam = 'spam_' + sdt;
  const dem = Number(cache.get(kSpam) || 0);
  if (dem >= 5) loi('Số điện thoại này đã gửi nhiều phiếu trong 1 giờ qua. Vui lòng thử lại sau hoặc gọi hotline.');

  /* --- ghi phiếu --- */
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  let ma, bay;
  try {
    bay = new Date();
    ma = taoMa(toa, can, bay);
    const links = anh.map((a, i) => {
      const blob = Utilities.newBlob(Utilities.base64Decode(a.split(',')[1]),
        a.indexOf('image/png') > 0 ? 'image/png' : 'image/jpeg', ma + '-' + (i + 1) + (a.indexOf('image/png') > 0 ? '.png' : '.jpg'));
      return thuMucAnh().createFile(blob).getUrl();
    });
    const tomTat = tt.join('\n');
    const dong = {
      'Mã phiếu': ma, 'Thời gian gửi': bay, 'Tòa': toa, 'Căn': txt(can), 'Họ tên': txt(ten),
      'Số điện thoại': txt(sdt), 'Tư cách': txt(tuCach), 'Việc cần làm': viec.map(v => VIEC[v]).join(', '),
      'Tóm tắt': txt(tomTat), 'Phí dự kiến': phi, 'Ảnh': links.join('\n'), 'Trạng thái': 'Mới',
      'Phản hồi cho cư dân': '', 'Ghi chú nội bộ': '', 'Phí thực thu': '', 'Người xử lý': '', 'Cập nhật lúc': '',
      'Chi tiết (JSON)': txt(JSON.stringify(ct)),
      'Hình thức thanh toán': phi > 0 ? httt : '', 'Báo đã chuyển khoản': '', 'Ảnh biên lai': ''
    };
    const tach = tachCot(ct);
    Object.keys(tach).forEach(k => dong[k] = COT_TACH.indexOf(k) >= 0 ? txt(tach[k]) : tach[k]);
    dong['Tình trạng thanh toán'] = tinhTrangTT(dong);
    dong['Tên chủ nhà'] = txt(tenChuTuKho(toa, can));
    dong['Mã căn'] = txt(maCan(toa, can));   // tự lấy tên chủ nhà từ thẻ cũ của căn (nội bộ)
    const sp = sheet(SH.PHIEU);
    sp.appendRow(COT_PHIEU.map(k => dong[k]));
    try { sp.setRowHeightsForced(sp.getLastRow(), 1, 22); } catch (e) { /* chỉ là định dạng */ }
    if (xe.length) {
      const sx = sheet(SH.XE);
      sx.getRange(sx.getLastRow() + 1, 1, xe.length, COT_XE.length).setValues(
        xe.map(r => { const t = theTheoSo(toa, can, r[3]);
          return [ma, bay, toa, txt(can), r[0], r[1], txt(r[2]), txt(r[3]), r[4], txt(r[5]), 'Mới', txt(ten), txt(t.ten), txt(t.ma), '']; }));
    }
  } finally {
    lock.releaseLock();
  }
  if (xe.length) lapViecGanXe();
  cache.put(kSpam, String(dem + 1), 3600);

  baoTelegram(nhanTT('Mới') + '\n🆕 Phiếu đăng ký mới ' + ma + '\n' + toa + '-' + can + ' · ' + ten + ' (' + tuCach + ')\n' +
    tt.map(t => '• ' + t).join('\n') + (phi ? '\nPhí dự kiến: ' + tien(phi) + ' · ' + httt : '') +
    (anh.length ? '\nẢnh: ' + anh.length : '') +
    (c['Link trang quản lý'] ? '\n' + c['Link trang quản lý'] + '?ma=' + encodeURIComponent(ma) : ''));

  return { ma: ma, phi: phi, thoiGian: c['Thời gian xử lý'], tomTat: tt, httt: phi > 0 ? httt : '' };
}

/** Mã phiếu = nội dung chuyển khoản: <tòa>.<căn>-T<ngày tháng>-<số thứ tự>-<3 ký tự ngẫu nhiên>, ví dụ W1.0408-T1209-003-K7M.
 *  Dài tối đa 22 ký tự, vừa giới hạn 25 ký tự của nội dung VietQR. */
function taoMa(toa, can, bay) {
  const ngay = Utilities.formatDate(bay, TZ, 'MMdd');
  const props = PropertiesService.getScriptProperties(), k = 'seq_' + toa + '_' + Utilities.formatDate(bay, TZ, 'yyyyMMdd');
  const n = Number(props.getProperty(k) || 0) + 1;
  props.setProperty(k, String(n));
  const chuCai = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let duoi = '';
  for (let i = 0; i < 3; i++) duoi += chuCai[Math.floor(Math.random() * chuCai.length)];
  return toa + '.' + can + '-T' + ngay + '-' + ('00' + n).slice(-3) + '-' + duoi;
}

/** Tra cứu cần đủ mã phiếu và 4 số cuối điện thoại, để người khác không xem được phiếu. */
function xacThucPhieu(ma, sdt4) {
  ma = chu(ma, 40).toUpperCase();
  sdt4 = String(sdt4 || '').replace(/\D/g, '');
  if (!ma || sdt4.length !== 4) throw new Error('Vui lòng nhập mã phiếu và 4 số cuối điện thoại.');
  const cache = CacheService.getScriptCache(), kSai = 'sai_' + ma;
  if (Number(cache.get(kSai) || 0) >= 5) throw new Error('Nhập sai quá nhiều lần. Vui lòng thử lại sau 1 giờ.');
  const p = timPhieu(ma);
  if (!p || String(p.r['Số điện thoại']).replace(/\D/g, '').slice(-4) !== sdt4) {
    cache.put(kSai, String(Number(cache.get(kSai) || 0) + 1), 3600);
    return null;
  }
  return p;
}

function traCuu(ma, sdt4) {
  const p = xacThucPhieu(ma, sdt4);
  if (!p) return { timThay: false };
  const r = p.r;
  return {
    timThay: true, ma: r['Mã phiếu'], tg: ngayGio(r['Thời gian gửi']), toa: r['Tòa'], can: r['Căn'],
    viec: r['Việc cần làm'], tomTat: r['Tóm tắt'], tt: r['Trạng thái'] || 'Mới',
    ph: r['Phản hồi cho cư dân'], phTuDong: cauTuDong(r), phi: r['Phí dự kiến'], phiThu: r['Phí thực thu'],
    capNhat: r['Cập nhật lúc'] ? ngayGio(r['Cập nhật lúc']) : '',
    httt: r['Hình thức thanh toán'] || '', baoCK: r['Báo đã chuyển khoản'] ? ngayGio(r['Báo đã chuyển khoản']) : ''
  };
}

/** Câu trả lời mẫu theo trạng thái, hiện cho cư dân khi tra cứu. Sửa câu trong sheet Cấu hình, khóa "Mẫu: <trạng thái>". */
const MAU_TRA_LOI = {
  'Mới': 'BQLTN đã nhận phiếu của anh/chị và sẽ xử lý trong giờ hành chính.',
  'Đã tiếp nhận': 'BQLTN đã tiếp nhận phiếu và đang kiểm tra thông tin.',
  'Đã chuyển BPKT': 'Phiếu đã được chuyển Bộ phận Kỹ thuật xử lý.',
  'Đã hoàn thành': 'Bộ phận Kỹ thuật đã làm xong. CSKH sẽ báo khi anh/chị đến nhận được.',
  'Đã báo nhận thẻ': 'Thẻ đã sẵn sàng{the}. Mời anh/chị đến Văn phòng CSKH nhận thẻ, vui lòng đọc mã phiếu khi nhận.',
  'Đã nhận thẻ': 'Anh/chị đã nhận thẻ{the}. Cảm ơn anh/chị.',
  'Từ chối': 'Phiếu chưa được duyệt. Vui lòng xem phản hồi của BQLTN hoặc liên hệ Văn phòng CSKH.'
};
function cauTuDong(r) {
  const tt = String(r['Trạng thái'] || 'Mới'), c = cauHinh();
  const mau = String(c['Mẫu: ' + tt] || MAU_TRA_LOI[tt] || '');
  const so = String(r['Thẻ đã cấp'] || '').match(/\d{5,6}/g) || [];
  return mau.replace('{the}', so.length ? ' (thẻ số ' + so.join(', ') + ')' : '');
}

/** Mỗi sáng (8 giờ): nhắc Telegram phiếu kẹt ở Đã chuyển BPKT và thẻ làm xong quá NGAY_CHO_NHAN ngày cư dân chưa nhận.
 *  Không có gì cần nhắc thì không gửi. Số ngày đổi được ở sheet Cấu hình: "Nhắc: ngày kẹt BPKT", "Nhắc: ngày chờ nhận". */
function nhacHangNgay() {
  const c = cauHinh(), homNay = new Date(), ngay = d => Object.prototype.toString.call(d) === '[object Date]' ? Math.floor((homNay - d) / 864e5) : null;
  const kepBPKT = Number(c['Nhắc: ngày kẹt BPKT']) || 1, choNhan = Number(c['Nhắc: ngày chờ nhận']) || 7;
  const sp = sheet(SH.PHIEU), n = sp.getLastRow(), ket = [], cho = [];
  if (n >= 2) sp.getRange(2, 1, n - 1, COT_PHIEU.length).getValues().forEach(v => {
    const r = docDong(v), tt = String(r['Trạng thái'] || ''), d = ngay(r['Cập nhật lúc']) ?? ngay(r['Thời gian gửi']);
    const ten = r['Tòa'] + '-' + r['Căn'] + (r['Thẻ đã cấp'] ? ' · thẻ ' + r['Thẻ đã cấp'] : '');
    if (tt === 'Đã chuyển BPKT' && d !== null && d >= kepBPKT) ket.push([d, ten]);
    if ((tt === 'Đã hoàn thành' || tt === 'Đã báo nhận thẻ') && d !== null && d >= choNhan) cho.push([d, ICON_TT[tt] + ' ' + ten + (tt === 'Đã báo nhận thẻ' ? ' (đã báo)' : ' (chưa báo)')]);
  });
  if (!ket.length && !cho.length) return '';
  const ds = a => a.sort((x, y) => y[0] - x[0]).slice(0, 25).map(x => '• ' + x[1] + ' – ' + x[0] + ' ngày').join('\n') + (a.length > 25 ? '\n… và ' + (a.length - 25) + ' phiếu khác' : '');
  const tin = '⏰ Nhắc việc thẻ cư dân ' + Utilities.formatDate(homNay, TZ, 'dd/MM/yyyy') +
    (ket.length ? '\n\n' + nhanTT('Đã chuyển BPKT') + '\n🔧 Đang chờ BP Kỹ thuật làm thẻ (' + ket.length + '):\n' + ds(ket) : '') +
    (cho.length ? '\n\n🪪 Thẻ làm xong, quá ' + choNhan + ' ngày cư dân chưa nhận (' + cho.length + '):\n' + ds(cho) : '');
  baoTelegram(tin);
  return tin;
}

/** Cư dân báo đã chuyển khoản (kèm ảnh biên lai nếu có), để BQLTN đối soát. */
function baoDaCK(ma, sdt4, anh) {
  const p = xacThucPhieu(ma, sdt4);
  if (!p) throw new Error('Không tìm thấy phiếu. Kiểm tra lại mã phiếu và 4 số cuối điện thoại.');
  const r = p.r, cache = CacheService.getScriptCache(), k = 'ck_' + r['Mã phiếu'];
  if (r['Phí thực thu'] !== '' && r['Phí thực thu'] != null) return { ok: true, daThu: true };
  if (cache.get(k)) throw new Error('Đã ghi nhận, vui lòng chờ BQLTN đối soát.');
  if (anh && (!/^data:image\/(jpeg|png);base64,/.test(anh) || anh.length > 2000000)) throw new Error('Ảnh biên lai không hợp lệ hoặc quá lớn.');
  const bay = new Date(), s = sheet(SH.PHIEU);
  let link = '';
  if (anh) {
    const png = anh.indexOf('image/png') > 0;
    link = thuMucAnh().createFile(Utilities.newBlob(Utilities.base64Decode(anh.split(',')[1]),
      png ? 'image/png' : 'image/jpeg', r['Mã phiếu'] + '-bien-lai' + (png ? '.png' : '.jpg'))).getUrl();
  }
  s.getRange(p.dong, COT_PHIEU.indexOf('Hình thức thanh toán') + 1).setValue('Chuyển khoản');
  s.getRange(p.dong, COT_PHIEU.indexOf('Báo đã chuyển khoản') + 1).setValue(ngayGhi(bay));
  if (link) s.getRange(p.dong, COT_PHIEU.indexOf('Ảnh biên lai') + 1).setValue(link);
  sheet(SH.NK).appendRow([bay, r['Mã phiếu'], 'Cư dân', 'Báo đã chuyển khoản' + (link ? ' (có ảnh biên lai)' : '')]);
  tinhLaiDong(p.dong);
  cache.put(k, '1', 300);
  const c = cauHinh();
  baoTelegram(nhanTT(r['Trạng thái']) + '\n💸 Cư dân báo ĐÃ CHUYỂN KHOẢN ' + r['Mã phiếu'] + '\n' + r['Tòa'] + '-' + r['Căn'] + ' · ' + r['Họ tên'] +
    '\nSố tiền: ' + tien(Number(r['Phí dự kiến']) || 0) + ' · nội dung: ' + r['Mã phiếu'] + (link ? '\nCó ảnh biên lai' : '') +
    '\n→ Đối soát tài khoản rồi ghi "Phí thực thu" trên trang quản lý.' +
    (c['Link trang quản lý'] ? '\n' + c['Link trang quản lý'] + '?ma=' + encodeURIComponent(r['Mã phiếu']) : ''));
  return { ok: true, baoCK: ngayGio(bay) };
}

/* ======================= BAN QUẢN LÝ ======================= */

function kiemKhoa(key) {
  const cache = CacheService.getScriptCache();
  const sai = Number(cache.get('ql_sai') || 0);
  if (sai >= 10) throw new Error('Sai mật khẩu quá nhiều lần. Trang quản lý tạm khóa 15 phút.');
  const dung = PropertiesService.getScriptProperties().getProperty('ADMIN_KEY');
  if (!dung || String(key || '') !== dung) {
    cache.put('ql_sai', String(sai + 1), 900);
    throw new Error('Sai mật khẩu.');
  }
}

function qlDangNhap(key) {
  kiemKhoa(key);
  return { tenBQL: cauHinh()['Tên BQL'], trangThai: TRANG_THAI, viec: VIEC, toaMo: dsToa(), httt: HTTT };
}

function qlDanhSach(key) {
  kiemKhoa(key);
  const s = sheet(SH.PHIEU), n = s.getLastRow() - 1;
  if (n < 1) return [];
  const bat = Math.max(2, s.getLastRow() - 499);
  const rows = s.getRange(bat, 1, s.getLastRow() - bat + 1, COT_PHIEU.length).getValues();
  return rows.map(v => {
    const r = {}; COT_PHIEU.forEach((k, i) => r[k] = v[i]);
    let ct = {}; try { ct = JSON.parse(r['Chi tiết (JSON)'] || '{}'); } catch (e) { /* để trống */ }
    return {
      ma: r['Mã phiếu'], tg: ngayGio(r['Thời gian gửi']), toa: r['Tòa'], can: r['Căn'], ten: r['Họ tên'],
      sdt: r['Số điện thoại'], tuCach: r['Tư cách'], viec: r['Việc cần làm'], tomTat: r['Tóm tắt'],
      phi: r['Phí dự kiến'], anh: String(r['Ảnh'] || '').split('\n').filter(Boolean), tt: r['Trạng thái'] || 'Mới',
      ph: r['Phản hồi cho cư dân'], gc: r['Ghi chú nội bộ'], phiThu: r['Phí thực thu'], nguoi: r['Người xử lý'],
      capNhat: r['Cập nhật lúc'] ? ngayGio(r['Cập nhật lúc']) : '', ct: ct,
      httt: r['Hình thức thanh toán'] || '', baoCK: r['Báo đã chuyển khoản'] ? ngayGio(r['Báo đã chuyển khoản']) : '',
      bienLai: r['Ảnh biên lai'] || '', tenChu: r['Tên chủ nhà'] || '', theCap: String(r['Thẻ đã cấp'] || '')
    };
  }).reverse();
}

function qlCapNhat(key, ma, u) {
  kiemKhoa(key);
  u = u || {};
  const p = timPhieu(chu(ma, 40).toUpperCase());
  if (!p) throw new Error('Không tìm thấy phiếu.');
  const tt = TRANG_THAI.indexOf(u.tt) >= 0 ? u.tt : p.r['Trạng thái'];
  const nguoi = chu(u.nguoi, 60);
  if (!nguoi) throw new Error('Vui lòng ghi tên người xử lý.');
  const moi = {
    'Trạng thái': tt, 'Phản hồi cho cư dân': txt(chu(u.ph, 1000)), 'Ghi chú nội bộ': txt(chu(u.gc, 1000)),
    'Phí thực thu': u.phiThu === '' || u.phiThu == null ? '' : Math.max(0, Math.round(Number(u.phiThu) || 0)),
    'Người xử lý': txt(nguoi), 'Cập nhật lúc': new Date()
  };
  if (HTTT.indexOf(u.httt) >= 0) moi['Hình thức thanh toán'] = u.httt;
  if (u.tenChu !== undefined) moi['Tên chủ nhà'] = txt(chu(u.tenChu, 60));
  const s = sheet(SH.PHIEU);
  Object.keys(moi).forEach(k => s.getRange(p.dong, COT_PHIEU.indexOf(k) + 1).setValue(moi[k]));
  dongBoXe(p.r['Mã phiếu'], tt);
  const doi = [];
  if (tt !== p.r['Trạng thái']) doi.push('Trạng thái: ' + p.r['Trạng thái'] + ' → ' + tt);
  if (String(u.ph || '') !== String(p.r['Phản hồi cho cư dân'] || '')) doi.push('Sửa phản hồi cho cư dân');
  if (String(u.gc || '') !== String(p.r['Ghi chú nội bộ'] || '')) doi.push('Sửa ghi chú nội bộ');
  if (String(moi['Phí thực thu']) !== String(p.r['Phí thực thu'])) doi.push('Phí thực thu: ' + moi['Phí thực thu']);
  if (moi['Hình thức thanh toán'] && moi['Hình thức thanh toán'] !== p.r['Hình thức thanh toán']) doi.push('Hình thức thanh toán: ' + moi['Hình thức thanh toán']);
  if (u.tenChu !== undefined && chu(u.tenChu, 60) !== String(p.r['Tên chủ nhà'] || '')) doi.push('Tên chủ nhà: ' + chu(u.tenChu, 60));
  sheet(SH.NK).appendRow([new Date(), p.r['Mã phiếu'], txt(nguoi), txt(doi.join('; ') || 'Lưu, không đổi')]);
  tinhLaiDong(p.dong);
  if (u.tenChu !== undefined && chu(u.tenChu, 60) && chu(u.tenChu, 60) !== String(p.r['Tên chủ nhà'] || '') && String(p.r['Thẻ đã cấp'] || ''))
    doiTenTheoPhieu(Object.assign({}, p.r, { 'Tên chủ nhà': chu(u.tenChu, 60) }));
  const kq = theoTrangThai(p.dong, nguoi);
  return { ok: true, theCap: kq.theCap || '', canhBao: kq.canhBao || '' };
}

/* ======================= TRANG TÍNH "PHIẾU": CỘT TÁCH SẴN =======================
 * Mỗi phiếu một dòng, tách cột theo việc ngay khi ghi: số thẻ, xe, gắn / đổi / ngừng / hủy, thanh toán.
 * Cột Tóm tắt và Chi tiết (JSON) để máy đọc, được ẩn đi. */

/** Biểu tượng màu của từng trạng thái, cùng màu với ô Trạng thái trên Sheet; đặt đầu mỗi tin Telegram. */
const ICON_TT = { 'Mới': '🔴', 'Đã tiếp nhận': '🔵', 'Đã chuyển BPKT': '🟠', 'Đã hoàn thành': '🟢', 'Đã báo nhận thẻ': '🟣', 'Đã nhận thẻ': '⚫', 'Từ chối': '⚪' };
const nhanTT = tt => { tt = String(tt || 'Mới'); return (ICON_TT[tt] || '⚪') + ' ' + tt.toUpperCase(); };
const MAU_TT = {
  'Mới': ['#fbeae8', '#c0392b'], 'Đã tiếp nhận': ['#dbe8f8', '#1a5fad'], 'Đã chuyển BPKT': ['#fdf3e1', '#a8650a'],
  'Đã hoàn thành': ['#e3f4ea', '#1e7d4f'], 'Đã báo nhận thẻ': ['#ede4fb', '#6d28d9'], 'Đã nhận thẻ': ['#b8bec7', '#1f2933'], 'Từ chối': ['#eeeeee', '#666666']
};
const MAU_THANH_TOAN = {
  '✓ Đã thu': ['#e3f4ea', '#1e7d4f'], '💸 Báo đã CK – cần đối soát': ['#c0392b', '#ffffff'],
  '💵 Tiền mặt – chờ thu': ['#fdf3e1', '#a8650a'], '💳 Chờ chuyển khoản': ['#dbe8f8', '#1a5fad']
};
const MAU_TOA = { W1: ['#dbe8f8', '#1a5fad'], W2: ['#e3f4ea', '#1e7d4f'], W3: ['#fdf3e1', '#a8650a'], W4: ['#efe2fa', '#7b3fb0'] };

function tinhTrangTT(r) {
  const phi = Number(r['Phí dự kiến']) || 0;
  if (!phi) return '';
  if (r['Phí thực thu'] !== '' && r['Phí thực thu'] != null) return '✓ Đã thu';
  if (r['Trạng thái'] === 'Từ chối') return '';
  if (r['Báo đã chuyển khoản']) return '💸 Báo đã CK – cần đối soát';
  if (r['Hình thức thanh toán'] === 'Tiền mặt tại VP CSKH') return '💵 Tiền mặt – chờ thu';
  return '💳 Chờ chuyển khoản';
}

/** Các cột tách từ chi tiết phiếu (JSON). */
function tachCot(ct) {
  ct = ct || {};
  const lt = ct.LAM_THE, gx = ct.GUI_XE || [], gn = ct.GAN_XE, dx = ct.DOI_XE, nx = ct.NGUNG_XE, ht = ct.HUY_THE;
  return {
    'Số thẻ': lt ? lt.soThe : '',
    'Lý do làm thẻ': lt ? lt.lyDo + (lt.theCu ? ' – thẻ cũ: ' + lt.theCu : '') : '',
    'Người dùng thẻ': lt ? (lt.nguoiDung || []).map((n, i) => 'Thẻ ' + (i + 1) + ': ' + (n || '–')).join('\n') +
      ((lt.xeCu || []).length ? '\nGắn xe cũ: ' + lt.xeCu.join(', ') : '') : '',
    'Số xe': gx.length || '',
    'Xe đăng ký mới': gx.map((x, i) => (i + 1) + '. ' + x.loai + ' · ' + x.bien + ' · thẻ ' + x.the + (x.ghiChu ? ' (' + x.ghiChu + ')' : '')).join('\n'),
    'Gắn xe vào thẻ': gn ? 'Thẻ ' + gn.maThe + ': ' + (gn.bien || []).join(', ') + (gn.ghiChu ? '\n' + gn.ghiChu : '') : '',
    'Thay đổi thông tin xe': dx ? dx.bien + (dx.maThe ? ' · thẻ ' + dx.maThe : '') + ': ' + dx.noiDung : '',
    'Ngừng gửi xe': nx ? (nx.bien || []).join(', ') + ' · từ ' + nx.ngay + (nx.maThe ? ' · thẻ ' + nx.maThe : '') : '',
    'Hủy thẻ': ht ? 'Thẻ ' + ht.maThe + ' · từ ' + ht.ngay + ' · ' + ht.lyDo + (ht.coXe === 'Có' ? ' (đang gắn xe)' : '') : ''
  };
}
const COT_TACH = ['Lý do làm thẻ', 'Người dùng thẻ', 'Xe đăng ký mới', 'Gắn xe vào thẻ', 'Thay đổi thông tin xe', 'Ngừng gửi xe', 'Hủy thẻ'];

/** Đọc một dòng của trang tính Phiếu thành đối tượng theo tên cột. */
function docDong(v) { const r = {}; COT_PHIEU.forEach((k, i) => r[k] = v[i]); return r; }

/** Sau mỗi thay đổi của một phiếu: tính lại Tình trạng thanh toán, giữ dòng cao đều. */
function tinhLaiDong(dong) {
  try {
    const s = sheet(SH.PHIEU), c = COT_PHIEU.indexOf('Tình trạng thanh toán') + 1;
    const r = docDong(s.getRange(dong, 1, 1, COT_PHIEU.length).getValues()[0]);
    const moi = tinhTrangTT(r);
    if (String(r['Tình trạng thanh toán'] || '') !== moi) s.getRange(dong, c).setValue(moi);
    s.setRowHeightsForced(dong, 1, 22);
  } catch (e) { Logger.log('Không tính lại được dòng ' + dong + ': ' + e); }
}

/* ======================= CHUYỂN SHEET PHIẾU SANG CẤU TRÚC MỚI (CHẠY MỘT LẦN) =======================
 * Đọc theo tên cột ở hàng tiêu đề cũ, ghi lại theo COT_PHIEU, tách cột từ JSON.
 * Sao lưu trang tính cũ (ẩn) trước khi ghi. Xóa trang tính Danh sách phiếu vì không cần nữa. */
function chuyenCauTrucPhieu() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = bangTinh(), sp = ss.getSheetByName(SH.PHIEU);
    if (!sp) throw new Error('Không có trang tính Phiếu.');
    const tieuDe = sp.getRange(1, 1, 1, sp.getLastColumn()).getValues()[0].map(String);
    if (tieuDe.join('|') === TD_PHIEU.join('|')) { Logger.log('Trang tính Phiếu đã ở cấu trúc mới.'); return; }
    if (tieuDe.map(tuTenCot).join('|') === COT_PHIEU.join('|')) {   // chỉ đổi tên hiện của cột
      sp.getRange(1, 1, 1, TD_PHIEU.length).setValues([TD_PHIEU]); Logger.log('Đã đổi tên cột tiêu đề.'); return;
    }
    const f = sp.getFilter();   // bộ lọc đang ẩn dòng làm ô ngày giờ ghi vào bị trống: gỡ ra rồi đặt lại
    if (f) { Logger.log('Gỡ bộ lọc ' + f.getRange().getA1Notation() + ' trước khi chuyển.'); f.remove(); }
    const tho = sp.getLastRow() > 1 ? sp.getRange(2, 1, sp.getLastRow() - 1, tieuDe.length).getValues() : [];
    const tz = Utilities.formatDate(new Date(), TZ, 'dd-MM-yyyy HH.mm');
    const bk = sp.copyTo(ss); bk.setName('Phiếu (bản cũ ' + tz + ')'); bk.hideSheet();
    const CHU = ['Căn', 'Mã căn', 'Họ tên', 'Số điện thoại', 'Tư cách', 'Tóm tắt', 'Phản hồi cho cư dân', 'Ghi chú nội bộ', 'Người xử lý',
      'Chi tiết (JSON)', 'Tên chủ nhà', 'Thẻ đã cấp'].concat(COT_TACH);
    const dong = tho.filter(v => v[0]).map(v => {
      const r = {}; tieuDe.forEach((k, i) => r[tuTenCot(k)] = v[i]);
      let ct = {}; try { ct = JSON.parse(r['Chi tiết (JSON)'] || '{}'); } catch (e) { /* để trống */ }
      const tach = tachCot(ct);   // chỉ điền ô trống: giữ nội dung anh đã sửa / nhập tay
      Object.keys(tach).forEach(k => { if (r[k] == null || String(r[k]) === '') r[k] = tach[k]; });
      r['Tình trạng thanh toán'] = tinhTrangTT(r);
      if (!String(r['Mã căn'] || '')) r['Mã căn'] = maCan(String(r['Tòa'] || '').trim().toUpperCase(), chuanCan(r['Căn']));
      return COT_PHIEU.map(k => { const x = r[k] == null ? '' : r[k]; return CHU.indexOf(k) >= 0 ? txt(x) : x; });
    });
    sp.getBandings().forEach(b => b.remove());
    sp.setConditionalFormatRules([]);
    sp.showColumns(1, sp.getMaxColumns());
    sp.getRange(1, 1, sp.getMaxRows(), sp.getMaxColumns()).clearDataValidations();
    sp.clear();
    if (sp.getMaxColumns() < COT_PHIEU.length) sp.insertColumnsAfter(sp.getMaxColumns(), COT_PHIEU.length - sp.getMaxColumns());
    sp.getRange(1, 1, 1, TD_PHIEU.length).setValues([TD_PHIEU]);
    if (dong.length) sp.getRange(2, 1, dong.length, COT_PHIEU.length).setValues(dong);
    sp.getRange(2, COT_PHIEU.indexOf('Trạng thái') + 1, sp.getMaxRows() - 1, 1).setDataValidation(
      SpreadsheetApp.newDataValidation().requireValueInList(TRANG_THAI, true).build());
    const ds = ss.getSheetByName('Danh sách phiếu');
    if (ds) ss.deleteSheet(ds);
    lamDepPhieu();
    sp.activate();
    Logger.log('Đã chuyển ' + dong.length + ' phiếu sang cấu trúc mới. Bản cũ: ' + bk.getName());
  } finally { lock.releaseLock(); }
}

/** Chạy một lần sau khi đổi danh sách trạng thái: đổi trạng thái cũ ở Phiếu và Xe sang tên mới,
 *  cập nhật danh sách chọn và màu. */
function doiTrangThaiCu() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  let dem = 0;
  try {
    [[SH.PHIEU, COT_PHIEU.indexOf('Trạng thái') + 1], [SH.XE, C_TT_XE]].forEach(x => {
      const s = sheet(x[0]);
      if (s.getLastRow() < 2) return;
      const o = s.getRange(2, x[1], s.getLastRow() - 1, 1), v = o.getValues();
      let doi = false;
      v.forEach(r => { const m = TT_CU[String(r[0])]; if (m) { r[0] = m; doi = true; if (x[0] === SH.PHIEU) dem++; } });
      if (doi) o.setValues(v);
    });
    const p = sheet(SH.PHIEU);
    p.getRange(2, COT_PHIEU.indexOf('Trạng thái') + 1, p.getMaxRows() - 1, 1).setDataValidation(
      SpreadsheetApp.newDataValidation().requireValueInList(TRANG_THAI, true).build());
    if (dem) sheet(SH.NK).appendRow([new Date(), '', 'Hệ thống', txt('Đổi tên trạng thái cũ sang mới cho ' + dem + ' phiếu (Đang xử lý → Đã chuyển BPKT, Hoàn thành → Đã hoàn thành, Cần bổ sung → Đã tiếp nhận)')]);
  } finally { lock.releaseLock(); }
  lamDepPhieu(); lamDepXe();
  Logger.log('Đã đổi trạng thái cho ' + dem + ' phiếu.');
}

/* ======================= SỬA TRỰC TIẾP TRÊN GOOGLE SHEET =======================
 * Dự án Apps Script tạo riêng (không mở từ Sheet) nên cần trigger "Khi chỉnh sửa" cài bằng caiTriggerSua.
 * Đổi Trạng thái ở trang tính Phiếu: ghi Cập nhật lúc, đồng bộ trang tính Xe, ghi Nhật ký.
 * Sửa Phí thực thu / Hình thức thanh toán / Trạng thái: tính lại Tình trạng thanh toán. */

/** Chạy một lần (hoặc chạy lại nếu lỡ xóa): cài trigger khi sửa Google Sheet. */
function caiTriggerSua() {
  const ss = bangTinh();
  ScriptApp.getProjectTriggers().filter(t => ['khiSuaSheet', 'khiDoiSheet', 'nhacHangNgay'].indexOf(t.getHandlerFunction()) >= 0).forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('khiSuaSheet').forSpreadsheet(ss.getId()).onEdit().create();
  ScriptApp.newTrigger('khiDoiSheet').forSpreadsheet(ss.getId()).onChange().create();   // xóa dòng Phiếu → trả thẻ về Kho
  ScriptApp.newTrigger('nhacHangNgay').timeBased().everyDays(1).atHour(8).inTimezone(TZ).create();   // 8 giờ sáng: nhắc Telegram
  Logger.log('Đã cài trigger: sửa trang tính Phiếu sẽ tự đồng bộ.');
}

/** Đồng bộ trạng thái của một phiếu sang trang tính Xe. */
function dongBoXe(ma, tt) {
  const sx = sheet(SH.XE);
  if (sx.getLastRow() < 2) return;
  const mas = sx.getRange(2, 1, sx.getLastRow() - 1, 1).getValues();
  mas.forEach((m, i) => { if (String(m[0]) === String(ma)) sx.getRange(i + 2, C_TT_XE).setValue(tt); });
  lapViecGanXe();
}

function khiSuaSheet(e) {
  try { xuLySua(e); } catch (err) { Logger.log('Lỗi đồng bộ khi sửa Sheet: ' + err); }
}

/** Xóa dòng (hoặc thay đổi cấu trúc) trên Sheet: đối chiếu Kho thẻ với Phiếu. */
function khiDoiSheet(e) {
  try { if (!e || ['REMOVE_ROW', 'OTHER', 'EDIT'].indexOf(String(e.changeType)) >= 0) donKho('Xóa trên Google Sheet', true); }
  catch (err) { Logger.log('Lỗi đối chiếu Kho thẻ: ' + err); }
}

/** Ghi hết thay đổi xuống Sheet rồi mới nhả khóa, để lượt chạy đang chờ khóa đọc được dữ liệu mới. */
function nhaKhoa(lock) { try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); } }

/** Thẻ Đã cấp, chưa giao (Chưa nhận thẻ = x) mà phiếu đã bị xóa khỏi sheet Phiếu, hoặc số thẻ đã bị xóa khỏi
 *  cột Thẻ đã cấp của phiếu: trả về Trống. Thẻ cư dân đã nhận thì giữ nguyên (thẻ đang được dùng). */
/* boQuaMoi (trigger onChange): bỏ qua thẻ vừa ghi trong 2 phút mà phiếu vẫn còn, vì onChange chạy song song với onEdit và có thể đọc
   phải bản cũ của sheet Phiếu. Đã trả nhầm thẻ vừa cấp ngày 28/12/2026 và 02/01/2027. Xóa tay ô Thẻ đã cấp do onEdit xử lý ngay. */
const MOI_GHI_MS = 120000;
function vuaGhi(x) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}:\d{2}:\d{2})/.exec(String(x || ''));
  const t = x && x.getTime ? x.getTime() : m ? new Date(m[3] + '-' + m[2] + '-' + m[1] + 'T' + m[4] + '+07:00').getTime() : NaN;
  return Math.abs(Date.now() - t) < MOI_GHI_MS;
}
function donKho(nguoi, boQuaMoi) {
  if (!bangTinh().getSheetByName(SH.KHO)) return [];
  const the = {}, tra = {};
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    // Đọc Phiếu SAU khi giữ khóa: nếu capThe đang ghi dở mà đọc trước thì phiếu chưa có số thẻ, thẻ vừa cấp bị trả nhầm về Trống
    // (xảy ra thật ngày 28/12/2026).
    const sp = sheet(SH.PHIEU), n = sp.getLastRow();
    if (n >= 2) sp.getRange(2, 1, n - 1, COT_PHIEU.length).getValues().forEach(v => {
      const r = docDong(v); if (r['Mã phiếu']) the[String(r['Mã phiếu'])] = String(r['Thẻ đã cấp'] || '').match(/\d{5,6}/g) || [];
    });
    const k = khoThe();
    k.v.forEach((x, i) => {
      const ma = String(k.o(i, 'Mã phiếu') || ''), so = String(k.o(i, 'Số thẻ')).replace(/\D/g, '');
      if (!ma || String(k.o(i, 'Tình trạng')) !== 'Đã cấp' || String(k.o(i, 'Chưa nhận thẻ')).toLowerCase() !== 'x') return;
      if (the[ma] && the[ma].indexOf(so) >= 0) return;
      if (boQuaMoi && the[ma] && vuaGhi(k.o(i, C_KHO_LUC))) return;
      traMotThe(k, i, ma);
      (tra[ma] = tra[ma] || []).push(so);
    });
  } finally { nhaKhoa(lock); }
  Object.keys(tra).forEach(ma => sheet(SH.NK).appendRow([new Date(), ma, txt(nguoi || 'Hệ thống'),
    txt((the[ma] ? 'Xóa số thẻ trên phiếu' : 'Phiếu bị xóa') + ', trả thẻ về kho: ' + tra[ma].join(', '))]));
  if (Object.keys(tra).length) CacheService.getScriptCache().remove('thecan_');
  return Object.keys(tra);
}

/** Trả một thẻ của phiếu về Trống (về lại danh sách gốc nếu đã mượn). */
function traMotThe(k, i, ma) {
  const goc = /lấy từ danh sách (W\d)/.exec(String(k.o(i, 'Ghi chú') || '').split('\n').filter(l => l.indexOf('[' + ma + ']') === 0).join(' '));
  if (goc) k.dat(i, 'Tòa', goc[1]);
  ['Căn', 'Tên chủ nhà', 'Thẻ thứ', 'Tên trên danh sách', 'Chưa nhận thẻ', 'Ngày cấp', 'Mã phiếu'].forEach(c => k.dat(i, c, ''));
  O_TICH.forEach(([cot]) => { if (daTich(k.o(i, cot))) k.dat(i, cot, false); });
  k.dat(i, 'Ghi chú', txt(String(k.o(i, 'Ghi chú') || '').split('\n').filter(l => l.indexOf('[' + ma + ']') !== 0).join('\n')));
  k.dat(i, 'Tình trạng', 'Trống');
}

function xuLySua(e) {
  const tenSh = e && e.range && e.range.getSheet().getName();
  if (tenSh === SH.VGX) return tichGanXe(e);
  if (tenSh === SH.XE) return lapViecGanXe();
  if (tenSh === SH.KHO) return xuLySuaKho(e);
  if (!e || !e.range || e.range.getSheet().getName() !== SH.PHIEU) return;
  const r0 = Math.max(e.range.getRow(), 2), r1 = e.range.getRow() + e.range.getNumRows() - 1;
  const c0 = e.range.getColumn(), c1 = c0 + e.range.getNumColumns() - 1;
  if (r0 > r1) return;
  const trong = t => { const k = COT_PHIEU.indexOf(t) + 1; return k >= c0 && k <= c1; };
  const doiTT = trong('Trạng thái'), doiChu = trong('Tên chủ nhà');
  const doiGan = trong('Gắn xe vào thẻ');
  const doiTay = ['Mã phiếu', 'Tòa', 'Căn', 'Họ tên', 'Tư cách', 'Số thẻ', 'Lý do làm thẻ'].some(trong);   // phiếu nhập tay trên Sheet
  const doiMaCan = trong('Mã căn') && !trong('Tòa') && !trong('Căn');   // cột Mã căn là ô người được chia sẻ được sửa
  if (!doiTT && !doiChu && !doiTay && !doiGan && !doiMaCan && !trong('Thẻ đã cấp') && !trong('Phí thực thu') && !trong('Hình thức thanh toán') && !trong('Phí dự kiến') && !trong('Báo đã chuyển khoản')) return;
  const nguoi = (e.user && e.user.getEmail && e.user.getEmail()) || 'Sửa trên Google Sheet';
  const motO = e.range.getNumRows() === 1 && c0 === c1;
  const sp = sheet(SH.PHIEU), cLuc = COT_PHIEU.indexOf('Cập nhật lúc') + 1;
  const v = sp.getRange(r0, 1, r1 - r0 + 1, COT_PHIEU.length).getValues();
  v.forEach((row, i) => {
    let r = docDong(row);
    const dong = r0 + i;
    const canCu = motO && trong('Căn') ? chuanCan(e.oldValue) : '';
    if (doiMaCan) r = suaTheoMaCan(sp, dong, r, nguoi);
    if (doiTay || doiTT) r = boSungPhieuTay(sp, dong, r);
    if (!r['Mã phiếu']) return;
    if (canCu && canCu !== chuanCan(r['Căn'])) ghiSuaCan(sp, dong, r, canCu, nguoi);
    const moi = String(r['Trạng thái'] || ''), cu = motO ? String(e.oldValue || '') : '';
    if (doiTT && TRANG_THAI.indexOf(moi) >= 0 && cu !== moi) {
      sp.getRange(dong, cLuc).setValue(ngayGhi(new Date()));
      dongBoXe(r['Mã phiếu'], moi);
      sheet(SH.NK).appendRow([new Date(), r['Mã phiếu'], txt(nguoi), txt('Trạng thái: ' + (cu || '?') + ' → ' + moi + ' (sửa trên Sheet)')]);
    }
    tinhLaiDong(dong);
    if (doiChu && String(r['Thẻ đã cấp'] || '')) doiTenTheoPhieu(r);
    if (doiTT || doiChu || doiTay) theoTrangThai(dong, nguoi);
    if (doiGan || doiTT || doiTay) {   // sau khi cấp thẻ: chép biển số vào thẻ vừa cấp
      const r2 = docDong(sp.getRange(dong, 1, 1, COT_PHIEU.length).getValues()[0]);
      if (String(r2['Gắn xe vào thẻ'] || '').trim() && (doiGan || String(r2['Thẻ đã cấp'] || ''))) ganXeKho(r2, nguoi);
    }
  });
  if (trong('Mã phiếu') || trong('Thẻ đã cấp')) donKho(nguoi);
  if (doiTT || doiGan || doiTay || doiMaCan || trong('Thẻ đã cấp')) lapViecGanXe();
}

/** Sửa ô Mã căn (W4.0506, hoặc chỉ 0506) trên sheet Phiếu: Tòa, Căn, sheet Xe, Kho thẻ đổi theo.
 *  Mã sai, căn không có trong danh sách, hoặc đổi sang tòa khác khi phiếu đã cấp thẻ: trả ô về mã cũ, ghi lý do vào ghi chú của ô. */
function suaTheoMaCan(sp, dong, r, nguoi) {
  const ma = String(r['Mã phiếu'] || '');
  if (!ma) return r;   // dòng trống: không tạo phiếu từ cột Mã căn
  const c = t => COT_PHIEU.indexOf(t) + 1, oMa = sp.getRange(dong, c('Mã căn'));
  const toaCu = String(r['Tòa'] || '').trim().toUpperCase(), canCu = chuanCan(r['Căn']), maCu = maCan(toaCu, canCu);
  const nhap = String(r['Mã căn'] || '').trim();
  const m = /^(W[1-4])[.\-\s]*(.+)$/i.exec(nhap), toa = m ? m[1].toUpperCase() : toaCu, can = chuanCan(m ? m[2] : nhap);
  if (toa === toaCu && can === canCu) { if (nhap !== maCu) oMa.setValue(txt(maCu)); oMa.setNote(''); r['Mã căn'] = maCu; return r; }
  let loi = '';
  if (!nhap) loi = 'Không để trống Mã căn.';
  else if (!canHopLe(can) || (dsCan()[toa] || []).indexOf(can) < 0) loi = 'Không có căn "' + chu(nhap, 30) + '". Ghi dạng W4.0506.';
  else if (toa !== toaCu && String(r['Thẻ đã cấp'] || '')) loi = 'Phiếu đã cấp thẻ của tòa ' + toaCu + ', chưa đổi sang ' + maCan(toa, can) +
    '. Chuyển Trạng thái sang Từ chối để trả thẻ, sửa Mã căn, rồi chọn lại Trạng thái.';
  if (loi) {
    oMa.setValue(txt(maCu)); oMa.setNote(loi); r['Mã căn'] = maCu;
    sheet(SH.NK).appendRow([new Date(), ma, txt(nguoi), txt('Không đổi Mã căn: ' + loi)]);
    return r;
  }
  // Tên chủ nhà tự điền theo căn cũ, chưa cấp thẻ: lấy lại theo căn mới để không cấp thẻ sai tên
  const tenCu = String(r['Tên chủ nhà'] || '');
  if (!String(r['Thẻ đã cấp'] || '') && tenCu && tenCu === tenChuTuKho(toaCu, canCu)) {
    r['Tên chủ nhà'] = tenChuTuKho(toa, can); sp.getRange(dong, c('Tên chủ nhà')).setValue(txt(r['Tên chủ nhà']));
  }
  sp.getRange(dong, c('Tòa')).setValue(toa); r['Tòa'] = toa;
  sp.getRange(dong, c('Căn')).setNumberFormat('@').setValue(txt(can)); r['Căn'] = can;
  r['Mã căn'] = maCan(toa, can); oMa.setValue(txt(r['Mã căn'])); oMa.setNote('');
  ghiSuaCan(sp, dong, r, canCu, nguoi, toaCu);
  return r;
}

/** Sửa Căn trên sheet Phiếu: giữ Mã phiếu (cư dân đã dùng để tra cứu), ghi chú căn cũ → mới, Kho thẻ theo căn mới. */
function ghiSuaCan(sp, dong, r, canCu, nguoi, toaCu) {
  const moi = chuanCan(r['Căn']), ma = String(r['Mã phiếu']), cG = COT_PHIEU.indexOf('Ghi chú nội bộ') + 1;
  const toa = String(r['Tòa'] || '').trim().toUpperCase(), khacToa = toaCu && toaCu !== toa;
  const dongGhi = 'Căn đã sửa: ' + (khacToa ? maCan(toaCu, canCu) + ' → ' + maCan(toa, moi) : canCu + ' → ' + moi) + ' (' + Utilities.formatDate(new Date(), TZ, 'dd/MM/yyyy HH:mm') + ')';
  const gc = String(r['Ghi chú nội bộ'] || '');
  sp.getRange(dong, cG).setValue(txt(gc ? gc + '\n' + dongGhi : dongGhi));
  sheet(SH.NK).appendRow([new Date(), ma, txt(nguoi), txt(dongGhi)]);
  const sx = sheet(SH.XE), nx = sx.getLastRow() - 1;   // sheet Xe (nguồn của Việc gắn xe) theo căn mới
  if (nx > 0) sx.getRange(2, 1, nx, 1).getValues().forEach((x, i) => { if (String(x[0]) !== ma) return;
    sx.getRange(i + 2, COT_XE.indexOf('Tòa') + 1).setValue(toa); sx.getRange(i + 2, COT_XE.indexOf('Căn') + 1).setNumberFormat('@').setValue(txt(moi)); });
  if (!String(r['Thẻ đã cấp'] || '') || !bangTinh().getSheetByName(SH.KHO)) return;
  const k = khoThe();
  k.v.forEach((x, i) => { if (String(k.o(i, 'Mã phiếu')) === ma && chuanCan(k.o(i, 'Căn')) === canCu) k.dat(i, 'Căn', txt(moi)); });
  CacheService.getScriptCache().removeAll(['dscan', 'thecan_' + String(r['Tòa']).trim().toUpperCase() + '_' + canCu,
    'thecan_' + String(r['Tòa']).trim().toUpperCase() + '_' + moi]);
}

/** Chạy tay: điền bù theo dữ liệu hiện có. Phiếu cũ chưa có Tên chủ nhà → lấy từ Kho thẻ.
 *  Sheet Xe: dòng cũ chưa có Họ tên / Tên trên thẻ / Mã thẻ → lấy từ Phiếu và Kho thẻ. Chỉ điền ô đang trống. */
function capNhatToanBo() {
  const sp = sheet(SH.PHIEU), n = sp.getLastRow(), ten = {};
  let dPhieu = 0, dXe = 0;
  if (n >= 2) {
    const cChu = COT_PHIEU.indexOf('Tên chủ nhà') + 1;
    sp.getRange(2, 1, n - 1, COT_PHIEU.length).getValues().forEach((v, j) => {
      const r = docDong(v);
      if (r['Mã phiếu']) ten[String(r['Mã phiếu'])] = r['Họ tên'];
      if (String(r['Tên chủ nhà'] || '')) return;
      const toa = String(r['Tòa'] || '').trim().toUpperCase(), can = chuanCan(r['Căn']);
      if (!/^W[1-4]$/.test(toa) || !canHopLe(can)) return;
      const t = tenChuTuKho(toa, can);
      if (t) { sp.getRange(j + 2, cChu).setValue(txt(t)); dPhieu++; }
    });
  }
  const sx = sheet(SH.XE), m = sx.getLastRow();
  if (m >= 2) {
    const c = t => COT_XE.indexOf(t);
    const v = sx.getRange(2, 1, m - 1, COT_XE.length).getValues();
    v.forEach((x, j) => {
      let doi = false;
      const ht = ten[String(x[c('Mã phiếu')])];
      if (!String(x[c('Họ tên')] || '') && ht) { x[c('Họ tên')] = txt(ht); doi = true; }
      if (!String(x[c('Tên trên thẻ')] || '') && !String(x[c('Mã thẻ')] || '')) {
        const t = theTheoSo(String(x[c('Tòa')]).trim().toUpperCase(), chuanCan(x[c('Căn')]), x[c('Thẻ gắn')]);
        if (t.ten || t.ma) { x[c('Tên trên thẻ')] = txt(t.ten); x[c('Mã thẻ')] = txt(t.ma); doi = true; }
      }
      if (doi) { sx.getRange(j + 2, c('Họ tên') + 1, 1, 3).setValues([[x[c('Họ tên')], x[c('Tên trên thẻ')], x[c('Mã thẻ')]]]); dXe++; }
    });
  }
  let dKho = 0;
  if (bangTinh().getSheetByName(SH.KHO)) {   // Kho thẻ: thẻ đã cấp chưa có Cập nhật lúc → lấy Ngày cấp
    const k = khoThe(), ks = k.s, cot = ks.getRange(1, 1, 1, ks.getLastColumn()).getValues()[0].map(tenCotKho);
    const cL = cot.indexOf(C_KHO_LUC), cN = cot.indexOf('Ngày cấp');
    if (k.v.length) {
      const o = k.v.map(x => [x[cL] || (x[cN] instanceof Date ? x[cN] : '')]);
      dKho = k.v.filter(x => !x[cL] && x[cN] instanceof Date).length;
      if (dKho) ks.getRange(2, cL + 1, o.length, 1).setValues(o);
    }
  }
  lamDepPhieu(); lamDepXe(); if (bangTinh().getSheetByName(SH.KHO)) lamDepKho();
  lapViecGanXe();
  Logger.log('Điền Tên chủ nhà cho ' + dPhieu + ' phiếu; cập nhật ' + dXe + ' dòng sheet Xe; ghi Cập nhật lúc cho ' + dKho + ' thẻ trong Kho.');
}

/** Mã phiếu do hệ thống tạo, ví dụ W1.1205-T1222-001-ABC (bản cũ: W3-T1208-001-3PP). */
function laMaPhieu(ma) { return /^W[1-4].*-T\d{4}-\d{3}-[A-Z0-9]{3}$/i.test(String(ma || '').trim()); }

/** Chạy tay một lần: sửa các phiếu nhập tay ghi chữ (ví dụ "CSKH") ở cột Mã phiếu, nhiều phiếu trùng một mã nên Kho thẻ cấp chồng.
 *  Mỗi phiếu được mã riêng. Thẻ trong Kho khớp đúng căn của phiếu thì giữ và đổi sang mã mới; còn lại xóa số thẻ trên phiếu,
 *  trả thẻ sai về Trống rồi cấp lại theo trạng thái. */
function suaMaPhieuTay() {
  const sp = sheet(SH.PHIEU), n = sp.getLastRow();
  if (n < 2) return;
  const v = sp.getRange(2, 1, n - 1, COT_PHIEU.length).getValues(), sua = [];
  const k = khoThe(), daGiu = {};
  v.forEach((x, j) => {
    const r = docDong(x), nhan = String(r['Mã phiếu'] || '').trim();
    if (!nhan || laMaPhieu(nhan)) return;
    const dong = j + 2, toa = String(r['Tòa'] || '').trim().toUpperCase(), can = chuanCan(r['Căn']);
    if (!/^W[1-4]$/.test(toa) || !canHopLe(can)) return;
    const ma = taoMa(toa, can, r['Thời gian gửi'] instanceof Date ? r['Thời gian gửi'] : new Date());
    const cuaPhieu = (String(r['Thẻ đã cấp'] || '').match(/\d{5,6}/g) || []);
    const giu = [];
    k.v.forEach((y, i) => {
      const so = String(k.o(i, 'Số thẻ')).replace(/\D/g, '');
      if (daGiu[i] || String(k.o(i, 'Mã phiếu')).trim().toLowerCase() !== nhan.toLowerCase() || cuaPhieu.indexOf(so) < 0 ||
          chuanCan(k.o(i, 'Căn')) !== can || String(k.o(i, 'Tòa')).trim().toUpperCase() !== toa) return;
      daGiu[i] = 1; giu.push(so);
      k.dat(i, 'Mã phiếu', ma);
      k.dat(i, 'Ghi chú', txt(String(k.o(i, 'Ghi chú') || '').split('\n').map(l => l.indexOf('[' + nhan + ']') === 0 ? '[' + ma + ']' + l.slice(nhan.length + 2) : l).join('\n')));
    });
    const c = t => COT_PHIEU.indexOf(t) + 1;
    sp.getRange(dong, c('Mã phiếu')).setValue(ma);
    if (!String(r['Người xử lý'] || '')) sp.getRange(dong, c('Người xử lý')).setValue(txt(nhan));
    if (!(r['Thời gian gửi'] instanceof Date)) sp.getRange(dong, c('Thời gian gửi')).setValue(ngayGhi(new Date()));
    sp.getRange(dong, c('Thẻ đã cấp')).setValue(giu.length === cuaPhieu.length && giu.length ? txt(giu.join(', ')) : '');
    sheet(SH.NK).appendRow([new Date(), ma, 'Hệ thống', txt('Đổi chữ "' + nhan + '" ở cột Mã phiếu thành mã riêng' + (giu.length ? ', giữ thẻ ' + giu.join(', ') : ''))]);
    sua.push(dong);
  });
  donKho('Sửa mã phiếu nhập tay');   // thẻ còn mang mã chữ cũ → Trống
  sua.forEach(d => theoTrangThai(d, 'Sửa mã phiếu nhập tay'));
  Logger.log('Đã sửa ' + sua.length + ' phiếu: dòng ' + sua.join(', '));
  sua.forEach(d => { const r = docDong(sp.getRange(d, 1, 1, COT_PHIEU.length).getValues()[0]); Logger.log('Dòng ' + d + ': ' + r['Tòa'] + '-' + r['Căn'] + ' · ' + r['Mã phiếu'] + ' · thẻ ' + r['Thẻ đã cấp']); });
}

/** Cột "Gắn xe vào thẻ" của phiếu → cột Biển số xe của các thẻ có số trong ô đó (Kho thẻ), chép nguyên văn.
 *  Nhiều xe trên một thẻ cũng được. Biển số cũ của thẻ (không do phiếu nào ghi) được giữ ở Ghi chú. */
function ganXeKho(r, nguoi) {
  const nd = String(r['Gắn xe vào thẻ'] || '').trim(), ma = String(r['Mã phiếu'] || '');
  if (!nd || !bangTinh().getSheetByName(SH.KHO)) return [];
  const k = khoThe(), xong = [];
  const toa = String(r['Tòa'] || '').trim().toUpperCase(), can = chuanCan(r['Căn']);
  // thẻ nào: số thẻ ghi trong ô (có trong Kho) → không có thì thẻ đã cấp của phiếu → không có thì thẻ duy nhất của căn
  let so = soTheTrongO(nd, k);
  if (!so.length) so = String(r['Thẻ đã cấp'] || '').match(/\d{5,6}/g) || [];
  if (!so.length) {
    const cua = k.v.map((x, i) => i).filter(i => String(k.o(i, 'Tòa')).trim().toUpperCase() === toa &&
      String(k.o(i, 'Tình trạng')) === 'Đã cấp' && chuanCan(k.o(i, 'Căn')) === can);
    if (cua.length === 1) so = [String(k.o(cua[0], 'Số thẻ')).replace(/\D/g, '')];
  }
  so = so.filter((x, i, a) => a.indexOf(x) === i);
  if (!so.length) return [];
  so.forEach(n => {
    const ds = k.v.map((x, i) => i).filter(i => String(k.o(i, 'Số thẻ')).replace(/\D/g, '') === n);
    const i = ds.length > 1 ? (ds.filter(j => String(k.o(j, 'Tòa')).trim().toUpperCase() === toa)[0] ?? ds[0]) : ds[0];
    if (i === undefined) return;
    const cu = String(k.o(i, 'Biển số xe') || '').trim(), gc = String(k.o(i, 'Ghi chú') || '');
    if (cu === nd) return;
    if (cu && gc.indexOf('[xe ') < 0) k.dat(i, 'Ghi chú', txt([gc, 'Biển số cũ: ' + cu].filter(Boolean).join('\n')));
    k.dat(i, 'Biển số xe', txt(nd));
    const gc2 = String(k.o(i, 'Ghi chú') || '').split('\n').filter(l => l.indexOf('[xe ') !== 0).concat('[xe ' + ma + ']').join('\n');
    k.dat(i, 'Ghi chú', txt(gc2.replace(/^\n+/, '')));
    xong.push(n);
  });
  if (xong.length) sheet(SH.NK).appendRow([new Date(), ma, txt(nguoi || 'Sửa trên Google Sheet'), txt('Gắn xe vào thẻ ' + xong.join(', ') + ' (Kho thẻ): ' + nd)]);
  return xong;
}

/** Chạy tay: chép bù cột Gắn xe vào thẻ của các phiếu gửi từ ngày tuNgay (yyyy-MM-dd) đến denNgay sang Kho thẻ. */
function ganXeKhoTheoNgay(tuNgay, denNgay) {
  const sp = sheet(SH.PHIEU), n = sp.getLastRow(), kq = [];
  if (n < 2) return kq;
  sp.getRange(2, 1, n - 1, COT_PHIEU.length).getValues().forEach(v => {
    const r = docDong(v), t = r['Thời gian gửi'];
    const ngay = t instanceof Date ? Utilities.formatDate(t, TZ, 'yyyy-MM-dd') : '';
    if (!ngay || ngay < tuNgay || ngay > denNgay || !String(r['Gắn xe vào thẻ'] || '').trim()) return;
    const xong = ganXeKho(r, 'Chép bù ' + tuNgay + '→' + denNgay);
    kq.push(r['Tòa'] + '-' + r['Căn'] + ' · ' + ngay + ' · thẻ ' + (xong.join(', ') || '(không tìm thấy số thẻ / đã khớp)') + ' · ' + String(r['Gắn xe vào thẻ']).replace(/\n/g, ' | '));
  });
  Logger.log('Phiếu có Gắn xe vào thẻ: ' + kq.length); kq.forEach(x => Logger.log(x));
  return kq;
}
function ganXeKho_21_22_12() { return ganXeKhoTheoNgay('2026-12-21', '2026-12-22'); }

/** Sửa tay trên Kho thẻ (ví dụ cấp tay thẻ W3): ghi Cập nhật lúc; thẻ chuyển sang Đã cấp mà chưa có Ngày cấp thì ghi hôm nay. */
function xuLySuaKho(e) {
  const s = bangTinh().getSheetByName(SH.KHO), nc = s.getLastColumn();
  let td = s.getRange(1, 1, 1, nc).getValues()[0].map(tenCotKho);
  if (td.indexOf(C_KHO_LUC) < 0) { s.getRange(1, nc + 1).setValue(C_KHO_LUC); td.push(C_KHO_LUC); }
  const c = t => td.indexOf(t) + 1, cLuc = c(C_KHO_LUC), cNgay = c('Ngày cấp');
  const r0 = Math.max(e.range.getRow(), 2), r1 = e.range.getRow() + e.range.getNumRows() - 1;
  const c0 = e.range.getColumn(), c1 = c0 + e.range.getNumColumns() - 1;
  if (r0 > r1 || (c0 === c1 && (c0 === cLuc || c0 === cNgay))) return;
  const doiXong = O_TICH.some(([cot]) => { const k = c(cot); return k && k >= c0 && k <= c1; });
  const v = s.getRange(r0, 1, r1 - r0 + 1, td.length).getValues(), luc = new Date();
  const cMa = c(C_KHO_MACAN);
  v.forEach((x, j) => {
    s.getRange(r0 + j, cLuc).setValue(ngayGhi(luc));
    if (cMa) { const m = maCan(x[c('Tòa') - 1], x[c('Căn') - 1]); if (String(x[cMa - 1] || '') !== m) s.getRange(r0 + j, cMa).setValue(txt(m)); }
    if (cNgay && !x[cNgay - 1] && String(x[c('Tình trạng') - 1]) === 'Đã cấp' && String(x[c('Căn') - 1] || '')) s.getRange(r0 + j, cNgay).setValue(ngayGhi(luc));
    if (String(x[c('Tình trạng') - 1]) === 'Đã cấp') O_TICH.forEach(([cot]) => { const k = c(cot); if (!k) return;   // cấp tay: hiện ô tích
      const r = s.getRange(r0 + j, k); if (!daTich(x[k - 1])) r.setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build()).setValue(false); });
  });
  if (doiXong) {
    const ma = v.map(x => String(x[c('Mã phiếu') - 1] || '').trim()).filter((m, i, a) => m && a.indexOf(m) === i);
    const nguoi = (e.user && e.user.getEmail && e.user.getEmail()) || 'Sửa trên Kho thẻ';
    ma.forEach(m => xongTheoKho(m, nguoi));
  }
}

/** Ô tích ở Kho thẻ → trạng thái phiếu. Mỗi thẻ đạt bước cao nhất đã tích (tích bước sau tính luôn bước trước);
 *  phiếu đạt bước thấp nhất trong các thẻ của phiếu. Chỉ đổi phiếu đang ở Đã chuyển BPKT trở đi. */
function xongTheoKho(ma, nguoi) {
  const p = timPhieu(ma);
  if (!p) return '';
  const k = khoThe(), ds = k.v.map((x, i) => i).filter(i => String(k.o(i, 'Mã phiếu')).trim() === ma);
  if (!ds.length) return '';
  const buoc = i => { let b = 0; O_TICH.forEach(([cot], j) => { if (daTich(k.o(i, cot))) b = j + 1; }); return b; };
  const thap = Math.min.apply(null, ds.map(buoc));
  const BUOC_TT = ['Đã chuyển BPKT'].concat(O_TICH.map(o => o[1]));
  const tt = String(p.r['Trạng thái'] || '');
  if (BUOC_TT.indexOf(tt) < 0) return '';
  const moi = BUOC_TT[thap];
  if (moi === tt) return '';
  const sp = sheet(SH.PHIEU), c = t => COT_PHIEU.indexOf(t) + 1, luc = new Date();
  sp.getRange(p.dong, c('Trạng thái')).setValue(moi);
  sp.getRange(p.dong, c('Cập nhật lúc')).setValue(ngayGhi(luc));
  dongBoXe(ma, moi);
  tinhLaiDong(p.dong);
  ds.forEach(i => { const x = String(k.o(i, 'Chưa nhận thẻ') || '').toLowerCase();
    if (moi === 'Đã nhận thẻ' && x === 'x') k.dat(i, 'Chưa nhận thẻ', '');
    if (moi !== 'Đã nhận thẻ' && tt === 'Đã nhận thẻ' && !x) k.dat(i, 'Chưa nhận thẻ', 'x'); });
  const so = ds.map(i => String(k.o(i, 'Số thẻ'))).join(', ');
  sheet(SH.NK).appendRow([luc, ma, txt(nguoi), txt('Trạng thái: ' + tt + ' → ' + moi + ' (tích ô ở Kho thẻ: ' + so + ')')]);
  if (moi === 'Đã hoàn thành' && BUOC_TT.indexOf(tt) < BUOC_TT.indexOf(moi))
    baoTelegram(nhanTT('Đã hoàn thành') + '\n✅ Làm xong thẻ ' + p.r['Tòa'] + '-' + p.r['Căn'] + ': ' + so + ' · phiếu ' + ma + '\nCSKH báo cư dân đến nhận thẻ.');
  return moi;
}

/** Đổi trạng thái phiếu (trên Phiếu hoặc trang quản lý) → tích sẵn các ô tương ứng ở Kho thẻ cho các thẻ của phiếu. */
function tichTheoTrangThai(ma, tt) {
  if (!ma || !bangTinh().getSheetByName(SH.KHO)) return;
  const BUOC_TT = ['Đã chuyển BPKT'].concat(O_TICH.map(o => o[1])), b = BUOC_TT.indexOf(tt);
  if (b < 0) return;
  const k = khoThe();
  k.v.forEach((x, i) => {
    if (String(k.o(i, 'Mã phiếu')).trim() !== ma) return;
    O_TICH.forEach(([cot], j) => { const nen = j < b; if (daTich(k.o(i, cot)) !== nen) k.dat(i, cot, nen); });
  });
}

/** Phiếu BQL nhập tay trên Sheet (cư dân không dùng được app): tự thêm mã phiếu, ngày, trạng thái, việc, Tên chủ nhà
 *  khi đã có Tòa + Căn, để Kho thẻ cấp thẻ giống phiếu gửi từ app. Chỉ điền ô đang trống. */
function boSungPhieuTay(sp, dong, r) {
  const toa = String(r['Tòa'] || '').trim().toUpperCase(), can = chuanCan(r['Căn']);
  if (!/^W[1-4]$/.test(toa) || !canHopLe(can)) return r;
  const mc = maCan(toa, can);
  if (String(r['Căn'] || '') !== can) { sp.getRange(dong, COT_PHIEU.indexOf('Căn') + 1).setNumberFormat('@').setValue(txt(can)); r['Căn'] = can; }   // 602 → 0602
  if (String(r['Mã căn'] || '') !== mc) { sp.getRange(dong, COT_PHIEU.indexOf('Mã căn') + 1).setValue(txt(mc)); r['Mã căn'] = mc; }
  const dat = (cot, gt) => { if (String(r[cot] || '') !== '') return; sp.getRange(dong, COT_PHIEU.indexOf(cot) + 1).setValue(gt); r[cot] = gt; };
  const nhan = String(r['Mã phiếu'] || '').trim();
  if (nhan && !laMaPhieu(nhan)) {   // ghi chữ như "CSKH" vào cột Mã phiếu: chuyển sang Người xử lý, tạo mã riêng
    dat('Người xử lý', txt(nhan));
    r['Mã phiếu'] = '';
  }
  if (!r['Mã phiếu']) {
    const bay = new Date();
    const ma = taoMa(toa, can, bay);
    sp.getRange(dong, COT_PHIEU.indexOf('Mã phiếu') + 1).setValue(ma); r['Mã phiếu'] = ma; dat('Thời gian gửi', bay);
    sheet(SH.NK).appendRow([bay, ma, 'Sửa trên Google Sheet', 'Tạo mã cho phiếu nhập tay' + (nhan && nhan !== ma ? ' (thay chữ "' + nhan + '" ở cột Mã phiếu)' : '')]);
  }
  dat('Trạng thái', 'Mới');
  if (Number(r['Số thẻ']) > 0) dat('Việc cần làm', VIEC.LAM_THE);
  if (!String(r['Tên chủ nhà'] || '')) { const t = tenChuTuKho(toa, can); if (t) dat('Tên chủ nhà', txt(t)); }
  return r;
}

/* ======================= ĐỊNH DẠNG TRANG TÍNH "PHIẾU" ======================= */
/** Màu ô Việc cần làm theo việc đầu tiên của phiếu. */
const MAU_VIEC = [
  [VIEC.LAM_THE, '#d9f0e3', '#1e7d4f'], [VIEC.GUI_XE, '#fbe9cc', '#a8650a'], [VIEC.GAN_XE, '#dff3f1', '#0f766e'],
  [VIEC.DOI_XE, '#ecdff8', '#7b3fb0'], [VIEC.NGUNG_XE, '#fbeae8', '#c0392b'], [VIEC.HUY_THE, '#e5e7eb', '#374151']];
const NHOM_PHIEU = [
  { ten: 'PHIẾU', mau: '#1a5fad', cot: [['Mã phiếu', 180], ['Thời gian gửi', 118], ['Tòa', 48], ['Căn', 58], ['Mã căn', 80]] },
  { ten: 'VIỆC – LÀM THẺ', mau: '#1e7d4f', cot: [['Việc cần làm', 190], ['Lý do làm thẻ', 120], ['Số thẻ', 56], ['Tên chủ nhà', 160], ['Gắn xe vào thẻ', 170]] },
  { ten: 'LIÊN HỆ', mau: '#14213d', cot: [['Số điện thoại', 100]] },
  { ten: 'TRẠNG THÁI', mau: '#c0392b', cot: [['Trạng thái', 108], ['Thẻ đã cấp', 120]] },
  { ten: 'CƯ DÂN', mau: '#334155', cot: [['Họ tên', 150], ['Tư cách', 120], ['Người dùng thẻ', 170]] },
  { ten: 'GỬI XE / ĐỔI / NGỪNG / HỦY', mau: '#a8650a', cot: [['Số xe', 52], ['Xe đăng ký mới', 260], ['Thay đổi thông tin xe', 170], ['Ngừng gửi xe', 170], ['Hủy thẻ', 170]] },
  { ten: 'THANH TOÁN', mau: '#0f766e', cot: [['Phí dự kiến', 92], ['Hình thức thanh toán', 130], ['Tình trạng thanh toán', 175],
    ['Phí thực thu', 92], ['Báo đã chuyển khoản', 118], ['Ảnh biên lai', 80]] },
  { ten: 'XỬ LÝ', mau: '#475569', cot: [['Phản hồi cho cư dân', 220], ['Ghi chú nội bộ', 180], ['Người xử lý', 100], ['Cập nhật lúc', 118], ['Ảnh', 80]] },
  { ten: 'MÁY ĐỌC', mau: '#94a3b8', cot: [['Tóm tắt', 80], ['Chi tiết (JSON)', 80]] }
];

function lamDepPhieu() {
  const sp = bangTinh().getSheetByName(SH.PHIEU);
  if (!sp) return;
  const n = COT_PHIEU.length, ci = t => COT_PHIEU.indexOf(t) + 1;
  const soDong = Math.max(sp.getMaxRows() - 1, 1), cuoi = Math.max(sp.getLastRow() - 1, 1);
  NHOM_PHIEU.forEach(g => g.cot.forEach(c => {
    const k = ci(c[0]); if (k < 1) return;
    sp.getRange(1, k).setBackground(g.mau).setNote(g.ten);
    sp.setColumnWidth(k, c[1]);
  }));
  sp.getRange(1, 1, 1, n).setFontColor('#ffffff').setFontWeight('bold').setWrap(true)
    .setHorizontalAlignment('center').setVerticalAlignment('middle');
  sp.setRowHeight(1, 40);
  sp.setFrozenRows(1); sp.setFrozenColumns(ci('Mã căn'));
  sp.getRange(2, 1, soDong, sp.getMaxColumns()).clearDataValidations();   // danh sách chọn chỉ ở cột Trạng thái
  sp.getRange(2, ci('Trạng thái'), soDong, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(TRANG_THAI, true).build());
  const than = sp.getRange(2, 1, soDong, n);
  than.setFontSize(10).setVerticalAlignment('top').setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP).setFontColor('#1f2937');
  sp.getBandings().forEach(b => b.remove());
  than.applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, false, false);
  if (sp.getLastRow() > 1) sp.setRowHeightsForced(2, cuoi, 22);
  sp.getRange(2, ci('Mã phiếu'), soDong, 1).setFontFamily('Roboto Mono').setFontWeight('bold').setFontColor('#14213d');
  ['Thời gian gửi', 'Cập nhật lúc', 'Báo đã chuyển khoản'].forEach(t => sp.getRange(2, ci(t), soDong, 1).setNumberFormat('dd/MM/yyyy HH:mm').setHorizontalAlignment('center'));
  ['Phí dự kiến', 'Phí thực thu'].forEach(t => sp.getRange(2, ci(t), soDong, 1).setNumberFormat('#,##0"đ"').setHorizontalAlignment('right'));
  ['Tòa', 'Căn', 'Mã căn', 'Trạng thái', 'Số thẻ', 'Số xe', 'Hình thức thanh toán', 'Tình trạng thanh toán'].forEach(t => sp.getRange(2, ci(t), soDong, 1).setHorizontalAlignment('center'));
  ['Tòa', 'Trạng thái', 'Số thẻ', 'Số xe', 'Tình trạng thanh toán', 'Phí thực thu'].forEach(t => sp.getRange(2, ci(t), soDong, 1).setFontWeight('bold'));
  ['Căn', 'Mã căn', 'Số điện thoại'].forEach(t => sp.getRange(2, ci(t), soDong, 1).setNumberFormat('@'));
  ['Số thẻ', 'Số xe'].forEach(t => sp.getRange(2, ci(t), soDong, 1).setNumberFormat('0'));
  NHOM_PHIEU.forEach(g => { const k = ci(g.cot[0][0]); if (k > 1) sp.getRange(1, k, soDong + 1, 1)
    .setBorder(null, true, null, null, null, null, g.mau, SpreadsheetApp.BorderStyle.SOLID_MEDIUM); });
  sp.hideColumns(ci('Tóm tắt'), 2);
  const chuCot = c => { let x = ''; while (c > 0) { const m = (c - 1) % 26; x = String.fromCharCode(65 + m) + x; c = Math.floor((c - 1) / 26); } return x; };
  const o = t => sp.getRange(2, ci(t), soDong, 1), luat = [];
  const theoChu = (t, bang) => Object.keys(bang).forEach(k => luat.push(SpreadsheetApp.newConditionalFormatRule()
    .whenTextEqualTo(k).setBackground(bang[k][0]).setFontColor(bang[k][1]).setRanges([o(t)]).build()));
  const cTT = chuCot(ci('Trạng thái'));
  theoChu('Trạng thái', MAU_TT);
  theoChu('Tình trạng thanh toán', MAU_THANH_TOAN);
  theoChu('Tòa', MAU_TOA);
  MAU_VIEC.forEach(([chu, nen, mau]) => luat.push(SpreadsheetApp.newConditionalFormatRule()
    .whenTextStartsWith(chu).setBackground(nen).setFontColor(mau).setRanges([o('Việc cần làm')]).build()));
  Object.keys(MAU_TOA).forEach(t => luat.push(SpreadsheetApp.newConditionalFormatRule().whenTextStartsWith(t + '.')
    .setBackground(MAU_TOA[t][0]).setFontColor(MAU_TOA[t][1]).setRanges([o('Mã căn')]).build()));
  theoChu('Hình thức thanh toán', { 'Chuyển khoản': ['#dbe8f8', '#1a5fad'], 'Tiền mặt tại VP CSKH': ['#fdf3e1', '#a8650a'] });
  /* phiếu đã nhận thẻ / từ chối: cả dòng chữ xám, để phiếu còn tồn nổi lên */
  luat.push(SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=OR($' + cTT + '2="Đã nhận thẻ",$' + cTT + '2="Từ chối")')
    .setFontColor('#9aa3b2').setRanges([sp.getRange(2, 1, soDong, ci('Trạng thái') - 1), sp.getRange(2, ci('Trạng thái') + 1, soDong, n - ci('Trạng thái'))]).build());
  sp.setConditionalFormatRules(luat);
}

/** Trang tính Xe: tô màu cột Việc và Trạng thái, cố định tiêu đề, cân độ rộng cột. */
/* ======================= VIỆC GẮN XE (cho người tích hợp thẻ) =======================
 * Sheet "Việc gắn xe" do hệ thống tự lập lại từ sheet Xe: mỗi dòng 1 xe – 1 thẻ còn phải làm trên phần mềm bãi xe,
 * có sẵn mã thẻ 8 số / 10 số lấy từ Kho thẻ. Người làm tích ô "Đã tích hợp" → dòng Xe được ghi giờ tích hợp,
 * biển số vào cột Biển số xe của thẻ trong Kho (Ngừng gửi thì bỏ biển ra), rồi dòng biến khỏi danh sách.
 * Không sửa tay các cột khác ở sheet này: mỗi lần cập nhật, sheet được lập lại. */
const COT_VGX = ['Đã tích hợp', 'Mã căn', 'Tên chủ nhà', 'Việc', 'Loại xe', 'Biển số', 'Số thẻ', 'Mã thẻ 8 số', 'Mã thẻ 10 số', 'Tên trên thẻ',
  'Ngày áp dụng', 'Trạng thái phiếu', 'Mã phiếu', 'Ghi chú', 'Tích hợp lúc', 'Khóa'];
const V_KHOA = COT_VGX.indexOf('Khóa'), V_LUC = COT_VGX.indexOf('Tích hợp lúc'), V_MA = COT_VGX.indexOf('Mã phiếu');
const V_SO = COT_VGX.indexOf('Số thẻ'), V_BIEN = COT_VGX.indexOf('Biển số'), V_VIEC = COT_VGX.indexOf('Việc');
const cotChu = i => String.fromCharCode(65 + i);
const NGAY_GIU_VGX = 7;   // dòng đã tích hợp còn hiện (chữ xám) trong 7 ngày
/** Giờ tích hợp ghi ở sheet Xe (chuỗi dd/MM/yyyy HH:mm hoặc ngày) → Date. */
const docLucTH = v => { if (Object.prototype.toString.call(v) === '[object Date]') return v;
  const m = String(v || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/);
  return m ? new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0)) : null; };
const TT_VGX = ['Đã tiếp nhận', 'Đã chuyển BPKT', 'Đã hoàn thành', 'Đã báo nhận thẻ', 'Đã nhận thẻ'];
/** Chỉ các việc làm trên thẻ đang có. "Gắn vào thẻ mới" và "Đăng ký gửi mới" vào thẻ mới không vào danh sách. */
const VIEC_VGX = ['Gắn vào thẻ đang dùng', 'Ngừng gửi', 'Đăng ký gửi mới', 'Hủy thẻ'];
const CHUA_SO = 'Chưa ghi số thẻ';
const khoaXe = x => [x[COT_XE.indexOf('Mã phiếu')], x[COT_XE.indexOf('Việc')], x[COT_XE.indexOf('Biển số')]].map(String).join('|');

function lapViecGanXe() {
  try {
    const ss = bangTinh(), sx = ss.getSheetByName(SH.XE);
    if (!sx || sx.getLastRow() < 2) return 0;
    const c = t => COT_XE.indexOf(t);
    if (String(sx.getRange(1, c('Đã tích hợp') + 1).getValue()) !== 'Đã tích hợp') sx.getRange(1, c('Đã tích hợp') + 1).setValue('Đã tích hợp');
    let xe = sx.getRange(2, 1, sx.getLastRow() - 1, COT_XE.length).getValues();
    // Phiếu có cột Hủy thẻ (kể cả nhập tay trên sheet Phiếu) mà chưa có dòng Hủy thẻ ở sheet Xe: thêm dòng.
    const coHuy = {}, coGan = {}; xe.forEach(x => { const vi = String(x[c('Việc')]), mp = String(x[c('Mã phiếu')]);
      if (vi === 'Hủy thẻ') coHuy[mp] = 1; if (vi === 'Gắn vào thẻ đang dùng') coGan[mp] = 1; });
    const phieu = {};   // mã phiếu → Tên chủ nhà, Thẻ đã cấp (để hiện tên chủ nhà và gắn đúng thẻ)
    const sp = sheet(SH.PHIEU), them = [];
    if (sp.getLastRow() >= 2) sp.getRange(2, 1, sp.getLastRow() - 1, COT_PHIEU.length).getValues().forEach(v => {
      const r = docDong(v), ma = String(r['Mã phiếu'] || ''), h = String(r['Hủy thẻ'] || '').trim();
      if (ma) phieu[ma] = r;
      const g = String(r['Gắn xe vào thẻ'] || '').trim();   // gắn xe nhập tay ở sheet Phiếu (không có dòng ở sheet Xe)
      if (ma && g && !coGan[ma] && String(r['Việc cần làm'] || '').indexOf(VIEC.GAN_XE) >= 0) {
        coGan[ma] = 1;
        them.push([ma, r['Thời gian gửi'], r['Tòa'], txt(chuanCan(r['Căn'])), 'Gắn vào thẻ đang dùng', '', txt(g), '', '', 'Nhập ở sheet Phiếu',
          String(r['Trạng thái'] || 'Mới'), txt(r['Họ tên']), '', '', '']);
      }
      if (!ma || !h || coHuy[ma]) return;
      const so = (h.match(/\d{5,6}/g) || []).join(', ') || h.slice(0, 60);
      them.push([ma, r['Thời gian gửi'], r['Tòa'], txt(r['Căn']), 'Hủy thẻ', '', '', txt(so), '', txt(h), String(r['Trạng thái'] || 'Mới'), txt(r['Họ tên']), '', '', '']);
    });
    if (them.length) { sx.getRange(sx.getLastRow() + 1, 1, them.length, COT_XE.length).setValues(them); xe = xe.concat(them); }
    const kho = {};
    if (ss.getSheetByName(SH.KHO)) { const k = khoThe(); k.v.forEach((x, i) => { kho[String(k.o(i, 'Số thẻ'))] = i; }); var K = k; }
    let s = ss.getSheetByName(SH.VGX);
    const moi = !s;
    if (moi) s = ss.insertSheet(SH.VGX);
    const tichCu = {};   // giữ ô đã tích dở (phiếu nhiều thẻ mới tích một phần)
    if (!moi && s.getLastRow() >= 2) s.getRange(2, 1, s.getLastRow() - 1, COT_VGX.length).getValues()
      .forEach(x => { if (x[0] === true && !x[V_LUC]) tichCu[x[V_KHOA] + '#' + x[V_SO]] = true; });
    const out = [], daXong = [], han = Date.now() - NGAY_GIU_VGX * 864e5;
    xe.forEach(x => {
      const tt = String(x[c('Trạng thái')] || ''), viec = String(x[c('Việc')] || ''), lucTH = String(x[c('Đã tích hợp')] || '');
      if (VIEC_VGX.indexOf(viec) < 0) return;
      let dich = out;
      if (lucTH) {   // đã tích hợp: giữ 7 ngày, xếp cuối, chữ xám
        const d = docLucTH(x[c('Đã tích hợp')]);
        if (!d || d.getTime() < han) return;
        dich = daXong;
      } else if (TT_VGX.indexOf(tt) < 0) return;
      const ma = String(x[c('Mã phiếu')]), key = khoaXe(x);
      const ghi = String(x[c('Thẻ gắn')] || '') + (String(x[c('Thẻ gắn')] || '') ? '' : ' ' + String(x[c('Biển số')] || ''));
      let so = soTheGhi(ghi);
      if (viec === 'Đăng ký gửi mới' && !so.length) return;   // gửi xe vào thẻ mới: không thuộc danh sách này
      const pr = phieu[ma] || {};
      if (!so.length && viec !== 'Hủy thẻ') so = String(pr['Thẻ đã cấp'] || '').match(/\d{5,6}/g) || [];   // vd "0607" không có trong Kho → thẻ vừa cấp
      (so.length ? so : ['']).forEach(n => {
        const i = kho[n], o = t => (i === undefined || !K) ? '' : K.o(i, t);
        dich.push([lucTH ? true : tichCu[key + '#' + n] === true, txt(maCan(x[c('Tòa')], chuanCan(x[c('Căn')]))),
          txt(o('Tên chủ nhà') || pr['Tên chủ nhà'] || ''), viec, x[c('Loại xe')], txt(x[c('Biển số')]),
          n ? txt(n) : CHUA_SO, txt(o('Mã thẻ 8 số')), txt(o('Mã thẻ 10 số')), txt(o('Tên trên danh sách')),
          x[c('Ngày áp dụng')], tt, ma, txt(x[c('Ghi chú')]), txt(lucTH), txt(key)]);
      });
    });
    daXong.sort((a, b) => (docLucTH(b[V_LUC]) || 0) - (docLucTH(a[V_LUC]) || 0));
    out.push.apply(out, daXong);
    const nCu = s.getLastRow();
    s.getRange(1, 1, 1, COT_VGX.length).setValues([COT_VGX]);
    if (nCu >= 2) s.getRange(2, 1, nCu - 1, COT_VGX.length).clearContent();
    if (out.length) s.getRange(2, 1, out.length, COT_VGX.length).setValues(out);
    lamDepVGX(s, out.length);
    return out.length;
  } catch (err) { Logger.log('Lỗi lập Việc gắn xe: ' + err); return -1; }
}

function lamDepVGX(s, n) {
  const m = Math.max(n, 1);
  s.getRange(1, 1, 1, COT_VGX.length).setBackground('#1f6f5c').setFontColor('#ffffff').setFontWeight('bold').setHorizontalAlignment('center').setWrap(true);
  s.setFrozenRows(1);
  [90, 80, 170, 150, 130, 120, 70, 95, 110, 190, 95, 120, 170, 200, 120, 60].forEach((w, i) => s.setColumnWidth(i + 1, w));
  s.getRange(2, 1, Math.max(s.getMaxRows() - 1, 1), 1).clearDataValidations();
  s.getRange(2, 1, m, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build()).setHorizontalAlignment('center');
  s.getRange(2, V_BIEN + 1, m, 4).setFontWeight('bold').setNumberFormat('@');
  s.getRange(2, COT_VGX.indexOf('Ngày áp dụng') + 1, m, 1).setNumberFormat('dd/MM/yyyy');
  try { s.hideColumns(COT_VGX.length); } catch (e) { /* chỉ là định dạng */ }
  const viec = { 'Đăng ký gửi mới': ['#fbe9cc', '#a8650a'], 'Gắn vào thẻ mới': ['#d9f0e3', '#1e7d4f'], 'Gắn vào thẻ đang dùng': ['#d9f0e3', '#1e7d4f'],
    'Ngừng gửi': ['#fbeae8', '#c0392b'], 'Hủy thẻ': ['#e5e7eb', '#374151'] };
  const luat = [SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=$' + cotChu(V_LUC) + '2<>""')
    .setBackground('#eef0f2').setFontColor('#9ca3af').setRanges([s.getRange(2, 1, m, COT_VGX.length)]).build()];   // đã tích hợp: xám
  luat.push.apply(luat, Object.keys(viec).map(k => SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(k)
    .setBackground(viec[k][0]).setFontColor(viec[k][1]).setRanges([s.getRange(2, V_VIEC + 1, m, 1)]).build()));
  luat.push(SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(CHUA_SO).setFontColor('#c0392b').setRanges([s.getRange(2, V_SO + 1, m, 1)]).build());
  Object.keys(MAU_TOA || {}).forEach(t => luat.push(SpreadsheetApp.newConditionalFormatRule().whenTextStartsWith(t + '.')
    .setBackground(MAU_TOA[t][0]).setFontColor(MAU_TOA[t][1]).setRanges([s.getRange(2, 2, m, 1)]).build()));
  s.setConditionalFormatRules(luat);
}

/** Tích ô "Đã tích hợp": khi mọi thẻ của một dòng Xe đã tích → ghi Xe, cập nhật biển số trong Kho, lập lại danh sách. */
function tichGanXe(e) {
  const s = bangTinh().getSheetByName(SH.VGX);
  if (!s || e.range.getColumn() !== 1 || s.getLastRow() < 2) return;
  const nguoi = (e.user && e.user.getEmail && e.user.getEmail()) || 'Sửa trên Google Sheet';
  const v = s.getRange(2, 1, s.getLastRow() - 1, COT_VGX.length).getValues();
  const nhom = {};
  v.forEach(x => { if (x[V_KHOA] && !x[V_LUC]) (nhom[x[V_KHOA]] = nhom[x[V_KHOA]] || []).push(x); });
  const xong = Object.keys(nhom).filter(k => nhom[k].every(x => x[0] === true));
  const boTich = v.filter(x => x[V_KHOA] && x[V_LUC] && x[0] !== true).map(x => String(x[V_KHOA]));   // bỏ tích dòng đã xong → làm lại
  if (boTich.length) {
    const sx = sheet(SH.XE), xe = sx.getRange(2, 1, sx.getLastRow() - 1, COT_XE.length).getValues(), cT = COT_XE.indexOf('Đã tích hợp') + 1;
    xe.forEach((x, j) => { if (boTich.indexOf(khoaXe(x)) >= 0 && String(x[cT - 1] || '')) sx.getRange(j + 2, cT).setValue(''); });
    v.filter(x => boTich.indexOf(String(x[V_KHOA])) >= 0).forEach(x => sheet(SH.NK).appendRow([new Date(), x[V_MA], txt(nguoi), txt('Bỏ tích Đã tích hợp: xe ' + x[V_BIEN] + ' (' + x[V_VIEC] + ') thẻ ' + x[V_SO])]));
  }
  if (!xong.length) { if (boTich.length) lapViecGanXe(); return; }
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sx = sheet(SH.XE), xe = sx.getRange(2, 1, sx.getLastRow() - 1, COT_XE.length).getValues();
    const cT = COT_XE.indexOf('Đã tích hợp') + 1, luc = Utilities.formatDate(new Date(), TZ, 'dd/MM/yyyy HH:mm');
    const k = bangTinh().getSheetByName(SH.KHO) ? khoThe() : null;
    var xongPhieu = {};
    xong.forEach(key => {
      xe.forEach((x, j) => { if (khoaXe(x) === key && !String(x[cT - 1] || '')) sx.getRange(j + 2, cT).setValue(txt(luc)); });
      const d = nhom[key][0], bien = String(d[V_BIEN]).trim(), viec = String(d[V_VIEC]);
      if (k && (bien || viec === 'Hủy thẻ')) nhom[key].forEach(x => {
        let ds = [k.v.findIndex((y, j) => String(k.o(j, 'Số thẻ')) === String(x[V_SO]))].filter(i => i >= 0);
        if (!ds.length && viec !== 'Hủy thẻ') {   // thẻ cư dân ghi không có trong Kho (vd "0607") → gắn vào thẻ vừa cấp của phiếu
          const p = timPhieu(String(x[V_MA])), cap = p ? String(p.r['Thẻ đã cấp'] || '').match(/\d{5,6}/g) || [] : [];
          ds = k.v.map((y, j) => j).filter(j => cap.indexOf(String(k.o(j, 'Số thẻ'))) >= 0);
        }
        ds.forEach(i => {
        const cu = String(k.o(i, 'Biển số xe') || '');
        if (viec === 'Hủy thẻ') {
          const gc = String(k.o(i, 'Ghi chú') || '');
          k.dat(i, 'Ghi chú', txt((gc ? gc + ' · ' : '') + 'Đã hủy trên phần mềm ' + luc));
        } else if (viec === 'Ngừng gửi') {
          const con = cu.split(/\s*[,;\n]\s*/).filter(b => b && b.replace(/\W/g, '').toUpperCase() !== bien.replace(/\W/g, '').toUpperCase());
          if (con.join(', ') !== cu) k.dat(i, 'Biển số xe', txt(con.join(', ')));
        } else if (viec !== 'Thay đổi thông tin' && cu.replace(/\W/g, '').toUpperCase().indexOf(bien.replace(/\W/g, '').toUpperCase()) < 0) {
          k.dat(i, 'Biển số xe', txt(cu ? cu + ', ' + bien : bien));
        }
        });
      });
      xongPhieu[d[V_MA]] = 1;
      sheet(SH.NK).appendRow([new Date(), d[V_MA], txt(nguoi), txt(viec === 'Hủy thẻ' ? 'Đã hủy trên phần mềm thẻ ' + nhom[key].map(x => x[V_SO]).join(', ') : 'Đã tích hợp xe ' + bien + ' (' + viec + ') vào thẻ ' + nhom[key].map(x => x[V_SO]).join(', '))]);
    });
  } finally { lock.releaseLock(); }
  lapViecGanXe();
  Object.keys(xongPhieu || {}).forEach(ma => hoanThanhTheoGanXe(ma, nguoi));
}

/** Phiếu không còn việc nào ở Việc gắn xe, và thẻ cấp mới (nếu có) đã tích Đã làm thẻ ở Kho → tự sang Đã hoàn thành. */
function hoanThanhTheoGanXe(ma, nguoi) {
  const p = timPhieu(ma);
  if (!p) return '';
  const tt = String(p.r['Trạng thái'] || '');
  if (['Mới', 'Đã tiếp nhận', 'Đã chuyển BPKT'].indexOf(tt) < 0) return '';
  const s = bangTinh().getSheetByName(SH.VGX);
  if (s && s.getLastRow() >= 2 && s.getRange(2, 1, s.getLastRow() - 1, COT_VGX.length).getValues().some(x => String(x[V_MA]) === ma && !x[V_LUC])) return '';
  if (bangTinh().getSheetByName(SH.KHO)) {
    const k = khoThe(), ds = k.v.map((x, i) => i).filter(i => String(k.o(i, 'Mã phiếu')).trim() === ma);
    if (ds.some(i => !O_TICH.some(([cot]) => daTich(k.o(i, cot))))) return '';   // còn thẻ cấp mới chưa làm
  }
  const sp = sheet(SH.PHIEU), c = t => COT_PHIEU.indexOf(t) + 1, luc = new Date(), moi = 'Đã hoàn thành';
  sp.getRange(p.dong, c('Trạng thái')).setValue(moi);
  sp.getRange(p.dong, c('Cập nhật lúc')).setValue(ngayGhi(luc));
  dongBoXe(ma, moi);
  tinhLaiDong(p.dong);
  tichTheoTrangThai(ma, moi);
  sheet(SH.NK).appendRow([luc, ma, txt(nguoi), txt('Trạng thái: ' + tt + ' → ' + moi + ' (tích Đã tích hợp ở Việc gắn xe)')]);
  return moi;
}

function lamDepXe() {
  const sx = bangTinh().getSheetByName(SH.XE);
  if (!sx) return;
  const rong = [190, 118, 46, 62, 150, 210, 110, 140, 100, 200, 100, 150, 170, 170, 130];
  rong.forEach((w, i) => sx.setColumnWidth(i + 1, w));
  sx.getRange(1, 1, 1, COT_XE.length).setBackground('#a8650a').setFontColor('#ffffff').setFontWeight('bold').setHorizontalAlignment('center');
  sx.setFrozenRows(1);
  sx.getRange('B:B').setNumberFormat('dd/MM/yyyy HH:mm');
  const n = Math.max(sx.getMaxRows() - 1, 1);
  const viec = { 'Đăng ký gửi mới': ['#fbe9cc', '#a8650a'], 'Gắn vào thẻ mới': ['#d9f0e3', '#1e7d4f'], 'Gắn vào thẻ đang dùng': ['#d9f0e3', '#1e7d4f'],
    'Ngừng gửi': ['#fbeae8', '#c0392b'], 'Thay đổi thông tin': ['#ecdff8', '#7b3fb0'] };
  const luat = [];
  Object.keys(viec).forEach(k => luat.push(SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(k)
    .setBackground(viec[k][0]).setFontColor(viec[k][1]).setRanges([sx.getRange(2, 5, n, 1)]).build()));
  Object.keys(MAU_TT).forEach(k => luat.push(SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(k)
    .setBackground(MAU_TT[k][0]).setFontColor(MAU_TT[k][1]).setRanges([sx.getRange(2, C_TT_XE, n, 1)]).build()));
  sx.setConditionalFormatRules(luat);
}

/* ======================= KHO THẺ: TỰ CẤP THẺ TRỐNG =======================
 * Trang tính "Kho thẻ" gộp 4 danh sách thẻ W1–W4, mỗi thẻ vật lý một dòng (nhập từ file Kho-the-W1-W4.xlsx).
 * Phiếu làm thẻ chuyển sang "Đã chuyển BPKT" (hoặc trạng thái sau đó) → tự lấy thẻ "Trống" có số nhỏ nhất của tòa,
 * ghi căn, tên chủ nhà, tên trên danh sách (Tên, Tên 1, Tên 2… theo số thẻ căn đã có) và mã phiếu.
 * Phiếu "Từ chối" → thẻ chưa giao được trả về kho. Phiếu "Đã nhận thẻ" → bỏ dấu "Chưa nhận thẻ".
 * Cột Tên chủ nhà và Thẻ đã cấp chỉ BQLTN thấy, trang tra cứu của cư dân không trả về. */

/** Số thẻ ghi trong một ô chữ: số 5–6 chữ số đứng riêng (không dính vào biển số như 75A-27396) và có trong Kho thẻ.
 *  25/12/2026: phiếu W3.3407 ghi "Thẻ 0607: 75A-27396" → trước đây lấy nhầm 27396 trong biển số làm số thẻ.
 *  Mã kiểu cũ "W1.0062" (tòa + 4 số) cũng được đổi ra số thẻ 10062. */
function soTheTrongO(nd, k) {
  const co = {}; k.v.forEach((x, i) => { co[String(k.o(i, 'Số thẻ')).replace(/\D/g, '')] = 1; });
  return soTheGhi(nd).filter(n => co[n]);
}
/** Như soTheTrongO nhưng không đối chiếu Kho: mã cũ "W1.0062" → 10062, và các số 5–6 chữ số đứng riêng. */
function soTheGhi(nd) {
  const cu = (String(nd || '').match(/W[1-4]\.\d{4}\b/gi) || []).map(m => m[1] + m.slice(3));   // mã cũ "W1.0062" = thẻ số 10062
  return cu.concat(String(nd || '').match(/(?<![-.\dA-Za-z])\d{5,6}(?![\d.])/g) || []).filter((n, i, a) => a.indexOf(n) === i);
}

/** Ghi ngày giờ vào ô dưới dạng chữ "dd/MM/yyyy HH:mm:ss" (Sheet tự đổi thành ngày).
 *  Lý do: khi Sheet đang bật bộ lọc, ô ở dòng bị lọc ẩn bỏ qua giá trị kiểu Date ghi bằng script (24/12/2026: thẻ 40250–40251 thiếu Ngày cấp). */
function ngayGhi(x) { return Object.prototype.toString.call(x) === '[object Date]' ? Utilities.formatDate(x, TZ, 'dd/MM/yyyy HH:mm:ss') : x; }

function khoThe() {
  const s = bangTinh().getSheetByName(SH.KHO);
  if (!s) throw new Error('Chưa có trang tính "Kho thẻ": nhập file Kho-the-W1-W4.xlsx vào Sheet trước.');
  let n = s.getLastColumn(), td = s.getRange(1, 1, 1, n).getValues()[0].map(tenCotKho);
  if (td.indexOf(C_KHO_LUC) < 0) { s.getRange(1, n + 1).setValue(C_KHO_LUC); n++; td.push(C_KHO_LUC); }
  if (td.indexOf(C_KHO_MACAN) < 0) { td = damBaoMaCan(s); n = td.length; }
  if (O_TICH.some(([cot]) => td.indexOf(cot) < 0)) { td = damBaoCotXong(s); n = td.length; }
  const ci = {};
  COT_KHO.concat(C_KHO_LUC, C_KHO_MACAN, O_TICH.map(o => o[0])).forEach(k => { const i = td.indexOf(k); if (i < 0) throw new Error('Kho thẻ thiếu cột "' + k + '".'); ci[k] = i; });
  const v = s.getLastRow() > 1 ? s.getRange(2, 1, s.getLastRow() - 1, n).getValues() : [];
  const o = (i, k) => v[i][ci[k]];
  const daGhiLuc = {};
  const dat = (i, k, x) => {
    s.getRange(i + 2, ci[k] + 1).setValue(ngayGhi(x)); v[i][ci[k]] = String(x).replace(/^'/, '');
    if (k === 'Căn' || k === 'Tòa') { const m = maCan(v[i][ci['Tòa']], v[i][ci['Căn']]); s.getRange(i + 2, ci[C_KHO_MACAN] + 1).setValue(txt(m)); v[i][ci[C_KHO_MACAN]] = m; }
    if (!daGhiLuc[i]) { daGhiLuc[i] = 1; const luc = new Date(); s.getRange(i + 2, ci[C_KHO_LUC] + 1).setValue(ngayGhi(luc)); v[i][ci[C_KHO_LUC]] = luc; }
  };
  /** Thẻ vừa cấp: bảo đảm 3 ô tích (Đã làm thẻ / Đã báo nhận thẻ / Đã nhận thẻ) hiện ra, chưa tích; Ngày cấp đúng dạng ngày. */
  const hienTich = i => {
    const hop = SpreadsheetApp.newDataValidation().requireCheckbox().build();
    O_TICH.forEach(([cot]) => { const r = s.getRange(i + 2, ci[cot] + 1); r.setDataValidation(hop).setHorizontalAlignment('center');
      if (!daTich(v[i][ci[cot]])) { r.setValue(false); v[i][ci[cot]] = false; } });
    s.getRange(i + 2, ci['Ngày cấp'] + 1).setNumberFormat('dd/MM/yyyy');
    s.getRange(i + 2, ci[C_KHO_LUC] + 1).setNumberFormat('dd/MM/yyyy HH:mm');
  };
  return { s: s, v: v, o: o, dat: dat, hienTich: hienTich };
}

/** Tên chủ nhà của căn lấy từ thẻ cũ (số thẻ nhỏ nhất) trong Kho thẻ. Không có Kho hoặc căn chưa có thẻ thì trả ''. */
function tenChuTuKho(toa, can) {
  try {
    if (!bangTinh().getSheetByName(SH.KHO)) return '';
    const k = khoThe(), so = i => Number(String(k.o(i, 'Số thẻ')).replace(/\D/g, '')) || 0;
    const ds = k.v.map((x, i) => i).filter(i => String(k.o(i, 'Tòa')).trim().toUpperCase() === toa &&
      String(k.o(i, 'Tình trạng')) === 'Đã cấp' && chuanCan(k.o(i, 'Căn')) === can && chu(k.o(i, 'Tên chủ nhà'), 60))
      .sort((a, b) => so(a) - so(b));
    return ds.length ? chu(k.o(ds[0], 'Tên chủ nhà'), 60) : '';
  } catch (e) { return ''; }
}

/** Thẻ đang có của một căn (Đã cấp trong Kho thẻ), để cư dân tích chọn khi gắn xe.
 *  Chỉ trả số thẻ, không trả tên chủ nhà hay mã thẻ từ. */
function theCuaCan(toa, can) {
  toa = chu(toa, 5).toUpperCase(); can = chuanCan(can);
  if (dsToa().indexOf(toa) < 0 || !canHopLe(can)) return [];
  const cache = CacheService.getScriptCache(), kc = 'thecan_' + toa + '_' + can, c = cache.get(kc);
  if (c) return JSON.parse(c);
  let out = [];
  try {
    if (bangTinh().getSheetByName(SH.KHO)) {
      const k = khoThe();
      out = k.v.map((x, i) => i).filter(i => String(k.o(i, 'Tòa')).trim().toUpperCase() === toa &&
        String(k.o(i, 'Tình trạng')) === 'Đã cấp' && chuanCan(k.o(i, 'Căn')) === can)
        .map(i => ({ so: String(k.o(i, 'Số thẻ')), thu: Number(k.o(i, 'Thẻ thứ')) || '', chuaNhan: String(k.o(i, 'Chưa nhận thẻ')).toLowerCase() === 'x' }))
        .sort((a, b) => Number(a.so) - Number(b.so));
    }
  } catch (e) { out = []; }
  cache.put(kc, JSON.stringify(out), 120);
  return out;
}

/** Từ chuỗi "Thẻ gắn" (ví dụ "10001, 10292"), tìm trong Kho tên trên danh sách và mã thẻ của các số thẻ thuộc căn. */
function theTheoSo(toa, can, chuoi) {
  const so = (String(chuoi || '').match(/\d{5,6}/g) || []);
  if (!so.length) return { ten: '', ma: '' };
  try {
    if (!bangTinh().getSheetByName(SH.KHO)) return { ten: '', ma: '' };
    const k = khoThe(), ten = [], ma = [];
    so.forEach(n => {
      const i = k.v.findIndex((x, j) => String(k.o(j, 'Số thẻ')) === n && String(k.o(j, 'Tòa')).trim().toUpperCase() === toa);
      if (i < 0) return;
      const m = [k.o(i, 'Mã thẻ 8 số'), k.o(i, 'Mã thẻ 10 số')].map(x => String(x || '')).filter(Boolean).join(' / ');
      ten.push(n + ': ' + (k.o(i, 'Tên trên danh sách') || '') + (chuanCan(k.o(i, 'Căn')) !== can ? ' (khác căn!)' : ''));
      ma.push(n + ': ' + m);
    });
    return { ten: ten.join('\n'), ma: ma.join('\n') };
  } catch (e) { return { ten: '', ma: '' }; }
}

/** Tên trên danh sách: thẻ thứ 1 ghi tên, thẻ thứ 2 ghi "Tên 1", thẻ thứ 3 ghi "Tên 2"… */
function tenTheoThu(ten, thu) { return thu <= 1 ? ten : ten + ' ' + (thu - 1); }

/** Cấp thẻ trống cho một phiếu làm thẻ. Trả về { theCap } hoặc { canhBao }. */
function capThe(dong, nguoi) {
  const sp = sheet(SH.PHIEU);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const r = docDong(sp.getRange(dong, 1, 1, COT_PHIEU.length).getValues()[0]);
    if (String(r['Thẻ đã cấp'] || '')) return { theCap: String(r['Thẻ đã cấp']) };
    let ct = {}; try { ct = JSON.parse(r['Chi tiết (JSON)'] || '{}'); } catch (e) { /* để trống */ }
    let lt = ct.LAM_THE;
    if (!lt && Number(r['Số thẻ']) > 0)   // phiếu nhập tay: không có JSON, đọc từ cột Số thẻ / Lý do làm thẻ
      lt = { lyDo: chu(r['Lý do làm thẻ'], 60) || 'Làm thẻ (nhập tay)', soThe: Number(r['Số thẻ']), nguoiDung: [] };
    if (!lt) return {};
    const so = Math.round(Number(lt.soThe) || Number(r['Số thẻ']) || 0);
    if (!so) return {};
    const k = khoThe(), toa = String(r['Tòa']).trim().toUpperCase(), can = chuanCan(r['Căn']), ma = String(r['Mã phiếu']);
    const soThe = i => Number(String(k.o(i, 'Số thẻ')).replace(/\D/g, '')) || 0;
    const idx = k.v.map((x, i) => i), cungToa = i => String(k.o(i, 'Tòa')).trim().toUpperCase() === toa;
    const cuaCan = idx.filter(i => cungToa(i) && String(k.o(i, 'Tình trạng')) === 'Đã cấp' && chuanCan(k.o(i, 'Căn')) === can)
      .sort((a, b) => soThe(a) - soThe(b));
    let ten = chu(r['Tên chủ nhà'], 60);
    if (!ten && cuaCan.length) ten = chu(k.o(cuaCan[0], 'Tên chủ nhà'), 60);
    if (!ten && r['Tư cách'] === 'Chủ sở hữu') ten = chu(r['Họ tên'], 60);
    let tam = false;   // căn mới, người đăng ký không phải chủ: cấp theo tên người đăng ký, chờ điền tên chủ nhà
    if (!ten) { ten = chu(r['Họ tên'], 60); tam = true; }
    if (!ten) return { canhBao: 'Chưa cấp thẻ: phiếu không có họ tên.' };
    const daCo = Math.max(cuaCan.length, cuaCan.reduce((m, i) => Math.max(m, Number(k.o(i, 'Thẻ thứ')) || 0), 0));
    const nguon = NGUON_THE[toa] || [{ ds: toa }];
    const hopNguon = i => nguon.some(n => String(k.o(i, 'Tòa')).trim().toUpperCase() === n.ds &&
      (!n.dau10 || String(k.o(i, 'Mã thẻ 10 số') || '').indexOf(n.dau10) === 0));
    const trong = idx.filter(i => String(k.o(i, 'Tình trạng')) === 'Trống' && hopNguon(i)).sort((a, b) => soThe(a) - soThe(b));
    if (trong.length < so) return { canhBao: 'Chưa cấp thẻ: ' + (nguon.length ? 'nguồn thẻ của ' + toa + ' (' +
      nguon.map(n => 'danh sách ' + n.ds + (n.dau10 ? ', mã 10 số đầu ' + n.dau10 : '')).join('; ') + ') chỉ còn ' + trong.length :
      toa + ' chưa có nguồn thẻ trống') + ', phiếu cần ' + so + ' thẻ.' };
    const homNay = new Date(), ds = [], nk = [], tg = [];
    trong.slice(0, so).forEach((i, j) => {
      const thu = daCo + j + 1, tenDs = tenTheoThu(ten, thu);
      const gc = [String(k.o(i, 'Ghi chú') || '')].concat('[' + ma + '] ' + lt.lyDo +
        ' · người đăng ký: ' + chu(r['Họ tên'], 60) + ' (' + chu(r['Tư cách'], 60) + ')' +
        ((lt.nguoiDung || [])[j] ? ' · người dùng: ' + lt.nguoiDung[j] : '') +
        (tam ? ' · TÊN TẠM, chờ điền Tên chủ nhà' : '') +
        (String(k.o(i, 'Tòa')).trim().toUpperCase() !== toa ? ' · lấy từ danh sách ' + String(k.o(i, 'Tòa')).trim().toUpperCase() : '')).filter(Boolean).join('\n');
      if (String(k.o(i, 'Tòa')).trim().toUpperCase() !== toa) k.dat(i, 'Tòa', toa);   // thẻ mượn danh sách tòa khác: ghi theo tòa của căn
      k.dat(i, 'Tình trạng', 'Đã cấp'); k.dat(i, 'Căn', txt(can)); k.dat(i, 'Tên chủ nhà', txt(ten));
      k.dat(i, 'Thẻ thứ', thu); k.dat(i, 'Tên trên danh sách', txt(tenDs)); k.dat(i, 'Chưa nhận thẻ', 'x');
      k.dat(i, 'Ngày cấp', homNay); k.dat(i, 'Mã phiếu', ma); k.dat(i, 'Ghi chú', txt(gc)); k.hienTich(i);
      ds.push(soThe(i)); nk.push(soThe(i) + ' (' + tenDs + ')');
      const maThe = [k.o(i, 'Mã thẻ 8 số'), k.o(i, 'Mã thẻ 10 số')].map(x => String(x || '')).filter(Boolean).join(' / ');
      tg.push('• ' + soThe(i) + (maThe ? ' (mã ' + maThe + ')' : '') + ' – ' + tenDs);
    });
    const theCap = ds.join(', ');
    try { CacheService.getScriptCache().remove('thecan_' + toa + '_' + can); } catch (e) { /* bỏ qua */ }
    sp.getRange(dong, COT_PHIEU.indexOf('Thẻ đã cấp') + 1).setValue(txt(theCap));
    if (!chu(r['Tên chủ nhà'], 60) && !tam) sp.getRange(dong, COT_PHIEU.indexOf('Tên chủ nhà') + 1).setValue(txt(ten));
    sheet(SH.NK).appendRow([new Date(), ma, txt(nguoi || 'Hệ thống'), txt('Tự cấp thẻ trống: ' + nk.join(', ') + (tam ? ' (tên tạm theo người đăng ký)' : ''))]);
    baoTelegram(nhanTT('Đã chuyển BPKT') + '\n🪪 Cấp thẻ ' + toa + '-' + can + ' · phiếu ' + ma + '\n' + tg.join('\n') + '\nLý do: ' + lt.lyDo +
      ' · người đăng ký: ' + chu(r['Họ tên'], 60) + (tam ? '\n⚠️ Tên tạm theo người đăng ký, chờ điền Tên chủ nhà' : '') +
      '\nBP Kỹ thuật cập nhật thẻ trên phần mềm.');
    return tam ? { theCap: theCap, canhBao: 'Đã cấp thẻ ' + theCap + ' theo tên người đăng ký vì căn ' + toa + '-' + can +
      ' chưa có tên chủ nhà. Điền "Tên chủ nhà" rồi lưu lại để đổi tên trong Kho thẻ.' } : { theCap: theCap };
  } finally { nhaKhoa(lock); }
}

/** Phiếu bị từ chối: trả các thẻ chưa giao về kho (Trống), xóa số thẻ đã cấp trên phiếu. */
function traThe(r, nguoi) {
  const ma = String(r['Mã phiếu'] || '');
  if (!ma || !String(r['Thẻ đã cấp'] || '')) return;
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const k = khoThe(), tra = [];
    k.v.forEach((x, i) => {
      if (String(k.o(i, 'Mã phiếu')) !== ma || String(k.o(i, 'Chưa nhận thẻ')).toLowerCase() !== 'x') return;
      traMotThe(k, i, ma);
      tra.push(k.o(i, 'Số thẻ'));
    });
    const sp = sheet(SH.PHIEU), p = timPhieu(ma);
    if (p) sp.getRange(p.dong, COT_PHIEU.indexOf('Thẻ đã cấp') + 1).setValue('');
    if (tra.length) sheet(SH.NK).appendRow([new Date(), ma, txt(nguoi || 'Hệ thống'), txt('Phiếu từ chối, trả thẻ về kho: ' + tra.join(', '))]);
  } finally { nhaKhoa(lock); }
}

/** Phiếu "Đã nhận thẻ": bỏ dấu "Chưa nhận thẻ" ở các thẻ của phiếu. */
function nhanThe(ma) {
  const k = khoThe();
  k.v.forEach((x, i) => { if (String(k.o(i, 'Mã phiếu')) === String(ma) && String(k.o(i, 'Chưa nhận thẻ'))) k.dat(i, 'Chưa nhận thẻ', ''); });
}

/** Sửa Tên chủ nhà trên phiếu đã cấp thẻ: đổi tên ở các thẻ của phiếu đó trong Kho thẻ. */
function doiTenTheoPhieu(r) {
  const ten = chu(r['Tên chủ nhà'], 60), ma = String(r['Mã phiếu']);
  if (!ten) return;
  const k = khoThe();
  k.v.forEach((x, i) => {
    if (String(k.o(i, 'Mã phiếu')) !== ma) return;
    k.dat(i, 'Tên chủ nhà', txt(ten)); k.dat(i, 'Tên trên danh sách', txt(tenTheoThu(ten, Number(k.o(i, 'Thẻ thứ')) || 1)));
    k.dat(i, 'Ghi chú', txt(String(k.o(i, 'Ghi chú') || '').replace(' · TÊN TẠM, chờ điền Tên chủ nhà', '')));
  });
}

/** Sau khi phiếu đổi trạng thái / tên chủ nhà: cấp, trả hoặc đánh dấu đã nhận thẻ. Không làm hỏng việc lưu phiếu nếu lỗi. */
function theoTrangThai(dong, nguoi) {
  try {
    if (!bangTinh().getSheetByName(SH.KHO)) return {};
    const r = docDong(sheet(SH.PHIEU).getRange(dong, 1, 1, COT_PHIEU.length).getValues()[0]);
    const tt = String(r['Trạng thái'] || '');
    if (tt === 'Từ chối') { traThe(r, nguoi); return {}; }
    let kq = {};
    if (TT_CAP_THE.indexOf(tt) >= 0) kq = capThe(dong, nguoi);
    if (tt === 'Đã nhận thẻ') nhanThe(r['Mã phiếu']);
    tichTheoTrangThai(String(r['Mã phiếu'] || ''), tt);
    if (kq.canhBao) sheet(SH.NK).appendRow([new Date(), r['Mã phiếu'], txt(nguoi || 'Hệ thống'), txt(kq.canhBao)]);
    return kq;
  } catch (e) {
    Logger.log('Lỗi cấp thẻ: ' + e);
    return { canhBao: 'Lỗi cấp thẻ: ' + (e && e.message || e) };
  }
}

/** Nút "Cấp thẻ trống" trên trang quản lý: cấp ngay, không cần đổi trạng thái. */
function qlCapThe(key, ma, nguoi, tenChu) {
  kiemKhoa(key);
  const p = timPhieu(chu(ma, 40).toUpperCase());
  if (!p) throw new Error('Không tìm thấy phiếu.');
  if (!chu(nguoi, 60)) throw new Error('Vui lòng ghi tên người xử lý.');
  if (chu(tenChu, 60)) sheet(SH.PHIEU).getRange(p.dong, COT_PHIEU.indexOf('Tên chủ nhà') + 1).setValue(txt(chu(tenChu, 60)));
  if (!(p.r['Chi tiết (JSON)'] && JSON.parse(p.r['Chi tiết (JSON)']).LAM_THE)) throw new Error('Phiếu này không có việc làm thẻ.');
  const kq = capThe(p.dong, chu(nguoi, 60));
  if (kq.canhBao) throw new Error(kq.canhBao);
  return kq;
}

/** Nhập Kho thẻ lần đầu từ một Google Sheet khác (bản chuyển từ Kho-the-W1-W4.xlsx). Không ghi đè Kho thẻ đã có dữ liệu. */
function nhapKhoThe(fileId) {
  const ss = bangTinh(), cu = ss.getSheetByName(SH.KHO);
  if (cu && cu.getLastRow() > 1) throw new Error('Kho thẻ đã có dữ liệu, không nhập đè.');
  if (cu) ss.deleteSheet(cu);
  const nguon = SpreadsheetApp.openById(fileId).getSheets()[0];
  const moi = nguon.copyTo(ss); moi.setName(SH.KHO);
  lamDepKho();
  Logger.log('Đã nhập Kho thẻ: ' + (moi.getLastRow() - 1) + ' thẻ.');
}
function nhapKhoTheLanDau() { nhapKhoThe('1skrtRAxl4E5fNG5gz6ODojAzyCCSulUyqMrM2tIBQ_0'); }

/** Định dạng trang tính Kho thẻ: tiêu đề, danh sách chọn Tình trạng, màu, cột chữ. Chạy trong caiDat. */
function lamDepKho() {
  const s = bangTinh().getSheetByName(SH.KHO);
  if (!s || s.getLastRow() < 1) return;
  const td = s.getRange(1, 1, 1, s.getLastColumn()).getValues()[0].map(tenCotKho);
  if (td.indexOf(C_KHO_LUC) < 0) { s.getRange(1, td.length + 1).setValue(C_KHO_LUC); td.push(C_KHO_LUC); }
  damBaoMaCan(s); const tdM = damBaoCotXong(s); td.length = 0; tdM.forEach(x => td.push(x));
  const c = t => td.indexOf(t) + 1, n = Math.max(s.getMaxRows() - 1, 1);
  s.getRange(1, 1, 1, td.length).setBackground('#1e7d4f').setFontColor('#ffffff').setFontWeight('bold').setHorizontalAlignment('center').setWrap(true);
  s.setFrozenRows(1); s.setFrozenColumns(Math.max(c('Số thẻ'), 1));
  ['Căn', 'Mã thẻ 8 số', 'Mã thẻ 10 số', 'Tên cũ (gốc)', 'Căn cũ (gốc)'].forEach(t => { if (c(t)) s.getRange(2, c(t), n, 1).setNumberFormat('@'); });
  if (c('Ngày cấp')) s.getRange(2, c('Ngày cấp'), n, 1).setNumberFormat('dd/MM/yyyy');
  if (c(C_KHO_LUC)) { s.getRange(2, c(C_KHO_LUC), n, 1).setNumberFormat('dd/MM/yyyy HH:mm'); s.setColumnWidth(c(C_KHO_LUC), 120); }
  if (c('Tình trạng')) {
    const o = s.getRange(2, c('Tình trạng'), n, 1);
    o.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(TT_KHO, true).build()).setHorizontalAlignment('center').setFontWeight('bold');
    const mau = { 'Trống': ['#e3f4ea', '#1e7d4f'], 'Đã cấp': ['#dbe8f8', '#1a5fad'], 'Cần xem': ['#fbeae8', '#c0392b'], 'Không dùng': ['#eeeeee', '#666666'] };
    const luat = Object.keys(mau).map(k => SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(k)
      .setBackground(mau[k][0]).setFontColor(mau[k][1]).setRanges([o]).build());
    /* Tòa và Mã căn: mỗi tòa một màu, giống sheet Phiếu */
    const rToa = [c('Tòa'), c(C_KHO_MACAN)].filter(Boolean).map(k => s.getRange(2, k, n, 1));
    const chuCotT = x => { let t = ''; while (x > 0) { const m = (x - 1) % 26; t = String.fromCharCode(65 + m) + t; x = Math.floor((x - 1) / 26); } return t; };
    if (c('Tòa')) Object.keys(MAU_TOA).forEach(t => luat.push(SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=UPPER(TRIM($' + chuCotT(c('Tòa')) + '2))="' + t + '"').setBackground(MAU_TOA[t][0]).setFontColor(MAU_TOA[t][1]).setRanges(rToa).build()));
    if (c(C_KHO_MACAN)) s.getRange(2, c(C_KHO_MACAN), n, 1).setNumberFormat('@').setFontWeight('bold');
    O_TICH.forEach(([cot]) => { if (c(cot)) s.getRange(2, c(cot), n, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build()).setHorizontalAlignment('center'); });
    if (c('Chưa nhận thẻ')) {   /* thẻ vừa cấp, chưa giao: cả dòng nền vàng (ô Tòa, Mã căn, Tình trạng giữ màu riêng) */
      const chuCot = x => { let t = ''; while (x > 0) { const m = (x - 1) % 26; t = String.fromCharCode(65 + m) + t; x = Math.floor((x - 1) / 26); } return t; };
      luat.push(SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=LOWER($' + chuCot(c('Chưa nhận thẻ')) + '2)="x"')
        .setBackground('#fff3b0').setRanges([s.getRange(2, 1, n, td.length)]).build());
    }
    s.setConditionalFormatRules(luat);
  }
  ['Tên cũ (gốc)', 'Căn cũ (gốc)'].forEach(t => { if (c(t)) s.getRange(1, c(t), n + 1, 1).setFontColor('#94a3b8'); });
}

/* ======================= TIỆN ÍCH ======================= */

function timPhieu(ma) {
  if (!ma) return null;
  const s = sheet(SH.PHIEU);
  if (s.getLastRow() < 2) return null;
  const o = s.getRange(2, 1, s.getLastRow() - 1, 1).createTextFinder(ma).matchEntireCell(true).matchCase(false).findNext();
  if (!o) return null;
  const v = s.getRange(o.getRow(), 1, 1, COT_PHIEU.length).getValues()[0];
  const r = {}; COT_PHIEU.forEach((k, i) => r[k] = v[i]);
  return { dong: o.getRow(), r: r };
}

/** Chuỗi người dùng nhập: bỏ ký tự điều khiển, cắt độ dài. */
function chu(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '').trim().slice(0, max || 200);
}
/** Ghi vào ô dưới dạng chữ: giữ số 0 đầu và chặn công thức (=, +, -, @). */
function txt(v) { v = String(v == null ? '' : v); return v ? "'" + v : ''; }

function chuanSdt(v) {
  let s = String(v || '').replace(/[\s.\-()]/g, '');
  if (/^\+?84\d{9}$/.test(s)) s = '0' + s.replace(/^\+?84/, '');
  return /^0\d{9}$/.test(s) ? s : '';
}

function dsBien(v) {
  const a = Array.isArray(v) ? v : String(v || '').split(/\n|;/);
  return a.map(b => chu(b, 40).toUpperCase()).filter(Boolean).slice(0, 10);
}

function chuanNgay(v) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || ''));
  if (!m) return '';
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  if (d.getMonth() !== +m[2] - 1) return '';
  return m[3] + '/' + m[2] + '/' + m[1];
}

function ngayGio(d) {
  return d instanceof Date ? Utilities.formatDate(d, TZ, 'HH:mm dd/MM/yyyy') : String(d || '');
}

function tien(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + 'đ'; }

function baoTelegram(text) {
  const p = PropertiesService.getScriptProperties();
  const token = p.getProperty('TELEGRAM_TOKEN'), chat = p.getProperty('TELEGRAM_CHAT_ID');
  if (!token || !chat) return;
  try {
    UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/sendMessage', {
      method: 'post', muteHttpExceptions: true,
      payload: { chat_id: chat, text: text.slice(0, 4000), disable_web_page_preview: 'true' }
    });
  } catch (e) { /* không chặn việc gửi phiếu nếu Telegram lỗi */ }
}

/** Chạy thử gửi tin Telegram sau khi đặt TELEGRAM_TOKEN và TELEGRAM_CHAT_ID. */
function thuTelegram() { baoTelegram('✅ Kết nối thành công: máy chủ đăng ký thẻ cư dân West Sky.'); }

/**
 * Tự lấy mã nhóm Telegram. Cách dùng:
 * 1) Đặt TELEGRAM_TOKEN trong Script properties.
 * 2) Thêm bot vào nhóm BQLTN, gõ /start trong nhóm.
 * 3) Chạy hàm này: nó tìm nhóm vừa nhắn, lưu TELEGRAM_CHAT_ID và gửi tin thử.
 */
function ketNoiTelegram() {
  const props = PropertiesService.getScriptProperties();
  const token = props.getProperty('TELEGRAM_TOKEN');
  if (!token) throw new Error('Chưa đặt TELEGRAM_TOKEN trong Script properties.');
  const res = UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/getUpdates', { muteHttpExceptions: true });
  const j = JSON.parse(res.getContentText() || '{}');
  if (!j.ok) throw new Error('Telegram báo lỗi: ' + (j.description || res.getResponseCode()) +
    '. Kiểm tra lại token; nếu bot đang dùng webhook thì không lấy mã nhóm theo cách này được.');
  const nhom = {}, rieng = [];
  (j.result || []).forEach(u => {
    const m = u.message || u.my_chat_member || u.channel_post || u.edited_message || {};
    const c = m.chat;
    if (c && (c.type === 'group' || c.type === 'supergroup')) nhom[c.id] = c.title;
    else if (c && c.type === 'private') rieng.push(c.first_name || c.username || c.id);
  });
  const ds = Object.keys(nhom);
  if (!ds.length) {
    const me = JSON.parse(UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/getMe', { muteHttpExceptions: true }).getContentText() || '{}');
    const ten = me.result ? '@' + me.result.username : 'bot';
    throw new Error('Token đúng (' + ten + ') nhưng bot chưa nhận tin nào từ nhóm' +
      (rieng.length ? ' (mới có tin nhắn riêng từ: ' + rieng.join(', ') + ')' : '') +
      '. Thêm ' + ten + ' vào nhóm BQLTN, gõ /start' + (me.result ? '@' + me.result.username : '') + ' trong nhóm rồi chạy lại.');
  }
  ds.forEach(id => Logger.log('Nhóm: ' + nhom[id] + ' – mã ' + id));
  const chon = ds[ds.length - 1];
  props.setProperty('TELEGRAM_CHAT_ID', chon);
  Logger.log('Đã lưu TELEGRAM_CHAT_ID = ' + chon + ' (' + nhom[chon] + ')');
  thuTelegram();
}
