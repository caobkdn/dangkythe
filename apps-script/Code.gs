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

const SH = { PHIEU: 'Phiếu', XE: 'Xe', CAN: 'Căn hộ', CH: 'Cấu hình', NK: 'Nhật ký', DS: 'Danh sách phiếu' };

const VIEC = {
  LAM_THE:  'Làm thẻ cư dân',
  GAN_XE:   'Gắn xe vào thẻ đang dùng',
  HUY_THE:  'Hủy thẻ cư dân',
  GUI_XE:   'Đăng ký gửi xe mới',
  DOI_XE:   'Thay đổi thông tin xe',
  NGUNG_XE: 'Ngừng gửi xe'
};
const TRANG_THAI = ['Mới', 'Đã tiếp nhận', 'Đang xử lý', 'Cần bổ sung', 'Hoàn thành', 'Từ chối'];
const TU_CACH = ['Chủ sở hữu', 'Người được ủy quyền', 'Người thuê'];
const LY_DO_THE = ['Làm thẻ lần đầu', 'Làm thêm thẻ', 'Thay thẻ bị mất', 'Thay thẻ bị hỏng'];
const LY_DO_HUY = ['Chuyển nhượng / chuyển đi', 'Hết hợp đồng thuê', 'Mất thẻ', 'Thẻ hỏng, không dùng nữa'];
const LOAI_XE = ['Ô tô (đỗ trong nhà)', 'Ô tô (đỗ ngoài trời)', 'Xe máy', 'Xe máy điện / xe đạp điện', 'Xe đạp'];

const COT_PHIEU = ['Mã phiếu', 'Thời gian gửi', 'Tòa', 'Căn', 'Họ tên', 'Số điện thoại', 'Tư cách',
  'Việc cần làm', 'Tóm tắt', 'Phí dự kiến', 'Ảnh', 'Trạng thái', 'Phản hồi cho cư dân',
  'Ghi chú nội bộ', 'Phí thực thu', 'Người xử lý', 'Cập nhật lúc', 'Chi tiết (JSON)',
  'Hình thức thanh toán', 'Báo đã chuyển khoản', 'Ảnh biên lai'];
const HTTT = ['Chuyển khoản', 'Tiền mặt tại VP CSKH'];
const COT_XE = ['Mã phiếu', 'Thời gian gửi', 'Tòa', 'Căn', 'Việc', 'Loại xe', 'Biển số', 'Thẻ gắn',
  'Ngày áp dụng', 'Ghi chú', 'Trạng thái'];
const COT_NK = ['Thời gian', 'Mã phiếu', 'Người xử lý', 'Nội dung'];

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
const MAX_ANH = 4;

/* ======================= CỔNG VÀO ======================= */

const CONG_KHAI = { boot: boot, guiPhieu: guiPhieu, traCuu: traCuu, baoDaCK: baoDaCK,
  qlDangNhap: qlDangNhap, qlDanhSach: qlDanhSach, qlCapNhat: qlCapNhat };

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
  taoSheet(SH.PHIEU, COT_PHIEU);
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
  lamDepPhieu();
  capNhatDanhSach();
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
  const s = bangTinh().getSheetByName(SH.CAN);
  if (s && s.getLastRow() > 1) {
    s.getRange(2, 1, s.getLastRow() - 1, 2).getDisplayValues().forEach(r => {
      const t = String(r[0]).trim().toUpperCase(), can = chuanCan(r[1]);
      if (t && can) (out[t] = out[t] || []).push(can);
    });
  }
  cache.put('dscan', JSON.stringify(out), 300);
  return out;
}

