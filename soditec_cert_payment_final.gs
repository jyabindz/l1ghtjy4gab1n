/**
 * TỰ ĐỘNG GỬI MAIL THÔNG BÁO CHUYỂN KHOẢN PHÍ GIẤY CHỨNG NHẬN — CLB SoDiTEC
 *
 * Hướng dẫn cài đặt & sử dụng:
 *  1. Mở Google Sheet kết quả Form ("Form responses 1") > Tiện ích mở rộng > Apps Script.
 *  2. Dán toàn bộ nội dung file này vào trình soạn thảo (thay thế code cũ nếu có) và nhấn Lưu (Ctrl+S).
 *  3. Điền thông tin nhận tiền MoMo thật vào mục CONFIG bên dưới:
 *       - MOMO_PHONE: Số điện thoại ví MoMo nhận tiền
 *       - MOMO_ACCOUNT_NAME: Tên chủ tài khoản MoMo (viết hoa, không dấu)
 *       - PAYMENT_DEADLINE: Hạn chuyển khoản (nếu có, để trống nếu không giới hạn)
 *       - ADMIN_EMAIL: Email nhận cảnh báo nếu vượt quá 999 mã CK
 *  4. Tải lại (F5) trang Google Sheet → sẽ thấy menu "📨 SoDiTEC" trên thanh công cụ:
 *       - "Gửi thử cho tôi": Gửi 1 email mẫu tới chính tài khoản Google đang thao tác để kiểm tra giao diện & QR.
 *       - "Cài đặt tự động": Chạy 1 lần để cấp quyền và bật 2 trigger tự động (On form submit + Quét định kỳ 5 phút).
 *       - "Quét & gửi các dòng còn thiếu": Quét thủ công các dòng chưa xử lý (hữu ích khi test).
 *  5. Cách tắt tự động khi kết thúc đợt đăng ký:
 *       - Vào Apps Script > biểu tượng Đồng hồ (Triggers / Trình kích hoạt) ở cột trái > xóa các trigger,
 *         HOẶC chạy hàm removeTriggers() trong trình soạn thảo Apps Script.
 *
 * Lưu ý:
 *  - Script tự tìm cột theo TÊN HEADER (không phụ thuộc thứ tự cột A, B, C...).
 *  - Tự tạo cột "Trạng thái" và "Mã CK" ở cuối bảng nếu chưa có.
 *  - Không đính kèm file; logo và ảnh QR được nhúng inline (cid) trong thân mail.
 */

const CONFIG = {
  // === 1. CẤU HÌNH SHEET & CỘT (tìm theo tên header, không phân biệt hoa thường) ===
  SHEET_NAME: 'Form responses 1',       // Để trống '' nếu muốn dùng sheet đang mở
  EMAIL_HEADER: 'Email address',        // Tên cột chứa email người nhận
  NAME_HEADER: 'Họ và tên',             // Tên cột họ tên (tự fallback tìm 'full-name' / 'tên' nếu đổi)
  COURSE_HEADER_PREFIX: 'Bạn muốn đăng ký giấy chứng nhận cho những khóa học nào?',
  STATUS_HEADER: 'Trạng thái',          // Tự tạo ở bên phải nếu chưa có
  CODE_HEADER: 'Mã CK',                 // Tự tạo ở bên phải nếu chưa có

  // === 2. TRẠNG THÁI GHI VÀO SHEET ===
  STATUS_SENT: 'Đã gửi',
  STATUS_FREE: 'Không cần gửi',

  // === 3. CẤU HÌNH THANH TOÁN (HỖ TRỢ CẢ MOMO LẪN NGÂN HÀNG VIETQR) ===
  BANK_CODE: 'MoMo',                    // 'MoMo' hoặc mã ngân hàng: 'VCB', 'MB', 'TCB', 'BIDV', 'ACB', 'TPB', 'VPB', 'CTG', 'VIB', 'MSB'...
  MOMO_PHONE: '0961126678',             // [ĐIỀN] SĐT ví MoMo (hiển thị để chuyển tay) HOẶC Số tài khoản ngân hàng
  MOMO_ACCOUNT_NAME: 'LE THI THUY DUNG', // [ĐIỀN] Tên chủ tài khoản (viết hoa, không dấu)
  MOMO_BIN: '971025',                   // BIN mặc định (971025 = MoMo; tự động tra BIN nếu BANK_CODE là ngân hàng khác)
  MOMO_VIETQR_ACCOUNT: 'PSP2632716100000044', // Mã định danh NAPAS trích từ ảnh QR MoMo gốc của người nhận
  MOMO_VIETQR_EXTRA_TAGS: '0516MOMOW2W1060716970622LVlvwEO1QpvXCJWDyIrqPw', // Tag phụ gốc của MoMo trong trường 62
  PAYMENT_DEADLINE: '',                 // [ĐIỀN nếu có] VD: '23h59 ngày 15/12/2026'

  // === 4. CẤU HÌNH MÃ CHUYỂN KHOẢN ===
  TRANSFER_PREFIX: 'SODITEC',           // Tiền tố nội dung CK (không dấu)
  TRANSFER_CODE_DIGITS: 3,              // Số chữ số mã chạy (001 - 999)
  TRANSFER_FORMAT: '{PREFIX}{SEQ} {COUNT}KH', // VD: SODITEC012 2KH
  MAX_SEQUENCE: 999,                    // Giới hạn mã chạy tối đa

  // === 5. CẤU HÌNH EMAIL & LOGO ===
  LOGO_FOLDER_ID: '1rYRghnZx3Y9H9ELvjGGaG1xfCmqr91ln',
  LOGO_FILE_NAME: 'Artboard 10.png',    // Tên chính xác file logo trong thư mục Drive
  SENDER_NAME: 'CLB SoDiTEC',
  SUBJECT_TEMPLATE: '[SoDiTEC] Thông báo chuyển khoản phí giấy chứng nhận – {CODE}',
  ADMIN_EMAIL: '',                      // [ĐIỀN] Email admin nhận cảnh báo nếu vượt 999 mã (để trống = email chủ script)

  // === 6. CẤU HÌNH TRIGGER & TEST ===
  SCAN_INTERVAL_MINUTES: 5,             // Chu kỳ quét dự phòng (chấp nhận: 1, 5, 10, 15, 30)
  TEST_MODE: true,                      // true = chế độ test (lấy email từ cột EMAIL_HEADER)
  TEST_EMAIL_OVERRIDE: '',              // Nếu điền email vào đây khi TEST_MODE=true, mọi mail sẽ gửi về email này thay vì cột B
};

