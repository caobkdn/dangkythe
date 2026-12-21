const assert = require('assert');
const { makeEnv } = require('./gas-mock');
let pass = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('✓', name); } catch (e) { console.log('✗', name, '\n   ', e.message); process.exitCode = 1; } };
const post = (env, fn, args) => JSON.parse(env.doPost({ postData: { contents: JSON.stringify({ fn, args }) } }).s);

const env = makeEnv();
env.caiDat();
env._props.TELEGRAM_TOKEN = 'TK'; env._props.TELEGRAM_CHAT_ID = '-100';
// danh sách căn W1 thử
const can = env._sheets['Căn hộ'];
['1205', '12A03', '0205'].forEach(c => can.appendRow(['W1', "'" + c]));

const coBan = () => ({ toa: 'W1', can: '1205', ten: 'Nguyễn Văn An', sdt: '0905 123 456', tuCach: 'Người thuê',
  viec: [], camKet: [true, true, true], anh: [] });

t('caiDat tạo đủ trang tính và mật khẩu', () => {
  ['Phiếu', 'Xe', 'Căn hộ', 'Cấu hình', 'Nhật ký'].forEach(n => assert(env._sheets[n], n));
  assert(env._props.ADMIN_KEY && env._props.ADMIN_KEY.length >= 8);
  assert.strictEqual(env._sheets['Cấu hình'].rows.length, 1 + 15);
});

t('boot trả cấu hình và danh sách căn', () => {
  const r = post(env, 'boot', []);
  assert(r.ok, r.error);
  assert.deepStrictEqual(r.data.toaMo, ['W1', 'W2', 'W3', 'W4']);
  assert.deepStrictEqual(r.data.can.W1, ['1205', '12A03', '0205']);
  assert.strictEqual(r.data.phiThe, 100000);
});

t('hàm lạ bị chặn', () => {
  const r = post(env, 'caiDat', []);
  assert(!r.ok && /không hợp lệ/.test(r.error));
});

t('thiếu việc → báo lỗi', () => {
  const r = post(env, 'guiPhieu', [coBan()]);
  assert(!r.ok && /ít nhất một việc/.test(r.error));
});

t('căn không có trong danh sách → báo lỗi', () => {
  const d = Object.assign(coBan(), { can: '9999', viec: ['GAN_XE'], ganXe: { maThe: 'W1.0048', bien: ['75A-123.45'] } });
  const r = post(env, 'guiPhieu', [d]);
  assert(!r.ok && /Không có căn 9999/.test(r.error), r.error);
});

t('chưa tích đủ 3 ô xác nhận → báo lỗi', () => {
  const d = Object.assign(coBan(), { camKet: [true, false, true], viec: ['GAN_XE'], ganXe: { maThe: 'W1.0048', bien: ['75A-123.45'] } });
  assert(/3 ô xác nhận/.test(post(env, 'guiPhieu', [d]).error));
});

let ma1;
t('phiếu nhiều việc: làm thẻ lần đầu 2 thẻ + gửi xe mới + ảnh', () => {
  const d = Object.assign(coBan(), {
    viec: ['LAM_THE', 'GUI_XE'],
    lamThe: { lyDo: 'Làm thẻ lần đầu', soThe: 2, nguoiDung: ['An', 'Bình'], ganXeCu: false },
    guiXe: [{ loai: 'Xe máy', bien: '75b1-678.90', the: 'Thẻ mới', ghiChu: 'màu đỏ' },
            { loai: 'Xe đạp', bien: 'Xe đạp xanh', the: 'Thẻ mới', ghiChu: '' }],
    anh: ['data:image/jpeg;base64,' + Buffer.from('anh').toString('base64')], thanhToan: 'Chuyển khoản'
  });
  const r = post(env, 'guiPhieu', [d]);
  assert(r.ok, r.error);
  ma1 = r.data.ma;
  assert(/^W1\.1205-T\d{4}-001-[A-Z2-9]{3}$/.test(ma1), ma1);
  assert.strictEqual(r.data.phi, 2 * 100000 + 80000 + 60000, 'thẻ đồng giá 100.000đ + xe máy 80.000đ + xe đạp 60.000đ');
  const p = env._sheets['Phiếu'].rows[1];
  assert.strictEqual(p[5], '0905123456', 'giữ số 0 đầu SĐT');
  assert.strictEqual(p[3], '1205');
  assert.strictEqual(env._sheets['Xe'].rows.length, 3);
  assert.strictEqual(env._sheets['Xe'].rows[1][6], '75B1-678.90');
  assert.strictEqual(env._files.length, 1);
  const hp = env._sheets['Phiếu'].rows[0], cp = k => hp.indexOf(k);
  assert(/drive\.google\.com/.test(p[cp('Ảnh')]));
  assert.strictEqual(p[cp('Số thẻ')], 2); assert.strictEqual(p[cp('Lý do làm thẻ')], 'Làm thẻ lần đầu');
  assert.strictEqual(p[cp('Số xe')], 2); assert(/1\. Xe máy · 75B1-678\.90 · thẻ Thẻ mới/.test(p[cp('Xe đăng ký mới')]));
  assert.strictEqual(p[cp('Tình trạng thanh toán')], '💳 Chờ chuyển khoản');
  assert.strictEqual(p[cp('Trạng thái')], 'Mới');
  assert.strictEqual(env._fetches.length, 1, 'đã báo Telegram');
  assert(/Phiếu đăng ký mới/.test(env._fetches[0].o.payload.text));
});