/** Chuẩn hóa số căn: bỏ tiền tố tòa, bỏ dấu; căn tầng 1–9 ghi thiếu số 0 đầu (102) được hiểu là 0102. */
function chuanCan(v) {
  const c = String(v || '').toUpperCase().replace(/\s/g, '').replace(/^W\d[-.]?/, '').replace(/[^0-9A-Z]/g, '');
  return /^\d{3}$/.test(c) ? '0' + c : c;
}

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
    viec: VIEC, tuCach: TU_CACH, lyDoThe: LY_DO_THE, lyDoHuy: LY_DO_HUY, loaiXe: LOAI_XE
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
  if (!canToa || !canToa.length) { if (!/^\d{2}[AB]?\d{2}$/.test(can)) loi('Số căn chưa đúng dạng, ví dụ 1205 hoặc 12A03.'); }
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
    ct.LAM_THE = { lyDo: lyDo, soThe: so, nguoiDung: nguoi, xeCu: x.ganXeCu ? bienCu : [] };
    tt.push('Làm ' + so + ' thẻ (' + lyDo.toLowerCase() + ')' + (phiLam ? ' – ' + tien(phiLam) : '') + (x.ganXeCu ? ', gắn xe cũ: ' + bienCu.join(', ') : ''));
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
    ct.DOI_XE = { bien: bien, noiDung: nd };
    tt.push('Đổi thông tin xe ' + bien + ': ' + nd);
    xe.push(['Thay đổi thông tin', '', bien, '', '', nd]);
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
    sheet(SH.PHIEU).appendRow(COT_PHIEU.map(k => dong[k]));
    if (xe.length) {
      const sx = sheet(SH.XE);
      sx.getRange(sx.getLastRow() + 1, 1, xe.length, COT_XE.length).setValues(
        xe.map(r => [ma, bay, toa, txt(can), r[0], r[1], txt(r[2]), txt(r[3]), r[4], txt(r[5]), 'Mới']));
    }
  } finally {
    lock.releaseLock();
  }
  cache.put(kSpam, String(dem + 1), 3600);

  baoTelegram('🆕 Phiếu đăng ký mới ' + ma + '\n' + toa + '-' + can + ' · ' + ten + ' (' + tuCach + ')\n' +
    tt.map(t => '• ' + t).join('\n') + (phi ? '\nPhí dự kiến: ' + tien(phi) + ' · ' + httt : '') +
    (anh.length ? '\nẢnh: ' + anh.length : '') +
    (c['Link trang quản lý'] ? '\n' + c['Link trang quản lý'] + '?ma=' + encodeURIComponent(ma) : ''));
  lamMoiDanhSach();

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
    ph: r['Phản hồi cho cư dân'], phi: r['Phí dự kiến'], phiThu: r['Phí thực thu'],
    capNhat: r['Cập nhật lúc'] ? ngayGio(r['Cập nhật lúc']) : '',
    httt: r['Hình thức thanh toán'] || '', baoCK: r['Báo đã chuyển khoản'] ? ngayGio(r['Báo đã chuyển khoản']) : ''
  };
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
  s.getRange(p.dong, COT_PHIEU.indexOf('Báo đã chuyển khoản') + 1).setValue(bay);
  if (link) s.getRange(p.dong, COT_PHIEU.indexOf('Ảnh biên lai') + 1).setValue(link);
  sheet(SH.NK).appendRow([bay, r['Mã phiếu'], 'Cư dân', 'Báo đã chuyển khoản' + (link ? ' (có ảnh biên lai)' : '')]);
  cache.put(k, '1', 300);
  const c = cauHinh();
  baoTelegram('💸 Cư dân báo ĐÃ CHUYỂN KHOẢN ' + r['Mã phiếu'] + '\n' + r['Tòa'] + '-' + r['Căn'] + ' · ' + r['Họ tên'] +
    '\nSố tiền: ' + tien(Number(r['Phí dự kiến']) || 0) + ' · nội dung: ' + r['Mã phiếu'] + (link ? '\nCó ảnh biên lai' : '') +
    '\n→ Đối soát tài khoản rồi ghi "Phí thực thu" trên trang quản lý.' +
    (c['Link trang quản lý'] ? '\n' + c['Link trang quản lý'] + '?ma=' + encodeURIComponent(r['Mã phiếu']) : ''));
  lamMoiDanhSach();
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
      bienLai: r['Ảnh biên lai'] || ''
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
  const s = sheet(SH.PHIEU);
  Object.keys(moi).forEach(k => s.getRange(p.dong, COT_PHIEU.indexOf(k) + 1).setValue(moi[k]));
  dongBoXe(p.r['Mã phiếu'], tt);
  const doi = [];
  if (tt !== p.r['Trạng thái']) doi.push('Trạng thái: ' + p.r['Trạng thái'] + ' → ' + tt);
  if (String(u.ph || '') !== String(p.r['Phản hồi cho cư dân'] || '')) doi.push('Sửa phản hồi cho cư dân');
  if (String(u.gc || '') !== String(p.r['Ghi chú nội bộ'] || '')) doi.push('Sửa ghi chú nội bộ');
  if (String(moi['Phí thực thu']) !== String(p.r['Phí thực thu'])) doi.push('Phí thực thu: ' + moi['Phí thực thu']);
  if (moi['Hình thức thanh toán'] && moi['Hình thức thanh toán'] !== p.r['Hình thức thanh toán']) doi.push('Hình thức thanh toán: ' + moi['Hình thức thanh toán']);
  sheet(SH.NK).appendRow([new Date(), p.r['Mã phiếu'], txt(nguoi), txt(doi.join('; ') || 'Lưu, không đổi')]);
  lamMoiDanhSach();
  return { ok: true };
}