// Bảng màu xanh biển nhạt (giữ nguyên từ template CLB SoDiTEC)
const C = {
  pageBg: '#EEF6FD',
  headerBg: '#DCEEFB',
  primary: '#2F7BC4',
  primaryDark: '#1D5C99',
  cardBg: '#F3F9FF',
  cardBorder: '#B9DAF5',
  text: '#2D3748',
  muted: '#5A6B7D',
  line: '#D6E6F5',
  warnBg: '#FFF8E6',
  warnBorder: '#F6D365',
  warnText: '#744210',
};

const PROP_LAST_SEQ = 'SODITEC_CERT_LAST_SEQ';
const PROP_LIMIT_ALERTED = 'SODITEC_CERT_LIMIT_ALERTED';

// ============================================================================
// MENU & CÁC HÀM CHẠY TAY
// ============================================================================

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('📨 SoDiTEC')
    .addItem('Gửi thử cho tôi', 'sendTestEmail')
    .addItem('Quét & gửi các dòng còn thiếu', 'scanAndSendPending')
    .addSeparator()
    .addItem('Cài đặt tự động', 'setupTriggers')
    .addToUi();
}

/** Gửi 1 mail mẫu tới chính tài khoản đang thao tác để kiểm tra giao diện & QR MoMo. */
function sendTestEmail() {
  const me = Session.getActiveUser().getEmail() || Session.getEffectiveUser().getEmail();
  if (!me) {
    SpreadsheetApp.getUi().alert('Không lấy được email tài khoản hiện tại.');
    return;
  }

  const sampleCourses = [
    { name: 'Ứng dụng AI trong học tập', price: 69000 },
    { name: 'Cấu trúc dữ liệu và giải thuật', price: 69000 },
    { name: 'Tiếng Nhật sơ cấp', price: 69000 },
  ];
  const totalAmount = 207000;
  const transferContent = formatTransferContent_(1, sampleCourses.length);
  const logoBlob = getLogoBlob_();
  const qrInfo = buildQrInfo_(totalAmount, transferContent);

  sendPaymentEmail_(me, 'Nguyễn Văn A (TEST)', sampleCourses, totalAmount, transferContent, logoBlob, qrInfo);
  SpreadsheetApp.getUi().alert('Đã gửi mail thử tới ' + me + '\nMã CK mẫu: ' + transferContent);
}

/** Quét toàn bộ sheet và xử lý các dòng chưa có trạng thái (có hộp thoại xác nhận). */
function scanAndSendPending() {
  const ui = SpreadsheetApp.getUi();
  const result = processPendingRows_(true);
  ui.alert(result.message);
}

// ============================================================================
// TRIGGER TỰ ĐỘNG
// ============================================================================

/**
 * Cài đặt 2 trigger tự động:
 *  1. Installable "On form submit" gắn vào Spreadsheet.
 *  2. Time-driven mỗi 5 phút làm lưới an toàn.
 * Chạy lại nhiều lần không tạo trùng trigger.
 */
function setupTriggers() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  removeTriggers_(true);

  ScriptApp.newTrigger('onFormSubmitHandler')
    .forSpreadsheet(ss)
    .onFormSubmit()
    .create();

  ScriptApp.newTrigger('onTimeTriggerHandler')
    .timeBased()
    .everyMinutes(CONFIG.SCAN_INTERVAL_MINUTES)
    .create();

  const msg = `Đã cài đặt tự động thành công!\n` +
    `- Trigger khi có Form mới (On form submit)\n` +
    `- Trigger quét dự phòng mỗi ${CONFIG.SCAN_INTERVAL_MINUTES} phút\n\n` +
    `Để tắt tự động sau này, hãy chạy hàm removeTriggers() trong Apps Script.`;

  try {
    SpreadsheetApp.getUi().alert(msg);
  } catch (e) {
    Logger.log(msg);
  }
}

