// Lịch còn chỗ / hết chỗ theo từng tàu.
// Dữ liệu ngày hết chỗ nằm ở js/lich-cho-du-lieu.js (Ms Nguyên sửa file đó, không sửa file này).
// File dữ liệu lỗi hoặc thiếu: lịch vẫn chạy, coi mọi ngày là còn chỗ.

var TEN_TRANG_THAI_CHO = { con: 'Còn chỗ', it: 'Còn ít chỗ', het: 'Hết chỗ', qua: 'Đã qua', nghi: 'Tàu nghỉ' };

// Ngày tàu nghỉ cố định theo hợp đồng (không cho đặt, lịch hiện lý do). tu/den: 'YYYY-MM-DD', tính cả 2 đầu.
var NGAY_NGHI_TAU = {
  'ben-thanh-princess': [{ tu: '2027-02-03', den: '2027-02-10', lyDo: 'Nghỉ Tết', chiTiet: 'Tàu nghỉ Tết Âm lịch từ 03/02 đến 10/02/2027' }]
};
function ngayNghiCuaTau(slug, ngay) {
  var ds = (slug && Object.prototype.hasOwnProperty.call(NGAY_NGHI_TAU, slug) && NGAY_NGHI_TAU[slug]) || [];
  for (var i = 0; i < ds.length; i++) if (ngay >= ds[i].tu && ngay <= ds[i].den) return ds[i];
  return null;
}
var THU_NGAN = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
var THU_DAY_DU = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
var MAU_NGAY_LICH = /^\d{4}-\d{2}-\d{2}$/;

function haiSoLich(n) { return (n < 10 ? '0' : '') + n; }
function chuoiNgayLich(nam, thang, ngay) { return nam + '-' + haiSoLich(thang) + '-' + haiSoLich(ngay); }

// "Hôm nay" theo giờ Việt Nam (UTC+7), không theo đồng hồ máy khách (khách ở nước ngoài vẫn đúng ngày tàu chạy).
function ngayHomNayVN(bayGio) {
  var d = new Date((typeof bayGio === 'number' ? bayGio : Date.now()) + 7 * 3600 * 1000);
  return chuoiNgayLich(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

// ---------- Lịch online (Google Sheet) ----------
// LICH_ONLINE[slug + '|' + soKhach][ngay] = 'het': ngày không đủ chỗ cho đúng số khách đó (Web App trả về).
// KHACH_DANG_XEM[slug] = soKhach của đơn đang đặt: lịch và bước kiểm tra đọc đúng bảng của số khách này.
var LICH_ONLINE = {};
var KHACH_DANG_XEM = {};
var THOI_GIAN_CHO_ONLINE = 12000;
// Chuẩn hoá số khách (số, hoặc { khach, be }) thành khoá 'khach|be'.
function khoaKhach(x) {
  if (x && typeof x === 'object') return Math.max(1, x.khach | 0) + '|' + Math.max(0, x.be | 0);
  return Math.max(1, x | 0) + '|0';
}
// Promise có hạn chờ: quá ms thì trả giaTriHetGio (mạng chậm, Web App khởi động lâu).
function coHanCho(hua, ms, giaTriHetGio) {
  return new Promise(function (xong) {
    var daXong = false;
    var hen = setTimeout(function () { if (!daXong) { daXong = true; xong(giaTriHetGio); } }, ms);
    hua.then(function (kq) { if (!daXong) { daXong = true; clearTimeout(hen); xong(kq); } },
      function () { if (!daXong) { daXong = true; clearTimeout(hen); xong(giaTriHetGio); } });
  });
}
function urlLichOnline() {
  var ch = typeof CAU_HINH !== 'undefined' ? CAU_HINH : null;
  var url = ch && ch.lichChoOnline && ch.lichChoOnline.url;
  return typeof url === 'string' && /^https:\/\/script\.google(usercontent)?\.com\//.test(url) ? url : '';
}
// Tải ngày hết chỗ của 1 tàu trong 1 tháng (thang: 'YYYY-MM') cho số khách khach (số hoặc { khach, be }). xong(thanhCong).
function taiLichOnline(slug, thang, khach, xong) {
  var url = urlLichOnline();
  if (!url || !slug || typeof fetch !== 'function') { xong(false); return; }
  var k = khoaKhach(khach).split('|');
  var hua = fetch(url + '?action=lich&tau=' + encodeURIComponent(slug) + '&thang=' + encodeURIComponent(thang) + '&khach=' + k[0] + '&be=' + k[1])
    .then(function (tl) { return tl.json(); });
  coHanCho(hua, THOI_GIAN_CHO_ONLINE, null).then(function (kq) {
    if (!kq || kq.ok !== true || !kq.het || typeof kq.het.length !== 'number') { xong(false); return; }
    // Lưu theo đúng số khách đã hỏi: phản hồi về muộn của số khách cũ không làm sai bảng hiện tại.
    var khoa = slug + '|' + k[0] + '|' + k[1];
    var bang = LICH_ONLINE[khoa] || (LICH_ONLINE[khoa] = {});
    for (var ngay in bang) if (ngay.slice(0, 7) === thang) delete bang[ngay];
    for (var i = 0; i < kq.het.length; i++) if (MAU_NGAY_LICH.test(kq.het[i])) bang[kq.het[i]] = 'het';
    // Số chỗ còn từng tầng (Apps Script cũ chưa có thì bỏ qua).
    var choSlug = CHO_ONLINE[slug] || (CHO_ONLINE[slug] = {});
    for (var nc in choSlug) if (nc.slice(0, 7) === thang) delete choSlug[nc];
    for (var nm in (kq.cho || {})) if (MAU_NGAY_LICH.test(nm) && Array.isArray(kq.cho[nm])) choSlug[nm] = kq.cho[nm];
    xong(true);
  });
}

// Gửi yêu cầu giữ chỗ khi khách sang bước thanh toán. Trả Promise<{ ok, loi?, giuDen? }>;
// chưa cài lịch online thì { ok: false, loi: 'chua-cai' }, mạng lỗi thì { ok: false, loi: 'mang' }.
function giuChoOnline(thongTin) {
  var url = urlLichOnline();
  if (!url || typeof fetch !== 'function') return Promise.resolve({ ok: false, loi: 'chua-cai' });
  // text/plain: Apps Script không trả lời yêu cầu "preflight" của trình duyệt.
  var hua = fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(thongTin) })
    .then(function (tl) { return tl.json(); });
  return coHanCho(hua, THOI_GIAN_CHO_ONLINE, null).then(function (kq) {
    return kq && typeof kq.ok === 'boolean' ? kq : { ok: false, loi: 'mang' };
  });
}