/* ======================= TRANG TÍNH "DANH SÁCH PHIẾU" (CHỈ ĐỂ XEM) =======================
 * Dựng lại từ trang tính Phiếu sau mỗi lần có phiếu mới hoặc cập nhật. Mỗi việc một nhóm cột,
 * tô màu theo trạng thái và tình trạng thanh toán. Không sửa trực tiếp ở đây: sửa trên trang quản lý. */

const NHOM_DS = [
  { ten: 'CĂN HỘ', mau: '#14213d', nhat: '#d5dce8', cot: [['Tòa', 58], ['Căn', 66]] },
  { ten: 'PHIẾU', mau: '#1a5fad', nhat: '#dbe8f8', cot: [
    ['Mã phiếu', 190], ['Ngày gửi', 118], ['Họ tên', 150], ['Điện thoại', 102],
    ['Tư cách', 110], ['Việc cần làm', 150], ['Trạng thái', 108]] },
  { ten: 'LÀM THẺ', mau: '#1e7d4f', nhat: '#d9f0e3', cot: [['Số thẻ', 58], ['Lý do', 120], ['Người dùng thẻ', 150]] },
  { ten: 'GỬI XE THÁNG', mau: '#a8650a', nhat: '#fbe9cc', cot: [['Số xe', 54], ['Xe đăng ký mới (loại · biển số · thẻ gắn)', 300]] },
  { ten: 'GẮN XE / THAY ĐỔI / NGỪNG / HỦY', mau: '#7b3fb0', nhat: '#ecdff8', cot: [
    ['Gắn xe vào thẻ', 200], ['Thay đổi thông tin xe', 200], ['Ngừng gửi xe', 180], ['Hủy thẻ', 200]] },
  { ten: 'THANH TOÁN', mau: '#0f766e', nhat: '#d5efec', cot: [
    ['Phí dự kiến', 96], ['Hình thức', 120], ['Tình trạng thanh toán', 170], ['Phí thực thu', 96], ['Báo đã CK lúc', 118], ['Biên lai', 70]] },
  { ten: 'XỬ LÝ', mau: '#475569', nhat: '#e2e8f0', cot: [
    ['Phản hồi cho cư dân', 220], ['Ghi chú nội bộ', 180], ['Người xử lý', 100], ['Cập nhật lúc', 118], ['Ảnh giấy tờ', 90]] }
];
const MAU_TT = {
  'Mới': ['#fbeae8', '#c0392b'], 'Đã tiếp nhận': ['#dbe8f8', '#1a5fad'], 'Đang xử lý': ['#fdf3e1', '#a8650a'],
  'Cần bổ sung': ['#efe2fa', '#7b3fb0'], 'Hoàn thành': ['#e3f4ea', '#1e7d4f'], 'Từ chối': ['#eeeeee', '#666666']
};
const MAU_THANH_TOAN = {
  '✓ Đã thu': ['#e3f4ea', '#1e7d4f'], '💸 Báo đã CK – cần đối soát': ['#c0392b', '#ffffff'],
  '💵 Tiền mặt – chờ thu': ['#fdf3e1', '#a8650a'], '💳 Chờ chuyển khoản': ['#dbe8f8', '#1a5fad']
};
const TEN_NGAN_VIEC = { LAM_THE: 'Làm thẻ', GUI_XE: 'Gửi xe', GAN_XE: 'Gắn xe', DOI_XE: 'Đổi thông tin xe', NGUNG_XE: 'Ngừng gửi xe', HUY_THE: 'Hủy thẻ' };

function tinhTrangTT(r) {
  const phi = Number(r['Phí dự kiến']) || 0;
  if (!phi) return '';
  if (r['Phí thực thu'] !== '' && r['Phí thực thu'] != null) return '✓ Đã thu';
  if (r['Trạng thái'] === 'Từ chối') return '';
  if (r['Báo đã chuyển khoản']) return '💸 Báo đã CK – cần đối soát';
  if (r['Hình thức thanh toán'] === 'Tiền mặt tại VP CSKH') return '💵 Tiền mặt – chờ thu';
  return '💳 Chờ chuyển khoản';
}