/** Xóa toàn bộ trigger tự động của script này. */
function removeTriggers() {
  const count = removeTriggers_(true);
  const msg = `Đã tắt tự động (đã xóa ${count} trigger).`;
  try {
    SpreadsheetApp.getUi().alert(msg);
  } catch (e) {
    Logger.log(msg);
  }
}

function removeTriggers_(silent) {
  const triggers = ScriptApp.getProjectTriggers();
  let removed = 0;
  for (const t of triggers) {
    const fn = t.getHandlerFunction();
    if (fn === 'onFormSubmitHandler' || fn === 'onTimeTriggerHandler') {
      ScriptApp.deleteTrigger(t);
      removed++;
    }
  }
  return removed;
}

/** Trigger khi có người nộp Google Form. */
function onFormSubmitHandler(e) {
  processPendingRows_(false);
}

/** Trigger định kỳ mỗi N phút để quét các dòng còn sót / lỗi tạm thời. */
function onTimeTriggerHandler(e) {
  processPendingRows_(false);
}

// ============================================================================
// XỬ LÝ DỮ LIỆU & GỬI MAIL (DÙNG LOCKSERVICE CHỐNG TRÙNG MÃ)
// ============================================================================

function processPendingRows_(isInteractive) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    return { sent: 0, skippedFree: 0, failed: 0, message: 'Hệ thống đang xử lý ở một phiên khác, vui lòng thử lại sau vài giây.' };
  }

  try {
    const sheet = getSheet_();
    if (!sheet) {
      return { sent: 0, skippedFree: 0, failed: 0, message: `Không tìm thấy sheet "${CONFIG.SHEET_NAME}".` };
    }

    const lastRow = sheet.getLastRow();
    const lastCol = sheet.getLastColumn();
    if (lastRow < 2 || lastCol < 1) {
      return { sent: 0, skippedFree: 0, failed: 0, message: 'Chưa có dữ liệu đăng ký nào.' };
    }

    // Đọc hàng header và tự tạo cột Trạng thái / Mã CK nếu chưa có
    let headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(h => String(h).trim());
    const cols = resolveColumns_(sheet, headers);

    if (cols.emailCol < 0) {
      return { sent: 0, skippedFree: 0, failed: 0, message: `Không tìm thấy cột "${CONFIG.EMAIL_HEADER}" ở hàng tiêu đề.` };
    }
    if (cols.courseCols.length === 0) {
      return { sent: 0, skippedFree: 0, failed: 0, message: `Không tìm thấy cột khóa học nào bắt đầu bằng "${CONFIG.COURSE_HEADER_PREFIX}".` };
    }

    const totalCols = sheet.getLastColumn();
    const data = sheet.getRange(1, 1, lastRow, totalCols).getValues();

    // Tìm số thứ tự lớn nhất đã từng cấp trong cột "Mã CK" và ScriptProperties
    let maxSeq = getMaxExistingSeq_(data, cols.codeCol);

    // Lọc các dòng chưa xử lý (chưa có trạng thái "Đã gửi" hoặc "Không cần gửi")
    const pendingRows = [];
    for (let r = 1; r < data.length; r++) {
      const row = data[r];
      if (isRowCompletelyEmpty_(row)) continue;

      const status = String(row[cols.statusCol] || '').trim();
      if (status === CONFIG.STATUS_SENT || status === CONFIG.STATUS_FREE) {
        continue;
      }
      pendingRows.push(r);
    }

    if (pendingRows.length === 0) {
      return { sent: 0, skippedFree: 0, failed: 0, message: 'Không có dòng nào cần xử lý.' };
    }

    let logoBlob = null;
    let sent = 0;
    let skippedFree = 0;
    let failed = 0;

    for (const r of pendingRows) {
      const row = data[r];
      const rowNum = r + 1;
      const statusCell = sheet.getRange(rowNum, cols.statusCol + 1);
      const codeCell = sheet.getRange(rowNum, cols.codeCol + 1);

      // 1. Phân tích các cột khóa học
      const parsed = parseCourseSelections_(row, cols.courseCols);
      if (parsed.errors.length > 0) {
        statusCell.setNote('Lỗi dữ liệu khóa học: ' + parsed.errors.join('; '));
        failed++;
        continue;
      }

      // 2. Nếu không có khóa trả phí (N = 0) -> ghi "Không cần gửi", không cấp mã, không gửi mail
      if (parsed.paidCourses.length === 0) {
        statusCell.setValue(CONFIG.STATUS_FREE)
          .setNote('Đăng ký miễn phí / không đăng ký (' + formatNow_() + ')');
        skippedFree++;
        continue;
      }

      // 3. Kiểm tra email hợp lệ
      let recipientEmail = String(row[cols.emailCol] || '').trim();
      if (CONFIG.TEST_MODE && CONFIG.TEST_EMAIL_OVERRIDE) {
        recipientEmail = CONFIG.TEST_EMAIL_OVERRIDE.trim();
      }
      if (!isValidEmail_(recipientEmail)) {
        statusCell.setNote('Lỗi: Thiếu hoặc sai định dạng Email');
        failed++;
        continue;
      }

      // 4. Kiểm tra hạn mức gửi mail trước khi cấp mã / gửi
      if (MailApp.getRemainingDailyQuota() < 1) {
        statusCell.setNote('Chưa gửi — hết hạn mức gửi mail trong ngày');
        failed++;
        continue;
      }

      // 5. Lấy lại mã CK đã cấp cho dòng này (nếu có từ lần lỗi trước) hoặc cấp mã mới
      let transferContent = String(row[cols.codeCol] || '').trim();
      if (!transferContent) {
        const nextSeq = maxSeq + 1;
        if (nextSeq > CONFIG.MAX_SEQUENCE) {
          statusCell.setNote(`Lỗi: Đã vượt giới hạn ${CONFIG.MAX_SEQUENCE} mã CK`);
          notifyAdminSequenceLimit_(nextSeq);
          failed++;
          continue;
        }
        maxSeq = nextSeq;
        transferContent = formatTransferContent_(nextSeq, parsed.paidCourses.length);
        // Lưu ngay vào sheet và ScriptProperties để không bao giờ bị trùng/đổi mã
        codeCell.setValue(transferContent);
        PropertiesService.getScriptProperties().setProperty(PROP_LAST_SEQ, String(maxSeq));
      }

      // 6. Tải logo (1 lần cho cả batch) + tạo QR + gửi mail
      try {
        if (!logoBlob) {
          logoBlob = getLogoBlob_();
        }
        const fullName = cols.nameCol >= 0
          ? (String(row[cols.nameCol] || '').trim() || 'Bạn')
          : 'Bạn';
        const totalAmount = parsed.paidCourses.reduce((sum, c) => sum + c.price, 0);
        const qrInfo = buildQrInfo_(totalAmount, transferContent);

        sendPaymentEmail_(recipientEmail, fullName, parsed.paidCourses, totalAmount, transferContent, logoBlob, qrInfo);

        statusCell.setValue(CONFIG.STATUS_SENT)
          .setNote('Gửi lúc ' + formatNow_());
        sent++;
      } catch (err) {
        statusCell.setNote('Lỗi gửi mail: ' + err.message);
        failed++;
      }

      SpreadsheetApp.flush();
    }

    const summary = `Hoàn tất xử lý:\n- Đã gửi mail: ${sent}\n- Miễn phí / Không cần gửi: ${skippedFree}\n- Lỗi / Chưa gửi: ${failed}`;
    return { sent, skippedFree, failed, message: summary };
  } finally {
    lock.releaseLock();
  }
}