// Hỏi trạng thái đơn trên Google Sheet. Trả Promise<'giu' | 'cho' | 'da-tt' | 'huy' | 'het-han' | 'khong-co' | ''>; '' là chưa cài hoặc lỗi mạng.
function trangThaiDonOnline(maDon) {
  var url = urlLichOnline();
  if (!url || typeof fetch !== 'function') return Promise.resolve('');
  var hua = fetch(url + '?action=trangThai&maDon=' + encodeURIComponent(maDon)).then(function (tl) { return tl.json(); });
  return coHanCho(hua, THOI_GIAN_CHO_ONLINE, null).then(function (kq) {
    return kq && kq.ok === true && typeof kq.trangThai === 'string' ? kq.trangThai : '';
  });
}

// Hỏi trạng thái nhiều đơn trong MỘT lần gọi (tối đa 20 mã). Trả Promise<{ maDon: trangThai }>; mã nào không có kết quả thì vắng.
// Apps Script cũ chưa có action=trangThaiNhieu thì tự hỏi từng đơn như trước (web không hỏng khi chưa dán mã mới).
var TOI_DA_MA_MOI_LAN_HOI = 20;
function trangThaiNhieuDonOnline(dsMa) {
  var url = urlLichOnline();
  var ds = (dsMa || []).slice(0, TOI_DA_MA_MOI_LAN_HOI);
  if (!url || typeof fetch !== 'function' || !ds.length) return Promise.resolve({});
  function tungDon() {
    return Promise.all(ds.map(function (ma) { return trangThaiDonOnline(ma); })).then(function (dsTT) {
      var ra = {};
      ds.forEach(function (ma, i) { if (dsTT[i]) ra[ma] = dsTT[i]; });
      return ra;
    });
  }
  if (ds.length === 1) return tungDon();
  var hua = fetch(url + '?action=trangThaiNhieu&maDon=' + encodeURIComponent(ds.join(','))).then(function (tl) { return tl.json(); });
  return coHanCho(hua, THOI_GIAN_CHO_ONLINE, null).then(function (kq) {
    if (kq && kq.ok === false && kq.loi === 'action') return tungDon();
    var ra = {};
    if (!kq || kq.ok !== true || !kq.trangThai || typeof kq.trangThai !== 'object') return ra;
    ds.forEach(function (ma) { if (typeof kq.trangThai[ma] === 'string') ra[ma] = kq.trangThai[ma]; });
    return ra;
  });
}

