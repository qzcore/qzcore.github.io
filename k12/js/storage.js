// --- 1B. DUAL-STORAGE (INDEXEDDB + LOCALSTORAGE) & ENCRYPTED .TMSAVE RESCUE MODULE ---
var ExamStorageModule = (function() {
  var DB_NAME = 'QZCoreExamVault';
  var DB_VERSION = 1;
  var STORE_NAME = 'exam_sessions';
  var LS_LATEST_KEY = 'qzcore_exam_vault_latest';
  var LS_PREFIX = 'qzcore_exam_vault_';
  var TMSAVE_FORMAT = 'QZCORE_TMSAVE';
  var TMSAVE_VERSION = 1;
  var KEY_SEED = 'QZCore_TMSave_Key_v1_2026#UFM_ZeroLoss';
  var CHECKSUM_PEPPER = 'QZCore_Integrity_Pepper_2026#VN';

  var dbPromise = null;

  // --- PURE-JS SHA-256 (Hoat dong 100% ca HTTPS, HTTP lan file://) ---
  var SHA256_K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];

  function utf8ToBytes(str) {
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(String(str || ''));
    }
    var utf8 = unescape(encodeURIComponent(String(str || '')));
    var out = new Uint8Array(utf8.length);
    for (var i = 0; i < utf8.length; i++) out[i] = utf8.charCodeAt(i);
    return out;
  }

  function bytesToUtf8(bytes) {
    if (typeof TextDecoder !== 'undefined') {
      return new TextDecoder('utf-8').decode(bytes);
    }
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return decodeURIComponent(escape(bin));
  }

  function bytesToBase64(bytes) {
    var bin = '';
    var chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + chunk, bytes.length)));
    }
    return btoa(bin);
  }

  function base64ToBytes(b64) {
    var bin = atob(String(b64 || ''));
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function sha256Bytes(inputBytes) {
    var bytes = (inputBytes instanceof Uint8Array) ? inputBytes : utf8ToBytes(inputBytes);
    var bitLen = bytes.length * 8;
    var withOne = bytes.length + 1;
    var padLen = ((withOne + 8 + 63) & ~63);
    var msg = new Uint8Array(padLen);
    msg.set(bytes);
    msg[bytes.length] = 0x80;

    var dv = new DataView(msg.buffer);
    dv.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);
    dv.setUint32(padLen - 4, bitLen >>> 0, false);

    var h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    var h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    var w = new Int32Array(64);

    for (var offset = 0; offset < padLen; offset += 64) {
      for (var i = 0; i < 16; i++) {
        w[i] = dv.getInt32(offset + i * 4, false);
      }
      for (var j = 16; j < 64; j++) {
        var s0 = ((w[j - 15] >>> 7) | (w[j - 15] << 25)) ^ ((w[j - 15] >>> 18) | (w[j - 15] << 14)) ^ (w[j - 15] >>> 3);
        var s1 = ((w[j - 2] >>> 17) | (w[j - 2] << 15)) ^ ((w[j - 2] >>> 19) | (w[j - 2] << 13)) ^ (w[j - 2] >>> 10);
        w[j] = (w[j - 16] + s0 + w[j - 7] + s1) | 0;
      }

      var a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (var t = 0; t < 64; t++) {
        var S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        var ch = (e & f) ^ ((~e) & g);
        var temp1 = (h + S1 + ch + SHA256_K[t] + w[t]) | 0;
        var S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var temp2 = (S0 + maj) | 0;

        h = g; g = f; f = e; e = (d + temp1) | 0;
        d = c; c = b; b = a; a = (temp1 + temp2) | 0;
      }

      h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0;
      h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + h) | 0;
    }

    var out = new Uint8Array(32);
    var outDv = new DataView(out.buffer);
    outDv.setUint32(0, h0 >>> 0, false); outDv.setUint32(4, h1 >>> 0, false);
    outDv.setUint32(8, h2 >>> 0, false); outDv.setUint32(12, h3 >>> 0, false);
    outDv.setUint32(16, h4 >>> 0, false); outDv.setUint32(20, h5 >>> 0, false);
    outDv.setUint32(24, h6 >>> 0, false); outDv.setUint32(28, h7 >>> 0, false);
    return out;
  }

  function sha256Hex(str) {
    var bytes = sha256Bytes(utf8ToBytes(str));
    var hex = '';
    for (var i = 0; i < bytes.length; i++) {
      hex += ('00' + bytes[i].toString(16)).slice(-2);
    }
    return hex;
  }

  function randomBytes(len) {
    var out = new Uint8Array(len);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(out);
    } else {
      for (var i = 0; i < len; i++) out[i] = Math.floor(Math.random() * 256);
    }
    return out;
  }

  function xorStreamTransform(dataBytes, saltB64, ivB64) {
    var out = new Uint8Array(dataBytes.length);
    var blockIndex = 0;
    var pos = 0;
    while (pos < dataBytes.length) {
      var keyBlock = sha256Bytes(utf8ToBytes(KEY_SEED + ':' + saltB64 + ':' + ivB64 + ':' + blockIndex));
      for (var i = 0; i < keyBlock.length && pos < dataBytes.length; i++, pos++) {
        out[pos] = dataBytes[pos] ^ keyBlock[i];
      }
      blockIndex++;
    }
    return out;
  }

  // --- INDEXEDDB LAYER ---
  function isIndexedDbSupported() {
    try {
      return typeof indexedDB !== 'undefined' && indexedDB !== null;
    } catch (_) {
      return false;
    }
  }

  function openDb() {
    if (!isIndexedDbSupported()) {
      return Promise.reject(new Error('IndexedDB không khả dụng'));
    }
    if (dbPromise) return dbPromise;

    dbPromise = new Promise(function(resolve, reject) {
      try {
        var req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = function(event) {
          var db = event.target.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            var store = db.createObjectStore(STORE_NAME, { keyPath: 'attemptId' });
            store.createIndex('mssv', 'mssv', { unique: false });
            store.createIndex('lastLocalSaveAt', 'lastLocalSaveAt', { unique: false });
          }
        };
        req.onsuccess = function(event) {
          resolve(event.target.result);
        };
        req.onerror = function(event) {
          dbPromise = null;
          reject(event.target.error || new Error('Không thể mở IndexedDB'));
        };
      } catch (err) {
        dbPromise = null;
        reject(err);
      }
    });

    return dbPromise;
  }

  function _readLocalStorage(key) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function _writeLocalStorage(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
      return true;
    } catch (_) {
      return false;
    }
  }

  function _removeLocalStorage(key) {
    try {
      localStorage.removeItem(key);
    } catch (_) {}
  }

  function _compactQuestionsForStorage(questions) {
    return (questions || []).map(function(q) {
      if (!q) return null;
      var opts = (q.options || []).map(function(opt) {
        if (typeof opt === 'object' && opt !== null) {
          return {
            id: opt.id || '',
            text: opt.text || opt.content || opt.label || ''
          };
        }
        return String(opt || '');
      });
      return {
        id: q.id || '',
        topicId: q.topicId || '',
        level: q.level || '',
        type: q.type || 'mcq_single',
        question: q.question || q.prompt || q.content || '',
        options: opts,
        tolerance: q.tolerance,
        matchRegex: q.matchRegex
      };
    }).filter(Boolean);
  }

  function buildSessionRecord(stateObj, extra) {
    extra = extra || {};
    var att = (stateObj && stateObj.attempt) || {};
    var st = (stateObj && stateObj.student) || {};
    var cfg = (stateObj && stateObj.config) || {};
    var nowIso = new Date().toISOString();

    return {
      attemptId: att.attemptId || '',
      examId: att.examId || cfg.examId || '',
      variantCode: att.variantCode || '',
      examTitle: cfg.examTitle || cfg.monHoc || '',
      monHoc: cfg.monHoc || '',
      sessionToken: att.sessionToken || '',
      serverStartTime: att.serverStartTime || nowIso,
      deadline: att.deadline || '',
      durationSeconds: Number(att.durationSeconds || cfg.totalSeconds) || 0,
      mssv: String(st.mssv || '').trim(),
      student: {
        mssv: String(st.mssv || '').trim(),
        hoTen: String(st.hoTen || '').trim(),
        lop: String(st.lop || '').trim(),
        email: String(st.email || '').trim()
      },
      questions: _compactQuestionsForStorage(stateObj && stateObj.questions),
      answers: JSON.parse(JSON.stringify((stateObj && stateObj.answers) || {})),
      flags: JSON.parse(JSON.stringify((stateObj && stateObj.flags) || {})),
      currentIndex: Number(stateObj && stateObj.currentIndex) || 0,
      violationCount: Number(att.violationCount) || 0,
      violationLogs: Array.isArray(att.violationLogs) ? att.violationLogs.slice(-50) : [],
      config: {
        monHoc: cfg.monHoc || '',
        examTitle: cfg.examTitle || '',
        totalSeconds: Number(cfg.totalSeconds) || 0,
        maxTabSwitches: Number(cfg.maxTabSwitches) || 2,
        graceBlurMs: Number(cfg.graceBlurMs) || 3000,
        resizeThreshold: Number(cfg.resizeThreshold) || 0.30,
        antiCheatLocks: cfg.antiCheatLocks !== false,
        antiCheatWatermark: cfg.antiCheatWatermark !== false,
        allowStudentBugReports: cfg.allowStudentBugReports !== false
      },
      status: extra.status || att.localStatus || 'IN_PROGRESS',
      submitReason: extra.submitReason || '',
      pendingSync: extra.pendingSync !== undefined ? !!extra.pendingSync : true,
      lastLocalSaveAt: nowIso,
      lastServerSyncAt: extra.lastServerSyncAt !== undefined ? extra.lastServerSyncAt : (att.lastServerSyncAt || null)
    };
  }

  /**
   * Luu tru song song (Dual-Storage): ghi ngay vao localStorage va IndexedDB.
   */
  function saveSession(stateObj, extra) {
    var record = buildSessionRecord(stateObj, extra);
    if (!record.attemptId) return Promise.resolve({ ok: false, reason: 'NO_ATTEMPT_ID' });

    // Tang 2: localStorage (dong bo tuc thi)
    _writeLocalStorage(LS_PREFIX + record.attemptId, record);
    _writeLocalStorage(LS_LATEST_KEY, {
      attemptId: record.attemptId,
      mssv: record.mssv,
      examId: record.examId,
      status: record.status,
      lastLocalSaveAt: record.lastLocalSaveAt
    });

    // Tang 1: IndexedDB (ben vung, dung luong lon)
    return openDb().then(function(db) {
      return new Promise(function(resolve) {
        try {
          var tx = db.transaction([STORE_NAME], 'readwrite');
          var store = tx.objectStore(STORE_NAME);
          store.put(record);
          tx.oncomplete = function() {
            resolve({ ok: true, storage: 'dual', savedAt: record.lastLocalSaveAt, record: record });
          };
          tx.onerror = function() {
            resolve({ ok: true, storage: 'localStorage', savedAt: record.lastLocalSaveAt, record: record });
          };
        } catch (_) {
          resolve({ ok: true, storage: 'localStorage', savedAt: record.lastLocalSaveAt, record: record });
        }
      });
    }).catch(function() {
      return { ok: true, storage: 'localStorage', savedAt: record.lastLocalSaveAt, record: record };
    });
  }

  function _pickNewerRecord(recA, recB) {
    if (!recA) return recB || null;
    if (!recB) return recA || null;
    var tA = new Date(recA.lastLocalSaveAt || 0).getTime();
    var tB = new Date(recB.lastLocalSaveAt || 0).getTime();
    return tB > tA ? recB : recA;
  }

  function loadSession(attemptId) {
    if (!attemptId) return Promise.resolve(null);
    var lsRec = _readLocalStorage(LS_PREFIX + attemptId);

    return openDb().then(function(db) {
      return new Promise(function(resolve) {
        try {
          var tx = db.transaction([STORE_NAME], 'readonly');
          var req = tx.objectStore(STORE_NAME).get(attemptId);
          req.onsuccess = function() {
            resolve(_pickNewerRecord(lsRec, req.result || null));
          };
          req.onerror = function() {
            resolve(lsRec);
          };
        } catch (_) {
          resolve(lsRec);
        }
      });
    }).catch(function() {
      return lsRec;
    });
  }

  function loadLatestSession(mssv) {
    var targetMssv = mssv ? String(mssv).trim() : '';
    var latestMeta = _readLocalStorage(LS_LATEST_KEY);
    var lsCandidate = null;
    if (latestMeta && latestMeta.attemptId && (!targetMssv || latestMeta.mssv === targetMssv)) {
      lsCandidate = _readLocalStorage(LS_PREFIX + latestMeta.attemptId);
    }

    return openDb().then(function(db) {
      return new Promise(function(resolve) {
        try {
          var tx = db.transaction([STORE_NAME], 'readonly');
          var req = tx.objectStore(STORE_NAME).getAll();
          req.onsuccess = function() {
            var all = Array.isArray(req.result) ? req.result : [];
            var best = lsCandidate;
            all.forEach(function(rec) {
              if (!rec || !rec.attemptId) return;
              if (rec.status === 'SUBMITTED') return;
              if (targetMssv && String(rec.mssv || '').trim() !== targetMssv) return;
              best = _pickNewerRecord(best, rec);
            });
            resolve(best);
          };
          req.onerror = function() { resolve(lsCandidate); };
        } catch (_) {
          resolve(lsCandidate);
        }
      });
    }).catch(function() {
      return lsCandidate;
    });
  }

  function markSynced(attemptId, serverIso) {
    if (!attemptId) return Promise.resolve();
    var syncTime = serverIso || new Date().toISOString();
    return loadSession(attemptId).then(function(rec) {
      if (!rec) return;
      rec.pendingSync = false;
      rec.lastServerSyncAt = syncTime;
      _writeLocalStorage(LS_PREFIX + attemptId, rec);
      return openDb().then(function(db) {
        return new Promise(function(resolve) {
          try {
            var tx = db.transaction([STORE_NAME], 'readwrite');
            tx.objectStore(STORE_NAME).put(rec);
            tx.oncomplete = function() { resolve(); };
            tx.onerror = function() { resolve(); };
          } catch (_) { resolve(); }
        });
      }).catch(function() {});
    });
  }

  function clearSession(attemptId) {
    if (!attemptId) return Promise.resolve();
    _removeLocalStorage(LS_PREFIX + attemptId);
    var latest = _readLocalStorage(LS_LATEST_KEY);
    if (latest && latest.attemptId === attemptId) {
      _removeLocalStorage(LS_LATEST_KEY);
    }

    return openDb().then(function(db) {
      return new Promise(function(resolve) {
        try {
          var tx = db.transaction([STORE_NAME], 'readwrite');
          tx.objectStore(STORE_NAME).delete(attemptId);
          tx.oncomplete = function() { resolve(); };
          tx.onerror = function() { resolve(); };
        } catch (_) { resolve(); }
      });
    }).catch(function() {});
  }

  // --- ENCRYPTED .TMSAVE RESCUE PACKAGE ---
  function buildRescuePayload(stateObj, reason) {
    var att = (stateObj && stateObj.attempt) || {};
    var st = (stateObj && stateObj.student) || {};
    var cfg = (stateObj && stateObj.config) || {};
    var nowIso = new Date().toISOString();
    var startMs = att.serverStartTime ? new Date(att.serverStartTime).getTime() : 0;
    var elapsedSec = (startMs && !isNaN(startMs)) ? Math.max(1, Math.round((Date.now() - startMs) / 1000)) : 0;

    var qSnaps = (stateObj && stateObj.questions || []).map(function(q) {
      if (!q) return null;
      var optTexts = (q.options || []).map(function(opt) {
        if (typeof opt === 'object' && opt !== null) {
          return String(opt.text || opt.content || opt.label || '');
        }
        return String(opt || '');
      });
      return {
        id: q.id || '',
        type: q.type || 'mcq_single',
        topicId: q.topicId || '',
        level: q.level || '',
        options: optTexts
      };
    }).filter(Boolean);

    return {
      schemaVersion: '1.0',
      attemptId: att.attemptId || ('OFFLINE_' + Date.now()),
      examId: att.examId || cfg.examId || '',
      variantCode: att.variantCode || '',
      examTitle: cfg.examTitle || cfg.monHoc || '',
      subject: cfg.monHoc || '',
      serverStartTime: att.serverStartTime || '',
      deadline: att.deadline || '',
      exportedAt: nowIso,
      durationSeconds: Number(att.durationSeconds || cfg.totalSeconds) || 0,
      clientElapsedSeconds: elapsedSec,
      reason: reason || 'OFFLINE_RESCUE',
      student: {
        mssv: String(st.mssv || '').trim(),
        hoTen: String(st.hoTen || '').trim(),
        lop: String(st.lop || '').trim(),
        email: String(st.email || '').trim()
      },
      violationCount: Number(att.violationCount) || 0,
      violationLogs: Array.isArray(att.violationLogs) ? att.violationLogs : [],
      answers: JSON.parse(JSON.stringify((stateObj && stateObj.answers) || {})),
      questionSnapshots: qSnaps
    };
  }

  function encryptRescuePackage(payload) {
    var payloadJson = JSON.stringify(payload);
    var payloadBytes = utf8ToBytes(payloadJson);
    var saltBytes = randomBytes(16);
    var ivBytes = randomBytes(12);
    var saltB64 = bytesToBase64(saltBytes);
    var ivB64 = bytesToBase64(ivBytes);
    var checksum = sha256Hex(payloadJson + '|' + CHECKSUM_PEPPER);

    var meta = {
      mssv: (payload.student && payload.student.mssv) || '',
      examId: payload.examId || '',
      exportedAt: payload.exportedAt || new Date().toISOString()
    };

    var hasWebCrypto = (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.importKey === 'function');

    if (hasWebCrypto) {
      var keyRaw = sha256Bytes(utf8ToBytes(KEY_SEED + ':' + saltB64));
      return crypto.subtle.importKey('raw', keyRaw, { name: 'AES-GCM' }, false, ['encrypt'])
        .then(function(cryptoKey) {
          return crypto.subtle.encrypt({ name: 'AES-GCM', iv: ivBytes }, cryptoKey, payloadBytes);
        })
        .then(function(cipherBuf) {
          var envelope = {
            format: TMSAVE_FORMAT,
            version: TMSAVE_VERSION,
            alg: 'AES-256-GCM',
            salt: saltB64,
            iv: ivB64,
            ciphertext: bytesToBase64(new Uint8Array(cipherBuf)),
            meta: meta,
            checksum: checksum
          };
          return JSON.stringify(envelope, null, 2);
        })
        .catch(function() {
          // Fallback neu WebCrypto bi chan trong moi truong sandbox
          var cipherFallback = xorStreamTransform(payloadBytes, saltB64, ivB64);
          var envelopeFb = {
            format: TMSAVE_FORMAT,
            version: TMSAVE_VERSION,
            alg: 'QZ-XOR-SHA256-V1',
            salt: saltB64,
            iv: ivB64,
            ciphertext: bytesToBase64(cipherFallback),
            meta: meta,
            checksum: checksum
          };
          return JSON.stringify(envelopeFb, null, 2);
        });
    }

    var cipherBytes = xorStreamTransform(payloadBytes, saltB64, ivB64);
    var envelope = {
      format: TMSAVE_FORMAT,
      version: TMSAVE_VERSION,
      alg: 'QZ-XOR-SHA256-V1',
      salt: saltB64,
      iv: ivB64,
      ciphertext: bytesToBase64(cipherBytes),
      meta: meta,
      checksum: checksum
    };
    return Promise.resolve(JSON.stringify(envelope, null, 2));
  }

  function decryptRescuePackage(fileText) {
    var envelope;
    try {
      envelope = (typeof fileText === 'string') ? JSON.parse(fileText) : fileText;
    } catch (e) {
      return Promise.reject(new Error('Tệp không đúng định dạng JSON .tmsave hợp lệ.'));
    }

    if (!envelope || envelope.format !== TMSAVE_FORMAT || !envelope.ciphertext || !envelope.salt || !envelope.iv) {
      return Promise.reject(new Error('Tệp không phải định dạng cứu hộ QZCore (.tmsave).'));
    }

    var cipherBytes = base64ToBytes(envelope.ciphertext);
    var saltB64 = String(envelope.salt);
    var ivB64 = String(envelope.iv);
    var ivBytes = base64ToBytes(ivB64);

    function verifyAndParse(plainBytes) {
      var plainJson = bytesToUtf8(plainBytes);
      var expectedChecksum = sha256Hex(plainJson + '|' + CHECKSUM_PEPPER);
      if (envelope.checksum && envelope.checksum !== expectedChecksum) {
        throw new Error('Mã xác thực toàn vẹn không khớp! Tệp có dấu hiệu bị chỉnh sửa hoặc hư hỏng.');
      }
      var parsed = JSON.parse(plainJson);
      return { ok: true, payload: parsed, alg: envelope.alg, verified: true };
    }

    if (envelope.alg === 'AES-256-GCM') {
      if (!(typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.importKey === 'function')) {
        return Promise.reject(new Error('Trình duyệt hiện tại không hỗ trợ Web Crypto AES-256-GCM để giải mã tệp này.'));
      }
      var keyRaw = sha256Bytes(utf8ToBytes(KEY_SEED + ':' + saltB64));
      return crypto.subtle.importKey('raw', keyRaw, { name: 'AES-GCM' }, false, ['decrypt'])
        .then(function(cryptoKey) {
          return crypto.subtle.decrypt({ name: 'AES-GCM', iv: ivBytes }, cryptoKey, cipherBytes);
        })
        .then(function(plainBuf) {
          return verifyAndParse(new Uint8Array(plainBuf));
        })
        .catch(function(err) {
          throw new Error('Giải mã AES-256-GCM thất bại (tệp có thể bị chỉnh sửa hoặc sai khóa): ' + (err.message || err));
        });
    }

    if (envelope.alg === 'QZ-XOR-SHA256-V1') {
      try {
        var plainBytes = xorStreamTransform(cipherBytes, saltB64, ivB64);
        return Promise.resolve(verifyAndParse(plainBytes));
      } catch (err) {
        return Promise.reject(err);
      }
    }

    return Promise.reject(new Error('Thuật toán mã hóa không được hỗ trợ: ' + envelope.alg));
  }

  function downloadRescueFile(stateObj, reason) {
    var payload = buildRescuePayload(stateObj, reason);
    return encryptRescuePackage(payload).then(function(fileContent) {
      var safeMaHS = String((payload.student && (payload.student.maHocSinh || payload.student.mssv)) || 'HS').replace(/[^a-zA-Z0-9_-]/g, '');
      var safeExam = String(payload.examId || 'EXAM').replace(/[^a-zA-Z0-9_-]/g, '');
      var fileName = 'CuuHo_' + safeMaHS + '_' + safeExam + '.tmsave';

      var blob = new Blob([fileContent], { type: 'application/octet-stream' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      setTimeout(function() {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 1000);

      return { ok: true, fileName: fileName, sizeBytes: fileContent.length, payload: payload };
    });
  }

  return {
    isIndexedDbSupported: isIndexedDbSupported,
    saveSession: saveSession,
    loadSession: loadSession,
    loadLatestSession: loadLatestSession,
    markSynced: markSynced,
    clearSession: clearSession,
    buildRescuePayload: buildRescuePayload,
    encryptRescuePackage: encryptRescuePackage,
    decryptRescuePackage: decryptRescuePackage,
    downloadRescueFile: downloadRescueFile,
    sha256Hex: sha256Hex
  };
})();

if (typeof window !== 'undefined') {
  window.ExamStorageModule = ExamStorageModule;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = ExamStorageModule;
}
