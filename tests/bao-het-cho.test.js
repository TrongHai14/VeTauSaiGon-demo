// Báo hết chỗ cả tàu / từng tầng và số chỗ còn: Sheet (lich-cho.gs), lịch, khung báo, chặn đặt quá số.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const doc = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
global.CAU_HINH = require('../js/cau-hinh.js').CAU_HINH;
const lc = require('../js/lich-cho.js');
const dc = require('../js/dat-cho.js');
const { DANH_SACH_TAU, GIA_TRE_EM } = require('../js/du-lieu-tau.js');
const { layNhomThucDon } = require('../js/hien-thi.js');
const { tauTheoNgay } = require('../js/gia-2027.js');
const { dichChuoi } = require('../js/ngon-ngu.js');
Object.assign(global, require('../js/tu-dien-en.js'));

const Q = 'indochina-queen', NGAY = '2026-12-29', HOM_NAY = '2026-12-28';
const voi = (slug, ngay, ds, viec) => {
  lc.CHO_CON_LAI[slug] = { [ngay]: ds };
  try { return viec(); } finally { delete lc.CHO_CON_LAI[slug]; delete lc.KHACH_DANG_XEM[slug]; }
};

// Apps Script chạy với Sheet giả tối thiểu.
function sheet(dongHetCho) {
  const tabs = {
    'Cài đặt': [['Mục', 'Giá trị']], 'Số chỗ riêng': [['x']], 'Đơn giữ chỗ': [['x']], 'Tổng hợp': [],
    'Ngày hết chỗ': [['Tàu (mã)', 'Ngày đi', 'Ghi chú']].concat(dongHetCho)
  };
  const tab = (t) => ({
    getLastRow: () => tabs[t].length, getDataRange: () => ({ getValues: () => tabs[t].map((r) => r.slice()) }), clear() { tabs[t] = []; },
    appendRow(r) { tabs[t].push(r.slice()); }, setFrozenRows() {},
    getRange: (a, b, c, d) => { const o = { setValues(v) { v.forEach((r, i) => { tabs[t][a - 1 + i] = r.slice(); }); return o; }, setValue() { return o; }, setNumberFormat() { return o; }, setFontWeight() { return o; } }; return o; }
  });
  const cache = {};
  const ctx = {
    SpreadsheetApp: { getActive: () => ({ getSheetByName: (t) => (tabs[t] ? tab(t) : null) }), flush() {} },
    CacheService: { getScriptCache: () => ({ get: (k) => cache[k] || null, put: (k, v) => { cache[k] = v; } }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    ContentService: { MimeType: {}, createTextOutput: (s) => ({ s, setMimeType() { return this; } }) },
    Utilities: { formatDate: (d) => new Date(d.getTime() + 7 * 3600e3).toISOString().slice(0, 10) }
  };
  vm.createContext(ctx);
  vm.runInContext(doc('cong-cu/google-sheet/lich-cho.gs'), ctx);
  return { ctx, tabs, lich: (tau, khach) => JSON.parse(ctx.doGet({ parameter: { action: 'lich', tau, thang: '2099-03', khach } }).s),
    giu: (d) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(Object.assign({ action: 'giu', tau: Q, ngay: '2099-03-11', treEm: 0, beMienPhi: 0, hoTen: 'A' }, d)) } }).s) };
}
const homNayVN = new Date(Date.now() + 7 * 3600e3).toISOString().slice(2, 10).replace(/-/g, '');

test('sheet: dong cu 3 cot van khoa ca tau; dong theo tang khong khoa ca tau; tra ve so cho tung tang', () => {
  const s = sheet([[Q, '2099-03-10', 'bao het'], [Q, '2099-03-11', '', 'Tầng 2', 0], [Q, '2099-03-11', '', 'tang 1', '12 chỗ'], [Q, '2099-03-12', '', '', 8], [Q, '2099-03-13', '', 'Cả tàu', 0]]);
  const hai = s.lich(Q, 2);
  assert.deepStrictEqual(hai.het, ['2099-03-10', '2099-03-13']);
  assert.deepStrictEqual(hai.cho, { '2099-03-11': [{ tang: 'Tầng 2', con: 0 }, { tang: 'tang 1', con: 12 }], '2099-03-12': [{ tang: '', con: 8 }] });
  assert.deepStrictEqual(s.lich(Q, 9).het, ['2099-03-10', '2099-03-12', '2099-03-13'], '9 khach khong du 8 cho');
  assert.deepStrictEqual(s.lich('indochina-star', 2), { ok: true, het: [], cho: {} });
});