// Theo dõi nhiều đơn bằng MỘT đồng hồ: mỗi 30 giây gửi một yêu cầu cho tất cả mã còn chờ.
// xong(maDon, tt) gọi mỗi khi một đơn đổi trạng thái: 'huy' vẫn hỏi tiếp vì Ms Nguyên có thể xác nhận lại đơn hủy nhầm;
// 'da-tt' thì thôi hỏi đơn đó. Tab ẩn thì tạm ngừng, quay lại tab thì hỏi ngay. Sau 3 ngày (tính từ lần thêm mã gần nhất)
// thôi hẹn giờ nhưng quay lại tab vẫn hỏi. Trả { them(ma), bo(ma), dung() }.
var CHU_KY_HOI_TRANG_THAI = 30000;
var TRANG_THAI_SHEET = ['giu', 'cho', 'da-tt', 'huy', 'het-han'];
var THOI_GIAN_HEN_GIO_TOI_DA = 72 * 3600 * 1000;
function theoDoiNhieuDon(xong, hoiNhieu) {
  var hoi = hoiNhieu || trangThaiNhieuDonOnline;
  var dangTheo = {}; // ma → trạng thái đã báo
  var daDung = false, dangHoi = false, hoiLai = false, hen = null, ngheTab = false;
  var batDau = Date.now();
  function dsMa() { return Object.keys(dangTheo); }
  function coDocument() { return typeof document !== 'undefined' && document.addEventListener; }
  function batNghe() { if (!ngheTab && coDocument()) { document.addEventListener('visibilitychange', khiDoiTab); ngheTab = true; } }
  function tatNghe() { if (ngheTab && typeof document !== 'undefined' && document.removeEventListener) document.removeEventListener('visibilitychange', khiDoiTab); ngheTab = false; }
  function huyHen() { if (hen) clearTimeout(hen); hen = null; }
  function henLai() {
    huyHen();
    if (dsMa().length && Date.now() - batDau < THOI_GIAN_HEN_GIO_TOI_DA) hen = setTimeout(kiemTra, CHU_KY_HOI_TRANG_THAI);
  }
  function kiemTra() {
    if (daDung) return;
    if (dangHoi) return;
    var ds = dsMa();
    if (!ds.length) return;
    if (typeof document !== 'undefined' && document.hidden) { henLai(); return; }
    dangHoi = true;
    hoiLai = false;
    var hua;
    try { hua = Promise.resolve(hoi(ds)); } catch (loi) { hua = Promise.reject(loi); }
    hua.then(function (kq) {
      dangHoi = false;
      if (daDung) return;
      kq = kq || {};
      ds.forEach(function (ma) {
        var tt = kq[ma];
        if (!Object.prototype.hasOwnProperty.call(dangTheo, ma) || TRANG_THAI_SHEET.indexOf(tt) === -1 || tt === dangTheo[ma]) return;
        dangTheo[ma] = tt;
        if (tt === 'da-tt') delete dangTheo[ma];
        xong(ma, tt);
      });
      if (daDung) return;
      if (!dsMa().length) { huyHen(); tatNghe(); return; }
      if (hoiLai) { kiemTra(); return; }
      henLai();
    }, function () {
      dangHoi = false;
      if (daDung) return;
      if (hoiLai) { kiemTra(); return; }
      henLai();
    });
  }
  function khiDoiTab() { if (!document.hidden) kiemTra(); }
  return {
    them: function (ma) {
      if (daDung || !ma || Object.prototype.hasOwnProperty.call(dangTheo, ma)) return;
      dangTheo[ma] = '';
      batDau = Date.now();
      batNghe();
      // Đang chờ phản hồi của lần hỏi trước: mã mới được hỏi ngay khi lần đó xong.
      if (dangHoi) hoiLai = true; else kiemTra();
    },
    bo: function (ma) {
      delete dangTheo[ma];
      if (!dsMa().length) { huyHen(); tatNghe(); }
    },
    dangTheoDoi: function (ma) { return Object.prototype.hasOwnProperty.call(dangTheo, ma); },
    dung: function () { daDung = true; huyHen(); tatNghe(); }
  };
}

// Theo dõi một đơn (trang đặt chỗ sau khi khách bấm "Tôi đã chuyển khoản"). hoi(maDon) tuỳ chọn để test.
// Trả về hàm dừng theo dõi.
function theoDoiThanhToan(maDon, xong, hoi) {
  var hoiNhieu = hoi ? function (ds) {
    return Promise.all(ds.map(function (m) { return hoi(m); })).then(function (dsTT) {
      var ra = {};
      ds.forEach(function (m, i) { ra[m] = dsTT[i]; });
      return ra;
    });
  } : null;
  var tb = theoDoiNhieuDon(function (_ma, tt) {
    if (tt === 'da-tt') tb.dung();
    xong(tt);
  }, hoiNhieu);
  tb.them(maDon);
  return tb.dung;
}

// ---------- Giá đặc biệt (ngày lễ) từ Google Sheet ----------
// DS_GIA_DAC_BIET: [{ dot, tau, tu, den, mon: 'Tên bảng|Tên món', gia, ghiChu }]; null là chưa tải.
var DS_GIA_DAC_BIET = null;
var huaGiaDacBiet = null;
function taiGiaDacBiet(lamMoi) {
  var url = urlLichOnline();
  if (!url || typeof fetch !== 'function') return Promise.resolve([]);
  if (huaGiaDacBiet && !lamMoi) return huaGiaDacBiet;
  var hua = fetch(url + '?action=giaDacBiet').then(function (tl) { return tl.json(); });
  huaGiaDacBiet = coHanCho(hua, THOI_GIAN_CHO_ONLINE, null).then(function (kq) {
    if (!kq || kq.ok !== true || !kq.ds || typeof kq.ds.length !== 'number') { huaGiaDacBiet = null; return DS_GIA_DAC_BIET || []; }
    DS_GIA_DAC_BIET = kq.ds.filter(function (d) {
      return d && typeof d.tau === 'string' && MAU_NGAY_LICH.test(d.tu) && MAU_NGAY_LICH.test(d.den) && typeof d.mon === 'string' &&
        typeof d.gia === 'number' && d.gia > 0 && d.gia < 1e9 && d.gia === Math.round(d.gia);
    });
    return DS_GIA_DAC_BIET;
  });
  return huaGiaDacBiet;
}
// Giá đặc biệt của 1 tàu vào 1 ngày, dạng giá riêng { 'chiSoBang:chiSoDong': giá }. Đợt ghi sau đè đợt trước.
function giaDacBietCuaNgay(tau, ngay, ds) {
  var nguon = ds || DS_GIA_DAC_BIET || [];
  var ra = {};
  if (!tau || !ngay || !nguon.length) return ra;
  var theoMon = {};
  for (var i = 0; i < (tau.bangGia || []).length; i++) {
    var bang = tau.bangGia[i];
    for (var j = 0; j < (bang.dong || []).length; j++) theoMon[bang.tieuDe + '|' + bang.dong[j].ten] = i + ':' + j;
  }
  for (var k = 0; k < nguon.length; k++) {
    var d = nguon[k];
    if (d.tau !== tau.slug || d.tu > ngay || ngay > d.den || !theoMon[d.mon]) continue;
    ra[theoMon[d.mon]] = d.gia;
  }
  return ra;
}
// Các đợt giá đặc biệt còn hiệu lực của 1 tàu (để báo khách trên trang tàu / trang đặt chỗ).
function dotGiaDacBietCuaTau(slug, homNay, ds) {
  var nguon = ds || DS_GIA_DAC_BIET || [];
  var theoDot = {};
  var thuTu = [];
  for (var i = 0; i < nguon.length; i++) {
    var d = nguon[i];
    if (d.tau !== slug || d.den < homNay) continue;
    if (!theoDot[d.dot]) { theoDot[d.dot] = { tu: d.tu, den: d.den, ghiChu: d.ghiChu || '', mon: [] }; thuTu.push(d.dot); }
    theoDot[d.dot].mon.push({ mon: d.mon, gia: d.gia });
  }
  return thuTu.map(function (k) { return theoDot[k]; });
}