// ============================================================================
// TÌM CỘT THEO HEADER & PARSE DỮ LIỆU
// ============================================================================

function getSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return CONFIG.SHEET_NAME ? ss.getSheetByName(CONFIG.SHEET_NAME) : ss.getActiveSheet();
}

function resolveColumns_(sheet, headers) {
  const lowerHeaders = headers.map(h => h.toLowerCase());

  // Cột Email
  let emailCol = lowerHeaders.indexOf(CONFIG.EMAIL_HEADER.toLowerCase());
  if (emailCol < 0) {
    emailCol = lowerHeaders.findIndex(h => h.includes('email') || h.includes('mail'));
  }

  // Cột Họ và tên
  let nameCol = lowerHeaders.indexOf(CONFIG.NAME_HEADER.toLowerCase());
  if (nameCol < 0) {
    nameCol = lowerHeaders.findIndex(h =>
      h.includes('họ và tên') || h.includes('full-name') || h.includes('full name') || h === 'tên'
    );
  }

  // Các cột khóa học: khớp prefix và lấy tên khóa trong dấu [tên khóa]
  const prefixLower = CONFIG.COURSE_HEADER_PREFIX.toLowerCase();
  const courseCols = [];
  for (let i = 0; i < headers.length; i++) {
    const h = headers[i];
    if (h.toLowerCase().includes(prefixLower)) {
      const match = h.match(/\[([^\]]+)\]/);
      const courseName = match ? match[1].trim() : h;
      courseCols.push({ index: i, name: courseName });
    }
  }

  // Cột Trạng thái (tự tạo ở bên phải nếu chưa có)
  let statusCol = lowerHeaders.indexOf(CONFIG.STATUS_HEADER.toLowerCase());
  if (statusCol < 0) {
    statusCol = sheet.getLastColumn();
    sheet.getRange(1, statusCol + 1).setValue(CONFIG.STATUS_HEADER);
    headers.push(CONFIG.STATUS_HEADER);
    lowerHeaders.push(CONFIG.STATUS_HEADER.toLowerCase());
  }

  // Cột Mã CK (tự tạo ở bên phải nếu chưa có)
  let codeCol = lowerHeaders.indexOf(CONFIG.CODE_HEADER.toLowerCase());
  if (codeCol < 0) {
    codeCol = sheet.getLastColumn();
    sheet.getRange(1, codeCol + 1).setValue(CONFIG.CODE_HEADER);
    headers.push(CONFIG.CODE_HEADER);
    lowerHeaders.push(CONFIG.CODE_HEADER.toLowerCase());
  }

  return { emailCol, nameCol, courseCols, statusCol, codeCol };
}