/** Một dòng của Danh sách phiếu: [giá trị..., [link ảnh], link biên lai]. */
function dongDanhSach(r) {
  let ct = {}; try { ct = JSON.parse(r['Chi tiết (JSON)'] || '{}'); } catch (e) { /* để trống */ }
  const lt = ct.LAM_THE, gx = ct.GUI_XE || [], gn = ct.GAN_XE, dx = ct.DOI_XE, nx = ct.NGUNG_XE, ht = ct.HUY_THE;
  const viec = Object.keys(TEN_NGAN_VIEC).filter(k => ct[k]).map(k => TEN_NGAN_VIEC[k]).join(' · ') || String(r['Việc cần làm'] || '');
  const anh = String(r['Ảnh'] || '').split('\n').filter(Boolean);
  const v = [
    r['Tòa'], txt(r['Căn']), String(r['Mã phiếu']), r['Thời gian gửi'], txt(r['Họ tên']), txt(r['Số điện thoại']),
    r['Tư cách'], viec, r['Trạng thái'] || 'Mới',
    lt ? lt.soThe : '', lt ? lt.lyDo : '',
    lt ? (lt.nguoiDung || []).map((n, i) => 'Thẻ ' + (i + 1) + ': ' + (n || '–')).join('\n') +
         ((lt.xeCu || []).length ? '\nGắn xe cũ: ' + lt.xeCu.join(', ') : '') : '',
    gx.length || '', gx.map((x, i) => (i + 1) + '. ' + x.loai + ' · ' + x.bien + ' · thẻ ' + x.the + (x.ghiChu ? ' (' + x.ghiChu + ')' : '')).join('\n'),
    gn ? 'Thẻ ' + gn.maThe + ': ' + (gn.bien || []).join(', ') + (gn.ghiChu ? '\n' + gn.ghiChu : '') : '',
    dx ? dx.bien + ': ' + dx.noiDung : '',
    nx ? (nx.bien || []).join(', ') + '\ntừ ' + nx.ngay + (nx.maThe ? ' · thẻ ' + nx.maThe : '') : '',
    ht ? 'Thẻ ' + ht.maThe + ' · từ ' + ht.ngay + '\n' + ht.lyDo + (ht.coXe === 'Có' ? '\n(đang gắn xe)' : '') : '',
    Number(r['Phí dự kiến']) || '', Number(r['Phí dự kiến']) ? (r['Hình thức thanh toán'] || '') : '', tinhTrangTT(r),
    r['Phí thực thu'] === '' || r['Phí thực thu'] == null ? '' : Number(r['Phí thực thu']), r['Báo đã chuyển khoản'] || '', '',
    r['Phản hồi cho cư dân'] || '', r['Ghi chú nội bộ'] || '', r['Người xử lý'] || '', r['Cập nhật lúc'] || '', ''
  ];
  return { v: v.map(x => typeof x === 'string' && /^[=+\-@]/.test(x) ? "'" + x : x), anh: anh, bienLai: String(r['Ảnh biên lai'] || '') };
}

function capNhatDanhSach() {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { dungDanhSach(); doDongMoi(); } finally { lock.releaseLock(); }
}

/** Dòng mới ở trang tính Phiếu: giữ cao đều như các dòng cũ. */
function doDongMoi() {
  try { const sp = bangTinh().getSheetByName(SH.PHIEU); if (sp && sp.getLastRow() > 1) sp.setRowHeightsForced(2, sp.getLastRow() - 1, 22); }
  catch (e) { /* chỉ là định dạng */ }
}

