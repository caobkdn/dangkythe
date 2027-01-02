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

const ANH_XE = n => Array.from({ length: n }, () => 'data:image/jpeg;base64,' + Buffer.from('anh').toString('base64'));
t('gửi xe mới thiếu ảnh giấy tờ xe → báo lỗi; xe đạp không cần ảnh', () => {
  const e = makeEnv(), xe = (loai, bien) => ({ loai: loai, bien: bien, the: '10001' });
  const gui = (guiXe, n) => post(e, 'guiPhieu', [Object.assign(coBan(), { viec: ['GUI_XE'], guiXe: guiXe, anh: ANH_XE(n), thanhToan: 'Chuyển khoản' })]);
  e.caiDat(); const hai = [xe('Xe máy', '75A-1'), xe('Xe đạp', 'Xanh'), xe('Ô tô (đỗ ngoài trời)', '75A-2')];
  assert(/còn thiếu 2 ảnh/.test(gui(hai, 0).error)); assert(/còn thiếu 1 ảnh/.test(gui(hai, 1).error));
  const r = gui(hai, 2); assert(r.ok, r.error);
  const d = gui([xe('Xe đạp', 'Đỏ')], 0); assert(d.ok, d.error);
  const nam = gui([1, 2, 3, 4, 5].map(i => xe('Xe máy', '75A-' + i)), 5); assert(nam.ok, nam.error);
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
  const p = env._sheets['Phiếu'].rows[1], hp0 = env._sheets['Phiếu'].rows[0];
  assert.strictEqual(p[hp0.indexOf('Số điện thoại')], '0905123456', 'giữ số 0 đầu SĐT');
  assert.strictEqual(p[3], '1205'); assert.strictEqual(p[hp0.indexOf('Mã căn')], 'W1.1205');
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
  assert.strictEqual(p[env._sheets['Phiếu'].rows[0].indexOf('Họ tên người đăng ký')], '=HYPERLINK("x")', 'ghi dạng chữ, không thành công thức');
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
    viec: ['GUI_XE'], guiXe: [{ loai: 'Ô tô (đỗ trong nhà)', bien: '75A-111.11', the: 'W2.1' }, { loai: 'Ô tô (đỗ ngoài trời)', bien: '75A-222.22', the: 'W2.1' }], anh: ANH_XE(2) };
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
  assert.strictEqual(hd.length, 34); assert.strictEqual(hd[4], 'Mã căn'); assert.strictEqual(r[4], 'W2.0102');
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


/* Kho thẻ: tự cấp thẻ trống */
t('chuyển Phiếu 31 cột (bản 12) sang 33 cột có Tên chủ nhà, Thẻ đã cấp, giữ dữ liệu', () => {
  const e8 = makeEnv(); e8.caiDat();
  const sp = e8._sheets['Phiếu'], moi = sp.rows[0], cu = moi.filter(k => k !== 'Tên chủ nhà' && k !== 'Thẻ đã cấp');
  assert.strictEqual(cu.length, 32);
  const ct = { LAM_THE: { lyDo: 'Làm thêm thẻ', soThe: 2, nguoiDung: [] } };
  const r = {}; cu.forEach(k => r[k] = '');
  Object.assign(r, { 'Mã phiếu': 'W1.1205-T1221-001-AAA', 'Tòa': 'W1', 'Căn': '1205', 'Họ tên': 'Chị Hoa', 'Số điện thoại': '0905000111',
    'Trạng thái': 'Đã tiếp nhận', 'Ghi chú nội bộ': 'gọi lại', 'Chi tiết (JSON)': JSON.stringify(ct), 'Phí dự kiến': 200000 });
  sp.rows = [cu, cu.map(k => r[k])];
  e8.caiDat();
  const hd = e8._sheets['Phiếu'].rows[0], v = e8._sheets['Phiếu'].rows[1], c = k => hd.indexOf(k);
  assert.strictEqual(hd.join('|'), moi.join('|'));
  assert.strictEqual(v[c('Căn')], '1205'); assert.strictEqual(v[c('Ghi chú nội bộ')], 'gọi lại');
  assert.strictEqual(v[c('Trạng thái')], 'Đã tiếp nhận'); assert.strictEqual(v[c('Số thẻ')], 2); assert.strictEqual(v[c('Tên chủ nhà')], '');
});

const KHO = ['Tòa', 'Số thẻ', 'Tình trạng', 'Căn', 'Tên chủ nhà', 'Thẻ thứ', 'Tên trên danh sách', 'Mã thẻ 8 số', 'Mã thẻ 10 số',
  'Biển số xe', 'Chưa nhận thẻ', 'Ngày cấp', 'Mã phiếu', 'Ghi chú', 'Tên cũ (gốc)', 'Căn cũ (gốc)'];
const dongKho = o => KHO.map(k => o[k] === undefined ? '' : o[k]);
function moiKho() {
  const e = makeEnv(); e.caiDat(); e._props.TELEGRAM_TOKEN = 'TK'; e._props.TELEGRAM_CHAT_ID = '-1';
  const k = e._sheets['Phiếu'].constructor ? new e._sheets['Phiếu'].constructor('Kho thẻ') : null;
  k.rows = [KHO,
    dongKho({ 'Tòa': 'W1', 'Số thẻ': 10001, 'Tình trạng': 'Đã cấp', 'Căn': '1205', 'Tên chủ nhà': 'Trần Văn A', 'Thẻ thứ': 1, 'Tên trên danh sách': 'Trần Văn A' }),
    dongKho({ 'Tòa': 'W1', 'Số thẻ': 10300, 'Tình trạng': 'Đã cấp', 'Căn': '1205', 'Tên chủ nhà': 'Trần Văn A', 'Thẻ thứ': 2, 'Tên trên danh sách': 'Trần Văn A 1' }),
    dongKho({ 'Tòa': 'W2', 'Số thẻ': 20056, 'Tình trạng': 'Trống' }),
    dongKho({ 'Tòa': 'W1', 'Số thẻ': 10598, 'Tình trạng': 'Trống', 'Mã thẻ 8 số': '00012345' }),
    dongKho({ 'Tòa': 'W1', 'Số thẻ': 10596, 'Tình trạng': 'Trống' }),
    dongKho({ 'Tòa': 'W1', 'Số thẻ': 10597, 'Tình trạng': 'Không dùng' }),
    dongKho({ 'Tòa': 'W1', 'Số thẻ': 10599, 'Tình trạng': 'Trống' })];
  e._sheets['Kho thẻ'] = k;
  [['W1', '0201'], ['W1', '0205'], ['W1', '12A03'], ['W2', '0501'], ['W3', '0501']].forEach(r => e._sheets['Căn hộ'].appendRow(r));   // căn mới chưa có thẻ
  return e;
}
const phieuThe = (e, can, so, tuCach) => post(e, 'guiPhieu', [{ toa: 'W1', can: can, ten: 'Nguyễn Thị Thuê', sdt: '0905333444', tuCach: tuCach || 'Người thuê',
  camKet: [true, true, true], viec: ['LAM_THE'], lamThe: { lyDo: 'Làm thêm thẻ', soThe: so, nguoiDung: ['Bé Na'] }, thanhToan: 'Tiền mặt tại VP CSKH' }]);
const khoTheo = (e, so) => { const k = e._sheets['Kho thẻ']; const r = k.rows.find(x => x[1] === so); const o = {}; KHO.forEach((h, i) => o[h] = r[i]); return o; };

t('chuyển BPKT → tự lấy thẻ trống số nhỏ nhất của tòa, đặt tên theo chủ nhà + số thứ tự', () => {
  const e = moiKho(), key = e._props.ADMIN_KEY;
  const r = phieuThe(e, '1205', 2); assert(r.ok, r.error);
  { const sp = e._sheets['Phiếu']; assert.strictEqual(sp.rows.find(x => x[0] === r.data.ma)[sp.rows[0].indexOf('Tên chủ nhà')], 'Trần Văn A', 'tự điền tên chủ nhà khi gửi phiếu'); }
  const u = post(e, 'qlCapNhat', [key, r.data.ma, { tt: 'Đã chuyển BPKT', nguoi: 'Lan' }]); assert(u.ok, u.error);
  assert.strictEqual(u.data.theCap, '10596, 10598', 'bỏ qua thẻ Không dùng và thẻ tòa khác');
  const a = khoTheo(e, 10596), b = khoTheo(e, 10598);
  assert.deepStrictEqual([a['Tình trạng'], a['Căn'], a['Tên chủ nhà'], a['Thẻ thứ'], a['Tên trên danh sách'], a['Chưa nhận thẻ'], a['Mã phiếu']],
    ['Đã cấp', '1205', 'Trần Văn A', 3, 'Trần Văn A 2', 'x', r.data.ma]);
  assert.strictEqual(b['Tên trên danh sách'], 'Trần Văn A 3'); assert.strictEqual(b['Mã thẻ 8 số'], '00012345');
  assert(/người dùng: Bé Na/.test(a['Ghi chú']));
  const sp = e._sheets['Phiếu'], c = k => sp.rows[0].indexOf(k), v = sp.rows.find(x => x[0] === r.data.ma);
  assert.strictEqual(v[c('Thẻ đã cấp')], '10596, 10598'); assert.strictEqual(v[c('Tên chủ nhà')], 'Trần Văn A');
  assert(/Tự cấp thẻ trống: 10596 \(Trần Văn A 2\)/.test(e._sheets['Nhật ký'].rows.slice(-1)[0][3]));
  const tgm = e._fetches.slice(-1)[0].o.payload.text;
  assert(/🪪 Cấp thẻ W1-1205/.test(tgm) && /10598 \(mã 00012345\) – Trần Văn A 3/.test(tgm), tgm);
  // cư dân không thấy tên chủ nhà / số thẻ cấp; quản lý thấy
  const tc = JSON.stringify(post(e, 'traCuu', [r.data.ma, '3444']).data);
  assert(!/Trần Văn A|10596/.test(tc), tc);
  const ql = post(e, 'qlDanhSach', [key]).data[0]; assert.strictEqual(ql.tenChu, 'Trần Văn A'); assert.strictEqual(ql.theCap, '10596, 10598');
  // lưu lại không cấp thêm
  assert.strictEqual(post(e, 'qlCapNhat', [key, r.data.ma, { tt: 'Đã hoàn thành', nguoi: 'Lan' }]).data.theCap, '10596, 10598');
  assert.strictEqual(khoTheo(e, 10599)['Tình trạng'], 'Trống');
  // nhận thẻ → bỏ dấu chưa nhận
  post(e, 'qlCapNhat', [key, r.data.ma, { tt: 'Đã nhận thẻ', nguoi: 'Lan' }]);
  assert.strictEqual(khoTheo(e, 10596)['Chưa nhận thẻ'], '');
});

t('từ chối → thẻ chưa giao trả về kho; căn mới không phải chủ nhà thì phải điền Tên chủ nhà', () => {
  const e = moiKho(), key = e._props.ADMIN_KEY;
  const r = phieuThe(e, '0205', 1);
  const u = post(e, 'qlCapNhat', [key, r.data.ma, { tt: 'Đã chuyển BPKT', nguoi: 'Lan' }]);
  assert(u.ok && /Tên chủ nhà/.test(u.data.canhBao) && u.data.theCap === '10596', JSON.stringify(u));
  assert.strictEqual(khoTheo(e, 10596)['Tên trên danh sách'], 'Nguyễn Thị Thuê', 'tên tạm theo người đăng ký');
  assert(/TÊN TẠM/.test(khoTheo(e, 10596)['Ghi chú']));
  const u2 = post(e, 'qlCapNhat', [key, r.data.ma, { tt: 'Đã chuyển BPKT', nguoi: 'Lan', tenChu: 'Lê Thị B' }]);
  assert.strictEqual(u2.data.theCap, '10596'); assert(!u2.data.canhBao);
  assert.strictEqual(khoTheo(e, 10596)['Tên trên danh sách'], 'Lê Thị B', 'thẻ đầu tiên của căn: không thêm số');
  assert(!/TÊN TẠM/.test(khoTheo(e, 10596)['Ghi chú'])); assert(/người đăng ký: Nguyễn Thị Thuê \(Người thuê\)/.test(khoTheo(e, 10596)['Ghi chú']));
  post(e, 'qlCapNhat', [key, r.data.ma, { tt: 'Từ chối', nguoi: 'Lan' }]);
  const a = khoTheo(e, 10596);
  assert.deepStrictEqual([a['Tình trạng'], a['Căn'], a['Mã phiếu'], a['Ghi chú']], ['Trống', '', '', '']);
  const sp = e._sheets['Phiếu'], v = sp.rows.find(x => x[0] === r.data.ma);
  assert.strictEqual(v[sp.rows[0].indexOf('Thẻ đã cấp')], '');
});

t('chủ sở hữu tự đăng ký căn mới: lấy họ tên làm tên chủ nhà; thiếu thẻ trống thì báo, không cấp dở', () => {
  const e = moiKho(), key = e._props.ADMIN_KEY;
  const r = phieuThe(e, '12A03', 1, 'Chủ sở hữu');
  assert.strictEqual(post(e, 'qlCapNhat', [key, r.data.ma, { tt: 'Đã hoàn thành', nguoi: 'Lan' }]).data.theCap, '10596');
  assert.strictEqual(khoTheo(e, 10596)['Tên chủ nhà'], 'Nguyễn Thị Thuê');
  const r2 = phieuThe(e, '1205', 5);
  assert(!/Tên chủ nhà/.test(JSON.stringify(post(e, 'traCuu', [r2.data.ma, '3444']).data)));
  const u = post(e, 'qlCapNhat', [key, r2.data.ma, { tt: 'Đã chuyển BPKT', nguoi: 'Lan' }]);
  assert(/chỉ còn 2, phiếu cần 5/.test(u.data.canhBao), u.data.canhBao);
  assert.strictEqual(khoTheo(e, 10598)['Tình trạng'], 'Trống');
  const n = post(e, 'qlCapThe', [key, r2.data.ma, 'Lan']); assert(!n.ok && /chỉ còn 2/.test(n.error));
});

t('sửa trên Sheet: đổi Trạng thái sang Đã chuyển BPKT cũng tự cấp; sửa Tên chủ nhà thì đổi tên thẻ', () => {
  const e = moiKho();
  const r = phieuThe(e, '1205', 1);
  const sp = e._sheets['Phiếu'], c = k => sp.rows[0].indexOf(k), i = sp.rows.findIndex(x => x[0] === r.data.ma);
  sp.rows[i][c('Trạng thái')] = 'Đã chuyển BPKT';
  e.khiSuaSheet(suKien('Phiếu', i + 1, c('Trạng thái') + 1, 'Mới'));
  assert.strictEqual(sp.rows[i][c('Thẻ đã cấp')], '10596');
  sp.rows[i][c('Tên chủ nhà')] = 'Trần Thị C';
  e.khiSuaSheet(suKien('Phiếu', i + 1, c('Tên chủ nhà') + 1, 'Trần Văn A'));
  assert.strictEqual(khoTheo(e, 10596)['Tên trên danh sách'], 'Trần Thị C 2');
});

t('phiếu nhập tay trên Sheet: tự tạo mã, Tên chủ nhà, cấp thẻ khi Đã chuyển BPKT', () => {
  const e = moiKho();
  const sp = e._sheets['Phiếu'], hd = sp.rows[0], c = k => hd.indexOf(k);
  const row = hd.map(() => ''); row[c('Tòa')] = 'W1'; row[c('Căn')] = '1205'; row[c('Họ tên người đăng ký')] = 'Cô Hoa'; row[c('Số thẻ')] = 2;
  sp.rows.push(row); const i = sp.rows.length - 1;
  e.khiSuaSheet(suKien('Phiếu', i + 1, c('Số thẻ') + 1, ''));
  assert(/^W1\.1205-T/.test(sp.rows[i][c('Mã phiếu')]), sp.rows[i][c('Mã phiếu')]);
  assert.deepStrictEqual([sp.rows[i][c('Trạng thái')], sp.rows[i][c('Việc cần làm')], sp.rows[i][c('Tên chủ nhà')]], ['Mới', 'Làm thẻ cư dân', 'Trần Văn A']);
  assert.strictEqual(sp.rows[i][c('Thẻ đã cấp')], '', 'chưa cấp khi còn Mới');
  sp.rows[i][c('Trạng thái')] = 'Đã chuyển BPKT';
  e.khiSuaSheet(suKien('Phiếu', i + 1, c('Trạng thái') + 1, 'Mới'));
  assert.strictEqual(sp.rows[i][c('Thẻ đã cấp')], '10596, 10598');
  assert.strictEqual(khoTheo(e, 10598)['Tên trên danh sách'], 'Trần Văn A 3');
  assert(/nhập tay/.test(khoTheo(e, 10596)['Ghi chú']));
});

t('xóa tay trên Phiếu: xóa dòng / xóa ô Thẻ đã cấp thì Kho trả thẻ về Trống, thẻ đã nhận giữ nguyên', () => {
  const e = moiKho();
  const r1 = phieuThe(e, '1205', 2), r2 = phieuThe(e, '0201', 1);
  const sp = e._sheets['Phiếu'], c = k => sp.rows[0].indexOf(k), dong = ma => sp.rows.findIndex(x => x[0] === ma);
  [r1, r2].forEach(r => { const i = dong(r.data.ma); sp.rows[i][c('Trạng thái')] = 'Đã chuyển BPKT'; e.khiSuaSheet(suKien('Phiếu', i + 1, c('Trạng thái') + 1, 'Mới')); });
  const t1 = sp.rows[dong(r1.data.ma)][c('Thẻ đã cấp')].split(', '), t2 = sp.rows[dong(r2.data.ma)][c('Thẻ đã cấp')];
  assert.strictEqual(t1.length, 2);
  // xóa ô Thẻ đã cấp của phiếu 1
  const i1 = dong(r1.data.ma); sp.rows[i1][c('Thẻ đã cấp')] = '';
  e.khiSuaSheet(suKien('Phiếu', i1 + 1, c('Thẻ đã cấp') + 1, t1.join(', ')));
  t1.forEach(n => assert.strictEqual(khoTheo(e, Number(n))['Tình trạng'], 'Trống'));
  assert.strictEqual(khoTheo(e, Number(t2))['Tình trạng'], 'Đã cấp');
  // phiếu 2: đã nhận thẻ thì xóa dòng vẫn giữ; chưa nhận thì trả
  sp.rows.splice(dong(r2.data.ma), 1); e.khiDoiSheet({ changeType: 'REMOVE_ROW' });
  const k2 = khoTheo(e, Number(t2));
  assert.deepStrictEqual([k2['Tình trạng'], k2['Mã phiếu'], k2['Căn']], ['Trống', '', '']);
  assert(/Phiếu bị xóa, trả thẻ về kho/.test(e._sheets['Nhật ký'].rows.slice(-1)[0][3]));
});

t('nhập tay ghi "CSKH" ở cột Mã phiếu: mỗi phiếu được mã riêng, không cấp chồng; suaMaPhieuTay sửa dữ liệu cũ', () => {
  const e = moiKho();
  const sp = e._sheets['Phiếu'], hd = sp.rows[0], c = k => hd.indexOf(k);
  const them = (can, so) => { const row = hd.map(() => ''); row[c('Mã phiếu')] = 'CSKH'; row[c('Tòa')] = 'W1'; row[c('Căn')] = can; row[c('Họ tên người đăng ký')] = 'X';
    row[c('Số thẻ')] = so; row[c('Trạng thái')] = 'Đã chuyển BPKT'; sp.rows.push(row); const i = sp.rows.length - 1;
    e.khiSuaSheet(suKien('Phiếu', i + 1, c('Số thẻ') + 1, '')); return i; };
  const a1 = them('1205', 1), a2 = them('0201', 1);
  assert(e.laMaPhieu(sp.rows[a1][0]) && e.laMaPhieu(sp.rows[a2][0]) && sp.rows[a1][0] !== sp.rows[a2][0]);
  assert.strictEqual(sp.rows[a1][c('Người xử lý')], 'CSKH');
  const t1 = sp.rows[a1][c('Thẻ đã cấp')], t2 = sp.rows[a2][c('Thẻ đã cấp')];
  assert(t1 && t2 && t1 !== t2, t1 + ' / ' + t2);
  assert.strictEqual(khoTheo(e, Number(t1))['Tình trạng'], 'Đã cấp'); assert.strictEqual(khoTheo(e, Number(t2))['Tình trạng'], 'Đã cấp');
  // dữ liệu cũ: 2 phiếu cùng "CSKH" cùng ghi một số thẻ, Kho chỉ giữ cho phiếu sau
  sp.rows[a1][0] = 'CSKH'; sp.rows[a2][0] = 'CSKH'; sp.rows[a1][c('Thẻ đã cấp')] = t2;
  const k2 = e._sheets['Kho thẻ'], kh = k2.rows[0], ki = k2.rows.findIndex(x => String(x[kh.indexOf('Số thẻ')]) === String(t2));
  k2.rows[ki][kh.indexOf('Mã phiếu')] = 'CSKH';
  const k1 = k2.rows.findIndex(x => String(x[kh.indexOf('Số thẻ')]) === String(t1)); k2.rows[k1][kh.indexOf('Tình trạng')] = 'Trống'; k2.rows[k1][kh.indexOf('Mã phiếu')] = ''; k2.rows[k1][kh.indexOf('Chưa nhận thẻ')] = '';
  e.suaMaPhieuTay();
  const m1 = sp.rows[a1][0], m2 = sp.rows[a2][0];
  assert(e.laMaPhieu(m1) && e.laMaPhieu(m2) && m1 !== m2);
  assert.strictEqual(sp.rows[a2][c('Thẻ đã cấp')], t2, 'phiếu khớp Kho giữ thẻ');
  assert.strictEqual(khoTheo(e, Number(t2))['Mã phiếu'], m2);
  const n1 = sp.rows[a1][c('Thẻ đã cấp')];
  assert(n1 && n1 !== t2, 'phiếu kia được cấp thẻ khác: ' + n1);
  assert.strictEqual(khoTheo(e, Number(n1))['Mã phiếu'], m1);
});

t('capNhatToanBo: điền bù Tên chủ nhà phiếu cũ và cột mới sheet Xe', () => {
  const e = moiKho();
  const r = post(e, 'guiPhieu', [{ toa: 'W1', can: '1205', ten: 'Lê Văn Gắn', sdt: '0905333444', tuCach: 'Người thuê',
    camKet: [true, true, true], viec: ['GAN_XE'], ganXe: { maThe: '10001', bien: ['75A-111.11'] } }]);
  const sp = e._sheets['Phiếu'], hp = sp.rows[0], i = sp.rows.findIndex(x => x[0] === r.data.ma);
  sp.rows[i][hp.indexOf('Tên chủ nhà')] = '';
  const sx = e._sheets['Xe'], hx = sx.rows[0], v = sx.rows.slice(-1)[0];
  ['Họ tên', 'Tên trên thẻ', 'Mã thẻ'].forEach(k => v[hx.indexOf(k)] = '');
  e.capNhatToanBo();
  assert.strictEqual(sp.rows[i][hp.indexOf('Tên chủ nhà')], 'Trần Văn A');
  assert.deepStrictEqual([v[hx.indexOf('Họ tên')], v[hx.indexOf('Tên trên thẻ')]], ['Lê Văn Gắn', '10001: Trần Văn A']);
});

t('Kho thẻ có cột Cập nhật lúc: tự ghi khi hệ thống cấp và khi sửa tay; sửa tay sang Đã cấp thì ghi Ngày cấp', () => {
  const e = moiKho();
  const r = phieuThe(e, '1205', 1);
  const sp = e._sheets['Phiếu'], c = k => sp.rows[0].indexOf(k), i = sp.rows.findIndex(x => x[0] === r.data.ma);
  sp.rows[i][c('Trạng thái')] = 'Đã chuyển BPKT'; e.khiSuaSheet(suKien('Phiếu', i + 1, c('Trạng thái') + 1, 'Mới'));
  const ks = e._sheets['Kho thẻ'], kh = ks.rows[0], cl = kh.indexOf('Cập nhật lúc');
  assert(cl > 0, 'có cột');
  const laNgay = x => Object.prototype.toString.call(x) === '[object Date]';
  assert(laNgay(ks.rows.find(x => x[1] === 10596)[cl]));
  // sửa tay một thẻ W3 trong Kho
  const j = ks.rows.findIndex(x => String(x[kh.indexOf('Số thẻ')]) === '10599');
  ks.rows[j][kh.indexOf('Tình trạng')] = 'Đã cấp'; ks.rows[j][kh.indexOf('Căn')] = '0501';
  e.khiSuaSheet(suKien('Kho thẻ', j + 1, kh.indexOf('Căn') + 1, ''));
  assert(laNgay(ks.rows[j][cl])); assert(laNgay(ks.rows[j][kh.indexOf('Ngày cấp')]));
});

t('nhập cột Gắn xe vào thẻ trên Phiếu → Kho thẻ cột Biển số xe chép nguyên văn, nhiều xe một thẻ', () => {
  const e = moiKho();
  const r = post(e, 'guiPhieu', [{ toa: 'W1', can: '1205', ten: 'Lê Văn Gắn', sdt: '0905333444', tuCach: 'Người thuê',
    camKet: [true, true, true], viec: ['GAN_XE'], ganXe: { maThe: '10001', bien: ['75A-111.11'] } }]);
  const sp = e._sheets['Phiếu'], c = k => sp.rows[0].indexOf(k), i = sp.rows.findIndex(x => x[0] === r.data.ma);
  const nd = '10001: 75A-111.11, 75B1-222.22\n10300: 75A-333.33';
  sp.rows[i][c('Gắn xe vào thẻ')] = nd;
  e.khiSuaSheet(suKien('Phiếu', i + 1, c('Gắn xe vào thẻ') + 1, ''));
  assert.strictEqual(khoTheo(e, 10001)['Biển số xe'], nd);
  assert.strictEqual(khoTheo(e, 10300)['Biển số xe'], nd);
  assert(/\[xe /.test(khoTheo(e, 10001)['Ghi chú']));
});

t('tiêu đề Kho thẻ có ghi chú dòng 2 (Mã thẻ 10 số\\n(W3)) vẫn chạy', () => {
  const e = moiKho(), ks = e._sheets['Kho thẻ']; ks.rows[0] = ks.rows[0].slice(); const j = ks.rows[0].indexOf('Mã thẻ 10 số');
  ks.rows[0][j] = 'Mã thẻ 10 số\n(W3)';
  assert(post(e, 'theCuaCan', ['W1', '1205']).data.length > 0);
  const r = phieuThe(e, '1205', 1);
  const sp = e._sheets['Phiếu'], c = k => sp.rows[0].indexOf(k), i = sp.rows.findIndex(x => x[0] === r.data.ma);
  sp.rows[i][c('Trạng thái')] = 'Đã chuyển BPKT'; e.khiSuaSheet(suKien('Phiếu', i + 1, c('Trạng thái') + 1, 'Mới'));
  assert.strictEqual(sp.rows[i][c('Thẻ đã cấp')], '10596');
});

t('Gắn xe vào thẻ chỉ ghi biển số: dùng thẻ đã cấp của phiếu, hoặc thẻ duy nhất của căn', () => {
  const e = moiKho();
  const sp = e._sheets['Phiếu'], hd = sp.rows[0], c = k => hd.indexOf(k);
  const row = hd.map(() => ''); row[c('Mã phiếu')] = 'CSKH'; row[c('Tòa')] = 'W1'; row[c('Căn')] = '1205'; row[c('Họ tên người đăng ký')] = 'X';
  row[c('Số thẻ')] = 1; row[c('Gắn xe vào thẻ')] = '75H1- 367.34'; sp.rows.push(row); const i = sp.rows.length - 1;
  e.khiSuaSheet(suKien('Phiếu', i + 1, c('Gắn xe vào thẻ') + 1, ''));
  sp.rows[i][c('Trạng thái')] = 'Đã chuyển BPKT'; e.khiSuaSheet(suKien('Phiếu', i + 1, c('Trạng thái') + 1, 'Mới'));
  const the = sp.rows[i][c('Thẻ đã cấp')];
  assert.strictEqual(khoTheo(e, Number(the))['Biển số xe'], '75H1- 367.34');
});

t('Kho thẻ: cột Mã căn (W1.1205) ngay sau Căn, tự cập nhật', () => {
  const e = moiKho(), ks = e._sheets['Kho thẻ'];
  ks.rows[0] = ks.rows[0].slice();
  e.lamDepKho();
  const h = ks.rows[0];
  assert.strictEqual(h[h.indexOf('Căn') + 1], 'Mã căn');
  const r = ks.rows.find(x => x[1] === 10001);
  assert.strictEqual(r[h.indexOf('Mã căn')], 'W1.1205');
  const r2 = phieuThe(e, '0201', 1);
  const sp = e._sheets['Phiếu'], c = k => sp.rows[0].indexOf(k), i = sp.rows.findIndex(x => x[0] === r2.data.ma);
  sp.rows[i][c('Trạng thái')] = 'Đã chuyển BPKT'; e.khiSuaSheet(suKien('Phiếu', i + 1, c('Trạng thái') + 1, 'Mới'));
  const so = Number(sp.rows[i][c('Thẻ đã cấp')]);
  assert.strictEqual(ks.rows.find(x => x[1] === so)[h.indexOf('Mã căn')], 'W1.0201');
});

t('tích Đã làm thẻ ở Kho: đủ thẻ của phiếu → Đã hoàn thành, bỏ tích → Đã chuyển BPKT', () => {
  const e = moiKho(), ks = e._sheets['Kho thẻ'];
  ks.rows[0] = ks.rows[0].slice();
  const r = phieuThe(e, '1205', 2);
  const sp = e._sheets['Phiếu'], c = k => sp.rows[0].indexOf(k), i = sp.rows.findIndex(x => x[0] === r.data.ma);
  sp.rows[i][c('Trạng thái')] = 'Đã chuyển BPKT'; e.khiSuaSheet(suKien('Phiếu', i + 1, c('Trạng thái') + 1, 'Mới'));
  const h = ks.rows[0], cx = h.indexOf('Đã làm thẻ');
  assert(cx > 0 && h[cx - 1] === 'Chưa nhận thẻ', 'cột sau Chưa nhận thẻ');
  const [a1, a2] = sp.rows[i][c('Thẻ đã cấp')].split(', ').map(Number);
  const j1 = ks.rows.findIndex(x => x[1] === a1), j2 = ks.rows.findIndex(x => x[1] === a2);
  ks.rows[j1][cx] = true; e.khiSuaSheet(suKien('Kho thẻ', j1 + 1, cx + 1, false));
  assert.strictEqual(sp.rows[i][c('Trạng thái')], 'Đã chuyển BPKT', 'mới 1/2 thẻ');
  ks.rows[j2][cx] = true; e.khiSuaSheet(suKien('Kho thẻ', j2 + 1, cx + 1, false));
  assert.strictEqual(sp.rows[i][c('Trạng thái')], 'Đã hoàn thành');
  ks.rows[j2][cx] = false; e.khiSuaSheet(suKien('Kho thẻ', j2 + 1, cx + 1, true));
  assert.strictEqual(sp.rows[i][c('Trạng thái')], 'Đã chuyển BPKT');
});

t('ô tích Đã báo nhận thẻ / Đã nhận thẻ ở Kho → trạng thái phiếu; tra cứu có câu mẫu', () => {
  const e = moiKho(), ks = e._sheets['Kho thẻ'];
  ks.rows[0] = ks.rows[0].slice();
  const r = phieuThe(e, '1205', 1);
  const sp = e._sheets['Phiếu'], c = k => sp.rows[0].indexOf(k), i = sp.rows.findIndex(x => x[0] === r.data.ma);
  sp.rows[i][c('Trạng thái')] = 'Đã chuyển BPKT'; e.khiSuaSheet(suKien('Phiếu', i + 1, c('Trạng thái') + 1, 'Mới'));
  const h = ks.rows[0], so = Number(sp.rows[i][c('Thẻ đã cấp')]), j = ks.rows.findIndex(x => x[1] === so);
  assert.deepStrictEqual(['Đã làm thẻ', 'Đã báo nhận thẻ', 'Đã nhận thẻ'].map(t => h.indexOf(t) - h.indexOf('Chưa nhận thẻ')), [1, 2, 3]);
  ks.rows[j][h.indexOf('Đã báo nhận thẻ')] = true; e.khiSuaSheet(suKien('Kho thẻ', j + 1, h.indexOf('Đã báo nhận thẻ') + 1, false));
  assert.strictEqual(sp.rows[i][c('Trạng thái')], 'Đã báo nhận thẻ', 'tích bước sau tính luôn bước trước');
  const tc = post(e, 'traCuu', [r.data.ma, '3444']).data;
  assert(/Thẻ đã sẵn sàng \(thẻ số 10596\)/.test(tc.phTuDong), tc.phTuDong);
  ks.rows[j][h.indexOf('Đã nhận thẻ')] = true; e.khiSuaSheet(suKien('Kho thẻ', j + 1, h.indexOf('Đã nhận thẻ') + 1, false));
  assert.strictEqual(sp.rows[i][c('Trạng thái')], 'Đã nhận thẻ');
  assert.strictEqual(ks.rows[j][h.indexOf('Chưa nhận thẻ')], '', 'bỏ dấu x');
  // đổi trạng thái trên Phiếu → ô tích Kho theo
  sp.rows[i][c('Trạng thái')] = 'Đã hoàn thành'; e.khiSuaSheet(suKien('Phiếu', i + 1, c('Trạng thái') + 1, 'Đã nhận thẻ'));
  assert.deepStrictEqual(['Đã làm thẻ', 'Đã báo nhận thẻ', 'Đã nhận thẻ'].map(t => ks.rows[j][h.indexOf(t)]), [true, false, false]);
});

t('nhắc Telegram mỗi sáng: phiếu kẹt BPKT, thẻ xong quá 7 ngày chưa nhận', () => {
  const e = moiKho();
  const r1 = phieuThe(e, '1205', 1), r2 = phieuThe(e, '0201', 1);
  const sp = e._sheets['Phiếu'], c = k => sp.rows[0].indexOf(k);
  const i1 = sp.rows.findIndex(x => x[0] === r1.data.ma), i2 = sp.rows.findIndex(x => x[0] === r2.data.ma);
  sp.rows[i1][c('Trạng thái')] = 'Đã chuyển BPKT'; sp.rows[i1][c('Cập nhật lúc')] = new Date(Date.now() - 3 * 864e5);
  sp.rows[i2][c('Trạng thái')] = 'Đã báo nhận thẻ'; sp.rows[i2][c('Cập nhật lúc')] = new Date(Date.now() - 9 * 864e5);
  const tin = e.nhacHangNgay();
  assert(/Đang chờ BP Kỹ thuật làm thẻ \(1\)/.test(tin) && /W1-1205/.test(tin) && /3 ngày/.test(tin), tin);
  assert(/quá 7 ngày cư dân chưa nhận \(1\)/.test(tin) && /W1-0201/.test(tin) && /\(đã báo\)/.test(tin), tin);
  sp.rows[i1][c('Trạng thái')] = 'Đã nhận thẻ'; sp.rows[i2][c('Trạng thái')] = 'Đã nhận thẻ';
  assert.strictEqual(e.nhacHangNgay(), '', 'không có gì thì không gửi');
});

t('Việc gắn xe: mỗi xe – thẻ một dòng có mã thẻ; tích xong → Xe ghi giờ, Kho có biển số, dòng biến mất', () => {
  const e = moiKho();
  const k = e._sheets['Kho thẻ']; k.rows.push(dongKho({ 'Tòa': 'W1', 'Số thẻ': 10292, 'Tình trạng': 'Đã cấp', 'Căn': '1205', 'Mã thẻ 10 số': '0905770766', 'Biển số xe': '75B-111.11' }));
  const r = post(e, 'guiPhieu', [{ toa: 'W1', can: '1205', ten: 'Nguyễn Thị Thuê', sdt: '0905333444', tuCach: 'Chủ sở hữu', camKet: [true, true, true],
    viec: ['GAN_XE'], ganXe: { maThe: '10001, 10292', bien: ['75A-999.99'] } }]);
  assert(r.ok, JSON.stringify(r));
  const sp = e._sheets['Phiếu'], c = k => sp.rows[0].indexOf(k), i = sp.rows.findIndex(x => x[0] === r.data.ma);
  sp.rows[i][c('Trạng thái')] = 'Đã tiếp nhận';
  e.khiSuaSheet(suKien('Phiếu', i + 1, c('Trạng thái') + 1, 'Mới'));
  const v = e._sheets['Việc gắn xe'];
  assert(v, 'có sheet Việc gắn xe');
  const ds = v.rows.slice(1).filter(x => x[12] === r.data.ma);
  assert.deepStrictEqual(ds.map(x => String(x[6])), ['10001', '10292']);
  assert.strictEqual(ds[0][1], 'W1.1205'); assert.strictEqual(String(ds[0][5]), '75A-999.99');
  assert.strictEqual(String(ds[1][8]), '0905770766', 'có mã thẻ 10 số');
  const j = v.rows.findIndex(x => x[12] === r.data.ma && String(x[6]) === '10001');
  v.rows[j][0] = true; e.khiSuaSheet(suKien('Việc gắn xe', j + 1, 1, 'false'));
  assert(v.rows.some(x => x[12] === r.data.ma && x[0] === true), 'tích một phần thì vẫn giữ');
  const j2 = v.rows.findIndex(x => x[12] === r.data.ma && String(x[6]) === '10292');
  v.rows[j2][0] = true; e.khiSuaSheet(suKien('Việc gắn xe', j2 + 1, 1, 'false'));
  const xong = v.rows.filter(x => x[12] === r.data.ma);
  assert.strictEqual(xong.length, 2, 'tích đủ thì dòng vẫn hiện (xám) trong 7 ngày');
  assert(xong.every(x => x[0] === true && String(x[14]).length > 5), 'có giờ tích hợp');
  e.khiSuaSheet(suKien('Việc gắn xe', 2, 1, 'true'));   // không tích lại lần nữa
  assert.strictEqual(e._sheets['Nhật ký'].rows.filter(x => /Đã tích hợp xe 75A-999/.test(x[3])).length, 1);
  assert.strictEqual(sp.rows[i][c('Trạng thái')], 'Đã hoàn thành', 'tích đủ → phiếu tự sang Đã hoàn thành');
  const xe = e._sheets['Xe'], h = xe.rows[0];
  assert(String(xe.rows.find(x => x[0] === r.data.ma)[h.indexOf('Đã tích hợp')]).length > 5);
  assert.strictEqual(khoTheo(e, 10292)['Biển số xe'], '75B-111.11, 75A-999.99');
});

t('Việc gắn xe: chỉ thẻ đang có; Hủy thẻ vào danh sách, Gắn vào thẻ mới / gửi xe vào thẻ mới thì không', () => {
  const e = moiKho();
  const r = post(e, 'guiPhieu', [{ toa: 'W1', can: '1205', ten: 'Nguyễn Thị Thuê', sdt: '0905333444', tuCach: 'Chủ sở hữu', camKet: [true, true, true],
    anh: ANH_XE(2), viec: ['HUY_THE', 'GUI_XE'], huyThe: { maThe: '10300', lyDo: 'Mất thẻ', ngay: '2026-12-22', coXe: 'Không' },
    guiXe: [{ loai: 'Xe máy', bien: '75A-1', the: 'Thẻ mới' }, { loai: 'Xe máy', bien: '75A-2', the: '10001' }], thanhToan: 'Tiền mặt tại VP CSKH' }]);
  assert(r.ok, JSON.stringify(r));
  const sp = e._sheets['Phiếu'], c = k => sp.rows[0].indexOf(k), i = sp.rows.findIndex(x => x[0] === r.data.ma);
  sp.rows[i][c('Trạng thái')] = 'Đã tiếp nhận';
  e.khiSuaSheet(suKien('Phiếu', i + 1, c('Trạng thái') + 1, 'Mới'));
  const v = e._sheets['Việc gắn xe'], ds = v.rows.slice(1).filter(x => x[12] === r.data.ma);
  assert.deepStrictEqual(ds.map(x => x[3] + ':' + x[6] + ':' + x[5]).sort(), ['Hủy thẻ:10300:', 'Đăng ký gửi mới:10001:75A-2']);
  const j = v.rows.findIndex(x => x[12] === r.data.ma && x[3] === 'Hủy thẻ');
  v.rows[j][0] = true; e.khiSuaSheet(suKien('Việc gắn xe', j + 1, 1, 'false'));
  assert(/Đã hủy trên phần mềm/.test(khoTheo(e, 10300)['Ghi chú']));
  const jh = v.rows.findIndex(x => x[12] === r.data.ma && x[3] === 'Hủy thẻ');
  assert(jh > 0 && String(v.rows[jh][14]).length > 5, 'đã xong: còn hiện, có giờ');
  v.rows[jh][0] = false; e.khiSuaSheet(suKien('Việc gắn xe', jh + 1, 1, 'true'));   // bỏ tích → quay lại việc cần làm
  const lai = v.rows.find(x => x[12] === r.data.ma && x[3] === 'Hủy thẻ');
  assert(lai && lai[0] === false && !lai[14], 'bỏ tích thì quay lại danh sách chờ');
});

t('số thẻ trong ô Gắn xe: không lấy nhầm số trong biển số', () => {
  const e = moiKho(), k = e.khoThe();
  assert.strictEqual(JSON.stringify(e.soTheTrongO('Thẻ 0607: 75A-27396', k)), '[]');
  assert.strictEqual(JSON.stringify(e.soTheTrongO('10001: 75A1-123.45, thẻ 10300', k)), '["10001","10300"]');
  assert.strictEqual(JSON.stringify(e.soTheTrongO('Thẻ W1.0001: XE ĐIỆN', k)), '["10001"]');
});

t('căn đối chiếu Kho thẻ: căn không có trong Kho và Căn hộ thì không cho gửi; sửa Căn trên Phiếu ghi chú căn cũ', () => {
  const e = moiKho();
  const b = post(e, 'boot', []).data.can;
  assert(b.W1.indexOf('1205') >= 0 && b.W1.indexOf('0201') >= 0, JSON.stringify(b));
  const r = phieuThe(e, '1206', 1);
  assert(!r.ok && /Không có căn 1206/.test(r.error), JSON.stringify(r));
  const ok = phieuThe(e, '1205', 1); assert(ok.ok, JSON.stringify(ok));
  const sp = e._sheets['Phiếu'], h = sp.rows[0], i = sp.rows.findIndex(x => x[0] === ok.data.ma), c = h.indexOf('Căn');
  sp.rows[i][c] = '0201';
  e.khiSuaSheet(suKien('Phiếu', i + 1, c + 1, '1205'));
  assert(/Căn đã sửa: 1205 → 0201/.test(sp.rows[i][h.indexOf('Ghi chú nội bộ')]), sp.rows[i][h.indexOf('Ghi chú nội bộ')]);
  assert.strictEqual(sp.rows[i][0], ok.data.ma);
});

t('W2 lấy thẻ trống danh sách W3 có mã 10 số đầu 4; W3 hết thì lấy thẻ W4; từ chối trả về danh sách W3', () => {
  const e = moiKho(), key = e._props.ADMIN_KEY, k = e._sheets['Kho thẻ'];
  k.rows.push(dongKho({ 'Tòa': 'W3', 'Số thẻ': 30698, 'Tình trạng': 'Trống', 'Mã thẻ 10 số': '0202417812' }),
    dongKho({ 'Tòa': 'W3', 'Số thẻ': 30702, 'Tình trạng': 'Trống', 'Mã thẻ 8 số': '07524133', 'Mã thẻ 10 số': '4235382565' }));
  const g = (toa, can) => post(e, 'guiPhieu', [{ toa: toa, can: can, ten: 'Chủ Nhà X', sdt: '0905333444', tuCach: 'Chủ sở hữu',
    camKet: [true, true, true], viec: ['LAM_THE'], lamThe: { lyDo: 'Làm thẻ lần đầu', soThe: 1, nguoiDung: [] }, thanhToan: 'Tiền mặt tại VP CSKH' }]);
  const r = g('W2', '0501');
  const u = post(e, 'qlCapNhat', [key, r.data.ma, { tt: 'Đã chuyển BPKT', nguoi: 'Lan' }]);
  assert.strictEqual(u.data.theCap, '30702', 'không lấy 20056 của W2, không lấy 30698 (đầu 0)');
  const a = khoTheo(e, 30702); assert.strictEqual(a['Tòa'], 'W2'); assert(/lấy từ danh sách W3/.test(a['Ghi chú']));
  assert.strictEqual(khoTheo(e, 20056)['Tình trạng'], 'Trống');
  k.rows.push(dongKho({ 'Tòa': 'W4', 'Số thẻ': 40300, 'Tình trạng': 'Trống', 'Mã thẻ 8 số': '01234567' }));
  const r3 = g('W3', '0501');
  assert.strictEqual(post(e, 'qlCapNhat', [key, r3.data.ma, { tt: 'Đã chuyển BPKT', nguoi: 'Lan' }]).data.theCap, '40300', 'W3 lấy thẻ trống của danh sách W4');
  const w = khoTheo(e, 40300); assert.strictEqual(w['Tòa'], 'W3'); assert(/lấy từ danh sách W4/.test(w['Ghi chú']));
  post(e, 'qlCapNhat', [key, r.data.ma, { tt: 'Từ chối', nguoi: 'Lan' }]);
  const b = khoTheo(e, 30702); assert.deepStrictEqual([b['Tòa'], b['Tình trạng'], b['Ghi chú']], ['W3', 'Trống', '']);
});

t('gắn xe vào thẻ cũ: hiện thẻ của căn (chỉ số thẻ), sheet Xe có Họ tên, Tên trên thẻ, Mã thẻ', () => {
  const e = moiKho(), k = e._sheets['Kho thẻ'];
  k.rows[1][KHO.indexOf('Mã thẻ 8 số')] = '04511945';
  const ds = post(e, 'theCuaCan', ['W1', '1205']).data;
  assert.deepStrictEqual(ds.map(t => t.so), ['10001', '10300']);
  assert(!/Trần Văn A|04511945/.test(JSON.stringify(ds)), 'không lộ tên, mã thẻ');
  assert.deepStrictEqual(post(e, 'theCuaCan', ['W1', '9999']).data, []);
  const r = post(e, 'guiPhieu', [{ toa: 'W1', can: '1205', ten: 'Lê Văn Gắn', sdt: '0905333444', tuCach: 'Người thuê',
    camKet: [true, true, true], viec: ['GAN_XE'], ganXe: { maThe: '10001, 10300', bien: ['75A-111.11'] } }]);
  assert(r.ok, r.error);
  const sx = e._sheets['Xe'], hd = sx.rows[0], v = sx.rows.slice(-1)[0], c = n => hd.indexOf(n);
  assert.strictEqual(hd[10], 'Trạng thái'); assert.strictEqual(v[c('Trạng thái')], 'Mới');
  assert.strictEqual(v[c('Họ tên')], 'Lê Văn Gắn');
  assert.strictEqual(v[c('Tên trên thẻ')], '10001: Trần Văn A\n10300: Trần Văn A 1');
  assert(/10001: 04511945/.test(v[c('Mã thẻ')]), v[c('Mã thẻ')]);
});

t('thay thẻ, đổi xe: ghi số thẻ cũ cư dân chọn', () => {
  const e = moiKho();
  const r = post(e, 'guiPhieu', [{ toa: 'W1', can: '1205', ten: 'Lê Văn Thay', sdt: '0905333555', tuCach: 'Chủ sở hữu',
    camKet: [true, true, true], viec: ['LAM_THE', 'DOI_XE'], lamThe: { lyDo: 'Thay thẻ bị hỏng', theCu: '10300', soThe: 1, nguoiDung: [] },
    doiXe: { bien: '75A-222.22', maThe: '10001', noiDung: 'đổi sang xe mới' }, thanhToan: 'Tiền mặt tại VP CSKH' }]);
  assert(r.ok, r.error);
  const sp = e._sheets['Phiếu'], hd = sp.rows[0], v = sp.rows.slice(-1)[0];
  assert.strictEqual(v[hd.indexOf('Lý do làm thẻ')], 'Thay thẻ bị hỏng – thẻ cũ: 10300');
  assert(/thẻ 10001/.test(v[hd.indexOf('Thay đổi thông tin xe')]));
  const sx = e._sheets['Xe'], hx = sx.rows[0], x = sx.rows.slice(-1)[0];
  assert.strictEqual(x[hx.indexOf('Tên trên thẻ')], '10001: Trần Văn A');
});

t('chuẩn hóa căn: 212A → 0212A, 12A12B, W030912 → 0912', () => {
  assert.strictEqual(env.chuanCan('W1212A'), '0212A'); assert.strictEqual(env.chuanCan('12A12B'), '12A12B');
  assert.strictEqual(env.chuanCan('W030912'), '0912'); assert.strictEqual(env.chuanCan('102'), '0102'); assert.strictEqual(env.chuanCan('12A03'), '12A03');
  assert(env.canHopLe('0212A') && env.canHopLe('1205') && !env.canHopLe('212A'));
});

t('donKho chờ khóa trong lúc capThe đang cấp: thẻ vừa cấp không bị trả về Trống', () => {
  const e = moiKho(), r = phieuThe(e, '1205', 2), sp = e._sheets['Phiếu'], h = sp.rows[0], i = sp.rows.findIndex(x => x[0] === r.data.ma);
  e._khiChoKhoa = () => { sp.rows[i][h.indexOf('Trạng thái')] = 'Đã chuyển BPKT'; e.capThe(i + 1, 'Lan'); };   // capThe ghi xong đúng lúc donKho đang chờ
  e.khiDoiSheet({ changeType: 'EDIT' });
  assert.strictEqual(sp.rows[i][h.indexOf('Thẻ đã cấp')], '10596, 10598');
  assert.deepStrictEqual([10596, 10598].map(s => khoTheo(e, s)['Tình trạng']), ['Đã cấp', 'Đã cấp']);
});

t('onChange đọc phải bản cũ của Phiếu (chưa thấy số thẻ): thẻ vừa cấp được giữ; quá 2 phút mới trả; xóa tay thì onEdit trả ngay', () => {
  const e = moiKho(), r = phieuThe(e, '1205', 1), sp = e._sheets['Phiếu'], h = sp.rows[0], i = sp.rows.findIndex(x => x[0] === r.data.ma), c = h.indexOf('Thẻ đã cấp');
  e.capThe(i + 1, 'Lan'); const so = Number(sp.rows[i][c]), kho = e._sheets['Kho thẻ'].rows, tt = () => khoTheo(e, so)['Tình trạng'];
  sp.rows[i][c] = ''; e.khiDoiSheet({ changeType: 'OTHER' }); assert.strictEqual(tt(), 'Đã cấp');
  const luc = kho[0].map(x => String(x).split('\n')[0]).indexOf('Cập nhật lúc');
  kho.find(x => Number(x[kho[0].indexOf('Số thẻ')]) === so)[luc] = new Date(Date.now() - 180000);
  e.khiDoiSheet({ changeType: 'OTHER' }); assert.strictEqual(tt(), 'Trống');
  e.capThe(i + 1, 'Lan'); assert.strictEqual(tt(), 'Đã cấp');
  sp.rows[i][c] = ''; e.khiSuaSheet(suKien('Phiếu', i + 1, c + 1, String(so))); assert.strictEqual(tt(), 'Trống');
});

const suaMaCan = (e, ma, v) => { const sp = e._sheets['Phiếu'], h = sp.rows[0], i = sp.rows.findIndex(x => x[0] === ma), c = h.indexOf('Mã căn');
  sp.rows[i][c] = v; e.khiSuaSheet(suKien('Phiếu', i + 1, c + 1, '')); return n => sp.rows[i][h.indexOf(n)]; };

t('sửa Mã căn: Tòa, Căn, Tên chủ nhà, sheet Xe đổi theo; đổi Trạng thái sau đó không ghi lại mã cũ', () => {
  const e = moiKho();
  e._sheets['Kho thẻ'].rows.push(dongKho({ 'Tòa': 'W4', 'Số thẻ': 40001, 'Tình trạng': 'Đã cấp', 'Căn': '0506', 'Tên chủ nhà': 'Lê Chủ Mới', 'Thẻ thứ': 1 }),
    dongKho({ 'Tòa': 'W4', 'Số thẻ': 40300, 'Tình trạng': 'Trống' }));
  const r = post(e, 'guiPhieu', [{ toa: 'W1', can: '1205', ten: 'Người Gửi', sdt: '0905333444', tuCach: 'Người thuê', camKet: [true, true, true],
    anh: ANH_XE(1), viec: ['LAM_THE', 'GUI_XE'], lamThe: { lyDo: 'Làm thêm thẻ', soThe: 1, nguoiDung: [] }, guiXe: [{ loai: 'Xe máy', bien: '75A-111.11', the: '10001', ghiChu: '' }], thanhToan: 'Chuyển khoản' }]);
  assert(r.ok, r.error);
  const g = suaMaCan(e, r.data.ma, 'w4.506');
  assert.deepStrictEqual(['Tòa', 'Căn', 'Mã căn', 'Tên chủ nhà'].map(g), ['W4', '0506', 'W4.0506', 'Lê Chủ Mới']);
  assert(/Căn đã sửa: W1.1205 → W4.0506/.test(g('Ghi chú nội bộ')), g('Ghi chú nội bộ'));
  const x = e._sheets['Xe'].rows.find(y => y[0] === r.data.ma); assert.deepStrictEqual([x[2], x[3]], ['W4', '0506']);
  const sp = e._sheets['Phiếu'], h = sp.rows[0], i = sp.rows.findIndex(y => y[0] === r.data.ma), c = h.indexOf('Trạng thái');
  sp.rows[i][c] = 'Đã chuyển BPKT'; e.khiSuaSheet(suKien('Phiếu', i + 1, c + 1, 'Mới'));
  assert.deepStrictEqual([g('Mã căn'), g('Thẻ đã cấp')].map(String), ['W4.0506', '40300']);
  assert.strictEqual(khoTheo(e, 40300)['Tên trên danh sách'], 'Lê Chủ Mới 1');
});

t('sửa Mã căn khi đã cấp thẻ: cùng tòa → Kho đổi căn; khác tòa, căn sai, để trống → giữ mã cũ; dòng trống không tạo phiếu', () => {
  const e = moiKho(), key = e._props.ADMIN_KEY, r = phieuThe(e, '1205', 1);
  e._sheets['Căn hộ'].appendRow(['W4', "'0506"]); e.CacheService.getScriptCache().remove('dscan');
  post(e, 'qlCapNhat', [key, r.data.ma, { tt: 'Đã chuyển BPKT', nguoi: 'Lan' }]);
  let g = suaMaCan(e, r.data.ma, '0201');
  assert.deepStrictEqual([g('Căn'), g('Mã căn'), khoTheo(e, 10596)['Căn']], ['0201', 'W1.0201', '0201']);
  ['W4.0506', 'W1.9999', ''].forEach(v => { g = suaMaCan(e, r.data.ma, v);
    assert.deepStrictEqual([g('Tòa'), g('Căn'), g('Mã căn'), khoTheo(e, 10596)['Tình trạng']], ['W1', '0201', 'W1.0201', 'Đã cấp'], v); });
  const sp = e._sheets['Phiếu'], n = sp.rows.length, c = sp.rows[0].indexOf('Mã căn'), d = sp.rows[0].map(() => ''); d[c] = 'W1.1205'; sp.rows.push(d);
  e.khiSuaSheet(suKien('Phiếu', n + 1, c + 1, ''));
  assert.strictEqual(sp.rows[n][0], '');
});

t('cột Phí thực thu đứng ngay trước Tư cách; Sheet đang ở thứ tự cũ hay mới đều ghi, đọc đúng cột', () => {
  const chuan = makeEnv(); chuan.caiDat();
  const moi = chuan._sheets['Phiếu'].rows[0].slice();
  assert.strictEqual(moi.indexOf('Phí thực thu') + 1, moi.indexOf('Tư cách'));
  const cu = moi.filter(k => k !== 'Phí thực thu'); cu.splice(cu.indexOf('Tình trạng thanh toán') + 1, 0, 'Phí thực thu');
  assert.strictEqual(cu.indexOf('Phí thực thu'), 24);
  [cu, moi].forEach(td => {
    const e = makeEnv({ 'Phiếu': [td] }); e.caiDat();
    e._sheets['Căn hộ'].appendRow(['W1', "'1205"]);
    const r = phieuThe(e, '1205', 1, 'Chủ sở hữu'); assert(r.ok, r.error);
    const sp = e._sheets['Phiếu'], g = k => sp.rows[1][td.indexOf(k)];
    assert.deepStrictEqual(sp.rows[0], td, 'không tự đổi thứ tự cột');
    assert.deepStrictEqual([g('Tư cách'), g('Phí dự kiến'), g('Phí thực thu'), g('Tình trạng thanh toán')], ['Chủ sở hữu', 100000, '', '💵 Tiền mặt – chờ thu']);
    sp.rows[1][td.indexOf('Phí thực thu')] = 100000;
    e.khiSuaSheet(suKien('Phiếu', 2, td.indexOf('Phí thực thu') + 1, ''));
    assert.strictEqual(g('Tình trạng thanh toán'), '✓ Đã thu');
    assert.strictEqual(post(e, 'qlDanhSach', [e._props.ADMIN_KEY]).data.length !== 0, true);
  });
});

console.log(`\n${pass} bài kiểm tra đạt`);
