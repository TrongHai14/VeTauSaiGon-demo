// NGÀY HẾT CHỖ / CÒN ÍT CHỖ – Ms Nguyên sửa file này.
// Mỗi dòng: 'năm-tháng-ngày': 'het'  (hết chỗ, khách không chọn được)
//           'năm-tháng-ngày': 'it'   (còn ít chỗ, vẫn đặt được, hiện màu cam)
// Viết đúng dạng 2026-12-24 (4 số năm - 2 số tháng - 2 số ngày), có dấu nháy ' ' và dấu phẩy cuối dòng.
// Ngày không ghi = còn chỗ. Ngày đã qua tự khoá.
// Lỡ gõ sai làm file lỗi: web KHÔNG hỏng, chỉ coi mọi ngày là còn chỗ (bấm F12 > Console sẽ thấy báo lỗi).
// Sửa xong, web thật có thể mất khoảng 10 phút mới cập nhật.
var LICH_CHO = {
  'indochina-star': {
    // '2026-12-24': 'het',
  },
  'ben-nghe': {
  },
  'indochina-queen': {
    // '2026-12-31': 'it',
  },
  'elite-of-saigon': {
  },
  'saigon-princess': {
  },
  'ben-thanh-princess': {
  },
  'stellar-of-saigon': {
  }
};

// SỐ CHỖ CÒN THEO TẦNG (dự phòng khi chưa nối Google Sheet; bình thường ghi ở Sheet, tab "Ngày hết chỗ").
// Chỉ ghi số tàu báo thật. tang '' = cả tàu; con: 0 = hết. Ví dụ:
//   'indochina-queen': { '2027-01-09': [{ tang: 'Tầng 1', con: 12 }, { tang: 'Tầng 2', con: 0 }] }
var CHO_CON_LAI = {};

if (typeof module !== 'undefined') {
  module.exports = { LICH_CHO: LICH_CHO, CHO_CON_LAI: CHO_CON_LAI };
}

var CHO_LA_SO_MAU = true;
(function () {
  function sau(n) { return new Date(Date.now() + 7 * 3600e3 + n * 864e5).toISOString().slice(0, 10); }
  function dat(slug, n, ds) { (CHO_CON_LAI[slug] = CHO_CON_LAI[slug] || {})[sau(n)] = ds; }
  dat('indochina-queen', 1, [{ tang: 'Tầng 1', con: 12 }, { tang: 'Tầng 2', con: 0 }]);
  dat('indochina-queen', 2, [{ tang: '', con: 8 }]);
  dat('indochina-queen', 5, [{ tang: '', con: 0 }]);
  dat('indochina-queen', 6, [{ tang: 'Tầng 3', con: 60 }]);
  dat('elite-of-saigon', 1, [{ tang: 'Tầng 1', con: 0 }, { tang: 'Tầng 2', con: 6 }]);
  dat('stellar-of-saigon', 1, [{ tang: 'Tour chiều', con: 0 }, { tang: 'Tour tối', con: 15 }]);
  dat('saigon-princess', 1, [{ tang: '', con: 10 }]);
})();