function parseCourseSelections_(row, courseCols) {
  const paidCourses = [];
  const errors = [];

  for (const col of courseCols) {
    const raw = String(row[col.index] || '').replace(/\u00A0/g, ' ').trim();
    if (!raw) continue;

    const lower = raw.toLowerCase();
    // Bỏ qua các lựa chọn miễn phí / không đăng ký
    if (
      lower === 'đăng ký miễn phí' ||
      lower === 'miễn phí' ||
      lower === 'không đăng ký' ||
      lower.includes('miễn phí') ||
      lower.includes('không đăng ký')
    ) {
      continue;
    }

    // Đọc số tiền từ chính chuỗi, ví dụ: "Bản mềm: 69.000đ" -> 69000
    // Lưu ý: không dùng \b sau "đ" vì JS RegExp coi "đ" là non-word (\W) nên \b ở cuối chuỗi sẽ fail
    const priceMatch = raw.match(/(\d{1,3}(?:[.,]\d{3})+|\d+)\s*(?:vnđ|vnd|đ)(?!\w)/i);
    if (priceMatch) {
      const numericStr = priceMatch[1].replace(/[.,]/g, '');
      const price = parseInt(numericStr, 10);
      if (!isNaN(price) && price > 0) {
        paidCourses.push({ name: col.name, price });
        continue;
      }
    }

    // Giá trị lạ -> không tự đoán, ghi nhận lỗi
    errors.push(`[${col.name}] giá trị lạ: "${raw}"`);
  }

  return { paidCourses, errors };
}

function isRowCompletelyEmpty_(row) {
  return row.every(cell => String(cell || '').trim() === '');
}