test('sheet: giu cho bi tu choi khi tang het hoac khong du; tang khac van dat; web cu khong gui khu van chay', () => {
  const s = sheet([[Q, '2099-03-11', '', 'Tầng 2', 0], [Q, '2099-03-11', '', 'Tầng 1', 12]]);
  const don = (duoi, nl, khoa) => s.giu({ maDon: 'VT' + homNayVN + duoi, sdt: '091234560' + duoi.slice(-1), nguoiLon: nl, khu: khoa && [{ khoa, soCho: nl }] });
  assert.deepStrictEqual(don('AAA1', 2, ['tang 2']), { ok: false, loi: 'het-tang', tang: 'Tầng 2', con: 0 });
  assert.strictEqual(don('AAA2', 13, ['tang 1']).loi, 'het-tang');
  assert.strictEqual(don('AAA3', 12, ['tang 1']).ok, true);
  assert.strictEqual(don('AAA4', 5, ['tang 3', 'ngoai']).ok, true);
  assert.strictEqual(don('AAA5', 2, null).ok, true);
});

test('sheet: o "Con may cho" trong / het / chu la = 0; ghi trung tang lay so nho; khoaKhu giong web', () => {
  const { ctx } = sheet([]);
  for (const [v, so] of [['', 0], ['hết', 0], ['???', 0], [-3, 0], [12, 12], ['còn 7', 7], ['7 chỗ', 7]]) assert.strictEqual(ctx.soConLai(v), so, String(v));
  for (const t of ['', 'Cả tàu', 'Tầng 2', 'TẦNG2', 't3', 1, 'Phòng VIP', 'Sảnh ngoài (tầng 3)', 'Tour chiều', 'tour tối', 'Khoang lạ']) assert.strictEqual(ctx.khoaKhu(t), lc.khoaKhu(t), String(t));
  assert.deepStrictEqual(['TẦNG2', 't3', 1, 'Phòng VIP', 'Tour tối', 'toàn tàu'].map(lc.khoaKhu), ['tang 2', 'tang 3', 'tang 1', 'vip', 'toi', '']);
  assert.strictEqual(sheet([[Q, '2099-03-12', '', '', 8], [Q, '2099-03-12', '', '', 5]]).lich(Q, 1).cho['2099-03-12'][0].con, 5);
});

test('moi mon cua tau co tang deu gan dung tang (ca 2026, 31/12, 2027); 2 tau Princess khong gan', () => {
  for (const ngay of ['2026-12-29', '2026-12-31', '2027-01-15']) for (const t of DANH_SACH_TAU) for (const n of layNhomThucDon(tauTheoNgay(t, ngay))) for (const m of n.dong) {
    const khu = lc.khuCuaMon(t.slug, n, m);
    assert.strictEqual(khu.length > 0, !/princess/.test(t.slug), t.slug + ' ' + ngay + ' ' + n.tieuDe + ' ' + m.ten);
  }
  const khu = (ngay, re) => layNhomThucDon(tauTheoNgay(DANH_SACH_TAU.find((t) => t.slug === Q), ngay)).flatMap((n) => n.dong.filter((m) => re.test(n.tieuDe + '|' + m.ten)).map((m) => lc.khuCuaMon(Q, n, m).join()));
  assert.deepStrictEqual([...new Set(khu('2027-01-15', /^Set menu/))], ['tang 3,vip']);
  assert.deepStrictEqual(khu('2026-12-31', /Tầng 3/), ['tang 3,ngoai', 'tang 3,vip']);
});

test('khong co so thi khong hien gi: khong khung, khong nhan hot, lich nhu cu', () => {
  assert.deepStrictEqual(lc.CHO_CON_LAI, {}, 'file du lieu that khong duoc co so mau');
  assert.strictEqual(lc.taoBaoCho(Q, NGAY), '');
  assert.strictEqual(lc.taoNgayHotThang(Q, 2026, 12, HOM_NAY), '');
  assert.strictEqual(lc.trangThaiNgay(Q, NGAY, HOM_NAY), 'con');
});