t('mã căn 0205 giữ số 0 đầu', () => {
  const d = Object.assign(coBan(), { can: '0205', viec: ['NGUNG_XE'], ngungXe: { bien: ['75A-111.11'], ngay: '2026-12-20' } });
  const r = post(env, 'guiPhieu', [d]);
  assert(r.ok, r.error);
  assert.strictEqual(env._sheets['Phiếu'].rows[2][3], '0205');
  assert(/-002-/.test(r.data.ma));
});

t('chặn công thức trong ô (=, +, -, @)', () => {
  const d = Object.assign(coBan(), { ten: '=HYPERLINK("x")', viec: ['DOI_XE'], doiXe: { bien: '75A-1', noiDung: '+đổi sang xe mới' } });
  const r = post(env, 'guiPhieu', [d]);
  assert(r.ok, r.error);
  const p = env._sheets['Phiếu'].rows[3];
  assert.strictEqual(p[4], '=HYPERLINK("x")', 'ghi dạng chữ, không thành công thức');
});

t('hủy thẻ lý do khác + ngày sai định dạng', () => {
  const d = Object.assign(coBan(), { viec: ['HUY_THE'], huyThe: { maThe: 'W1.0048', lyDo: 'Khác', lyDoKhac: 'Đổi chủ', ngay: '2026-02-31', coXe: 'Không' } });
  assert(/ngày hủy/.test(post(env, 'guiPhieu', [d]).error));
  d.huyThe.ngay = '2026-12-31';
  const r = post(env, 'guiPhieu', [d]);
  assert(r.ok, r.error);
  assert(/Khác: Đổi chủ/.test(r.data.tomTat[0]));
});

t('chống gửi dồn: quá 5 phiếu/giờ/SĐT', () => {
  const d = Object.assign(coBan(), { viec: ['GAN_XE'], ganXe: { maThe: 'W1.0048', bien: ['75A-123.45'] } });
  const r1 = post(env, 'guiPhieu', [d]);   // phiếu thứ 5 của SĐT này
  assert(r1.ok, r1.error);
  const r2 = post(env, 'guiPhieu', [d]);
  assert(!r2.ok && /nhiều phiếu/.test(r2.error));
});

t('tra cứu cần đúng 4 số cuối SĐT', () => {
  assert.strictEqual(post(env, 'traCuu', [ma1, '0000']).data.timThay, false);
  const r = post(env, 'traCuu', [ma1.toLowerCase(), '3456']);
  assert(r.ok && r.data.timThay, JSON.stringify(r));
  assert.strictEqual(r.data.tt, 'Mới');
  assert(!('sdt' in r.data) && !('ten' in r.data), 'không lộ SĐT, họ tên');
});

t('tra cứu sai 5 lần thì khóa', () => {
  for (let i = 0; i < 5; i++) post(env, 'traCuu', ['W1-T0000-999-AAA', '1111']);
  assert(/quá nhiều lần/.test(post(env, 'traCuu', ['W1-T0000-999-AAA', '1111']).error));
});