function isValidEmail_(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// ============================================================================
// QUẢN LÝ MÃ CHẠY XXX (001 - 999)
// ============================================================================

function getMaxExistingSeq_(data, codeCol) {
  let maxFromSheet = 0;
  const prefixEscaped = CONFIG.TRANSFER_PREFIX.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const codeRegex = new RegExp('^' + prefixEscaped + '(\\d{' + CONFIG.TRANSFER_CODE_DIGITS + ',})', 'i');

  for (let r = 1; r < data.length; r++) {
    const val = String(data[r][codeCol] || '').trim();
    if (!val) continue;
    const m = val.match(codeRegex) || val.match(/^(\d{1,4})$/);
    if (m) {
      const n = parseInt(m[1], 10);
      if (!isNaN(n) && n > maxFromSheet) maxFromSheet = n;
    }
  }

  const propVal = parseInt(PropertiesService.getScriptProperties().getProperty(PROP_LAST_SEQ) || '0', 10);
  return Math.max(maxFromSheet, isNaN(propVal) ? 0 : propVal);
}

function formatTransferContent_(seq, paidCount) {
  const paddedSeq = String(seq).padStart(CONFIG.TRANSFER_CODE_DIGITS, '0');
  const raw = CONFIG.TRANSFER_FORMAT
    .replace('{PREFIX}', CONFIG.TRANSFER_PREFIX)
    .replace('{SEQ}', paddedSeq)
    .replace('{COUNT}', String(paidCount));

  // Đảm bảo không dấu, chỉ chữ + số + khoảng trắng
  return raw
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function notifyAdminSequenceLimit_(attemptedSeq) {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty(PROP_LIMIT_ALERTED) === 'true') return;

  const admin = CONFIG.ADMIN_EMAIL || Session.getEffectiveUser().getEmail();
  if (!admin) return;

  try {
    MailApp.sendEmail({
      to: admin,
      subject: '[SoDiTEC][CẢNH BÁO] Đã vượt giới hạn 999 mã chuyển khoản',
      name: CONFIG.SENDER_NAME,
      body: `Hệ thống tự động gửi mail phí giấy chứng nhận đã chạm giới hạn ${CONFIG.MAX_SEQUENCE} mã CK (mã kế tiếp: ${attemptedSeq}).\n` +
            `Script đã tạm dừng cấp mã mới để tránh trùng lặp. Vui lòng kiểm tra Google Sheet.`,
    });
    props.setProperty(PROP_LIMIT_ALERTED, 'true');
  } catch (e) {
    Logger.log('Không gửi được mail cảnh báo admin: ' + e.message);
  }
}

// ============================================================================
// TẠO QR MOMO (VIETQR CHUẨN NAPAS + FALLBACK)
// ============================================================================

/**
 * Tạo ảnh QR (PNG blob để nhúng inline cid:qr) và link mở QR / mở MoMo.
 * Ưu tiên SePay VietQR PNG (miễn phí, không cần tài khoản, trả về image/png chuẩn cho Gmail).
 * Nếu lỗi mạng tạm thời, fallback sang payload VietQR EMVCo + api.qrserver.com.
 */
const BANK_BIN_MAP = {
  MOMO: '971025',
  VCB: '970436',
  MB: '970422',
  TCB: '970407',
  BIDV: '970418',
  ACB: '970416',
  TPB: '970423',
  VPB: '970432',
  CTG: '970415',
  VIB: '970441',
  MSB: '970426',
  SHB: '970443',
  OCB: '970448',
  HDB: '970437',
  SCB: '970429',
  AGRIBANK: '970405',
};

function buildQrInfo_(amount, transferContent) {
  const acc = String(CONFIG.MOMO_PHONE || '').trim();
  const bankCode = String(CONFIG.BANK_CODE || 'MoMo').trim();
  const isMomo = bankCode.toUpperCase() === 'MOMO';
  const bin = BANK_BIN_MAP[bankCode.toUpperCase()] || CONFIG.MOMO_BIN;
  const momoLink = isMomo ? ('https://nhantien.momo.vn/' + encodeURIComponent(acc)) : '';

  // Nếu dùng MoMo và có mã định danh NAPAS gốc (PSP...) -> dựng trực tiếp chuẩn EMVCo VietQR từ QR gốc của người nhận
  if (isMomo && CONFIG.MOMO_VIETQR_ACCOUNT) {
    const vietQrPayload = buildEmvCoVietQr_(
      bin,
      CONFIG.MOMO_VIETQR_ACCOUNT,
      amount,
      transferContent,
      CONFIG.MOMO_VIETQR_EXTRA_TAGS || ''
    );
    const qrUrl = 'https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=10&data=' + encodeURIComponent(vietQrPayload);
    let qrBlob = null;
    try {
      const res = UrlFetchApp.fetch(qrUrl, { muteHttpExceptions: true });
      if (res.getResponseCode() === 200) {
        qrBlob = res.getBlob().setName('qr');
      }
    } catch (e) {
      Logger.log('QRServer fetch failed: ' + e.message);
    }
    return {
      qrBlob,
      qrUrl,
      momoLink,
      isMomo,
      bankCode,
    };
  }

  const sepayUrl =
    'https://qr.sepay.vn/img' +
    '?acc=' + encodeURIComponent(acc) +
    '&bank=' + encodeURIComponent(bankCode) +
    '&amount=' + encodeURIComponent(String(amount)) +
    '&des=' + encodeURIComponent(transferContent) +
    '&template=compact';

  let qrBlob = null;
  try {
    const res = UrlFetchApp.fetch(sepayUrl, { muteHttpExceptions: true });
    if (res.getResponseCode() === 200 && res.getBlob().getContentType().indexOf('image/') === 0) {
      qrBlob = res.getBlob().setName('qr');
    }
  } catch (e) {
    Logger.log('SePay QR fetch failed, using EMVCo fallback: ' + e.message);
  }

  if (!qrBlob) {
    const vietQrPayload = buildEmvCoVietQr_(bin, acc, amount, transferContent, '');
    const fallbackUrl = 'https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=10&data=' + encodeURIComponent(vietQrPayload);
    const res2 = UrlFetchApp.fetch(fallbackUrl, { muteHttpExceptions: true });
    if (res2.getResponseCode() === 200) {
      qrBlob = res2.getBlob().setName('qr');
    }
  }

  return {
    qrBlob,
    qrUrl: sepayUrl,
    momoLink: momoLink || sepayUrl,
    isMomo,
    bankCode,
  };
}

/** Dựng chuỗi chuẩn EMVCo VietQR (hỗ trợ cả tag phụ MoMo W2W) kèm CRC16-CCITT. */
function buildEmvCoVietQr_(bin, accountNo, amount, addInfo, extraTag62) {
  const tlv = (id, val) => id + String(val.length).padStart(2, '0') + val;

  const bankInfo = tlv('00', bin) + tlv('01', accountNo);
  const merchantAccountInfo = tlv('00', 'A000000727') + tlv('01', bankInfo) + tlv('02', 'QRIBFTTA');
  const additionalData = (extraTag62 || '') + tlv('08', addInfo);

  const payloadWithoutCrc =
    tlv('00', '01') +
    tlv('01', '12') + // 12 = Dynamic QR (có sẵn số tiền)
    tlv('38', merchantAccountInfo) +
    tlv('53', '704') + // VND
    tlv('54', String(amount)) +
    tlv('58', 'VN') +
    tlv('62', additionalData) +
    '6304';

  return payloadWithoutCrc + crc16Ccitt_(payloadWithoutCrc);
}

function crc16Ccitt_(str) {
  let crc = 0xFFFF;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) : (crc << 1);
      crc &= 0xFFFF;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

// ============================================================================
// GỬI EMAIL & GIAO DIỆN HTML (THEO TEMPLATE SODITEC)
// ============================================================================

function getLogoBlob_() {
  const files = DriveApp.getFolderById(CONFIG.LOGO_FOLDER_ID).getFilesByName(CONFIG.LOGO_FILE_NAME);
  if (!files.hasNext()) {
    throw new Error(`Không tìm thấy file logo "${CONFIG.LOGO_FILE_NAME}" trong thư mục Drive.`);
  }
  return files.next().getBlob().setName('logo');
}

function sendPaymentEmail_(email, name, paidCourses, totalAmount, transferContent, logoBlob, qrInfo) {
  const inlineImages = { logo: logoBlob };
  if (qrInfo.qrBlob) {
    inlineImages.qr = qrInfo.qrBlob;
  }

  const subject = CONFIG.SUBJECT_TEMPLATE.replace('{CODE}', transferContent);

  MailApp.sendEmail({
    to: email,
    subject: subject,
    name: CONFIG.SENDER_NAME,
    htmlBody: buildHtml_(name, paidCourses, totalAmount, transferContent, qrInfo),
    body: buildPlainText_(name, paidCourses, totalAmount, transferContent, qrInfo),
    inlineImages: inlineImages,
  });
}

function formatVnd_(amount) {
  return Number(amount).toLocaleString('vi-VN').replace(/,/g, '.') + 'đ';
}

function formatNow_() {
  return Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'dd/MM/yyyy HH:mm');
}

