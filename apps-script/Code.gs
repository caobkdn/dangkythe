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

const SH = { PHIEU: 'Phiếu', XE: 'Xe', CAN: 'Căn hộ', CH: 'Cấu hình', NK: 'Nhật ký' };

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
  /* đồng bộ trạng thái sang trang tính Xe */
  const sx = sheet(SH.XE);
  if (sx.getLastRow() > 1) {
    const mas = sx.getRange(2, 1, sx.getLastRow() - 1, 1).getValues();
    mas.forEach((m, i) => { if (String(m[0]) === p.r['Mã phiếu']) sx.getRange(i + 2, COT_XE.length).setValue(tt); });
  }
  const doi = [];
  if (tt !== p.r['Trạng thái']) doi.push('Trạng thái: ' + p.r['Trạng thái'] + ' → ' + tt);
  if (String(u.ph || '') !== String(p.r['Phản hồi cho cư dân'] || '')) doi.push('Sửa phản hồi cho cư dân');
  if (String(u.gc || '') !== String(p.r['Ghi chú nội bộ'] || '')) doi.push('Sửa ghi chú nội bộ');
  if (String(moi['Phí thực thu']) !== String(p.r['Phí thực thu'])) doi.push('Phí thực thu: ' + moi['Phí thực thu']);
  if (moi['Hình thức thanh toán'] && moi['Hình thức thanh toán'] !== p.r['Hình thức thanh toán']) doi.push('Hình thức thanh toán: ' + moi['Hình thức thanh toán']);
  sheet(SH.NK).appendRow([new Date(), p.r['Mã phiếu'], txt(nguoi), txt(doi.join('; ') || 'Lưu, không đổi')]);
  return { ok: true };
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