function dungDanhSach() {
  const ss = bangTinh(), nguon = ss.getSheetByName(SH.PHIEU);
  if (!nguon) return;
  let sh = ss.getSheetByName(SH.DS);
  if (!sh) { sh = ss.insertSheet(SH.DS, 0); }
  const cot = [];
  NHOM_DS.forEach(g => g.cot.forEach(c => cot.push(c)));
  const n = cot.length, ci = ten => cot.findIndex(c => c[0] === ten) + 1;
  if (sh.getMaxColumns() < n) sh.insertColumnsAfter(sh.getMaxColumns(), n - sh.getMaxColumns());

  const tho = nguon.getLastRow() > 1 ? nguon.getRange(2, 1, nguon.getLastRow() - 1, COT_PHIEU.length).getValues() : [];
  const dong = tho.filter(v => v[0]).map(v => { const r = {}; COT_PHIEU.forEach((k, i) => r[k] = v[i]); return dongDanhSach(r); }).reverse();

  sh.clear();
  sh.setConditionalFormatRules([]);
  sh.getBandings().forEach(b => b.remove());
  if (sh.getFilter()) sh.getFilter().remove();
  sh.getRange(1, 1, Math.max(sh.getMaxRows(), 3), n).breakApart();

  /* hàng 1: tên nhóm; hàng 2: tên cột */
  let c0 = 1;
  NHOM_DS.forEach(g => {
    const r = sh.getRange(1, c0, 1, g.cot.length);
    r.merge().setValue(g.ten).setBackground(g.mau).setFontColor('#ffffff').setFontWeight('bold')
      .setHorizontalAlignment('center').setVerticalAlignment('middle');
    sh.getRange(2, c0, 1, g.cot.length).setValues([g.cot.map(c => c[0])]).setBackground(g.nhat)
      .setFontWeight('bold').setFontColor('#14213d').setWrap(true).setVerticalAlignment('middle').setHorizontalAlignment('center');
    c0 += g.cot.length;
  });
  sh.setRowHeight(1, 26); sh.setRowHeight(2, 38);
  cot.forEach((c, i) => sh.setColumnWidth(i + 1, c[1]));
  sh.setFrozenRows(2); sh.setFrozenColumns(2);

  const soDong = dong.length;
  if (soDong) {
    const vung = sh.getRange(3, 1, soDong, n);
    vung.setValues(dong.map(d => d.v));
    vung.setVerticalAlignment('top').setWrap(true).setFontSize(10);
    vung.applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, false, false);
    sh.getRange(3, ci('Mã phiếu'), soDong, 1).setFontFamily('Roboto Mono').setFontWeight('bold');
    ['Ngày gửi', 'Báo đã CK lúc', 'Cập nhật lúc'].forEach(t => sh.getRange(3, ci(t), soDong, 1).setNumberFormat('dd/MM/yyyy HH:mm'));
    ['Phí dự kiến', 'Phí thực thu'].forEach(t => sh.getRange(3, ci(t), soDong, 1).setNumberFormat('#,##0"đ"').setHorizontalAlignment('right'));
    ['Tòa', 'Căn', 'Số thẻ', 'Số xe', 'Trạng thái', 'Tình trạng thanh toán'].forEach(t =>
      sh.getRange(3, ci(t), soDong, 1).setHorizontalAlignment('center'));
    ['Số thẻ', 'Số xe', 'Trạng thái', 'Tình trạng thanh toán'].forEach(t => sh.getRange(3, ci(t), soDong, 1).setFontWeight('bold'));
    sh.getRange(3, ci('Căn'), soDong, 1).setNumberFormat('@');
    sh.getRange(3, ci('Điện thoại'), soDong, 1).setNumberFormat('@');

    /* ảnh giấy tờ và biên lai: chữ có gắn link */
    if (SpreadsheetApp.newRichTextValue) {
      const rt = (links, nhan) => {
        if (!links.length) return SpreadsheetApp.newRichTextValue().setText('').build();
        const phan = links.map((l, i) => nhan + (links.length > 1 ? ' ' + (i + 1) : ''));
        const b = SpreadsheetApp.newRichTextValue().setText(phan.join('\n'));
        let p = 0; phan.forEach((t, i) => { b.setLinkUrl(p, p + t.length, links[i]); p += t.length + 1; });
        return b.build();
      };
      sh.getRange(3, ci('Ảnh giấy tờ'), soDong, 1).setRichTextValues(dong.map(d => [rt(d.anh, 'Ảnh')]));
      sh.getRange(3, ci('Biên lai'), soDong, 1).setRichTextValues(dong.map(d => [rt(d.bienLai ? [d.bienLai] : [], 'Xem')]));
    }

    /* màu theo trạng thái và thanh toán */
    const luat = [];
    const mau = (cotTen, bang) => Object.keys(bang).forEach(k => luat.push(SpreadsheetApp.newConditionalFormatRule()
      .whenTextEqualTo(k).setBackground(bang[k][0]).setFontColor(bang[k][1]).setRanges([sh.getRange(3, ci(cotTen), soDong, 1)]).build()));
    mau('Trạng thái', MAU_TT);
    mau('Tình trạng thanh toán', MAU_THANH_TOAN);
    /* cả dòng nhạt màu khi phiếu đã xong hoặc bị từ chối */
    const chuCot = c => { let s = ''; while (c > 0) { const m = (c - 1) % 26; s = String.fromCharCode(65 + m) + s; c = Math.floor((c - 1) / 26); } return s; };
    const cTT = chuCot(ci('Trạng thái'));
    luat.push(SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=OR($' + cTT + '3="Hoàn thành",$' + cTT + '3="Từ chối")')
      .setFontColor('#8a94a6').setRanges([sh.getRange(3, 1, soDong, ci('Trạng thái') - 1), sh.getRange(3, ci('Trạng thái') + 1, soDong, n - ci('Trạng thái'))]).build());
    sh.setConditionalFormatRules(luat);
    sh.getRange(2, 1, soDong + 1, n).createFilter();
  }
  /* viền mảnh giữa các nhóm cột */
  c0 = 1;
  NHOM_DS.forEach(g => { sh.getRange(1, c0, soDong + 2, 1).setBorder(null, true, null, null, null, null, g.mau, SpreadsheetApp.BorderStyle.SOLID_MEDIUM); c0 += g.cot.length; });
  sh.getRange(2, 1, 1, n).setBorder(null, null, true, null, null, null, '#94a3b8', SpreadsheetApp.BorderStyle.SOLID);
  /* nhắc không sửa trực tiếp */
  let bv = sh.getProtections(SpreadsheetApp.ProtectionType.SHEET)[0];
  if (!bv) bv = sh.protect().setWarningOnly(true);
  bv.setDescription('Chỉ để xem. Riêng cột Trạng thái sửa được (tự ghi về trang tính Phiếu). Sửa nội dung khác trên trang quản lý.');
  /* cột Trạng thái: chọn từ danh sách, sửa ở đây sẽ ghi ngược về trang tính Phiếu */
  if (soDong) {
    const oTT = sh.getRange(3, ci('Trạng thái'), soDong, 1);
    oTT.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(TRANG_THAI, true).build());
    try { bv.setUnprotectedRanges([oTT]); } catch (e) { /* không bắt buộc */ }
  }
}