t('quản lý: sai mật khẩu bị từ chối', () => {
  assert(/Sai mật khẩu/.test(post(env, 'qlDanhSach', ['sai']).error));
});

t('quản lý: danh sách, cập nhật, đồng bộ trang Xe, nhật ký, cư dân thấy phản hồi', () => {
  const k = env._props.ADMIN_KEY;
  const ds = post(env, 'qlDanhSach', [k]);
  assert(ds.ok, ds.error);
  assert.strictEqual(ds.data[ds.data.length - 1].ma, ma1, 'mới nhất lên đầu');
  assert.strictEqual(ds.data.find(p => p.ma === ma1).ct.LAM_THE.soThe, 2);
  assert(/Vui lòng ghi tên/.test(post(env, 'qlCapNhat', [k, ma1, { tt: 'Đã hoàn thành' }]).error));
  const u = post(env, 'qlCapNhat', [k, ma1, { tt: 'Đã hoàn thành', ph: 'Mời nhận thẻ', gc: 'nội bộ', phiThu: '100000', nguoi: 'Lan' }]);
  assert(u.ok, u.error);
  assert(env._sheets['Xe'].rows.slice(1, 3).every(r => r[10] === 'Đã hoàn thành'));
  assert.strictEqual(env._sheets['Nhật ký'].rows.length, 2);
  const r = post(env, 'traCuu', [ma1, '3456']).data;
  assert.strictEqual(r.tt, 'Đã hoàn thành'); assert.strictEqual(r.ph, 'Mời nhận thẻ'); assert.strictEqual(r.phiThu, 100000);
  assert(!('gc' in r), 'ghi chú nội bộ không lộ ra');
});

t('quản lý: sai mật khẩu 10 lần thì khóa 15 phút', () => {
  for (let i = 0; i < 10; i++) post(env, 'qlDangNhap', ['x']);
  assert(/tạm khóa/.test(post(env, 'qlDangNhap', [env._props.ADMIN_KEY]).error));
});

t('tòa chưa có danh sách căn: nhận đúng dạng, chặn sai dạng', () => {
  const e2 = makeEnv(); e2.caiDat();
  const d = Object.assign(coBan(), { toa: 'W3', can: '12A07', sdt: '0911222333', viec: ['GAN_XE'], ganXe: { maThe: 'W3.1', bien: ['75A-1'] } });
  assert(post(e2, 'guiPhieu', [d]).ok);
  d.can = 'abc';
  assert(/chưa đúng dạng/.test(post(e2, 'guiPhieu', [d]).error));
});

t('căn tầng 1–9 ghi thiếu số 0 (205) được hiểu là 0205', () => {
  const d = Object.assign(coBan(), { can: '205', sdt: '0977000111', viec: ['GAN_XE'], ganXe: { maThe: 'W1.1', bien: ['75A-1'] } });
  const r = post(env, 'guiPhieu', [d]); assert(r.ok, r.error);
  assert.strictEqual(env._sheets['Phiếu'].rows.slice(-1)[0][3], '0205');
  const e3 = makeEnv(); e3.caiDat(); e3._sheets['Căn hộ'].appendRow(['W1', 102]);   // BQLTN gõ 102 dạng số
  assert.deepStrictEqual(post(e3, 'boot', []).data.can.W1, ['0102']);
  assert(post(e3, 'guiPhieu', [Object.assign({}, d, { can: 'W1.01.02' })]).ok);
});

t('phí ô tô trong nhà: W2, W3 700.000đ; W1, W4 1.000.000đ', () => {
  const b = post(env, 'boot', []).data;
  assert.strictEqual(b.phiXe.W1['Ô tô (đỗ trong nhà)'], 1000000);
  assert.strictEqual(b.phiXe.W2['Ô tô (đỗ trong nhà)'], 700000);
  assert.strictEqual(b.phiXe.W3['Ô tô (đỗ trong nhà)'], 700000);
  assert.strictEqual(b.phiXe.W4['Xe máy điện / xe đạp điện'], 120000);
  const e4 = makeEnv(); e4.caiDat();
  const d = { toa: 'W2', can: '0801', ten: 'Trần Văn B', sdt: '0933000111', tuCach: 'Người thuê', camKet: [true, true, true], thanhToan: 'Tiền mặt tại VP CSKH',
    viec: ['GUI_XE'], guiXe: [{ loai: 'Ô tô (đỗ trong nhà)', bien: '75A-111.11', the: 'W2.1' }, { loai: 'Ô tô (đỗ ngoài trời)', bien: '75A-222.22', the: 'W2.1' }] };
  const r = post(e4, 'guiPhieu', [d]); assert(r.ok, r.error);
  assert.strictEqual(r.data.phi, 700000 + 500000);
  assert(/700\.000đ\/tháng/.test(r.data.tomTat[0]), r.data.tomTat[0]);
});

