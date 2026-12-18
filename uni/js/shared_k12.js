/**
 * ==============================================================================
 * QZCore Phổ Thông (v1.0) — Lõi Nghiệp vụ Dùng Chung (GDPT 2018 • TT 89 • TT 22)
 * ==============================================================================
 * Tệp: backend/core/10_Shared.js
 * Tác giả: Trần Mạnh Tường (UFM)
 *
 * Bao gồm:
 * - Định nghĩa 16 trang tính Google Sheets, 8 thư mục Drive & cột Plain Text '@'
 * - Sinh ID câu hỏi 2 khúc 10 ký tự chống trùng (<KY_HIEU_CHU_DE>_<10_KY_TU>)
 * - Chấm điểm 3 dạng TNKQ (mcq_single, true_false_group, short_answer chống bẫy nghìn)
 * - Xáo trộn đề xác định theo studentSeed bảo toàn chùm câu chung ngữ liệu (groupId)
 * - Tước sạch đáp án / rubric / reviewHistory trước khi phát đề cho học sinh (K3)
 * - Bộ thẩm định tự động V01–V12 (V08_DUP, V08_SIMILAR, V12_TF_GROUP, V12_PASSAGE...)
 * - Ký & kiểm chứng mã toàn vẹn pháp lý HMAC-SHA256 (QZ89-...) theo Điều 15 TT 89
 * - Đóng gói & giải mã tải trọng Mã QR Cứu hộ siêu gọn (~300 byte) cho Mobile 4G
 * ==============================================================================
 */