/* ======================= SỬA TRỰC TIẾP TRÊN GOOGLE SHEET =======================
 * Dự án Apps Script tạo riêng (không mở từ Sheet) nên hàm onEdit thường không chạy được:
 * cần trigger "Khi chỉnh sửa" cài bằng hàm caiTriggerSua (chạy một lần).
 *  - Sửa trang tính Phiếu (đổi Trạng thái hay ô bất kỳ): Danh sách phiếu tự dựng lại.
 *    Đổi Trạng thái thì ghi thêm Cập nhật lúc, đồng bộ sang trang tính Xe và ghi Nhật ký.
 *  - Đổi cột Trạng thái ngay trên Danh sách phiếu: ghi ngược về Phiếu rồi làm như trên. */

/** Chạy một lần (hoặc chạy lại nếu lỡ xóa): cài trigger khi sửa Google Sheet. */
function caiTriggerSua() {
  const ss = bangTinh();
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'khiSuaSheet').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('khiSuaSheet').forSpreadsheet(ss.getId()).onEdit().create();
  Logger.log('Đã cài trigger: sửa trang tính Phiếu hoặc cột Trạng thái của Danh sách phiếu sẽ tự đồng bộ.');
}

/** Đồng bộ trạng thái của một phiếu sang trang tính Xe. */
function dongBoXe(ma, tt) {
  const sx = sheet(SH.XE);
  if (sx.getLastRow() < 2) return;
  const mas = sx.getRange(2, 1, sx.getLastRow() - 1, 1).getValues();
  mas.forEach((m, i) => { if (String(m[0]) === String(ma)) sx.getRange(i + 2, COT_XE.length).setValue(tt); });
}

function khiSuaSheet(e) {
  try { xuLySua(e); } catch (err) { Logger.log('Lỗi đồng bộ khi sửa Sheet: ' + err); }
  lamMoiDanhSach();
}

function xuLySua(e) {
  if (!e || !e.range) return;
  const ten = e.range.getSheet().getName();
  const r0 = e.range.getRow(), r1 = r0 + e.range.getNumRows() - 1;
  const c0 = e.range.getColumn(), c1 = c0 + e.range.getNumColumns() - 1;
  const nguoi = (e.user && e.user.getEmail && e.user.getEmail()) || 'Sửa trên Google Sheet';
  const motO = r0 === r1 && c0 === c1;
  const sp = sheet(SH.PHIEU), cTT = COT_PHIEU.indexOf('Trạng thái') + 1, cLuc = COT_PHIEU.indexOf('Cập nhật lúc') + 1;

  const ghi = (dong, ma, cu, moi) => {
    if (TRANG_THAI.indexOf(moi) < 0 || cu === moi) return;
    sp.getRange(dong, cLuc).setValue(new Date());
    dongBoXe(ma, moi);
    sheet(SH.NK).appendRow([new Date(), ma, txt(nguoi), txt('Trạng thái: ' + (cu || '?') + ' → ' + moi + ' (sửa trên Sheet)')]);
  };

  if (ten === SH.PHIEU) {
    if (cTT < c0 || cTT > c1) return;
    const tu = Math.max(r0, 2);
    if (tu > r1) return;
    const v = sp.getRange(tu, 1, r1 - tu + 1, COT_PHIEU.length).getValues();
    v.forEach((row, i) => { if (row[0]) ghi(tu + i, row[0], motO ? e.oldValue : '', String(row[cTT - 1])); });
  } else if (ten === SH.DS) {
    const cot = []; NHOM_DS.forEach(g => g.cot.forEach(c => cot.push(c[0])));
    const dTT = cot.indexOf('Trạng thái') + 1, dMa = cot.indexOf('Mã phiếu') + 1;
    if (dTT < c0 || dTT > c1) return;
    const tu = Math.max(r0, 3);
    if (tu > r1) return;
    const sd = sheet(SH.DS);
    const ma = sd.getRange(tu, dMa, r1 - tu + 1, 1).getValues(), tt = sd.getRange(tu, dTT, r1 - tu + 1, 1).getValues();
    ma.forEach((m, i) => {
      const moi = String(tt[i][0]), p = timPhieu(String(m[0]));
      if (!p || TRANG_THAI.indexOf(moi) < 0) return;
      const cu = String(p.r['Trạng thái'] || '');
      if (cu === moi) return;
      sp.getRange(p.dong, cTT).setValue(moi);
      ghi(p.dong, p.r['Mã phiếu'], cu, moi);
    });
  }
}