t('thanh toán: bắt chọn hình thức khi có phí; cư dân báo đã chuyển khoản; BQLTN thấy để đối soát', () => {
  const e5 = makeEnv(); e5.caiDat(); e5._props.TELEGRAM_TOKEN = 'TK'; e5._props.TELEGRAM_CHAT_ID = '-1'; e5._props.ADMIN_KEY = 'k12345678';
  const d = { toa: 'W1', can: '0305', ten: 'Lê Thị C', sdt: '0955000222', tuCach: 'Chủ sở hữu', camKet: [true, true, true],
    viec: ['LAM_THE'], lamThe: { lyDo: 'Làm thêm thẻ', soThe: 1 } };
  assert(/hình thức thanh toán/.test(post(e5, 'guiPhieu', [d]).error));
  d.thanhToan = 'Chuyển khoản';
  const r = post(e5, 'guiPhieu', [d]); assert(r.ok, r.error); assert.strictEqual(r.data.httt, 'Chuyển khoản');
  assert(/Chuyển khoản/.test(e5._fetches.slice(-1)[0].o.payload.text));
  assert(/Không tìm thấy/.test(post(e5, 'baoDaCK', [r.data.ma, '0000']).error));
  const b = post(e5, 'baoDaCK', [r.data.ma, '0222', 'data:image/jpeg;base64,' + Buffer.from('bl').toString('base64')]);
  assert(b.ok, b.error);
  assert(/ĐÃ CHUYỂN KHOẢN/.test(e5._fetches.slice(-1)[0].o.payload.text));
  assert(/Đã ghi nhận/.test(post(e5, 'baoDaCK', [r.data.ma, '0222']).error), 'chống bấm lặp');
  assert(post(e5, 'traCuu', [r.data.ma, '0222']).data.baoCK);
  const ql = post(e5, 'qlDanhSach', ['k12345678']).data[0];
  assert.strictEqual(ql.httt, 'Chuyển khoản'); assert(ql.baoCK); assert(/bien-lai/.test(ql.bienLai));
  assert(post(e5, 'qlCapNhat', ['k12345678', r.data.ma, { tt: 'Đã chuyển BPKT', phiThu: 100000, nguoi: 'Lan', httt: 'Tiền mặt tại VP CSKH' }]).ok);
  assert.strictEqual(post(e5, 'traCuu', [r.data.ma, '0222']).data.httt, 'Tiền mặt tại VP CSKH');
  assert(post(e5, 'baoDaCK', [r.data.ma, '0222']).data.daThu, 'đã thu thì không cần báo nữa');
  // phiếu không có phí thì không bắt chọn
  assert(post(e5, 'guiPhieu', [Object.assign({}, d, { thanhToan: '', viec: ['GAN_XE'], ganXe: { maThe: 'W1.2', bien: ['75A-1'] } })]).ok);
});