test('lich va khung bao: ca tau con it, het tang, het moi tang, con nhieu thi khong gan hot', () => {
  voi(Q, NGAY, [{ tang: '', con: 8 }], () => {
    assert.strictEqual(lc.trangThaiNgay(Q, NGAY, HOM_NAY), 'it');
    assert.match(lc.taoLichThang(Q, 2026, 12, HOM_NAY, ''), /<small>Còn 8 chỗ<\/small>/);
    lc.KHACH_DANG_XEM[Q] = '9|0';
    assert.strictEqual(lc.trangThaiNgay(Q, NGAY, HOM_NAY), 'het');
  });
  voi(Q, NGAY, [{ tang: 'Tầng 2', con: 0 }, { tang: 'Tầng 1', con: 12 }], () => {
    assert.strictEqual(lc.trangThaiNgay(Q, NGAY, HOM_NAY), 'it');
    const h = lc.taoBaoCho(Q, NGAY);
    assert.match(h, /Ngày 29\/12\/2026 đang được nhiều khách lựa chọn/);
    assert.match(h, /Quý khách nên giữ chỗ sớm để có vị trí như ý\./);
    assert.match(h, /<span>Tầng 1<\/span> <b>Chỉ còn 12 chỗ cuối<\/b>/);
    assert.match(h, /<span>Tầng 2<\/span> <b>Đã kín chỗ<\/b>/);
    assert.match(lc.taoNgayHotThang(Q, 2026, 12, HOM_NAY), /data-ngay="2026-12-29"/);
  });
  voi(Q, NGAY, [1, 2, 3].map((t) => ({ tang: 'Tầng ' + t, con: 0 })), () => assert.strictEqual(lc.trangThaiNgay(Q, NGAY, HOM_NAY), 'het'));
  voi(Q, NGAY, [{ tang: 'Tầng 3', con: 60 }], () => {
    assert.strictEqual(lc.trangThaiNgay(Q, NGAY, HOM_NAY), 'con');
    assert.ok(!/hot/.test(lc.taoBaoCho(Q, NGAY)) && /Còn 60 chỗ/.test(lc.taoBaoCho(Q, NGAY)));
  });
  voi(Q, NGAY, [{ tang: '<img src=x>', con: 3 }], () => assert.ok(!lc.taoBaoCho(Q, NGAY).includes('<img')));
});

test('khung bao liet ke du cac tang: tang khong ghi so chi hien "Con cho", tang het bi tat', () => {
  const hien = (slug, ds) => voi(slug, NGAY, ds, () => [...lc.taoBaoCho(slug, NGAY).matchAll(/<li class="(\w+)"[^>]*><span>(.*?)<\/span> <b>(.*?)<\/b>/g)].map((m) => m.slice(1).join('|')));
  assert.deepStrictEqual(hien(Q, [{ tang: 'Tầng 2', con: 0 }, { tang: 'Tầng 1', con: 12 }]), ['it|Tầng 1|Chỉ còn 12 chỗ cuối', 'het|Tầng 2|Đã kín chỗ', 'con|Tầng 3|Vẫn còn chỗ']);
  assert.deepStrictEqual(hien(Q, [{ tang: 'VIP', con: 0 }]), ['con|Tầng 1|Vẫn còn chỗ', 'con|Tầng 2|Vẫn còn chỗ', 'con|Sảnh ngoài (tầng 3)|Vẫn còn chỗ', 'het|Phòng VIP|Đã kín chỗ']);
  assert.deepStrictEqual(hien('elite-of-saigon', [{ tang: 'Tầng 1', con: 0 }]), ['het|Tầng 1|Đã kín chỗ', 'con|Tầng 2|Vẫn còn chỗ', 'con|Tầng 3|Vẫn còn chỗ']);
  assert.deepStrictEqual(hien('stellar-of-saigon', [{ tang: 'Tour chiều', con: 0 }]), ['het|Tour chiều|Đã kín chỗ', 'con|Tour tối|Vẫn còn chỗ']);
  assert.deepStrictEqual(hien(Q, [{ tang: '', con: 8 }]), ['it|Cả tàu|Chỉ còn 8 chỗ cuối']);
  assert.deepStrictEqual(hien('saigon-princess', [{ tang: 'Tầng 1', con: 5 }]), ['it|Tầng 1|Chỉ còn 5 chỗ cuối']);
});