/** Gọi sau mỗi thay đổi; lỗi định dạng không được làm hỏng việc chính. */
function lamMoiDanhSach() { try { capNhatDanhSach(); } catch (e) { Logger.log('Không dựng được Danh sách phiếu: ' + e); } }

/* ======================= TRANG TÍNH "PHIẾU" (DỮ LIỆU GỐC): CHỈ ĐỊNH DẠNG, KHÔNG ĐỔI CỘT =======================
 * Tô màu tiêu đề theo nhóm, cân cột, dòng cao đều, màu theo trạng thái / tòa / thanh toán, ẩn cột JSON.
 * Không chèn hàng hay cột, không sắp xếp: hệ thống đọc theo thứ tự cột và hàng 1 là tiêu đề. */
const NHOM_PHIEU = [
  { mau: '#1a5fad', cot: [['Mã phiếu', 180], ['Thời gian gửi', 120], ['Tòa', 50], ['Căn', 60]] },
  { mau: '#14213d', cot: [['Họ tên', 160], ['Số điện thoại', 105], ['Tư cách', 115]] },
  { mau: '#1e7d4f', cot: [['Việc cần làm', 170], ['Tóm tắt', 300], ['Phí dự kiến', 95], ['Ảnh', 70]] },
  { mau: '#7b3fb0', cot: [['Trạng thái', 110], ['Phản hồi cho cư dân', 220], ['Ghi chú nội bộ', 180], ['Phí thực thu', 95],
    ['Người xử lý', 105], ['Cập nhật lúc', 120]] },
  { mau: '#94a3b8', cot: [['Chi tiết (JSON)', 80]] },
  { mau: '#0f766e', cot: [['Hình thức thanh toán', 140], ['Báo đã chuyển khoản', 125], ['Ảnh biên lai', 90]] }
];
const MAU_TOA = { W1: ['#dbe8f8', '#1a5fad'], W2: ['#e3f4ea', '#1e7d4f'], W3: ['#fdf3e1', '#a8650a'], W4: ['#efe2fa', '#7b3fb0'] };