// ---------- Số chỗ còn theo tầng ----------
// Chỉ dùng số Ms Nguyên ghi ở Google Sheet (tab "Ngày hết chỗ") hoặc CHO_CON_LAI trong js/lich-cho-du-lieu.js; không có số thì không hiện gì.
// CHO_ONLINE[slug][ngay] = [{ tang: 'Tầng 2', con: 0 }]; tang '' = cả tàu.
var CHO_ONLINE = {};
// Còn từ bấy nhiêu chỗ trở xuống (hoặc có tầng đã hết) thì gắn nhãn "Đang rất hot".
var NGUONG_CHO_HOT = 20;
var TEN_KHU = { vip: 'Phòng VIP', ngoai: 'Sảnh ngoài (tầng 3)', chieu: 'Tour chiều', toi: 'Tour tối' };
// Tên tầng gõ tay → khoá so sánh. Phải giống khoaKhu trong cong-cu/google-sheet/lich-cho.gs.
function khoaKhu(ten) {
  var s = String(ten === null || ten === undefined ? '' : ten).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/\s+/g, ' ').trim();
  if (!s || s === 'ca tau' || s === 'toan tau') return '';
  if (/vip/.test(s)) return 'vip';
  if (/ngoai/.test(s)) return 'ngoai';
  if (/chieu/.test(s)) return 'chieu';
  if (/toi/.test(s)) return 'toi';
  var m = /^(?:tang|t)? ?(\d)$/.exec(s) || /tang ?(\d)/.exec(s);
  return m ? 'tang ' + m[1] : s;
}
function tenKhu(khoa, tenGoc) {
  if (!khoa) return 'Cả tàu';
  if (/^tang \d$/.test(khoa)) return 'Tầng ' + khoa.slice(5);
  return Object.prototype.hasOwnProperty.call(TEN_KHU, khoa) ? TEN_KHU[khoa] : String(tenGoc || khoa);
}
// Số chỗ còn đã ghi cho 1 tàu 1 ngày: [{ khoa, ten, con }], cả tàu đứng đầu rồi theo tên tầng. Không ghi thì [].
function layChoConLai(slug, ngay) {
  if (!slug || !ngay) return [];
  var cuaFile = (typeof CHO_CON_LAI === 'object' && CHO_CON_LAI && CHO_CON_LAI[slug] && CHO_CON_LAI[slug][ngay]) || [];
  var nguon = [].concat(cuaFile, (CHO_ONLINE[slug] && CHO_ONLINE[slug][ngay]) || []);
  var ra = [];
  nguon.forEach(function (x) {
    if (!x || typeof x.con !== 'number' || !(x.con >= 0)) return;
    var khoa = khoaKhu(x.tang), con = Math.floor(x.con);
    var trung = ra.filter(function (y) { return y.khoa === khoa; })[0];
    if (trung) trung.con = Math.min(trung.con, con);
    else ra.push({ khoa: khoa, ten: tenKhu(khoa, x.tang), con: con });
  });
  return xepKhu(ra);
}
// Thứ tự hiện: cả tàu, tour, tầng 1–2–3, sảnh ngoài và phòng VIP (tầng 3) nằm ngay sau tầng 3.
function xepKhu(ds) {
  function thuTu(k) { return k === 'ngoai' ? 'tang 3a' : k === 'vip' ? 'tang 3b' : k === 'toi' ? 'chieu2' : k; }
  return ds.sort(function (a, b) { return thuTu(a.khoa) < thuTu(b.khoa) ? -1 : thuTu(a.khoa) > thuTu(b.khoa) ? 1 : 0; });
}
// Các khoá tầng của 1 món theo bảng giá, vd Queen "Set menu" (phòng VIP tầng 3) → ['tang 3', 'vip'].
// Bảng giá không ghi tầng (2 tàu Princess) → []: chỉ báo cho khách biết, không khoá món.
function khuCuaMon(slug, nhom, mon) {
  var chu = nhom.tieuDe + ' ' + mon.ten;
  var ra = [];
  if (/Tour chiều/.test(nhom.tieuDe)) ra.push('chieu');
  if (/Tour tối/.test(nhom.tieuDe)) ra.push('toi');
  var m = /Tầng (\d)/i.exec(mon.ten) || /Tầng (\d)/i.exec(nhom.tieuDe);
  if (m) ra.push('tang ' + m[1]);
  if (slug === 'indochina-queen') {
    // Queen: set menu chỉ phục vụ ở phòng VIP tầng 3; buffet tầng 3 ngồi sảnh ngoài.
    if (/^Set menu/.test(nhom.tieuDe)) ra = ['tang 3', 'vip'];
    else if (m && m[1] === '3') ra.push(/VIP/.test(chu) ? 'vip' : 'ngoai');
  }
  return ra;
}
// Số chỗ còn của tầng phục vụ món này; không ghi thì Infinity.
function conChoCuaMon(slug, ngay, nhom, mon) {
  var khu = khuCuaMon(slug, nhom, mon);
  return layChoConLai(slug, ngay).reduce(function (it, x) { return x.khoa && khu.indexOf(x.khoa) !== -1 ? Math.min(it, x.con) : it; }, Infinity);
}
// Các nhóm thực đơn đang bán của tàu vào ngày đó ([] nếu trang không nạp dữ liệu tàu).
function layNhomCuaNgay(slug, ngay) {
  var trinhDuyet = typeof DANH_SACH_TAU !== 'undefined' && typeof layNhomThucDon === 'function';
  if (!trinhDuyet && (typeof module === 'undefined' || typeof require !== 'function')) return [];
  var ds = trinhDuyet ? DANH_SACH_TAU : require('./du-lieu-tau.js').DANH_SACH_TAU;
  var layNhom = trinhDuyet ? layNhomThucDon : require('./hien-thi.js').layNhomThucDon;
  var theoNgay = typeof tauTheoNgay === 'function' ? tauTheoNgay : trinhDuyet ? function (t) { return t; } : require('./gia-2027.js').tauTheoNgay;
  var tau = ds.filter(function (t) { return t.slug === slug; })[0];
  return tau ? layNhom(theoNgay(tau, ngay)) : [];
}
// Mọi món của tàu ngày đó đều ở tầng đã hết: coi như hết cả tàu.
function hetMoiTang(slug, ngay) {
  if (!layChoConLai(slug, ngay).some(function (x) { return x.khoa && x.con === 0; })) return false;
  var nhom = layNhomCuaNgay(slug, ngay);
  return nhom.length > 0 && nhom.every(function (n) { return n.dong.every(function (m) { return conChoCuaMon(slug, ngay, n, m) === 0; }); });
}
// Ngày đã có ghi chú theo tầng: thêm các tầng đang bán mà không ghi số (con: null → "Còn chỗ", không kèm số).
function layDuTang(slug, ngay, ds) {
  if (!ds.some(function (x) { return x.khoa; })) return ds;
  var ra = ds.slice();
  function daCo(khoa) { return ra.some(function (x) { return x.khoa === khoa; }); }
  var cacKhu = [];
  layNhomCuaNgay(slug, ngay).forEach(function (n) { n.dong.forEach(function (m) { cacKhu.push(khuCuaMon(slug, n, m)); }); });
  cacKhu.forEach(function (khu) {
    if (!khu.length || khu.some(daCo)) return;
    // Queen tầng 3 chỉ ghi phòng VIP (hoặc chỉ sảnh ngoài): phần còn lại hiện đúng tên khu, không gọi chung "Tầng 3".
    var chiaKhu = ds.some(function (x) { return (x.khoa === 'vip' || x.khoa === 'ngoai') && khu[0] === 'tang 3'; });
    var khoa = chiaKhu ? khu[khu.length - 1] : khu[0];
    ra.push({ khoa: khoa, ten: tenKhu(khoa), con: null });
  });
  return xepKhu(ra);
}
function lopCho(con) { return con === 0 ? 'het' : con !== null && con <= NGUONG_CHO_HOT ? 'it' : 'con'; }
function laNgayHot(ds) { return ds.some(function (x) { return x.con <= NGUONG_CHO_HOT; }); }
// Câu chữ nhẹ nhàng, sang (Ferb 30/12/2026: "câu từ hay hơn").
function chuConCho(con) { return con === null ? 'Vẫn còn chỗ' : con === 0 ? 'Đã kín chỗ' : con <= NGUONG_CHO_HOT ? 'Chỉ còn ' + con + ' chỗ cuối' : 'Còn ' + con + ' chỗ'; }
function anToanCho(chu) { return String(chu).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
var CHU_SO_MAU = typeof CHO_LA_SO_MAU !== 'undefined' && CHO_LA_SO_MAU ? '<p class="bao-cho-mau">Số chỗ trên bản demo là số mẫu.</p>' : '';
// Khung nổi bật báo số chỗ của ngày khách chọn (trang đặt chỗ). Không có số thì ''.
function taoBaoCho(slug, ngay) {
  var ds = layChoConLai(slug, ngay);
  if (!ds.length) return '';
  var hot = laNgayHot(ds);
  var ngayVN = ngay.slice(8) + '/' + ngay.slice(5, 7) + '/' + ngay.slice(0, 4);
  return '<div class="bao-cho' + (hot ? ' hot' : '') + '" role="status"><p class="bao-cho-dau">' +
    (hot ? 'Ngày ' + ngayVN + ' đang được nhiều khách lựa chọn' : 'Tình trạng chỗ ngày ' + ngayVN) + '</p>' +
    (hot ? '<p class="bao-cho-phu">Quý khách nên giữ chỗ sớm để có vị trí như ý.</p>' : '') + '<ul>' +
    layDuTang(slug, ngay, ds).map(function (x) {
      return '<li class="' + lopCho(x.con) + '"' + (x.con === 0 ? ' aria-disabled="true"' : '') + '><span>' + anToanCho(x.ten) + '</span> <b>' + chuConCho(x.con) + '</b></li>';
    }).join('') + '</ul>' + CHU_SO_MAU + '</div>';
}
// Danh sách "ngày đang hot" của tháng đang xem (trang tàu), bấm vào là sang đặt chỗ ngày đó. Tối đa 5 ngày.
function taoNgayHotThang(slug, nam, thang, homNay) {
  var dong = [];
  for (var d = 1; d <= 31 && dong.length < 5; d++) {
    var ngay = chuoiNgayLich(nam, thang, d);
    var ds = layChoConLai(slug, ngay);
    if (!ds.length || !laNgayHot(ds)) continue;
    var tt = trangThaiNgay(slug, ngay, homNay);
    if (tt !== 'it' && tt !== 'con') continue;
    var thu = THU_NGAN[new Date(Date.UTC(nam, thang - 1, d)).getUTCDay()];
    dong.push('<button type="button" class="ngay-hot" data-ngay="' + ngay + '"><b><span>' + thu + '</span> ' + haiSoLich(d) + '/' + haiSoLich(thang) + '</b>' +
      layDuTang(slug, ngay, ds).map(function (x) { return '<span class="' + lopCho(x.con) + '"><span>' + anToanCho(x.ten) + '</span> <span>' + chuConCho(x.con) + '</span></span>'; }).join('') + '</button>');
  }
  return dong.length ? '<div class="bao-cho hot"><p class="bao-cho-dau">Những ngày đang được nhiều khách lựa chọn</p>' + dong.join('') + CHU_SO_MAU + '</div>' : '';
}

// Bảng ngày của một tàu, đã chuẩn hoá ('HET' → 'het', bỏ khoảng trắng). Ghi sai định dạng thì báo ở Console.
var daCanhBaoLich = {};
function layBangLich(slug, lich) {
  var nguon = lich || (typeof LICH_CHO === 'object' && LICH_CHO) || {};
  var bang = (nguon && typeof nguon[slug] === 'object' && nguon[slug]) || {};
  var ra = {};
  for (var ngay in bang) {
    if (!Object.prototype.hasOwnProperty.call(bang, ngay)) continue;
    var khoa = String(ngay).trim();
    var tt = String(bang[ngay]).trim().toLowerCase();
    if (MAU_NGAY_LICH.test(khoa) && (tt === 'het' || tt === 'it')) { ra[khoa] = tt; continue; }
    if (!daCanhBaoLich[slug + khoa] && typeof console !== 'undefined' && console.warn) {
      daCanhBaoLich[slug + khoa] = true;
      console.warn('lich-cho-du-lieu.js: bỏ qua "' + ngay + '": "' + bang[ngay] + '" của ' + slug + ' (viết dạng \'2026-12-24\': \'het\' hoặc \'it\')');
    }
  }
  // Lịch online: ngày hết chỗ ghi đè (chỉ khi không truyền lich riêng, tức đang chạy trên web).
  var online = !lich && LICH_ONLINE[slug + '|' + (KHACH_DANG_XEM[slug] || '1|0')];
  if (online) for (var n in online) ra[n] = 'het';
  if (!lich && slug) {
    // Số chỗ còn đã ghi: không đủ cho số khách đang xem (hoặc mọi tầng đã hết) thì khoá; còn ít thì cam.
    var soKhach = parseInt(KHACH_DANG_XEM[slug] || '1', 10);
    var cacNgay = Object.keys(CHO_ONLINE[slug] || {}).concat(Object.keys((typeof CHO_CON_LAI === 'object' && CHO_CON_LAI && CHO_CON_LAI[slug]) || {}));
    cacNgay.forEach(function (ng) {
      var ds = layChoConLai(slug, ng);
      if (!ds.length || ra[ng] === 'het') return;
      if ((!ds[0].khoa && ds[0].con < soKhach) || hetMoiTang(slug, ng)) ra[ng] = 'het';
      else if (laNgayHot(ds)) ra[ng] = 'it';
    });
  }
  return ra;
}

// Trạng thái một ngày của một tàu: 'qua' | 'het' | 'it' | 'con'.
function trangThaiNgay(slug, ngay, homNay, lich) {
  if (!ngay || ngay < homNay) return 'qua';
  if (ngayNghiCuaTau(slug, ngay)) return 'nghi';
  return layBangLich(slug, lich)[ngay] || 'con';
}

// HTML lịch một tháng. thang: 1–12. ngayChon: 'YYYY-MM-DD' hoặc ''.
// Chưa chọn tàu (slug rỗng) thì chỉ khoá ngày đã qua.
function taoLichThang(slug, nam, thang, homNay, ngayChon, lich) {
  var dauThang = new Date(Date.UTC(nam, thang - 1, 1));
  var soNgay = new Date(Date.UTC(nam, thang, 0)).getUTCDate();
  // Tuần bắt đầu từ thứ Hai.
  var lech = (dauThang.getUTCDay() + 6) % 7;
  var thangHomNay = homNay.slice(0, 7);
  var thangNay = nam + '-' + haiSoLich(thang);
  var bang = slug ? layBangLich(slug, lich) : {};
  var html = '<div class="lich-dau">' +
    '<button type="button" class="lich-chuyen" data-lich-thang="-1" aria-label="Tháng trước"' + (thangNay <= thangHomNay ? ' disabled' : '') + '>‹</button>' +
    '<b class="lich-ten-thang">Tháng ' + thang + '/' + nam + '</b>' +
    '<button type="button" class="lich-chuyen" data-lich-thang="1" aria-label="Tháng sau">›</button></div>' +
    '<div class="lich-luoi">';
  var thuTuThu = [1, 2, 3, 4, 5, 6, 0];
  for (var t = 0; t < 7; t++) html += '<span class="lich-thu" aria-hidden="true">' + THU_NGAN[thuTuThu[t]] + '</span>';
  for (var k = 0; k < lech; k++) html += '<span class="lich-trong"></span>';
  for (var d = 1; d <= soNgay; d++) {
    var ngay = chuoiNgayLich(nam, thang, d);
    var nghi = slug && ngay >= homNay ? ngayNghiCuaTau(slug, ngay) : null;
    var tt = ngay < homNay ? 'qua' : (nghi ? 'nghi' : (bang[ngay] || 'con'));
    var thu = THU_DAY_DU[(lech + d - 1 + 1) % 7];
    var khoa = tt === 'qua' || tt === 'het' || tt === 'nghi';
    var nhanTT = nghi ? nghi.lyDo : TEN_TRANG_THAI_CHO[tt];
    // Có số chỗ cả tàu thì ghi thẳng số (kể cả khi không đủ cho đoàn đang xem).
    var choNgay = !lich && slug && (tt === 'con' || tt === 'it' || tt === 'het') ? layChoConLai(slug, ngay) : [];
    if (choNgay.length && !choNgay[0].khoa && choNgay[0].con > 0 && !hetMoiTang(slug, ngay)) nhanTT = 'Còn ' + choNgay[0].con + ' chỗ';
    html += '<button type="button" class="lich-ngay lich-' + tt + (tt === 'nghi' ? ' lich-het' : '') + (ngay === ngayChon ? ' chon' : '') + (ngay === homNay ? ' hom-nay' : '') + '"' +
      ' data-ngay="' + ngay + '"' + (khoa ? ' disabled' : '') + (ngay === ngayChon ? ' aria-pressed="true"' : ' aria-pressed="false"') +
      (nghi ? ' title="' + nghi.chiTiet + '"' : '') +
      ' aria-label="' + thu + ', ' + haiSoLich(d) + '/' + haiSoLich(thang) + '/' + nam + ' – ' + (nghi ? nghi.chiTiet : nhanTT) + '">' +
      '<span class="lich-so">' + d + '</span>' +
      (slug && tt !== 'qua' ? '<small>' + nhanTT + '</small>' : '') + '</button>';
  }
  html += '</div>';
  if (slug) {
    html += '<div class="lich-chu-thich"><span class="cham cham-con"></span><span>Còn chỗ</span>' +
      '<span class="cham cham-it"></span><span>Còn ít chỗ</span><span class="cham cham-het"></span><span>Hết chỗ</span></div>';
  }
  return html;
}

// Gắn lịch vào khung. layTau(): slug tàu đang chọn. chonNgay(ngay): gọi khi khách bấm một ngày.
// Trả về { ve(ngayChon) } để vẽ lại khi đổi tàu hoặc đổi ngày từ nơi khác; khung không có thì trả null.
// tuyChon (không bắt buộc): { hienNgayHot: true → thêm danh sách ngày sắp hết chỗ dưới lịch, layKhach: fn → số chỗ cần, khiCapNhat: fn() gọi sau khi tải xong lịch online }.
function ganLichCho(khung, homNay, layTau, chonNgay, ngayDau, tuyChon) {
  if (!khung) return null;
  tuyChon = tuyChon || {};
  var daTai = {};
  var nam = Number(homNay.slice(0, 4));
  var thang = Number(homNay.slice(5, 7));
  if (ngayDau && ngayDau >= homNay) { nam = Number(ngayDau.slice(0, 4)); thang = Number(ngayDau.slice(5, 7)); }
  var ngayChon = ngayDau || '';
  // Vùng đọc cho trình đọc màn hình nằm ngoài phần vẽ lại (đọc tên tháng khi chuyển tháng).
  var thongBao = { textContent: '' };
  if (typeof document !== 'undefined' && document.createElement && khung.parentNode) {
    thongBao = document.createElement('span');
    thongBao.className = 'an-man-hinh';
    thongBao.setAttribute('aria-live', 'polite');
    khung.parentNode.insertBefore(thongBao, khung.nextSibling);
  }
  function veThang() {
    var slug = layTau();
    khung.innerHTML = taoLichThang(slug, nam, thang, homNay, ngayChon) + (slug && tuyChon.hienNgayHot ? taoNgayHotThang(slug, nam, thang, homNay) : '');
  }
  function ve() {
    var slugVe = layTau();
    if (slugVe) KHACH_DANG_XEM[slugVe] = khoaKhach(typeof tuyChon.layKhach === 'function' ? tuyChon.layKhach() : 1);
    veThang();
    taiThangNay();
  }
  // Tải ngày hết chỗ online của tháng đang xem (mỗi tàu/tháng/số khách tải 1 lần), xong thì vẽ lại.
  function taiThangNay() {
    var slug = layTau();
    if (!slug || !urlLichOnline()) return;
    var khach = typeof tuyChon.layKhach === 'function' ? tuyChon.layKhach() : 1;
    KHACH_DANG_XEM[slug] = khoaKhach(khach);
    var thangChuoi = nam + '-' + haiSoLich(thang);
    var khoa = slug + '|' + thangChuoi + '|' + KHACH_DANG_XEM[slug];
    if (daTai[khoa]) return;
    daTai[khoa] = true;
    if (khung.classList) khung.classList.add('dang-tai');
    taiLichOnline(slug, thangChuoi, khach, function (ok) {
      if (khung.classList) khung.classList.remove('dang-tai');
      if (!ok) { delete daTai[khoa]; return; }
      veThang();
      if (typeof tuyChon.khiCapNhat === 'function') tuyChon.khiCapNhat();
    });
  }
  // Vẽ lại xoá nút đang được chọn bằng bàn phím: đặt lại focus vào đúng nút.
  function focusLai(chon) {
    if (!khung.querySelector) return;
    var nut = khung.querySelector(chon);
    if (nut && nut.disabled) nut = khung.querySelector('[data-lich-thang="1"]');
    if (nut && nut.focus) nut.focus();
  }
  khung.addEventListener('click', function (e) {
    var chuyen = e.target.closest('[data-lich-thang]');
    if (chuyen && !chuyen.disabled) {
      var huong = chuyen.getAttribute('data-lich-thang');
      thang += Number(huong);
      if (thang < 1) { thang = 12; nam--; }
      if (thang > 12) { thang = 1; nam++; }
      ve();
      thongBao.textContent = 'Tháng ' + thang + '/' + nam;
      focusLai('[data-lich-thang="' + huong + '"]');
      return;
    }
    var nut = e.target.closest('[data-ngay]');
    if (!nut || nut.disabled) return;
    ngayChon = nut.getAttribute('data-ngay');
    ve();
    focusLai('[data-ngay="' + ngayChon + '"]');
    chonNgay(ngayChon);
  });
  ve();
  return {
    ve: function (ngayMoi) {
      if (typeof ngayMoi === 'string') ngayChon = ngayMoi;
      ve();
    },
    // Tải lại lịch online (vd. sau khi giữ chỗ thất bại vì vừa hết chỗ).
    taiLai: function () {
      daTai = {};
      ve();
    }
  };
}

if (typeof module !== 'undefined') {
  if (typeof LICH_CHO === 'undefined') {
    try { var LICH_CHO = require('./lich-cho-du-lieu.js').LICH_CHO; var CHO_CON_LAI = require('./lich-cho-du-lieu.js').CHO_CON_LAI; } catch (loi) { /* thiếu file dữ liệu: coi như còn chỗ */ }
  }
  module.exports = {
    LICH_CHO: LICH_CHO, trangThaiNgay: trangThaiNgay, taoLichThang: taoLichThang, ganLichCho: ganLichCho, NGAY_NGHI_TAU: NGAY_NGHI_TAU, ngayNghiCuaTau: ngayNghiCuaTau,
    TEN_TRANG_THAI_CHO: TEN_TRANG_THAI_CHO, ngayHomNayVN: ngayHomNayVN, layBangLich: layBangLich,
    CHO_CON_LAI: CHO_CON_LAI, CHO_ONLINE: CHO_ONLINE, layChoConLai: layChoConLai, khoaKhu: khoaKhu, khuCuaMon: khuCuaMon, conChoCuaMon: conChoCuaMon,
    chuConCho: chuConCho, taoBaoCho: taoBaoCho, taoNgayHotThang: taoNgayHotThang, NGUONG_CHO_HOT: NGUONG_CHO_HOT,
    LICH_ONLINE: LICH_ONLINE, KHACH_DANG_XEM: KHACH_DANG_XEM, taiLichOnline: taiLichOnline, giuChoOnline: giuChoOnline, urlLichOnline: urlLichOnline, coHanCho: coHanCho,
    trangThaiDonOnline: trangThaiDonOnline, theoDoiThanhToan: theoDoiThanhToan, CHU_KY_HOI_TRANG_THAI: CHU_KY_HOI_TRANG_THAI,
    trangThaiNhieuDonOnline: trangThaiNhieuDonOnline, theoDoiNhieuDon: theoDoiNhieuDon,
    taiGiaDacBiet: taiGiaDacBiet, giaDacBietCuaNgay: giaDacBietCuaNgay, dotGiaDacBietCuaTau: dotGiaDacBietCuaTau
  };
}
