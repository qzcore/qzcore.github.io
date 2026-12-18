// --- 2. SYNC MODULE (GAS RUN / FETCH REST + RETRY QUEUE + OFFLINE RESILIENCE) ---
var SyncModule = (function() {
  var isGas = (typeof google !== 'undefined' && google.script && google.script.run);
  var isOnline = (typeof navigator !== 'undefined' && navigator.onLine === false) ? false : true;
  var bannerHideTimer = null;

  window.addEventListener('online', function() { _setOnlineStatus(true, true); });
  window.addEventListener('offline', function() { _setOnlineStatus(false, true); });

  function showBanner(className, text, autoHideMs) {
    var b = document.getElementById('syncBanner');
    if (!b) return;
    if (bannerHideTimer) {
      clearTimeout(bannerHideTimer);
      bannerHideTimer = null;
    }
    b.className = className || '';
    b.innerText = text || '';
    if (autoHideMs && autoHideMs > 0) {
      bannerHideTimer = setTimeout(function() {
        if (isOnline && b.className === className) {
          b.className = '';
          b.innerText = '';
        }
      }, autoHideMs);
    }
  }

  function _setOnlineStatus(online, fromBrowserEvent) {
    var wasOffline = !isOnline;
    isOnline = !!online;
    if (isOnline) {
      if (wasOffline) {
        showBanner('restored', '✅ Đã kết nối lại mạng! Hệ thống đang tự động đồng bộ bài làm lên máy chủ...', 4500);
        if (typeof EventBus !== 'undefined' && EventBus.emit) {
          EventBus.emit('onNetworkRestored', { restoredAt: new Date().toISOString(), fromBrowserEvent: !!fromBrowserEvent });
        }
      } else {
        showBanner('', '');
      }
      if (typeof EventBus !== 'undefined' && EventBus.emit) {
        EventBus.emit('onSyncStatus', { status: 'online' });
      }
    } else {
      showBanner('offline', '📡 Mất kết nối Wi-Fi — Bài làm đang được lưu an toàn ngay trên máy (IndexedDB). Bạn cứ tiếp tục làm bài bình thường!');
      if (typeof EventBus !== 'undefined' && EventBus.emit) {
        EventBus.emit('onSyncStatus', { status: 'offline' });
      }
    }
  }

  function _normalizeSelfHostedBase(raw) {
    var s = String(raw || '').trim().replace(/\/+$/, '');
    if (!s) return '';
    return s.replace(/\/api$/i, '');
  }

  function getServerBaseUrl() {
    if (window.APP_CONFIG && window.APP_CONFIG.serverBaseUrl) {
      return _normalizeSelfHostedBase(window.APP_CONFIG.serverBaseUrl);
    }
    try {
      var urlParams = new URLSearchParams(window.location.search);
      var qServer = urlParams.get('s');
      if (qServer) {
        var base = _normalizeSelfHostedBase(qServer);
        try {
          localStorage.setItem('tracnghiem_server_base_url', base);
          localStorage.setItem('tracnghiem_endpoint_url', base + '/api');
        } catch (_) {}
        return base;
      }
      if (urlParams.get('endpoint') || urlParams.get('g')) {
        var qEp = urlParams.get('endpoint') || '';
        if (qEp && qEp.indexOf('script.google.com') === -1 && /\/api\/?$/i.test(qEp)) {
          return _normalizeSelfHostedBase(qEp);
        }
        return '';
      }
    } catch (_) {}

    var ep = (window.APP_CONFIG && window.APP_CONFIG.endpointUrl) || '';
    if (!ep) {
      try { ep = localStorage.getItem('tracnghiem_endpoint_url') || ''; } catch (_) {}
    }
    if (ep && ep.indexOf('script.google.com') === -1 && /\/api\/?$/i.test(ep)) {
      return _normalizeSelfHostedBase(ep);
    }
    try {
      var savedBase = localStorage.getItem('tracnghiem_server_base_url');
      if (savedBase && ep.indexOf('script.google.com') === -1) return _normalizeSelfHostedBase(savedBase);
    } catch (_) {}
    return '';
  }

  function isSelfHosted() {
    return Boolean(getServerBaseUrl());
  }

  function resolveMediaUrl(rawUrl) {
    var u = String(rawUrl || '').trim();
    if (!u) return u;
    if (/^(\/media\/|\/exams\/)/i.test(u)) {
      var base = getServerBaseUrl();
      if (base) return base + u;
    }
    return u;
  }

  function getEndpointUrl() {
    if (window.APP_CONFIG && window.APP_CONFIG.endpointUrl) {
      return window.APP_CONFIG.endpointUrl;
    }
    try {
      var urlParams = new URLSearchParams(window.location.search);
      var qServer = urlParams.get('s');
      if (qServer) {
        var base = _normalizeSelfHostedBase(qServer);
        if (base) return base + '/api';
      }
      var qGasId = urlParams.get('g');
      if (qGasId) {
        return 'https://script.google.com/macros/s/' + encodeURIComponent(qGasId.trim()) + '/exec';
      }
      var qEndpoint = urlParams.get('endpoint');
      if (qEndpoint) return qEndpoint;
    } catch (_) {}

    try {
      var saved = localStorage.getItem('tracnghiem_endpoint_url');
      if (saved) return saved;
    } catch (_) {}

    return '';
  }

  function getBufferUrl() {
    if (window.APP_CONFIG && window.APP_CONFIG.bufferUrl) {
      return window.APP_CONFIG.bufferUrl;
    }
    try {
      var urlParams = new URLSearchParams(window.location.search);
      var qBuffer = urlParams.get('buffer');
      if (qBuffer) return qBuffer;
    } catch (_) {}

    try {
      var saved = localStorage.getItem('tracnghiem_buffer_url');
      if (saved) return saved;
    } catch (_) {}

    return '';
  }

  function call(action, payload, options) {
    options = options || {};
    var isBackground = !!options.background;

    return new Promise(function(resolve, reject) {
      // Neu trinh duyet da bao mat mang hoan toan va la luong nen -> bao offline nhanh, khong treo queue
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        _setOnlineStatus(false, false);
        if (isBackground || options.fastFailOffline) {
          reject(new Error('Thiết bị hiện đang mất kết nối Internet (Offline).'));
          return;
        }
      }

      var endpoint = getEndpointUrl();
      var buffer = getBufferUrl();
      var retries = 0;
      var delays = isBackground ? [3000] : (options.delays || [2000, 5000, 12000]);

      // 0. Ưu tiên Tầng đệm siêu tốc (High-concurrency Buffer) cho exam_submit và exam_autosave
      if (buffer && (action === 'exam_submit' || action === 'exam_autosave')) {
        var bufferEndpoint = buffer.replace(/\/+$/, '') + (action === 'exam_submit' ? '/submit' : '/autosave');
        var bufferPayload = Object.assign({}, payload, { targetScriptUrl: endpoint });

        fetch(bufferEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json;charset=utf-8' },
          body: JSON.stringify({ action: action, payload: bufferPayload })
        })
        .then(function(res) {
          if (!res.ok) throw new Error('Tầng đệm phản hồi mã HTTP ' + res.status);
          return res.json();
        })
        .then(function(resJson) {
          _setOnlineStatus(true, false);
          resolve(resJson.data !== undefined ? resJson.data : resJson);
        })
        .catch(function(bufErr) {
          console.warn('[SyncModule] Tầng đệm gặp sự cố, tự động kích hoạt fallback sang máy chủ chính:', bufErr);
          _executeStandardCall();
        });
        return;
      }

      _executeStandardCall();

      function _executeStandardCall() {
        // 1. Ưu tiên REST API Gateway qua fetch nếu có endpointUrl
        if (endpoint) {
          function attemptFetch() {
            var reqBody = Object.assign({ action: action }, payload || {});
            fetch(endpoint, {
              method: 'POST',
              headers: { 'Content-Type': 'text/plain;charset=utf-8' },
              body: JSON.stringify(reqBody)
            })
            .then(function(res) {
              if (!res.ok) throw new Error('Máy chủ phản hồi mã HTTP ' + res.status);
              return res.json();
            })
            .then(function(resJson) {
              _setOnlineStatus(true, false);
              if (resJson && resJson.ok !== undefined) {
                if (resJson.ok) {
                  resolve(resJson.data !== undefined ? resJson.data : resJson);
                } else {
                  reject(new Error(resJson.error || resJson.message || 'Lỗi thao tác trên máy chủ'));
                }
              } else if (resJson && resJson.success !== undefined) {
                if (resJson.success) {
                  resolve(resJson.data !== undefined ? resJson.data : resJson);
                } else {
                  reject(new Error(resJson.message || 'Lỗi thao tác trên máy chủ'));
                }
              } else {
                resolve(resJson);
              }
            })
            .catch(function(err) {
              var offlineNow = (typeof navigator !== 'undefined' && navigator.onLine === false);
              if (!offlineNow && retries < delays.length) {
                var d = delays[retries++];
                if (!isBackground) {
                  showBanner('retrying', '🔄 Mạng đang chập chờn — Bài làm đã lưu trên máy. Đang thử đồng bộ lại sau ' + (d / 1000) + 's...');
                }
                setTimeout(attemptFetch, d);
              } else {
                _setOnlineStatus(false, false);
                reject(err);
              }
            });
          }
          attemptFetch();
          return;
        }

        // 2. Chế độ chạy nhúng trực tiếp trong Google Apps Script (google.script.run)
        if (isGas) {
          function attemptGas() {
            var runner = google.script.run
              .withSuccessHandler(function(res) {
                _setOnlineStatus(true, false);
                resolve(res);
              })
              .withFailureHandler(function(err) {
                var offlineNow = (typeof navigator !== 'undefined' && navigator.onLine === false);
                if (!offlineNow && retries < delays.length) {
                  var d = delays[retries++];
                  if (!isBackground) {
                    showBanner('retrying', '🔄 Mạng đang chập chờn — Bài làm đã lưu trên máy. Đang thử đồng bộ lại sau ' + (d / 1000) + 's...');
                  }
                  setTimeout(attemptGas, d);
                } else {
                  _setOnlineStatus(false, false);
                  reject(err);
                }
              });

            if (typeof runner[action] === 'function') {
              runner[action](payload);
            } else if (action === 'practice_reportBug' && typeof runner.practice_log === 'function') {
              payload.action = 'report_bug';
              runner.practice_log(payload);
            } else {
              reject(new Error('Hàm không tồn tại trên server: ' + action));
            }
          }
          attemptGas();
          return;
        }

        // 3. Fallback Mock khi chạy hoàn toàn Offline / Không kết nối
        console.log('[SyncModule Mock Call]', action, payload);
        setTimeout(function() { resolve({ ok: true, mock: true }); }, 300);
      }
    });
  }

  return {
    call: call,
    isOnline: function() { return isOnline && (typeof navigator === 'undefined' || navigator.onLine !== false); },
    showBanner: showBanner,
    getEndpointUrl: getEndpointUrl,
    getServerBaseUrl: getServerBaseUrl,
    isSelfHosted: isSelfHosted,
    resolveMediaUrl: resolveMediaUrl,
    getBufferUrl: getBufferUrl
  };
})();

if (typeof window !== 'undefined') {
  window.SyncModule = SyncModule;
}