test('dat cho: chan tang het va qua so cho; tang khac dat duoc; mon tang het khong co nut chon', () => {
  const tau = DANH_SACH_TAU.find((t) => t.slug === Q);
  const don = (ma, nl, them) => Object.assign({ slugTau: Q, ngay: NGAY, loai: 'buffet', buffetMa: ma, nguoiLon: nl, treEm50: 0, treEmMienPhi: 0, mon: {} }, them);
  const loi = (d) => dc.kiemTraBuoc1(d, DANH_SACH_TAU, HOM_NAY, GIA_TRE_EM).loi.mon;
  voi(Q, NGAY, [{ tang: 'Tầng 2', con: 0 }, { tang: 'Tầng 1', con: 12 }], () => {
    assert.match(loi(don('0:1', 2)), /^Tầng 2 ngày này đã hết chỗ/);
    assert.match(loi(don('0:0', 13)), /^Tầng 1 ngày này chỉ còn 12 chỗ, không đủ cho 13 khách/);
    assert.match(loi(don('0:0', 11, { treEm50: 2 })), /13 khách/);
    assert.strictEqual(loi(don('0:0', 12)), undefined);
    assert.strictEqual(loi(don('0:2', 40)), undefined);
    const h = dc.taoKhoiChonMon(tau, don('', 2), GIA_TRE_EM, { linkZalo: '#' });
    assert.ok(h.includes('bao-cho hot') && !h.includes('value="0:1"') && h.includes('value="0:0"') && h.includes('value="0:2"'));
  });
  voi(Q, NGAY, [{ tang: 'Phòng VIP', con: 3 }], () => {
    assert.match(loi(don('', 2, { loai: 'setMenu', mon: { '1:0': 2, '1:1': 2 } })), /^Phòng VIP ngày này chỉ còn 3 chỗ, không đủ cho 4 khách/);
    assert.strictEqual(loi(don('0:2', 10)), undefined, 'buffet tang 3 ngoi sanh ngoai');
  });
});

test('tieng Anh: moi cau bao cho moi deu co ban dich', () => {
  for (const c of ['Ngày 29/12/2026 đang được nhiều khách lựa chọn', 'Những ngày đang được nhiều khách lựa chọn', 'Quý khách nên giữ chỗ sớm để có vị trí như ý.', 'Tình trạng chỗ ngày 29/12/2026', 'Chỉ còn 12 chỗ cuối', 'Vẫn còn chỗ', 'Đã kín chỗ', 'Còn 60 chỗ', 'Cả tàu', 'Tour chiều', 'Tour tối', 'Sảnh ngoài (tầng 3)', 'Phòng VIP', 'Tầng 3',
    'Tầng 2 ngày này đã hết chỗ, vui lòng chọn tầng khác hoặc ngày khác.', 'Tầng 1 ngày này chỉ còn 12 chỗ, không đủ cho 13 khách. Vui lòng chọn tầng khác hoặc ngày khác.', 'Thứ Ba, 29/12/2026 – Còn 8 chỗ',
    'Thực đơn đã chọn thuộc tầng hết chỗ ngày này, vui lòng chọn thực đơn khác hoặc ngày khác.', 'Tầng quý khách chọn chỉ còn 3 chỗ, vui lòng chọn tầng khác hoặc ngày khác.', 'Tầng quý khách chọn vừa hết chỗ, vui lòng chọn tầng khác hoặc ngày khác.',
    'Ngày đã chọn chỉ còn 8 chỗ, không đủ cho đoàn của quý khách. Vui lòng chọn ngày khác.']) assert.ok(dichChuoi(c, 'en'), c);
});

test('demo: so mau chi co o ban demo va ghi ro la so mau', () => {
  const { doiChoDemo } = require('../cong-cu/dua-len-demo.js');
  const ctx = {}; vm.createContext(ctx);
  vm.runInContext(doiChoDemo('js/lich-cho-du-lieu.js', doc('js/lich-cho-du-lieu.js')), ctx);
  assert.strictEqual(ctx.CHO_LA_SO_MAU, true);
  assert.ok(Object.keys(ctx.CHO_CON_LAI).length >= 3);
  assert.ok(!doc('js/lich-cho-du-lieu.js').includes('CHO_LA_SO_MAU'));
});