t('chuyển trang tính Phiếu cấu trúc cũ sang cột tách sẵn, có sao lưu, xóa Danh sách phiếu', () => {
  const e6 = makeEnv(); e6.caiDat();
  const CU = ['Mã phiếu', 'Thời gian gửi', 'Tòa', 'Căn', 'Họ tên', 'Số điện thoại', 'Tư cách',
    'Việc cần làm', 'Tóm tắt', 'Phí dự kiến', 'Ảnh', 'Trạng thái', 'Phản hồi cho cư dân',
    'Ghi chú nội bộ', 'Phí thực thu', 'Người xử lý', 'Cập nhật lúc', 'Chi tiết (JSON)',
    'Hình thức thanh toán', 'Báo đã chuyển khoản', 'Ảnh biên lai'];
  const ct = { LAM_THE: { lyDo: 'Làm thêm thẻ', soThe: 1, nguoiDung: ['Lan'] }, HUY_THE: { maThe: 'W2.9', ngay: '01/01/2027', lyDo: 'Mất thẻ', coXe: 'Có' } };
  const s6 = e6._sheets['Phiếu'];
  s6.rows = [CU, ['W2.0102-T1220-001-ABC', new Date(), 'W2', '0102', 'Chị Hoa', '0905000111', 'Người thuê', 'Làm thẻ cư dân', 'Làm 1 thẻ',
    100000, 'https://drive.google.com/x', 'Đang xử lý', 'Đã nhận', 'gọi lại', '', 'Lan', '', JSON.stringify(ct), 'Tiền mặt tại VP CSKH', '', '']];
  e6._sheets['Danh sách phiếu'] = s6.constructor ? new s6.constructor('Danh sách phiếu') : {};
  e6.caiDat();
  const hd = e6._sheets['Phiếu'].rows[0], r = e6._sheets['Phiếu'].rows[1], c = k => hd.indexOf(k);
  assert.strictEqual(hd.length, 31); assert.strictEqual(hd[8], 'Trạng thái');
  assert.strictEqual(r[c('Căn')], '0102', 'giữ số 0 đầu'); assert.strictEqual(r[c('Số điện thoại')], '0905000111');
  assert.strictEqual(r[c('Trạng thái')], 'Đã chuyển BPKT'); assert.strictEqual(r[c('Phản hồi cho cư dân')], 'Đã nhận');
  assert.strictEqual(r[c('Số thẻ')], 1); assert.strictEqual(r[c('Người dùng thẻ')], 'Thẻ 1: Lan');
  assert(/Thẻ W2\.9 · từ 01\/01\/2027 · Mất thẻ \(đang gắn xe\)/.test(r[c('Hủy thẻ')]));
  assert.strictEqual(r[c('Tình trạng thanh toán')], '💵 Tiền mặt – chờ thu');
  assert.strictEqual(r[c('Ảnh')], 'https://drive.google.com/x');
  const bk = Object.keys(e6._sheets).find(n => /^Phiếu \(bản cũ/.test(n));
  assert(bk && e6._sheets[bk].hidden, 'có bản sao lưu ẩn'); assert.strictEqual(e6._sheets[bk].rows[0][8], 'Tóm tắt');
  assert(!e6._sheets['Danh sách phiếu'], 'đã xóa Danh sách phiếu');
  const tra = post(e6, 'traCuu', ['W2.0102-T1220-001-ABC', '0111']).data;
  assert.strictEqual(tra.tt, 'Đã chuyển BPKT'); assert.strictEqual(tra.tomTat, 'Làm 1 thẻ');
  e6.caiDat(); assert.strictEqual(Object.keys(e6._sheets).filter(n => /bản cũ/.test(n)).length, 1, 'chạy lại không chuyển lần nữa');
});

t('mã phiếu có tòa + căn, vừa 25 ký tự nội dung VietQR', () => {
  const e7 = makeEnv(); e7.caiDat();
  const d = { toa: 'W3', can: '12A07', ten: 'Võ Văn D', sdt: '0977111222', tuCach: 'Chủ sở hữu', camKet: [true, true, true],
    viec: ['GAN_XE'], ganXe: { maThe: 'W3.1', bien: ['75A-1'] } };
  const r = post(e7, 'guiPhieu', [d]); assert(r.ok, r.error);
  assert(/^W3\.12A07-T\d{4}-001-[A-Z2-9]{3}$/.test(r.data.ma), r.data.ma);
  assert(r.data.ma.length <= 25, r.data.ma.length);
  d.can = '408'; const r2 = post(e7, 'guiPhieu', [d]); assert(/^W3\.0408-T\d{4}-002-/.test(r2.data.ma), r2.data.ma);
  assert(post(e7, 'traCuu', [r2.data.ma.toLowerCase(), '1222']).data.timThay);
});

/* sửa trực tiếp trên Google Sheet (trigger khi chỉnh sửa) */
const suKien = (ten, dong, cot, cu) => ({ range: { getSheet: () => ({ getName: () => ten }), getRow: () => dong, getNumRows: () => 1,
  getColumn: () => cot, getNumColumns: () => 1 }, oldValue: cu, user: { getEmail: () => 'lan@x' } });

t('caiDat cài trigger khi sửa Sheet, chạy lại không bị trùng', () => {
  env.caiTriggerSua(); env.caiTriggerSua();
  const tr = env._triggers.filter(x => x.fn === 'khiSuaSheet');
  assert.strictEqual(tr.length, 1); assert.strictEqual(tr[0].id, 'SS1');
});

t('đổi Trạng thái / Phí thực thu trên trang tính Phiếu: Xe, Nhật ký, tình trạng thanh toán cùng cập nhật', () => {
  const sp = env._sheets['Phiếu'], hd = sp.rows[0], c = k => hd.indexOf(k);
  const i = sp.rows.findIndex(r => r[0] === ma1);
  const nk = env._sheets['Nhật ký'].rows.length;
  sp.rows[i][c('Trạng thái')] = 'Đã tiếp nhận';
  env.khiSuaSheet(suKien('Phiếu', i + 1, c('Trạng thái') + 1, 'Đã hoàn thành'));
  assert(env._sheets['Xe'].rows.filter(r => r[0] === ma1).every(r => r[10] === 'Đã tiếp nhận'), 'đồng bộ Xe');
  assert.strictEqual(env._sheets['Nhật ký'].rows.length, nk + 1);
  assert(/Đã hoàn thành → Đã tiếp nhận \(sửa trên Sheet\)/.test(env._sheets['Nhật ký'].rows.slice(-1)[0][3]));
  assert.strictEqual(Object.prototype.toString.call(sp.rows[i][c('Cập nhật lúc')]), '[object Date]');
  sp.rows[i][c('Phí thực thu')] = '';
  env.khiSuaSheet(suKien('Phiếu', i + 1, c('Phí thực thu') + 1, '100000'));
  assert.strictEqual(sp.rows[i][c('Tình trạng thanh toán')], '💳 Chờ chuyển khoản');
  sp.rows[i][c('Phí thực thu')] = 340000;
  env.khiSuaSheet(suKien('Phiếu', i + 1, c('Phí thực thu') + 1, ''));
  assert.strictEqual(sp.rows[i][c('Tình trạng thanh toán')], '✓ Đã thu');
  assert.strictEqual(env._sheets['Nhật ký'].rows.length, nk + 1, 'sửa phí không ghi nhật ký trạng thái');
});

t('không còn trang tính Danh sách phiếu', () => { assert(!env._sheets['Danh sách phiếu']); });

t('đổi trạng thái cũ sang 5 bước mới (Phiếu và Xe)', () => {
  const sp = env._sheets['Phiếu'], c = sp.rows[0].indexOf('Trạng thái');
  sp.rows[1][c] = 'Đang xử lý'; sp.rows[2][c] = 'Hoàn thành'; sp.rows[3][c] = 'Cần bổ sung';
  env._sheets['Xe'].rows[1][10] = 'Hoàn thành';
  env.doiTrangThaiCu();
  assert.deepStrictEqual([sp.rows[1][c], sp.rows[2][c], sp.rows[3][c]], ['Đã chuyển BPKT', 'Đã hoàn thành', 'Đã tiếp nhận']);
  assert.strictEqual(env._sheets['Xe'].rows[1][10], 'Đã hoàn thành');
  assert(/Đổi tên trạng thái cũ sang mới cho 3 phiếu/.test(env._sheets['Nhật ký'].rows.slice(-1)[0][3]));
  delete env._cache.ql_sai; const k = env._props.ADMIN_KEY, ma = sp.rows[1][0];
  const u2 = post(env, 'qlCapNhat', [k, ma, { tt: 'Đã nhận thẻ', nguoi: 'Lan' }]); assert(u2.ok, u2.error);
  assert.strictEqual(post(env, 'qlDangNhap', [k]).data.trangThai.join('|'), 'Mới|Đã tiếp nhận|Đã chuyển BPKT|Đã hoàn thành|Đã báo nhận thẻ|Đã nhận thẻ|Từ chối');
});

console.log(`\n${pass} bài kiểm tra đạt`);