var SharedK12 = (function() {
  'use strict';

  var ID_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // 31 ký tự (bỏ 0/O, 1/I/L)
  var ID_SUFFIX_LEN = 10;

  var SHEETS = {
    CAU_HINH: 'CauHinh',
    DANH_SACH_LOP: 'DanhSachLop',
    KET_QUA: 'KetQua',
    CHI_TIET_BAI_LAM: 'ChiTietBaiLam',
    BAI_LAM_TU_LUAN: 'BaiLamTuLuan',
    SO_DIEM_MON_HOC: 'SoDiemMonHoc',
    NHAT_KY_DIEU_CHINH_DIEM: 'NhatKyDieuChinhDiem',
    ATTEMPTS: '_Attempts',
    NHAT_KY_VI_PHAM: 'NhatKyViPham',
    NHAT_KY_HANH_VI: 'NhatKy_HanhVi_HocSinh',
    PHAN_TICH_CAU_HOI: 'PhanTichCauHoi',
    BAI_TAP: 'BaiTap',
    THEO_DOI_BAI_TAP: 'TheoDoi_BaiTap',
    NHAT_KY_LUYEN_TAP: 'NhatKyLuyenTap',
    NHAT_KY_BAO_LOI: 'NhatKyBaoLoi',
    LOG: '_Log'
  };

  var FOLDERS = {
    DU_LIEU_RA_DE: '00_du_lieu_ra_de',
    NGAN_HANG_THO: '01_ngan_hang_de_tho',
    NGAN_HANG_CHINH: '02_ngan_hang_de',
    DE_THI: '03_de_thi',
    DE_THUC_HANH: '04_de_thuc_hanh',
    BAI_TAP_SUB: 'bai_tap',
    XUAT_BAN_PDF: '05_xuat_ban_pdf',
    SAO_LUU: '06_sao_luu',
    ANH_TU_LUAN: '07_anh_tu_luan'
  };

  var SHEET_HEADERS = {};
  SHEET_HEADERS[SHEETS.CAU_HINH] = ['ThamSo', 'GiaTri', 'MoTa'];
  SHEET_HEADERS[SHEETS.DANH_SACH_LOP] = [
    'maHocSinh', 'hoDem', 'ten', 'lop', 'email', 'ngaySinh',
    'soLuotUuTien', 'themThoiGianPhut', 'heSoThoiGian',
    'hinhThucHoaNhap', 'mienMon', 'hocCumChuyenDe', 'ghiChu'
  ];
  SHEET_HEADERS[SHEETS.KET_QUA] = [
    'attemptId', 'examId', 'hocKy', 'loaiDiem', 'cotDiemSoDiem',
    'thoiGianNop', 'maHocSinh', 'hoTen', 'lop',
    'soCauDungTN', 'tongSoCauTN', 'diemTN', 'diemTuLuan', 'tongDiem',
    'mucDanhGia', 'thoiGianLamGiay', 'soViPham', 'tongGiayVangMat',
    'trangThai', 'maToanVen', 'nguoiChamTuLuan', 'thoiGianChotDiem'
  ];
  SHEET_HEADERS[SHEETS.CHI_TIET_BAI_LAM] = [
    'attemptId', 'examId', 'questionId', 'topicId', 'level', 'type',
    'luaChon', 'dung', 'diemCau', 'diemToiDa'
  ];
  SHEET_HEADERS[SHEETS.BAI_LAM_TU_LUAN] = [
    'attemptId', 'examId', 'maHocSinh', 'hoTen', 'lop', 'questionId',
    'noiDungBaiLam', 'anhDinhKemUrl', 'diemCham', 'diemToiDa',
    'chiTietRubricJson', 'nhanXetGV', 'nguoiCham', 'thoiGianCham'
  ];
  SHEET_HEADERS[SHEETS.SO_DIEM_MON_HOC] = [
    'maHocSinh', 'hoTen', 'lop', 'hocKy',
    'DDGtx_1', 'DDGtx_2', 'DDGtx_3', 'DDGtx_4', 'DDGtx_5',
    'DDGgk', 'DDGck', 'DTBmhk', 'DTBmcn',
    'DTBmhkII_Lai', 'DTBmcn_Lai', 'nhanXetMonHoc', 'trangThaiMien'
  ];
  SHEET_HEADERS[SHEETS.NHAT_KY_DIEU_CHINH_DIEM] = [
    'thoiGian', 'attemptId', 'maHocSinh', 'examId', 'truongSua',
    'giaTriCu', 'giaTriMoi', 'lyDoDieuChinh', 'soBienBanPheDuyet',
    'nguoiSua', 'prevMaToanVen', 'newMaToanVen'
  ];
  SHEET_HEADERS[SHEETS.ATTEMPTS] = [
    'attemptId', 'examId', 'maHocSinh', 'hoTen', 'lop',
    'startTime', 'deadline', 'trangThai', 'answersJson', 'essayDraftJson',
    'violationCount', 'totalAwaySeconds', 'compactDescriptorJson',
    'tienDo', 'capNhatCuoi', 'sessionToken', 'seenEventIdsJson'
  ];
  SHEET_HEADERS[SHEETS.NHAT_KY_VI_PHAM] = [
    'thoiGian', 'attemptId', 'maHocSinh', 'loaiViPham',
    'chiTiet', 'tinhNguong', 'tongViPham', 'awaySeconds'
  ];
  SHEET_HEADERS[SHEETS.NHAT_KY_HANH_VI] = [
    'thoiGian', 'email', 'maHocSinh', 'hoTen', 'lop',
    'loaiHinh', 'maDe', 'chiTiet', 'hanhDong', 'moTa', 'userAgent'
  ];
  SHEET_HEADERS[SHEETS.PHAN_TICH_CAU_HOI] = [
    'examId', 'questionId', 'topicId', 'level', 'type',
    'N', 'tyLeDung', 'doPhanBiet', 'canhBao'
  ];
  SHEET_HEADERS[SHEETS.BAI_TAP] = [
    'assignmentId', 'title', 'fileName', 'lopApDung',
    'openAt', 'deadline', 'maxAttempts', 'trangThai', 'createdAt'
  ];
  SHEET_HEADERS[SHEETS.THEO_DOI_BAI_TAP] = [
    'thoiGianNop', 'assignmentId', 'maHocSinh', 'hoTen', 'lop',
    'diem10', 'soLanLam', 'trangThai'
  ];
  SHEET_HEADERS[SHEETS.NHAT_KY_LUYEN_TAP] = [
    'thoiGian', 'maHocSinh', 'hoTen', 'lop', 'topicId', 'subTopic',
    'soCauDung', 'tongSoCau', 'diem10', 'soLuotDaDung'
  ];
  SHEET_HEADERS[SHEETS.NHAT_KY_BAO_LOI] = [
    'thoiGian', 'maHocSinh', 'hoTen', 'lop',
    'examOrTopicId', 'questionId', 'noiDungBaoLoi', 'trangThaiXuLy'
  ];
  SHEET_HEADERS[SHEETS.LOG] = ['thoiGian', 'mucDo', 'phanHe', 'thongDiep', 'chiTiet'];

  var PLAIN_TEXT_COLUMN_NAMES = {
    maHocSinh: true,
    lop: true,
    attemptId: true,
    examId: true,
    maToanVen: true,
    assignmentId: true,
    maDe: true,
    prevMaToanVen: true,
    newMaToanVen: true
  };

  /**
   * Làm tròn 1 chữ số thập phân chuẩn Điều 5 khoản 3b Thông tư 22/2021/TT-BGDĐT
   */
  /**
   * Làm tròn 1 chữ số thập phân bằng số nguyên đơn vị 1/10.000 (Quy tắc K1, Điều 5.3b TT 22)
   * Triệt tiêu sai số dấu phẩy động IEEE-754 tại mọi biên ,x5 (7.25, 7.35, 8.15...)
   */
  function toScaled10000(x) {
    var num = Number(x);
    if (!isFinite(num)) return 0;
    return Math.round(num * 10000);
  }

  function round1(x) {
    var num = Number(x);
    if (!isFinite(num)) return 0;
    var sign = num < 0 ? -1 : 1;
    var units = Math.round(Math.abs(num) * 10000);
    return sign * (Math.floor((units + 500) / 1000) / 10);
  }

  /**
   * Giữ chính xác 4 chữ số thập phân dạng số (tránh sai số làm tròn kép cho diemTN)
   */
  function round4(x) {
    var num = Number(x);
    if (!isFinite(num)) return 0;
    return Math.round(num * 10000) / 10000;
  }

  /**
   * Chuẩn hóa chuỗi 4 chữ số thập phân để đưa vào chuỗi ký HMAC-SHA256
   */
  function fmt4(x) {
    if (x === '' || x === null || x === undefined) return '';
    var num = Number(x);
    if (!isFinite(num)) return '';
    return (Math.round((num + 1e-12) * 10000) / 10000).toFixed(4);
  }

  /**
   * Quy đổi mức Đạt ('D') / Chưa đạt ('CD') cho môn nhận xét (Điều 5.3a & 10.4 TT 22)
   */
  function toPassFailLabel(score, passThreshold) {
    var threshold = (passThreshold !== undefined && passThreshold !== null && passThreshold !== '')
      ? Number(passThreshold)
      : 5.0;
    return Number(score) + 1e-9 >= threshold ? 'D' : 'CD';
  }

  /**
   * Sinh chuỗi ngẫu nhiên mật mã từ bảng 31 ký tự
   */
  function _randomCode10() {
    var chars = [];
    if (typeof require === 'function') {
      try {
        var crypto = require('crypto');
        var bytes = crypto.randomBytes(ID_SUFFIX_LEN);
        for (var i = 0; i < ID_SUFFIX_LEN; i++) {
          chars.push(ID_ALPHABET[bytes[i] % ID_ALPHABET.length]);
        }
        return chars.join('');
      } catch (_) {}
    }
    for (var j = 0; j < ID_SUFFIX_LEN; j++) {
      var idx = Math.floor(Math.random() * ID_ALPHABET.length);
      chars.push(ID_ALPHABET[idx]);
    }
    return chars.join('');
  }

  /**
   * Sinh ID câu hỏi 2 khúc `<KY_HIEU_CHU_DE>_<10_KY_TU>` chống trùng tuyệt đối
   */
  function generateQuestionId(topicPrefix, existingIds) {
    var cleanPrefix = String(topicPrefix || 'CAUHOI')
      .toUpperCase()
      .replace(/[^A-Z0-9_]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '') || 'CAUHOI';

    var hasFn = function(id) {
      if (!existingIds) return false;
      if (typeof existingIds.has === 'function') return existingIds.has(id);
      if (Array.isArray(existingIds)) return existingIds.indexOf(id) !== -1;
      return Boolean(existingIds[id]);
    };

    for (var attempt = 0; attempt < 100; attempt++) {
      var candidate = cleanPrefix + '_' + _randomCode10();
      if (!hasFn(candidate)) {
        if (existingIds && typeof existingIds.add === 'function') existingIds.add(candidate);
        return candidate;
      }
    }
    throw new Error('Không thể sinh ID câu hỏi không trùng sau 100 lần thử.');
  }

  /**
   * Kiểm tra định dạng ID 2 khúc mới (10 ký tự chuẩn) hoặc ID tương thích ngược
   */
  function isCanonicalTwoPartId(id) {
    return /^[A-Z0-9]+(?:_[A-Z0-9]+)*_[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{10}$/.test(String(id || ''));
  }

  function isValidCompatibleQuestionId(id) {
    return /^[A-Z0-9]+(?:_[A-Z0-9]+)+$/.test(String(id || ''));
  }

  /**
   * Phân tích giá trị số của câu Trả lời ngắn (`short_answer`) — Chống bẫy phân cách hàng nghìn
   * Quy ước SPEC/02:
   * - Cả ',' và '.' (xuất hiện tối đa 1 lần) đều là dấu thập phân ("10.800" -> 10.8, KHÔNG biến thành 10800!).
   * - Nếu có khoảng trắng giữa chữ số hoặc >= 2 dấu '.'/',' -> báo lỗi bẫy hàng nghìn (hasSeparatorTrap: true).
   * - Hỗ trợ phân số tối giản `a/b` (mẫu khác 0).
   */
  function parseShortAnswerNumeric(raw) {
    if (raw === null || raw === undefined) {
      return { valid: false, value: NaN, hasSeparatorTrap: false };
    }
    var s = String(raw).trim();
    if (!s) {
      return { valid: false, value: NaN, hasSeparatorTrap: false };
    }

    // Phát hiện khoảng trắng giữa các chữ số (VD: "10 800")
    if (/\d\s+\d/.test(s)) {
      return { valid: false, value: NaN, hasSeparatorTrap: true };
    }

    // Kiểm tra phân số a/b trước
    var fracMatch = s.match(/^([+-]?\d+(?:[.,]\d+)?)\s*\/\s*([+-]?\d+(?:[.,]\d+)?)$/);
    if (fracMatch) {
      var num = Number(fracMatch[1].replace(',', '.'));
      var den = Number(fracMatch[2].replace(',', '.'));
      if (!isFinite(num) || !isFinite(den) || Math.abs(den) < 1e-12) {
        return { valid: false, value: NaN, hasSeparatorTrap: false };
      }
      return { valid: true, value: num / den, hasSeparatorTrap: false };
    }

    // Đếm số dấu chấm và phẩy
    var sepMatches = s.match(/[.,]/g);
    if (sepMatches && sepMatches.length >= 2) {
      return { valid: false, value: NaN, hasSeparatorTrap: true };
    }

    var normalized = s.replace(',', '.');
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(normalized)) {
      return { valid: false, value: NaN, hasSeparatorTrap: false };
    }

    var val = Number(normalized);
    return { valid: isFinite(val), value: val, hasSeparatorTrap: false };
  }

  function _normalizeAnswerLetterOrIndex(ans) {
    if (ans === null || ans === undefined || ans === '') return -1;
    if (typeof ans === 'number' && isFinite(ans)) return Math.floor(ans);
    var s = String(ans).trim().toUpperCase();
    var letters = ['A', 'B', 'C', 'D', 'E', 'F'];
    var lIdx = letters.indexOf(s);
    if (lIdx !== -1) return lIdx;
    if (/^\d+$/.test(s)) return parseInt(s, 10);
    return -1;
  }

  /**
   * Chấm điểm 1 câu hỏi TNKQ chuẩn GDPT 2018 (`mcq_single`, `true_false_group`, `short_answer`)
   */
  function gradeQuestion(question, studentAnswer, opts) {
    opts = opts || {};
    var q = question || {};
    var qType = q.type === 'fill_blank' ? 'short_answer' : q.type;
    var maxScore = Number(q.maxScore !== undefined ? q.maxScore : 0.25);

    // Chế độ cho trọn điểm câu lỗi khi chấm lại toàn ca thi (admin_regradeExam)
    if (opts.bonusQuestionIds && (
      (Array.isArray(opts.bonusQuestionIds) && opts.bonusQuestionIds.indexOf(q.id) !== -1) ||
      (opts.bonusQuestionIds[q.id] === true)
    )) {
      return {
        isCorrect: true,
        score: round4(maxScore),
        maxScore: maxScore,
        detail: { bonusFullCredit: true }
      };
    }

    if (qType === 'mcq_single') {
      var expectedIdx = _normalizeAnswerLetterOrIndex(q.correct);
      var origExpectedIdx = (q._origCorrect !== undefined && q._origCorrect !== null)
        ? Number(q._origCorrect)
        : expectedIdx;
      var chosenIdx = -1;
      var okMcq = false;
      var origChosen = null;

      if (studentAnswer && typeof studentAnswer === 'object' && studentAnswer.origOptionIndex !== undefined) {
        origChosen = Number(studentAnswer.origOptionIndex);
        okMcq = isFinite(origChosen) && origChosen >= 0 && origChosen === origExpectedIdx;
        if (Array.isArray(q._optionPerm)) {
          chosenIdx = q._optionPerm.indexOf(origChosen);
        } else {
          chosenIdx = origChosen;
        }
      } else {
        chosenIdx = _normalizeAnswerLetterOrIndex(studentAnswer);
        okMcq = chosenIdx >= 0 && chosenIdx === expectedIdx;
        if (chosenIdx >= 0 && Array.isArray(q._optionPerm) && q._optionPerm[chosenIdx] !== undefined) {
          origChosen = q._optionPerm[chosenIdx];
        } else if (chosenIdx >= 0) {
          origChosen = chosenIdx;
        }
      }
      return {
        isCorrect: okMcq,
        score: okMcq ? round4(maxScore) : 0,
        maxScore: maxScore,
        origOptionIndex: origChosen,
        normalizedChoice: chosenIdx >= 0 ? ['A', 'B', 'C', 'D', 'E', 'F'][chosenIdx] || String(chosenIdx) : ''
      };
    }

    if (qType === 'true_false_group') {
      var stmts = Array.isArray(q.statements) ? q.statements : [];
      var ansObj = {};
      if (Array.isArray(studentAnswer)) {
        for (var ai = 0; ai < studentAnswer.length; ai++) {
          ansObj[['a', 'b', 'c', 'd'][ai] || String(ai)] = studentAnswer[ai];
        }
      } else if (studentAnswer && typeof studentAnswer === 'object') {
        ansObj = studentAnswer;
      } else if (typeof studentAnswer === 'string' && studentAnswer.trim().charAt(0) === '{') {
        try { ansObj = JSON.parse(studentAnswer); } catch (_) { ansObj = {}; }
      }

      var correctCount = 0;
      var answeredCount = 0;
      for (var i = 0; i < stmts.length; i++) {
        var st = stmts[i];
        var sid = st.id || ['a', 'b', 'c', 'd'][i];
        var rawVal = ansObj[sid];
        if (rawVal === null || rawVal === undefined || rawVal === '') continue;
        var boolVal = (rawVal === true || rawVal === 'true' || rawVal === 'TRUE' || rawVal === 'D');
        if (rawVal === false || rawVal === 'false' || rawVal === 'FALSE' || rawVal === 'S') {
          boolVal = false;
        }
        answeredCount++;
        var expectedBool = (st.correct !== undefined) ? Boolean(st.correct) : Boolean(st.isTrue);
        if (boolVal === expectedBool) {
          correctCount++;
        }
      }

      var mode = opts.tfScoringMode || q.scoringMode || 'moet_progressive';
      var ratio = 0;
      if (mode === 'linear') {
        ratio = stmts.length > 0 ? (correctCount / stmts.length) : 0;
      } else {
        // Thang lũy tiến chuẩn Bộ GD&ĐT: 0 -> 0, 1 -> 0.10, 2 -> 0.25, 3 -> 0.50, 4 -> 1.00
        var progTable = [0, 0.10, 0.25, 0.50, 1.00];
        var clamped = Math.max(0, Math.min(4, correctCount));
        ratio = progTable[clamped];
      }

      var tfScore = round4(ratio * maxScore);
      return {
        isCorrect: stmts.length === 4 && correctCount === 4,
        score: tfScore,
        maxScore: maxScore,
        correctCount: correctCount,
        answeredCount: answeredCount,
        scoringMode: mode
      };
    }

    if (qType === 'short_answer') {
      if (studentAnswer === null || studentAnswer === undefined || String(studentAnswer).trim() === '') {
        return { isCorrect: false, score: 0, maxScore: maxScore };
      }
      var rawStr = String(studentAnswer).trim();
      var caseSens = Boolean(q.caseSensitive);

      // 1. Kiểm tra acceptedAnswers dạng chuỗi khớp trực tiếp (nếu có)
      if (Array.isArray(q.acceptedAnswers) && q.acceptedAnswers.length > 0) {
        for (var a = 0; a < q.acceptedAnswers.length; a++) {
          var acc = String(q.acceptedAnswers[a]).trim();
          var matchedStr = caseSens
            ? (rawStr === acc)
            : (rawStr.toLowerCase() === acc.toLowerCase());
          if (matchedStr) {
            return { isCorrect: true, score: round4(maxScore), maxScore: maxScore };
          }
        }
      }

      // 2. Kiểm tra matchRegex (cho Hóa học, Tin học, Tiếng Anh)
      if (q.matchRegex) {
        try {
          var re = new RegExp(q.matchRegex, caseSens ? '' : 'i');
          if (re.test(rawStr)) {
            return { isCorrect: true, score: round4(maxScore), maxScore: maxScore };
          }
        } catch (_) {}
      }

      // 3. Đối chiếu số học chuẩn (chống bẫy phân cách hàng nghìn)
      if (q.correct !== undefined && q.correct !== null && q.correct !== '') {
        var parsedTarget = parseShortAnswerNumeric(q.correct);
        var parsedStudent = parseShortAnswerNumeric(rawStr);
        if (parsedTarget.valid && parsedStudent.valid) {
          var tol = Math.max(0, Number(q.tolerance) || 0);
          if (Math.abs(parsedStudent.value - parsedTarget.value) <= tol + 1e-9) {
            return {
              isCorrect: true,
              score: round4(maxScore),
              maxScore: maxScore,
              numericValue: parsedStudent.value
            };
          }
          return {
            isCorrect: false,
            score: 0,
            maxScore: maxScore,
            numericValue: parsedStudent.value
          };
        }

        // Nếu đáp án gốc là chuỗi chữ thuần túy (không phải số)
        if (!parsedTarget.valid && !parsedStudent.hasSeparatorTrap) {
          var targetStr = String(q.correct).trim();
          var textOk = caseSens
            ? (rawStr === targetStr)
            : (rawStr.toLowerCase() === targetStr.toLowerCase());
          return {
            isCorrect: textOk,
            score: textOk ? round4(maxScore) : 0,
            maxScore: maxScore
          };
        }
      }

      return { isCorrect: false, score: 0, maxScore: maxScore };
    }

    // Dạng essay: không chấm tự động trong phần TNKQ
    return { isCorrect: false, score: 0, maxScore: maxScore, isEssay: true };
  }

  /**
   * Bộ sinh số giả ngẫu nhiên xác định (FNV-1a + Mulberry32) từ chuỗi studentSeed
   */
  function createSeededRng(seedStr) {
    var str = String(seedStr || 'QZCORE_K12_SEED');
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    var state = h >>> 0;
    return function() {
      state = (state + 0x6D2B79F5) >>> 0;
      var t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function _shuffleArrayInPlace(arr, rng) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function _deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  /**
   * Xáo trộn đề xác định cho từng học sinh theo `studentSeed`:
   * - Giữ đúng trình tự 4 phần (mcq_single -> true_false_group -> short_answer -> essay).
   * - Các câu có chung `groupId` (chùm bài đọc / bảng số liệu `passage`) luôn đi cùng nhau thành 1 khối liền kề!
   * - Nếu `lockOrderInGroup !== false`, giữ nguyên thứ tự các câu bên trong cùng `groupId` và đảm bảo `passage` nằm ở câu đầu cụm.
   */
  function shuffleExamForStudent(questions, studentSeed, opts) {
    opts = opts || {};
    var doShuffleQ = opts.shuffleQuestions !== false;
    var doShuffleOpt = opts.shuffleOptions !== false;
    var rng = createSeededRng(studentSeed);

    var partOrder = ['mcq_single', 'true_false_group', 'short_answer', 'essay'];
    var byPart = { mcq_single: [], true_false_group: [], short_answer: [], essay: [] };

    for (var i = 0; i < (questions || []).length; i++) {
      var qCopy = _deepClone(questions[i]);
      var t = qCopy.type === 'fill_blank' ? 'short_answer' : (qCopy.type || 'mcq_single');
      if (!byPart[t]) byPart[t] = [];
      byPart[t].push(qCopy);
    }

    var finalQuestions = [];

    for (var p = 0; p < partOrder.length; p++) {
      var pKey = partOrder[p];
      var list = byPart[pKey];
      if (!list || !list.length) continue;

      // Gom thành các cụm (cluster): câu lẻ = cụm 1 phần tử; câu có groupId = gom chung 1 cụm
      var clusters = [];
      var groupMap = {};

      for (var k = 0; k < list.length; k++) {
        var item = list[k];
        if (item.groupId) {
          var gid = String(item.groupId);
          if (!groupMap[gid]) {
            groupMap[gid] = { groupId: gid, items: [] };
            clusters.push(groupMap[gid]);
          }
          groupMap[gid].items.push(item);
        } else {
          clusters.push({ groupId: null, items: [item] });
        }
      }

      if (doShuffleQ && clusters.length > 1) {
        _shuffleArrayInPlace(clusters, rng);
      }

      for (var c = 0; c < clusters.length; c++) {
        var cluster = clusters[c];
        var cItems = cluster.items;

        if (cluster.groupId && cItems.length > 1) {
          // Bảo toàn passage ở đầu cụm nếu có xáo trộn nội bộ
          var sharedPassage = null;
          for (var m = 0; m < cItems.length; m++) {
            if (cItems[m].passage) {
              sharedPassage = cItems[m].passage;
              break;
            }
          }
          var lockInGroup = cItems[0].lockOrderInGroup !== false;
          if (!lockInGroup && doShuffleQ) {
            _shuffleArrayInPlace(cItems, rng);
          }
          if (sharedPassage) {
            cItems[0].passage = sharedPassage;
          }
        }

        for (var idx = 0; idx < cItems.length; idx++) {
          var qObj = cItems[idx];
          if (qObj.type === 'mcq_single' && doShuffleOpt && Array.isArray(qObj.options) && qObj.options.length > 1) {
            var perm = [];
            for (var oi = 0; oi < qObj.options.length; oi++) perm.push(oi);
            _shuffleArrayInPlace(perm, rng);

            var oldCorrect = _normalizeAnswerLetterOrIndex(qObj.correct);
            var newOptions = [];
            var newExplanations = Array.isArray(qObj.explanations) ? [] : undefined;
            var newCorrect = 0;

            for (var ni = 0; ni < perm.length; ni++) {
              var origIdx = perm[ni];
              newOptions.push(qObj.options[origIdx]);
              if (newExplanations) {
                newExplanations.push(qObj.explanations[origIdx] || '');
              }
              if (origIdx === oldCorrect) {
                newCorrect = ni;
              }
            }
            qObj.options = newOptions;
            qObj.correct = newCorrect;
            qObj._origCorrect = oldCorrect;
            qObj._optionPerm = perm;
            if (newExplanations) qObj.explanations = newExplanations;
          } else if (qObj.type === 'true_false_group' && qObj.shuffleStatements === true && Array.isArray(qObj.statements)) {
            _shuffleArrayInPlace(qObj.statements, rng);
          }
          finalQuestions.push(qObj);
        }
      }
    }

    return finalQuestions;
  }

  /**
   * Tước sạch 100% đáp án, rubric, lời giải và lịch sử duyệt trước khi gửi xuống WebClient (Quy tắc K3)
   */
  function stripSecretsForStudent(examOrQuestions) {
    function cleanOneQuestion(q) {
      var copy = _deepClone(q);
      delete copy.correct;
      delete copy.acceptedAnswers;
      delete copy.matchRegex;
      delete copy.tolerance;
      delete copy.explanation;
      delete copy.explanations;
      delete copy.rubric;
      delete copy.sampleSolution;
      delete copy.reviewCount;
      delete copy.reviewHistory;
      if (Array.isArray(copy._optionPerm)) {
        copy.origOptionIndices = copy._optionPerm.slice();
        copy.shuffleAlgoVersion = 1;
      }
      delete copy._optionPerm;
      delete copy._origCorrect;

      if (Array.isArray(copy.statements)) {
        copy.statements = copy.statements.map(function(st) {
          var stClean = _deepClone(st);
          delete stClean.correct;
          delete stClean.explanation;
          return stClean;
        });
      }
      return copy;
    }

    if (Array.isArray(examOrQuestions)) {
      return examOrQuestions.map(cleanOneQuestion);
    }
    var examCopy = _deepClone(examOrQuestions || {});
    if (Array.isArray(examCopy.questions)) {
      examCopy.questions = examCopy.questions.map(cleanOneQuestion);
    }
    delete examCopy.variants;
    delete examCopy.blueprint;
    return examCopy;
  }

  function _normalizeTextForSimilarity(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .replace(/[^\p{L}\p{N}$\\]+/gu, '')
      .trim();
  }

  function _hasUnbalancedDollars(text) {
    if (!text) return false;
    var s = String(text).replace(/\\\$/g, '');
    var withoutDouble = s.replace(/\$\$[\s\S]*?\$\$/g, '');
    var singles = withoutDouble.match(/\$/g);
    return Boolean(singles && (singles.length % 2 !== 0));
  }

  /**
   * Bộ quy tắc thẩm định tự động `V01 – V12` chuẩn GDPT 2018 (SPEC/02 Phần 4)
   */
  function validateBankQuestions(questions, examPassagesMap) {
    var errors = [];
    var warnings = [];
    var seenIds = {};
    var seenNormTexts = {};
    var validLevels = { BIET: true, HIEU: true, VAN_DUNG: true };
    var validTypes = { mcq_single: true, true_false_group: true, short_answer: true, fill_blank: true, essay: true };

    var list = Array.isArray(questions) ? questions : [];

    // Tiền kiểm tra chùm ngữ liệu (groupId -> có ít nhất 1 passage & cùng topicId)
    var groupInfo = {};
    for (var g = 0; g < list.length; g++) {
      var gq = list[g] || {};
      if (gq.groupId) {
        var gid = String(gq.groupId);
        if (!groupInfo[gid]) {
          groupInfo[gid] = {
            hasPassage: Boolean((examPassagesMap && examPassagesMap[gid]) || gq.passage),
            topicId: gq.topicId || ''
          };
        } else {
          if (gq.passage) groupInfo[gid].hasPassage = true;
          if (gq.topicId && groupInfo[gid].topicId && gq.topicId !== groupInfo[gid].topicId) {
            groupInfo[gid].topicMismatch = true;
          }
        }
      }
    }

    for (var i = 0; i < list.length; i++) {
      var q = list[i] || {};
      var qid = String(q.id || '').trim();
      var label = qid || ('Câu #' + (i + 1));

      // V01 / V08_DUP: Mã ID hợp lệ (tương thích ngược ID cũ + chuẩn 2 khúc mới) và không trùng
      if (!qid || !isValidCompatibleQuestionId(qid)) {
        errors.push({ code: 'V01_ID', questionId: label, message: 'ID câu hỏi thiếu hoặc sai quy cách [A-Z0-9_].' });
      } else if (seenIds[qid]) {
        errors.push({ code: 'V08_DUP', questionId: qid, message: 'Trùng lặp mã ID câu hỏi: ' + qid });
      } else {
        seenIds[qid] = true;
      }

      // V02: Loại câu hỏi & mức độ
      if (!validTypes[q.type]) {
        errors.push({ code: 'V02_TYPE', questionId: label, message: 'Loại câu hỏi không hợp lệ: ' + q.type });
      }
      if (!validLevels[q.level]) {
        errors.push({ code: 'V03_LEVEL', questionId: label, message: 'Mức độ phải thuộc BIET / HIEU / VAN_DUNG.' });
      }

      // V04: Nội dung câu hỏi & công thức KaTeX cân bằng dấu $ (hỗ trợ cả khóa `question` và `stem`)
      var qText = (q.question !== undefined && q.question !== null && String(q.question).trim()) ? q.question : q.stem;
      if (!qText || !String(qText).trim()) {
        errors.push({ code: 'V04_EMPTY', questionId: label, message: 'Nội dung câu hỏi đang để trống.' });
      } else {
        if (_hasUnbalancedDollars(qText)) {
          errors.push({ code: 'V05_KATEX', questionId: label, message: 'Công thức KaTeX bị lẻ dấu $ trong đề bài.' });
        }
        var normQ = (q.type || '') + '::' + _normalizeTextForSimilarity(qText);
        if (normQ.length > 15 && seenNormTexts[normQ] && !q.groupId) {
          warnings.push({
            code: 'V08_SIMILAR',
            questionId: label,
            message: 'Nội dung câu hỏi trùng/rất giống với câu ' + seenNormTexts[normQ]
          });
        } else {
          seenNormTexts[normQ] = label;
        }
      }

      // V12_YCCD_WARN: Cảnh báo nhẹ nếu thiếu Yêu cầu cần đạt
      if (!q.yeuCauCanDat || !String(q.yeuCauCanDat).trim()) {
        warnings.push({
          code: 'V12_YCCD_WARN',
          questionId: label,
          message: 'Chưa điền Yêu cầu cần đạt (yeuCauCanDat) phục vụ xuất Bản đặc tả CV 7991.'
        });
      }

      // V12_PASSAGE: Kiểm tra chùm câu hỏi chung ngữ liệu
      if (q.groupId) {
        var gi = groupInfo[String(q.groupId)];
        if (!gi || !gi.hasPassage) {
          errors.push({
            code: 'V12_PASSAGE',
            questionId: label,
            message: 'Chùm câu hỏi groupId="' + q.groupId + '" thiếu nội dung ngữ liệu (passage).'
          });
        }
        if (gi && gi.topicMismatch) {
          errors.push({
            code: 'V12_PASSAGE',
            questionId: label,
            message: 'Các câu trong cùng groupId="' + q.groupId + '" phải thuộc cùng topicId.'
          });
        }
      }

      // Kiểm định chi tiết theo từng dạng câu
      var qType = q.type === 'fill_blank' ? 'short_answer' : q.type;
      if (qType === 'mcq_single') {
        if (!Array.isArray(q.options) || q.options.length < 2) {
          errors.push({ code: 'V06_MCQ_OPTS', questionId: label, message: 'Câu mcq_single phải có mảng options hợp lệ.' });
        } else {
          var cIdx = _normalizeAnswerLetterOrIndex(q.correct);
          if (cIdx < 0 || cIdx >= q.options.length) {
            errors.push({ code: 'V07_MCQ_ANS', questionId: label, message: 'Đáp án đúng (correct) của mcq_single nằm ngoài phạm vi options.' });
          }
        }
      } else if (qType === 'true_false_group') {
        if (!Array.isArray(q.statements) || q.statements.length !== 4) {
          errors.push({
            code: 'V12_TF_GROUP',
            questionId: label,
            message: 'Câu true_false_group bắt buộc có đúng 4 mệnh đề (statements.length === 4).'
          });
        } else {
          var seenStmtTexts = {};
          for (var s = 0; s < 4; s++) {
            var st = q.statements[s] || {};
            if (typeof st.correct !== 'boolean') {
              errors.push({
                code: 'V12_TF_GROUP',
                questionId: label,
                message: 'Mệnh đề thứ ' + (s + 1) + ' phải có trường correct kiểu boolean (true/false).'
              });
            }
            if (!validLevels[st.level]) {
              errors.push({
                code: 'V12_TF_GROUP',
                questionId: label,
                message: 'Mệnh đề thứ ' + (s + 1) + ' bắt buộc khai báo level (BIET/HIEU/VAN_DUNG) cho Ma trận CV 7991.'
              });
            }
            var stNorm = _normalizeTextForSimilarity(st.text);
            if (!stNorm) {
              errors.push({ code: 'V12_TF_GROUP', questionId: label, message: 'Mệnh đề thứ ' + (s + 1) + ' bị trống nội dung.' });
            } else if (seenStmtTexts[stNorm]) {
              errors.push({ code: 'V12_TF_GROUP', questionId: label, message: 'Trùng lặp nội dung giữa các mệnh đề trong cùng câu Đúng–Sai.' });
            } else {
              seenStmtTexts[stNorm] = true;
            }
          }
        }
      } else if (qType === 'short_answer') {
        var hasAns = (q.correct !== undefined && q.correct !== null && String(q.correct).trim() !== '') ||
          (Array.isArray(q.acceptedAnswers) && q.acceptedAnswers.length > 0) ||
          Boolean(q.matchRegex);
        if (!hasAns) {
          errors.push({ code: 'V09_SHORT_ANS', questionId: label, message: 'Câu short_answer thiếu đáp án chuẩn (correct / acceptedAnswers / matchRegex).' });
        }
      } else if (qType === 'essay') {
        var maxSc = Number(q.maxScore) || 0;
        if (!Array.isArray(q.rubric) || q.rubric.length === 0) {
          errors.push({ code: 'V12_ESSAY_RUBRIC', questionId: label, message: 'Câu tự luận (essay) bắt buộc có mảng biểu điểm rubric[].' });
        } else {
          var sumRubric = 0;
          for (var r = 0; r < q.rubric.length; r++) {
            sumRubric += Number(q.rubric[r].points) || 0;
          }
          if (Math.abs(sumRubric - maxSc) > 0.001) {
            errors.push({
              code: 'V12_ESSAY_RUBRIC',
              questionId: label,
              message: 'Tổng điểm rubric (' + sumRubric + ') không khớp maxScore (' + maxSc + ').'
            });
          }
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors: errors,
      warnings: warnings
    };
  }

  function _bytesToHex(bytes) {
    var hex = [];
    for (var i = 0; i < bytes.length; i++) {
      var b = bytes[i] < 0 ? bytes[i] + 256 : bytes[i];
      hex.push((b < 16 ? '0' : '') + b.toString(16));
    }
    return hex.join('');
  }

  var _SHA256_K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];

  function _utf8ToBytes(str) {
    if (typeof TextEncoder !== 'undefined') {
      return Array.prototype.slice.call(new TextEncoder().encode(str));
    }
    var bytes = [];
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c < 0x80) {
        bytes.push(c);
      } else if (c < 0x800) {
        bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      } else if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
        var c2 = str.charCodeAt(++i);
        var cp = 0x10000 + (((c & 0x3ff) << 10) | (c2 & 0x3ff));
        bytes.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
      } else {
        bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      }
    }
    return bytes;
  }

  function _sha256Bytes(msgBytes) {
    var bytes = msgBytes.slice();
    var bitLen = bytes.length * 8;
    bytes.push(0x80);
    while ((bytes.length % 64) !== 56) bytes.push(0);
    var hi = Math.floor(bitLen / 0x100000000);
    var lo = bitLen >>> 0;
    bytes.push((hi >>> 24) & 0xff, (hi >>> 16) & 0xff, (hi >>> 8) & 0xff, hi & 0xff);
    bytes.push((lo >>> 24) & 0xff, (lo >>> 16) & 0xff, (lo >>> 8) & 0xff, lo & 0xff);

    var h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    var h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    var w = new Array(64);

    for (var offset = 0; offset < bytes.length; offset += 64) {
      for (var i = 0; i < 16; i++) {
        var j = offset + i * 4;
        w[i] = ((bytes[j] << 24) | (bytes[j + 1] << 16) | (bytes[j + 2] << 8) | bytes[j + 3]) >>> 0;
      }
      for (var i2 = 16; i2 < 64; i2++) {
        var s0 = ((w[i2 - 15] >>> 7) | (w[i2 - 15] << 25)) ^ ((w[i2 - 15] >>> 18) | (w[i2 - 15] << 14)) ^ (w[i2 - 15] >>> 3);
        var s1 = ((w[i2 - 2] >>> 17) | (w[i2 - 2] << 15)) ^ ((w[i2 - 2] >>> 19) | (w[i2 - 2] << 13)) ^ (w[i2 - 2] >>> 10);
        w[i2] = (w[i2 - 16] + s0 + w[i2 - 7] + s1) >>> 0;
      }
      var a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (var r = 0; r < 64; r++) {
        var S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        var ch = (e & f) ^ ((~e) & g);
        var temp1 = (h + S1 + ch + _SHA256_K[r] + w[r]) >>> 0;
        var S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var temp2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + temp1) >>> 0;
        d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
      }
      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
    }

    var words = [h0, h1, h2, h3, h4, h5, h6, h7];
    var out = [];
    for (var k = 0; k < words.length; k++) {
      out.push((words[k] >>> 24) & 0xff, (words[k] >>> 16) & 0xff, (words[k] >>> 8) & 0xff, words[k] & 0xff);
    }
    return out;
  }

  function _hmacSha256Bytes(keyBytes, msgBytes) {
    var blockSize = 64;
    var k = keyBytes.length > blockSize ? _sha256Bytes(keyBytes) : keyBytes.slice();
    while (k.length < blockSize) k.push(0);
    var oKeyPad = [], iKeyPad = [];
    for (var i = 0; i < blockSize; i++) {
      oKeyPad.push(k[i] ^ 0x5c);
      iKeyPad.push(k[i] ^ 0x36);
    }
    return _sha256Bytes(oKeyPad.concat(_sha256Bytes(iKeyPad.concat(msgBytes))));
  }

  /**
   * Băm SHA-256 chuẩn tương thích Google Apps Script V8, Node.js và Trình duyệt/WebView Tauri
   */
  function sha256Hex(input) {
    var str = String(input === undefined || input === null ? '' : input);
    if (typeof Utilities !== 'undefined' && Utilities.computeDigest) {
      var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, str, Utilities.Charset.UTF_8);
      return _bytesToHex(digest);
    }
    if (typeof require === 'function') {
      var crypto = require('crypto');
      return crypto.createHash('sha256').update(str, 'utf8').digest('hex');
    }
    return _bytesToHex(_sha256Bytes(_utf8ToBytes(str)));
  }

  /**
   * Ký HMAC-SHA256 chuẩn tương thích Google Apps Script V8, Node.js và Trình duyệt/WebView Tauri
   */
  function hmacSha256Hex(secret, message) {
    var key = String(secret || '');
    var msg = String(message === undefined || message === null ? '' : message);
    if (typeof Utilities !== 'undefined' && Utilities.computeHmacSha256Signature) {
      var sig = Utilities.computeHmacSha256Signature(msg, key, Utilities.Charset.UTF_8);
      return _bytesToHex(sig);
    }
    if (typeof require === 'function') {
      var crypto = require('crypto');
      return crypto.createHmac('sha256', key).update(msg, 'utf8').digest('hex');
    }
    return _bytesToHex(_hmacSha256Bytes(_utf8ToBytes(key), _utf8ToBytes(msg)));
  }

  /**
   * Chuẩn hóa JSON câu trả lời theo thứ tự khóa tăng dần để chữ ký không bị lệch thứ tự key
   */
  function canonicalizeAnswersJson(answersObj) {
    if (!answersObj || typeof answersObj !== 'object') return '{}';
    var keys = Object.keys(answersObj).sort();
    var out = {};
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var v = answersObj[k];
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        var subKeys = Object.keys(v).sort();
        var subObj = {};
        for (var j = 0; j < subKeys.length; j++) {
          subObj[subKeys[j]] = v[subKeys[j]];
        }
        out[k] = subObj;
      } else {
        out[k] = v;
      }
    }
    return JSON.stringify(out);
  }

  /**
   * Tính mã toàn vẹn pháp lý điện tử `QZ89-<24_HEX>` theo Điều 15 điểm 6b Thông tư 89/2026
   */
  function computeIntegritySeal(secret, record) {
    if (!secret) throw new Error('Thiếu khóa bí mật INTEGRITY_HMAC_SECRET.');
    record = record || {};
    var canonicalAnswers = typeof record.canonicalAnswersJson === 'string'
      ? record.canonicalAnswersJson
      : canonicalizeAnswersJson(record.answers || {});
    var essayHash = record.canonicalEssayHash || (record.essayContent ? sha256Hex(record.essayContent) : '');

    var canonicalString = [
      String(record.attemptId || '').trim(),
      String(record.examId || '').trim(),
      String(record.maHocSinh || '').trim(),
      String(record.submitTimeIso || '').trim(),
      String(record.examMode || 'TNKQ_10').trim(),
      fmt4(record.diemTN !== undefined ? record.diemTN : 0),
      (record.diemTuLuan === '' || record.diemTuLuan === null || record.diemTuLuan === undefined) ? '' : fmt4(record.diemTuLuan),
      (record.tongDiem === '' || record.tongDiem === null || record.tongDiem === undefined) ? '' : fmt4(record.tongDiem),
      canonicalAnswers,
      String(essayHash || '')
    ].join('|');

    var macHex = hmacSha256Hex(secret, canonicalString).substring(0, 24).toUpperCase();
    return 'QZ89-' + macHex;
  }

  function verifyIntegritySeal(secret, record, expectedSeal) {
    if (!secret || !expectedSeal) return false;
    var computed = computeIntegritySeal(secret, record);
    return computed === String(expectedSeal).trim();
  }

  function _toBase64Url(utf8Str) {
    if (typeof Utilities !== 'undefined' && Utilities.base64EncodeWebSafe) {
      return Utilities.base64EncodeWebSafe(utf8Str, Utilities.Charset.UTF_8).replace(/=+$/, '');
    }
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(utf8Str, 'utf8')
        .toString('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
    }
    throw new Error('Không hỗ trợ Base64URL trên môi trường này.');
  }

  function _fromBase64Url(b64u) {
    var padded = String(b64u || '').replace(/-/g, '+').replace(/_/g, '/');
    while (padded.length % 4 !== 0) padded += '=';
    if (typeof Utilities !== 'undefined' && Utilities.base64Decode) {
      var bytes = Utilities.base64Decode(padded);
      return Utilities.newBlob(bytes).getDataAsString('UTF-8');
    }
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(padded, 'base64').toString('utf8');
    }
    throw new Error('Không hỗ trợ giải mã Base64URL trên môi trường này.');
  }

  function _compactAnswersForQr(answers) {
    var src = answers || {};
    var out = {};
    var keys = Object.keys(src);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var v = src[k];
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        // Nén 4 ý Đúng-Sai {a,b,c,d} thành chuỗi 4 ký tự 'TFT-' (tiết kiệm >85% dung lượng QR!)
        var tfChars = ['a', 'b', 'c', 'd'].map(function(id) {
          if (v[id] === true || v[id] === 'true') return 'T';
          if (v[id] === false || v[id] === 'false') return 'F';
          return '-';
        }).join('');
        out[k] = '~' + tfChars;
      } else {
        out[k] = v;
      }
    }
    return out;
  }

  function _expandAnswersFromQr(compactMap) {
    var src = compactMap || {};
    var out = {};
    var keys = Object.keys(src);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var v = src[k];
      if (typeof v === 'string' && v.length === 5 && v.charAt(0) === '~') {
        var ids = ['a', 'b', 'c', 'd'];
        var tfObj = {};
        for (var j = 0; j < 4; j++) {
          var ch = v.charAt(j + 1);
          tfObj[ids[j]] = ch === 'T' ? true : (ch === 'F' ? false : null);
        }
        out[k] = tfObj;
      } else {
        out[k] = v;
      }
    }
    return out;
  }

  /**
   * Đóng gói tải trọng Mã QR Cứu hộ siêu gọn (~200–300 byte) cho học sinh mất 4G cuối giờ
   */
  function encodeCompactQrRescue(payload, sharedKey) {
    payload = payload || {};
    var exId = String(payload.examId || '');
    var maHS = String(payload.maHocSinh || '');
    var rawSeed = String(payload.studentSeed || '');
    var defaultPrefix = exId + '::' + maHS + '::';
    var compactSeed = rawSeed.indexOf(defaultPrefix) === 0 ? ('#' + rawSeed.slice(defaultPrefix.length)) : rawSeed;
    var iso = String(payload.submitTimeIso || new Date().toISOString());
    var epochSec = !isNaN(Date.parse(iso)) ? Math.floor(Date.parse(iso) / 1000) : Math.floor(Date.now() / 1000);

    var compact = {
      v: 1,
      i: String(payload.attemptId || ''),
      e: exId,
      m: maHS,
      h: String(payload.hoTen || ''),
      l: String(payload.lop || ''),
      s: compactSeed,
      t: epochSec,
      w: Number(payload.totalAwaySeconds) || 0,
      a: _compactAnswersForQr(payload.answers || {})
    };
    var jsonStr = JSON.stringify(compact);
    var encoded = _toBase64Url(jsonStr);
    var key = String(sharedKey || ('QZQR_DEFAULT::' + compact.e));
    var tag = hmacSha256Hex(key, encoded).substring(0, 16).toUpperCase();
    return 'QZQR1.' + encoded + '.' + tag;
  }

  /**
   * Công thức hữu tỉ nguyên tính điểm trung bình theo trọng số (Quy chế đào tạo tín chỉ)
   * Đảm bảo kết quả giống hệt nhau giữa GAS và Tauri Rust, không lỗi dấu phẩy động.
   * items: [{ score: number (0..10 đã round1), weight: number (1, 2, 3... hoặc % trọng số) }]
   */
  function computeRationalGrade(items) {
    if (!Array.isArray(items) || !items.length) return null;
    var num = 0; // N = sum(round(score * 10) * weight)
    var den = 0; // D = sum(weight)
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (!it || it.score === null || it.score === undefined || isNaN(Number(it.score))) continue;
      var w = Number(it.weight) || 1;
      var sTenths = Math.round(round1(Number(it.score)) * 10);
      num += sTenths * w;
      den += w;
    }
    if (den <= 0) return null;
    // floor((2 * N + D) / (2 * D)) / 10
    return Math.floor((2 * num + den) / (2 * den)) / 10;
  }

  var DEFAULT_SCALE4_RULES = [
    { min: 8.5, score4: 4.0, letter: 'A', passed: true },
    { min: 8.0, score4: 3.5, letter: 'B+', passed: true },
    { min: 7.0, score4: 3.0, letter: 'B', passed: true },
    { min: 6.5, score4: 2.5, letter: 'C+', passed: true },
    { min: 5.5, score4: 2.0, letter: 'C', passed: true },
    { min: 5.0, score4: 1.5, letter: 'D+', passed: true },
    { min: 4.0, score4: 1.0, letter: 'D', passed: true },
    { min: 0.0, score4: 0.0, letter: 'F', passed: false }
  ];

  /**
   * Quy đổi điểm Thang 10 sang Thang 4 & Điểm chữ chuẩn Đào tạo Tín chỉ Đại học
   * Hỗ trợ truyền bảng quy đổi riêng (`scaleRules`) theo quy chế từng trường.
   */
  function convertToScale4AndLetter(score10, scaleRules) {
    if (score10 === null || score10 === undefined || score10 === '' || isNaN(Number(score10))) {
      return { score10: null, score4: null, letter: '', passed: false, statusLabel: '' };
    }
    var s = round1(Math.min(10, Math.max(0, Number(score10))));
    var rules = (Array.isArray(scaleRules) && scaleRules.length) ? scaleRules : DEFAULT_SCALE4_RULES;
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i];
      if (!r || !isFinite(Number(r.min))) continue;
      if (s >= Number(r.min)) {
        var passed = r.passed !== undefined ? Boolean(r.passed) : (Number(r.score4) > 0);
        return {
          score10: s,
          score4: Number(r.score4),
          letter: String(r.letter || ''),
          passed: passed,
          statusLabel: passed ? 'Đạt' : 'Học lại'
        };
      }
    }
    return { score10: s, score4: 0.0, letter: 'F', passed: false, statusLabel: 'Học lại' };
  }

  /**
   * Tính điểm tổng kết học phần theo trọng số thành phần (Quá trình - Giữa kỳ - Cuối kỳ)
   * components: [{ score: number (0..10), weight: number (> 0) }]
   */
  function computeCourseGrade(components, scaleRules) {
    var score10 = computeRationalGrade(components);
    return convertToScale4AndLetter(score10, scaleRules);
  }

  /**
   * Tính bảng điểm Học phần chuẩn Học chế tín chỉ từ các điểm thành phần:
   * - termScores: { qt: number | number[], gk: number|'', ck: number|'', DDGtx_1..5, DDGgk, DDGck, mienMon }
   * - weights: { qt: 20, gk: 30, ck: 50 } (hỗ trợ cả % như 20/30/50 hoặc hệ số 0.2/0.3/0.5)
   * - opts: { gradingType: 'SCORE'|'PASS_FAIL', passThreshold: 4.0, scaleRules: [...] }
   */
  function computeCreditCourseGrade(termScores, weights, opts) {
    termScores = termScores || {};
    weights = weights || {};
    opts = opts || {};

    if (termScores.mienMon) {
      return {
        qtAvg: '', gk: '', ck: '',
        score10: 'Miễn', score4: null, letter: 'M', passed: true, statusLabel: 'Miễn HP'
      };
    }

    var wQt = Number(weights.qt !== undefined ? weights.qt : 20);
    var wGk = Number(weights.gk !== undefined ? weights.gk : 30);
    var wCk = Number(weights.ck !== undefined ? weights.ck : 50);
    if (!isFinite(wQt) || wQt < 0) wQt = 0;
    if (!isFinite(wGk) || wGk < 0) wGk = 0;
    if (!isFinite(wCk) || wCk < 0) wCk = 0;

    // Thu thập điểm Quá trình (ưu tiên termScores.qt, nếu không có thì gộp từ DDGtx_1..5)
    var qtValues = [];
    if (Array.isArray(termScores.qt)) {
      for (var q = 0; q < termScores.qt.length; q++) {
        var qv = termScores.qt[q];
        if (qv !== '' && qv !== null && qv !== undefined && isFinite(Number(qv))) {
          qtValues.push({ score: Number(qv), weight: 1 });
        }
      }
    } else if (termScores.qt !== '' && termScores.qt !== null && termScores.qt !== undefined && isFinite(Number(termScores.qt))) {
      qtValues.push({ score: Number(termScores.qt), weight: 1 });
    } else {
      ['DDGtx_1', 'DDGtx_2', 'DDGtx_3', 'DDGtx_4', 'DDGtx_5'].forEach(function (k) {
        var v = termScores[k];
        if (v !== '' && v !== null && v !== undefined && isFinite(Number(v))) {
          qtValues.push({ score: Number(v), weight: 1 });
        }
      });
    }

    var qtAvg = qtValues.length ? computeRationalGrade(qtValues) : null;
    var rawGk = termScores.gk !== undefined ? termScores.gk : termScores.DDGgk;
    var rawCk = termScores.ck !== undefined ? termScores.ck : termScores.DDGck;
    var gkVal = (rawGk !== '' && rawGk !== null && rawGk !== undefined && isFinite(Number(rawGk))) ? round1(Number(rawGk)) : null;
    var ckVal = (rawCk !== '' && rawCk !== null && rawCk !== undefined && isFinite(Number(rawCk))) ? round1(Number(rawCk)) : null;

    // Bắt buộc đủ mọi thành phần có trọng số > 0
    var components = [];
    if (wQt > 0) {
      if (qtAvg === null) return { qtAvg: qtAvg, gk: gkVal, ck: ckVal, score10: null, score4: null, letter: '', passed: false, statusLabel: '' };
      components.push({ score: qtAvg, weight: wQt });
    }
    if (wGk > 0) {
      if (gkVal === null) return { qtAvg: qtAvg, gk: gkVal, ck: ckVal, score10: null, score4: null, letter: '', passed: false, statusLabel: '' };
      components.push({ score: gkVal, weight: wGk });
    }
    if (wCk > 0) {
      if (ckVal === null) return { qtAvg: qtAvg, gk: gkVal, ck: ckVal, score10: null, score4: null, letter: '', passed: false, statusLabel: '' };
      components.push({ score: ckVal, weight: wCk });
    }

    if (!components.length) {
      return { qtAvg: qtAvg, gk: gkVal, ck: ckVal, score10: null, score4: null, letter: '', passed: false, statusLabel: '' };
    }

    var score10 = computeRationalGrade(components);
    if (opts.gradingType === 'PASS_FAIL') {
      var threshold = isFinite(Number(opts.passThreshold)) ? Number(opts.passThreshold) : 4.0;
      var ok = score10 !== null && score10 >= threshold;
      return {
        qtAvg: qtAvg, gk: gkVal, ck: ckVal,
        score10: score10,
        score4: null,
        letter: ok ? 'Đ' : 'CĐ',
        passed: ok,
        statusLabel: ok ? 'Đạt' : 'Không đạt'
      };
    }

    var conv = convertToScale4AndLetter(score10, opts.scaleRules);
    return {
      qtAvg: qtAvg,
      gk: gkVal,
      ck: ckVal,
      score10: conv.score10,
      score4: conv.score4,
      letter: conv.letter,
      passed: conv.passed,
      statusLabel: conv.statusLabel
    };
  }

  /**
   * Trích xuất danh sách mã Chuẩn đầu ra (CLO / PLO) từ trường chuyên biệt hoặc mô tả văn bản
   */
  function extractCloCodes(cloField, fallbackText) {
    var src = String(cloField || '').trim() + ' ' + String(fallbackText || '').trim();
    var matches = src.match(/\b(?:C|P)LO[_\-\s]?\d+(?:\.\d+)?\b/gi) || [];
    var seen = {};
    var out = [];
    for (var i = 0; i < matches.length; i++) {
      var norm = matches[i].toUpperCase().replace(/[\s_]+/g, '');
      if (!seen[norm]) {
        seen[norm] = true;
        out.push(norm);
      }
    }
    return out;
  }

  /**
   * Tính mã băm tổng ca thi (batchRootHash) gửi lưu trữ nhà trường (Điều 15.6b TT 89)
   */
  function computeBatchRootHash(seals) {
    var list = Array.isArray(seals) ? seals.slice().map(function (s) { return String(s || ''); }) : [];
    list.sort();
    return sha256Hex(list.join('|'));
  }

  /**
   * Tính mắt xích Hash Chain cho NhatKyDieuChinhDiem (chống xóa/sửa dòng nhật ký)
   */
  function computeHashChainEntry(prevHash, entryObj) {
    var prev = String(prevHash || 'GENESIS');
    var payload = JSON.stringify(entryObj || {});
    return sha256Hex(prev + '|' + payload);
  }

  /**
   * Giải mã & xác thực Mã QR Cứu hộ trên điện thoại Giám thị / App Giáo viên
   */
  function decodeCompactQrRescue(qrString, sharedKey) {
    var raw = String(qrString || '').trim();
    var parts = raw.split('.');
    if (parts.length !== 3 || parts[0] !== 'QZQR1') {
      throw new Error('Định dạng Mã QR cứu hộ không hợp lệ.');
    }
    var encoded = parts[1];
    var tag = parts[2];
    var obj = JSON.parse(_fromBase64Url(encoded));
    var key = String(sharedKey || ('QZQR_DEFAULT::' + String(obj.e || '')));
    var expectedTag = hmacSha256Hex(key, encoded).substring(0, 16).toUpperCase();
    if (tag !== expectedTag) {
      throw new Error('Mã QR cứu hộ đã bị thay đổi hoặc sai khóa xác thực!');
    }
    var sRaw = String(obj.s || '');
    var fullSeed = sRaw.charAt(0) === '#' ? (String(obj.e || '') + '::' + String(obj.m || '') + '::' + sRaw.slice(1)) : sRaw;
    var submitIso = typeof obj.t === 'number' ? new Date(obj.t * 1000).toISOString() : String(obj.t || '');

    return {
      version: obj.v,
      attemptId: obj.i || obj.id || '',
      examId: obj.e,
      maHocSinh: obj.m,
      mssv: obj.m,
      hoTen: obj.h,
      lop: obj.l,
      lopHocPhan: obj.l,
      studentSeed: fullSeed,
      submitTimeIso: submitIso,
      totalAwaySeconds: Number(obj.w) || 0,
      answers: _expandAnswersFromQr(obj.a || {})
    };
  }

  return {
    SHUFFLE_ALGO_VERSION: 1,
    toScaled10000: toScaled10000,
    ID_ALPHABET: ID_ALPHABET,
    ID_SUFFIX_LEN: ID_SUFFIX_LEN,
    SHEETS: SHEETS,
    FOLDERS: FOLDERS,
    SHEET_HEADERS: SHEET_HEADERS,
    PLAIN_TEXT_COLUMN_NAMES: PLAIN_TEXT_COLUMN_NAMES,
    round1: round1,
    round4: round4,
    fmt4: fmt4,
    toPassFailLabel: toPassFailLabel,
    generateQuestionId: generateQuestionId,
    isCanonicalTwoPartId: isCanonicalTwoPartId,
    isValidCompatibleQuestionId: isValidCompatibleQuestionId,
    parseShortAnswerNumeric: parseShortAnswerNumeric,
    gradeQuestion: gradeQuestion,
    createSeededRng: createSeededRng,
    shuffleExamForStudent: shuffleExamForStudent,
    stripSecretsForStudent: stripSecretsForStudent,
    validateBankQuestions: validateBankQuestions,
    sha256Hex: sha256Hex,
    hmacSha256Hex: hmacSha256Hex,
    canonicalizeAnswersJson: canonicalizeAnswersJson,
    computeIntegritySeal: computeIntegritySeal,
    verifyIntegritySeal: verifyIntegritySeal,
    DEFAULT_SCALE4_RULES: DEFAULT_SCALE4_RULES,
    computeRationalGrade: computeRationalGrade,
    convertToScale4AndLetter: convertToScale4AndLetter,
    computeCourseGrade: computeCourseGrade,
    computeCreditCourseGrade: computeCreditCourseGrade,
    extractCloCodes: extractCloCodes,
    computeBatchRootHash: computeBatchRootHash,
    computeHashChainEntry: computeHashChainEntry,
    encodeCompactQrRescue: encodeCompactQrRescue,
    decodeCompactQrRescue: decodeCompactQrRescue
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = SharedK12;
}