function lamDepPhieu() {
  const sp = bangTinh().getSheetByName(SH.PHIEU);
  if (!sp) return;
  const n = COT_PHIEU.length, ci = t => COT_PHIEU.indexOf(t) + 1;
  const soDong = Math.max(sp.getMaxRows() - 1, 1), cuoi = Math.max(sp.getLastRow() - 1, 1);
  /* tiêu đề: mỗi nhóm một màu, chữ trắng */
  NHOM_PHIEU.forEach(g => g.cot.forEach(c => {
    const k = ci(c[0]); if (k < 1) return;
    sp.getRange(1, k).setBackground(g.mau);
    sp.setColumnWidth(k, c[1]);
  }));
  sp.getRange(1, 1, 1, n).setFontColor('#ffffff').setFontWeight('bold').setWrap(true)
    .setHorizontalAlignment('center').setVerticalAlignment('middle');
  sp.getRange(1, ci('Trạng thái')).setBackground('#c0392b');
  sp.setRowHeight(1, 40);
  sp.setFrozenRows(1); sp.setFrozenColumns(ci('Căn'));
  /* thân bảng: chữ 10, canh trên (ô nhiều dòng vẫn đọc trọn dòng đầu), dòng cao đều, xen kẽ trắng / xám nhạt */
  const than = sp.getRange(2, 1, soDong, n);
  than.setFontSize(10).setVerticalAlignment('top').setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP).setFontColor('#1f2937');
  sp.getBandings().forEach(b => b.remove());
  than.applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, false, false);
  if (sp.getLastRow() > 1) sp.setRowHeightsForced(2, cuoi, 22);
  sp.getRange(2, ci('Mã phiếu'), soDong, 1).setFontFamily('Roboto Mono').setFontWeight('bold').setFontColor('#14213d');
  ['Thời gian gửi', 'Cập nhật lúc', 'Báo đã chuyển khoản'].forEach(t => sp.getRange(2, ci(t), soDong, 1).setNumberFormat('dd/MM/yyyy HH:mm').setHorizontalAlignment('center'));
  ['Phí dự kiến', 'Phí thực thu'].forEach(t => sp.getRange(2, ci(t), soDong, 1).setNumberFormat('#,##0"đ"').setHorizontalAlignment('right'));
  ['Tòa', 'Căn', 'Trạng thái', 'Hình thức thanh toán'].forEach(t => sp.getRange(2, ci(t), soDong, 1).setHorizontalAlignment('center'));
  ['Tòa', 'Trạng thái', 'Phí thực thu'].forEach(t => sp.getRange(2, ci(t), soDong, 1).setFontWeight('bold'));
  /* ranh giới giữa các nhóm cột */
  NHOM_PHIEU.forEach(g => { const k = ci(g.cot[0][0]); if (k > 1) sp.getRange(1, k, soDong + 1, 1)
    .setBorder(null, true, null, null, null, null, g.mau, SpreadsheetApp.BorderStyle.SOLID_MEDIUM); });
  sp.hideColumns(ci('Chi tiết (JSON)'));
  /* màu theo nội dung */
  const chuCot = c => { let x = ''; while (c > 0) { const m = (c - 1) % 26; x = String.fromCharCode(65 + m) + x; c = Math.floor((c - 1) / 26); } return x; };
  const o = t => sp.getRange(2, ci(t), soDong, 1), luat = [];
  const theoChu = (t, bang) => Object.keys(bang).forEach(k => luat.push(SpreadsheetApp.newConditionalFormatRule()
    .whenTextEqualTo(k).setBackground(bang[k][0]).setFontColor(bang[k][1]).setRanges([o(t)]).build()));
  const cTT = chuCot(ci('Trạng thái')), cThu = chuCot(ci('Phí thực thu')), cCK = chuCot(ci('Báo đã chuyển khoản')), cPhi = chuCot(ci('Phí dự kiến'));
  /* phiếu đã xong / từ chối: cả dòng chữ xám, để phiếu còn tồn nổi lên */
  luat.push(SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=OR($' + cTT + '2="Hoàn thành",$' + cTT + '2="Từ chối")')
    .setFontColor('#9aa3b2').setRanges([sp.getRange(2, 1, soDong, ci('Trạng thái') - 1), sp.getRange(2, ci('Trạng thái') + 1, soDong, n - ci('Trạng thái'))]).build());
  theoChu('Trạng thái', MAU_TT);
  theoChu('Tòa', MAU_TOA);
  /* thanh toán: báo đã CK mà chưa ghi phí thực thu → đỏ (cần đối soát); đã thu → xanh */
  luat.push(SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=AND($' + cCK + '2<>"",$' + cThu + '2="",$' + cTT + '2<>"Từ chối")')
    .setBackground('#c0392b').setFontColor('#ffffff').setRanges([o('Báo đã chuyển khoản')]).build());
  luat.push(SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=$' + cThu + '2<>""')
    .setBackground('#e3f4ea').setFontColor('#1e7d4f').setRanges([o('Phí thực thu')]).build());
  luat.push(SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=AND(N($' + cPhi + '2)>0,$' + cThu + '2="",$' + cTT + '2<>"Từ chối")')
    .setBackground('#fdf3e1').setFontColor('#a8650a').setRanges([o('Phí dự kiến')]).build());
  theoChu('Hình thức thanh toán', { 'Chuyển khoản': ['#dbe8f8', '#1a5fad'], 'Tiền mặt tại VP CSKH': ['#fdf3e1', '#a8650a'] });
  sp.setConditionalFormatRules(luat);
}

/** Trang tính Xe: tô màu cột Việc và Trạng thái, cố định tiêu đề, cân độ rộng cột. */
function lamDepXe() {
  const sx = bangTinh().getSheetByName(SH.XE);
  if (!sx) return;
  const rong = [190, 118, 46, 62, 150, 210, 110, 140, 100, 200, 100];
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
    .setBackground(MAU_TT[k][0]).setFontColor(MAU_TT[k][1]).setRanges([sx.getRange(2, 11, n, 1)]).build()));
  sx.setConditionalFormatRules(luat);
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