function escapeHtml_(s) {
  return String(s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function buildHtml_(name, paidCourses, totalAmount, transferContent, qrInfo) {
  const n = escapeHtml_(name);
  const code = escapeHtml_(transferContent);
  const totalStr = formatVnd_(totalAmount);
  const momoPhone = escapeHtml_(CONFIG.MOMO_PHONE);
  const momoName = escapeHtml_(CONFIG.MOMO_ACCOUNT_NAME);
  const deadlineHtml = CONFIG.PAYMENT_DEADLINE
    ? infoRow_('Hạn chuyển khoản', `<b>${escapeHtml_(CONFIG.PAYMENT_DEADLINE)}</b>`)
    : '';

  const p = `margin:0 0 14px;font-size:14px;line-height:1.7;color:${C.text};`;

  function infoRow_(label, valueHtml) {
    return `
      <tr>
        <td style="padding:6px 0;width:145px;vertical-align:top;font-size:14px;font-weight:bold;color:${C.primaryDark};">${label}</td>
        <td style="padding:6px 0;vertical-align:top;font-size:14px;line-height:1.6;color:${C.text};">${valueHtml}</td>
      </tr>`;
  }

  const coursesHtml = paidCourses.map(c =>
    `<div style="margin-bottom:4px;">• ${escapeHtml_(c.name)}: <b>${formatVnd_(c.price)}</b></div>`
  ).join('');

  const receiverLabel = qrInfo.isMomo ? 'Người nhận MoMo' : `Ngân hàng ${escapeHtml_(qrInfo.bankCode)}`;
  const accLabel = qrInfo.isMomo ? 'SĐT' : 'STK';
  const momoButtonHtml = qrInfo.isMomo
    ? `<a href="${escapeHtml_(qrInfo.momoLink)}" target="_blank"
           style="display:inline-block;background:#A50064;color:#ffffff;text-decoration:none;font-size:14px;font-weight:bold;padding:12px 24px;border-radius:8px;margin:4px;">
          Mở ví MoMo
        </a>`
    : '';
  const manualFallbackText = qrInfo.isMomo
    ? `SĐT MoMo <b>${momoPhone}</b> (${momoName})`
    : `STK <b>${momoPhone}</b> — ${escapeHtml_(qrInfo.bankCode)} (${momoName})`;

  const qrImgSrc = qrInfo.qrBlob ? 'cid:qr' : escapeHtml_(qrInfo.qrUrl);

  return `
<div style="margin:0;padding:24px 0;background:${C.pageBg};font-family:Arial,Helvetica,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;">

    <!-- Header -->
    <tr><td style="background:${C.headerBg};padding:32px 24px 28px;text-align:center;">
      <img src="cid:logo" alt="SoDiTEC" width="64" style="display:block;margin:0 auto 18px;width:64px;height:auto;">
      <div style="font-size:13px;letter-spacing:2px;color:${C.primary};text-transform:uppercase;">Hướng dẫn thanh toán</div>
      <div style="margin:12px 0 10px;font-size:26px;font-weight:bold;color:${C.primaryDark};">Phí Giấy Chứng Nhận</div>
      <div style="font-size:14px;color:${C.muted};">Câu lạc bộ Chuyển đổi số trong Giáo dục SoDiTEC</div>
    </td></tr>

    <!-- Greeting -->
    <tr><td style="padding:28px 28px 8px;">
      <p style="${p}">Chào <b style="color:${C.primaryDark};">${n}</b>,</p>
      <p style="${p}">Cảm ơn bạn đã đăng ký tham gia các khóa học cùng <b>CLB SoDiTEC</b>. Hệ thống đã ghi nhận bạn đăng ký nhận <b>Giấy chứng nhận (có phí)</b> cho ${paidCourses.length} khóa học dưới đây.</p>
      <p style="${p}">Vui lòng hoàn tất chuyển khoản theo thông tin chi tiết trong thẻ bên dưới để Ban Tổ chức xác nhận và cấp giấy chứng nhận cho bạn.</p>
    </td></tr>

    <!-- Payment Card -->
    <tr><td style="padding:0 28px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.cardBg};border:1px solid ${C.cardBorder};border-radius:12px;">
        <tr><td style="padding:18px 20px;">
          <div style="font-size:15px;font-weight:bold;color:${C.primaryDark};margin-bottom:10px;border-bottom:1px solid ${C.line};padding-bottom:8px;">
            Thông tin chuyển khoản
          </div>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
            ${infoRow_('Họ và tên', n)}
            ${infoRow_('Khóa học đăng ký', coursesHtml)}
            ${infoRow_('Tổng số tiền', `<span style="font-size:18px;font-weight:bold;color:#C53030;">${totalStr}</span>`)}
            ${infoRow_('Nội dung CK', `<span style="display:inline-block;background:#ffffff;border:1px dashed ${C.primary};padding:4px 10px;border-radius:6px;font-size:16px;font-weight:bold;letter-spacing:0.5px;color:${C.primaryDark};">${code}</span>`)}
            ${infoRow_(receiverLabel, `<b>${momoName}</b><br>${accLabel}: <b>${momoPhone}</b>`)}
            ${deadlineHtml}
          </table>
        </td></tr>
      </table>
    </td></tr>

    <!-- QR Section -->
    <tr><td style="padding:22px 28px 12px;text-align:center;">
      <div style="font-size:14px;font-weight:bold;color:${C.primaryDark};margin-bottom:10px;">
        Quét mã QR bằng MoMo hoặc App Ngân hàng (VietQR)
      </div>
      <div style="font-size:13px;color:${C.muted};margin-bottom:14px;">
        Số tiền <b>${totalStr}</b> và nội dung <b>${code}</b> sẽ được điền sẵn khi quét.
      </div>
      <img src="${qrImgSrc}" alt="QR ${code}" width="240" style="display:block;margin:0 auto 16px;width:240px;max-width:100%;height:auto;border:1px solid ${C.line};border-radius:12px;padding:8px;background:#ffffff;">

      <div style="margin-bottom:10px;">
        <a href="${escapeHtml_(qrInfo.qrUrl)}" target="_blank"
           style="display:inline-block;background:${C.primary};color:#ffffff;text-decoration:none;font-size:14px;font-weight:bold;padding:12px 24px;border-radius:8px;margin:4px;">
          Mở ảnh QR thanh toán
        </a>
        ${momoButtonHtml}
      </div>
    </td></tr>

    <!-- Important Note -->
    <tr><td style="padding:6px 28px 16px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.warnBg};border:1px solid ${C.warnBorder};border-radius:10px;">
        <tr><td style="padding:12px 16px;font-size:13px;line-height:1.6;color:${C.warnText};">
          <b>Lưu ý quan trọng:</b> Vui lòng nhập <b>chính xác nội dung chuyển khoản <code>${code}</code></b> để CLB đối soát tự động và chính xác. Nếu không quét được mã QR, bạn có thể chuyển khoản thủ công tới ${manualFallbackText}.
        </td></tr>
      </table>
    </td></tr>

    <!-- Closing -->
    <tr><td style="padding:4px 28px 8px;">
      <p style="${p}">Nếu có sai sót về thông tin khóa học, số tiền hoặc cần hỗ trợ đối soát, bạn vui lòng phản hồi trực tiếp email này hoặc liên hệ Ban Tổ chức qua thông tin bên dưới.</p>
      <p style="${p}">Trân trọng,<br><b>Ban Tổ chức Câu lạc bộ SoDiTEC</b><br>
        <span style="color:${C.muted};">SoDiTEC — CLB Chuyển đổi số trong Giáo dục - SOICT - HUST</span></p>
    </td></tr>

    <!-- Footer -->
    <tr><td style="padding:0 28px 28px;">
      <div style="border-top:1px solid ${C.line};padding-top:22px;text-align:center;">
        <div style="font-size:14px;font-weight:bold;color:${C.muted};">--- Connecting Learners, Innovating Education ---</div>
        <img src="cid:logo" alt="SoDiTEC" width="52" style="display:block;margin:18px auto;width:52px;height:auto;">
      </div>
      <div style="font-size:13px;line-height:2;color:${C.text};">
        Hotline: 0975646519 (Nguyễn Mạnh Hùng) | 0392865255 (Lai Lâm Vũ)<br>
        Email: <a href="mailto:soditec.hust@gmail.com" style="color:${C.primary};">soditec.hust@gmail.com</a><br>
        Page: <a href="https://www.facebook.com/soditec.soict.hust" style="color:${C.primary};">facebook.com/soditec.soict.hust</a><br>
        Tiktok: <a href="https://www.tiktok.com/@soditec.soict.hust" style="color:${C.primary};">@soditec.soict.hust</a>
      </div>
    </td></tr>

  </table>
</div>`;
}

function buildPlainText_(name, paidCourses, totalAmount, transferContent, qrInfo) {
  const courseLines = paidCourses.map(c => `- ${c.name}: ${formatVnd_(c.price)}`).join('\n');
  const receiverLine = qrInfo.isMomo
    ? `Người nhận MoMo: ${CONFIG.MOMO_ACCOUNT_NAME} - SĐT: ${CONFIG.MOMO_PHONE}`
    : `Ngân hàng ${qrInfo.bankCode}: ${CONFIG.MOMO_ACCOUNT_NAME} - STK: ${CONFIG.MOMO_PHONE}`;
  const lines = [
    `Chào ${name},`,
    '',
    'Cảm ơn bạn đã đăng ký giấy chứng nhận (có phí) tại CLB SoDiTEC.',
    '',
    'THÔNG TIN CHUYỂN KHOẢN:',
    courseLines,
    `Tổng số tiền: ${formatVnd_(totalAmount)}`,
    `Nội dung CK (bắt buộc ghi đúng): ${transferContent}`,
    receiverLine,
  ];

  if (CONFIG.PAYMENT_DEADLINE) {
    lines.push(`Hạn chuyển khoản: ${CONFIG.PAYMENT_DEADLINE}`);
  }

  lines.push(
    '',
    `Link mở mã QR (đã điền sẵn tiền & nội dung): ${qrInfo.qrUrl}`,
  );
  if (qrInfo.isMomo) {
    lines.push(`Link mở ví MoMo: ${qrInfo.momoLink}`);
  }
  lines.push(
    '',
    'Lưu ý: Vui lòng ghi đúng nội dung chuyển khoản để CLB đối soát.',
    'Nếu cần hỗ trợ, vui lòng liên hệ: soditec.hust@gmail.com | Hotline: 0975646519 - 0392865255.',
    '',
    'Trân trọng,',
    'CLB SoDiTEC - SOICT - HUST'
  );

  return lines.join('\n');
}
