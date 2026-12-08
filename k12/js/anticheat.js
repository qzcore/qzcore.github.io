    // --- 5. ANTI-CHEAT MODULE (TIER 1 -> TIER 4, PRIVACY CURTAIN & GRACE COUNTDOWN) ---
    var AntiCheatModule = (function() {
      var isActive = false;
      var violationCount = 0;
      var maxAllowed = 2;
      var graceBlurMs = 3000;
      var resizeThreshold = 0.30;
      var isHandlingModal = false;

      // State machine cho mỗi đợt rời màn hình (chống đếm kép blur + visibilitychange)
      var isAway = false;
      var awayStartTime = 0;
      var awayEventId = '';
      var awayViolationFired = false;
      var awayType = 'TAB_HIDDEN';
      var awayReason = '';
      var graceTimer = null;
      var countdownInterval = null;

      // Debounce cho vi phạm nhẹ và split-screen
      var lastCopyLogTime = 0;
      var lastKeyLogTime = 0;
      var lastSplitLogTime = 0;
      var resizeTimer = null;
      var baseWidth = 0;
      var baseHeight = 0;

      // Tham chiếu listener & observer để gỡ sạch trong destroy()
      var observer = null;
      var boundHandlers = [];

      function _bind(target, event, handler, options) {
        if (!target || !target.addEventListener) return;
        target.addEventListener(event, handler, options || false);
        boundHandlers.push({ target: target, event: event, handler: handler, options: options || false });
      }

      function _unbindAll() {
        for (var i = 0; i < boundHandlers.length; i++) {
          var item = boundHandlers[i];
          try {
            item.target.removeEventListener(item.event, item.handler, item.options);
          } catch (_) {}
        }
        boundHandlers = [];
      }

      function init(config, student, options) {
        // Đảm bảo dọn sạch toàn bộ listener cũ trước khi khởi tạo mới
        destroy();

        config = config || {};
        student = student || {};
        options = options || {};

        isActive = true;
        maxAllowed = Number(config.maxTabSwitches) || 2;
        graceBlurMs = Math.max(1000, Number(config.graceBlurMs) || 3000);
        resizeThreshold = Number(config.resizeThreshold) || 0.30;
        violationCount = (typeof options.initialCount === 'number' && !isNaN(options.initialCount))
          ? options.initialCount
          : 0;

        var locksEnabled = (config.antiCheatLocks !== false && String(config.antiCheatLocks).toUpperCase() !== 'FALSE');
        var watermarkEnabled = (config.antiCheatWatermark !== false && String(config.antiCheatWatermark).toUpperCase() !== 'FALSE');

        if (locksEnabled) {
          _setupBrowserLocks();
        }
        _setupVisibilityWatch();
        _setupSplitScreenWatch();
        if (watermarkEnabled) {
          var attemptSuffix = options.attemptId ? String(options.attemptId).slice(-4) : '';
          _setupWatermark(student, attemptSuffix);
        }
      }

      function _isEditableTarget(target) {
        if (!target || !target.tagName) return false;
        var tag = String(target.tagName).toUpperCase();
        return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable === true;
      }

      function _setupBrowserLocks() {
        // Tầng 1: Khóa bôi đen, chuột phải, copy/cut, kéo thả, phím tắt DevTools
        if (document.body) {
          document.body.classList.add('exam-protected');
        }

        _bind(document, 'contextmenu', function(e) {
          if (!isActive) return;
          e.preventDefault();
          var now = Date.now();
          if (now - lastCopyLogTime >= 5000) {
            lastCopyLogTime = now;
            _logNonThresholdViolation('COPY_ATTEMPT', 'Thử bấm chuột phải');
          }
        });

        _bind(document, 'copy', function(e) {
          if (!isActive || _isEditableTarget(e.target)) return;
          e.preventDefault();
          try {
            if (e.clipboardData) {
              e.clipboardData.setData('text/plain', 'Nội dung bài thi được bảo vệ bản quyền.');
            }
          } catch (_) {}
          var now = Date.now();
          if (now - lastCopyLogTime >= 5000) {
            lastCopyLogTime = now;
            _logNonThresholdViolation('COPY_ATTEMPT', 'Thử sao chép nội dung đề thi');
          }
        });

        _bind(document, 'cut', function(e) {
          if (!isActive || _isEditableTarget(e.target)) return;
          e.preventDefault();
          var now = Date.now();
          if (now - lastCopyLogTime >= 5000) {
            lastCopyLogTime = now;
            _logNonThresholdViolation('COPY_ATTEMPT', 'Thử cắt nội dung đề thi');
          }
        });

        _bind(document, 'dragstart', function(e) {
          if (!isActive || _isEditableTarget(e.target)) return;
          e.preventDefault();
        });

        _bind(document, 'keydown', function(e) {
          if (!isActive) return;
          var ctrlOrMeta = e.ctrlKey || e.metaKey;
          var keyCode = e.keyCode || e.which;
          var isDevToolsOrSave = (
            keyCode === 123 ||
            (ctrlOrMeta && e.shiftKey && (keyCode === 73 || keyCode === 74 || keyCode === 67)) ||
            (ctrlOrMeta && (keyCode === 85 || keyCode === 80 || keyCode === 83))
          );
          var isCopyShortcut = (
            ctrlOrMeta && !e.shiftKey && (keyCode === 67 || keyCode === 88) && !_isEditableTarget(e.target)
          );

          if (isDevToolsOrSave || isCopyShortcut) {
            e.preventDefault();
            var now = Date.now();
            if (isCopyShortcut) {
              if (now - lastCopyLogTime >= 5000) {
                lastCopyLogTime = now;
                _logNonThresholdViolation('COPY_ATTEMPT', 'Phím tắt sao chép: ' + (e.key || keyCode));
              }
            } else if (now - lastKeyLogTime >= 3000) {
              lastKeyLogTime = now;
              _logNonThresholdViolation('BLOCKED_KEY', 'Phím cấm: ' + (e.key || keyCode));
            }
          }
        });
      }

      function _showPrivacyCurtain(remainingMs) {
        if (document.body) document.body.classList.add('exam-blurred');
        var curtain = document.getElementById('privacyCurtain');
        var cdEl = document.getElementById('privacyCountdown');
        var txtEl = document.getElementById('privacyCurtainText');
        if (curtain) curtain.classList.add('show');
        if (cdEl) {
          var sec = Math.max(0, Math.ceil((remainingMs || 0) / 1000));
          cdEl.innerText = sec > 0 ? (sec + 's') : '!';
        }
        if (txtEl) {
          if (remainingMs > 0) {
            txtEl.innerText = 'Đề thi tạm ẩn khi rời màn hình. Vui lòng quay lại ngay trong thời gian ân hạn để không bị tính vi phạm.';
          } else {
            txtEl.innerText = 'Đã quá thời gian ân hạn! Hệ thống đã ghi nhận một lượt vi phạm rời màn hình.';
          }
        }
      }

      function _hidePrivacyCurtain() {
        if (document.body) document.body.classList.remove('exam-blurred');
        var curtain = document.getElementById('privacyCurtain');
        if (curtain) curtain.classList.remove('show');
      }

      function _clearAwayTimers() {
        if (graceTimer) {
          clearTimeout(graceTimer);
          graceTimer = null;
        }
        if (countdownInterval) {
          clearInterval(countdownInterval);
          countdownInterval = null;
        }
      }

      function _beginAway(sourceType, baseReason) {
        if (!isActive || isHandlingModal) return;

        // Nếu đang trong cùng một đợt rời màn hình (ví dụ blur trước, visibilitychange ngay sau đó)
        if (isAway) {
          if (sourceType === 'TAB_HIDDEN') {
            awayType = 'TAB_HIDDEN';
            awayReason = baseReason;
          }
          return;
        }

        isAway = true;
        awayStartTime = Date.now();
        awayEventId = 'EV_' + awayStartTime + '_' + Math.floor(Math.random() * 100000);
        awayViolationFired = false;
        awayType = sourceType;
        awayReason = baseReason;

        // Làm mờ đề thi tức thì ngay ở 0ms (triệt tiêu chiêu mở cửa sổ song song đọc đề)
        _showPrivacyCurtain(graceBlurMs);

        _clearAwayTimers();
        countdownInterval = setInterval(function() {
          if (!isActive || !isAway) {
            _clearAwayTimers();
            return;
          }
          var rem = graceBlurMs - (Date.now() - awayStartTime);
          _showPrivacyCurtain(rem);
          if (rem <= 0) {
            clearInterval(countdownInterval);
            countdownInterval = null;
          }
        }, 200);

        graceTimer = setTimeout(function() {
          graceTimer = null;
          _fireAwayViolation();
        }, graceBlurMs);
      }

      function _endAway() {
        _clearAwayTimers();
        _hidePrivacyCurtain();

        if (!isAway) return;
        var elapsedMs = Date.now() - awayStartTime;
        var shouldFireOnReturn = (!awayViolationFired && elapsedMs >= graceBlurMs);
        isAway = false;

        // Trên thiết bị di động, hệ điều hành có thể đóng băng setTimeout khi ẩn ứng dụng;
        // khi quay lại trình duyệt mới đo được chính xác tổng thời gian rời màn hình.
        if (shouldFireOnReturn) {
          _fireAwayViolation(elapsedMs);
        }
      }

      function _fireAwayViolation(forcedElapsedMs) {
        if (!isActive || isHandlingModal || awayViolationFired) return;

        // Nếu thí sinh đã kịp quay lại màn hình trước khi hết thời gian ân hạn -> không phạt oan
        if (forcedElapsedMs === undefined && document.hasFocus() && !document.hidden) {
          _endAway();
          return;
        }

        awayViolationFired = true;
        var elapsedMs = (typeof forcedElapsedMs === 'number') ? forcedElapsedMs : (Date.now() - awayStartTime);
        var awaySec = (Math.max(elapsedMs, graceBlurMs) / 1000).toFixed(1);

        var qNum = '';
        try {
          if (typeof AppCore !== 'undefined' && AppCore.getState) {
            var st = AppCore.getState();
            if (typeof st.currentIndex === 'number') {
              qNum = ' — Câu ' + (st.currentIndex + 1);
            }
          }
        } catch (_) {}

        var detailText = awayReason + ' (rời ' + awaySec + 's' + qNum + ')';
        violationCount++;

        EventBus.emit('onViolationDetected', {
          type: awayType,
          detail: detailText,
          awayMs: elapsedMs,
          eventId: awayEventId,
          count: violationCount,
          max: maxAllowed,
          threshold: true
        });
      }

      function _setupVisibilityWatch() {
        // Tầng 2: Focus & Visibility + Privacy Curtain
        _bind(document, 'visibilitychange', function() {
          if (!isActive) return;
          if (document.hidden) {
            _beginAway('TAB_HIDDEN', 'Chuyển tab hoặc thu nhỏ trình duyệt');
          } else if (document.hasFocus()) {
            _endAway();
          }
        });

        _bind(window, 'blur', function() {
          if (!isActive || isHandlingModal) return;
          _beginAway(
            document.hidden ? 'TAB_HIDDEN' : 'WINDOW_BLUR',
            document.hidden ? 'Chuyển tab hoặc thu nhỏ trình duyệt' : 'Mất tiêu điểm màn hình bài thi'
          );
        });

        _bind(window, 'focus', function() {
          if (!isActive) return;
          if (!document.hidden) {
            _endAway();
          }
        });
      }

      function _setupSplitScreenWatch() {
        baseWidth = window.innerWidth || 0;
        baseHeight = window.innerHeight || 0;

        _bind(window, 'resize', function() {
          if (!isActive || isHandlingModal) return;

          // Chỉ cảnh báo chia đôi màn hình trên màn hình máy tính (tránh báo nhầm bàn phím ảo mobile)
          if (window.screen && window.screen.width < 768) return;
          if (_isEditableTarget(document.activeElement)) return;

          var curW = window.innerWidth || 0;
          var curH = window.innerHeight || 0;

          if (curW > baseWidth) baseWidth = curW;
          if (curH > baseHeight) baseHeight = curH;

          var widthShrink = baseWidth > 0 ? ((baseWidth - curW) / baseWidth) : 0;
          var heightShrink = baseHeight > 0 ? ((baseHeight - curH) / baseHeight) : 0;

          if (resizeTimer) {
            clearTimeout(resizeTimer);
            resizeTimer = null;
          }

          if (widthShrink >= resizeThreshold || heightShrink >= resizeThreshold) {
            resizeTimer = setTimeout(function() {
              resizeTimer = null;
              if (!isActive || isHandlingModal) return;
              var now = Date.now();
              if (now - lastSplitLogTime < 10000) return;

              var w2 = window.innerWidth || 0;
              var h2 = window.innerHeight || 0;
              var ws2 = baseWidth > 0 ? ((baseWidth - w2) / baseWidth) : 0;
              var hs2 = baseHeight > 0 ? ((baseHeight - h2) / baseHeight) : 0;

              if (ws2 >= resizeThreshold || hs2 >= resizeThreshold) {
                lastSplitLogTime = now;
                violationCount++;
                var pctDrop = Math.round(Math.max(ws2, hs2) * 100);
                EventBus.emit('onViolationDetected', {
                  type: 'SPLIT_SCREEN',
                  detail: 'Thu nhỏ hoặc chia đôi cửa sổ bài thi (giảm ' + pctDrop + '%)',
                  eventId: 'SPLIT_' + now + '_' + Math.floor(Math.random() * 10000),
                  count: violationCount,
                  max: maxAllowed,
                  threshold: true
                });
              }
            }, graceBlurMs);
          }
        });
      }

      function _setupWatermark(student, attemptSuffix) {
        // Tầng 4: Dynamic Watermark (-25°)
        var canvas = document.getElementById('watermarkCanvas');
        if (!canvas) return;
        canvas.style.display = 'block';
        canvas.style.opacity = '0.08';

        function draw() {
          if (!isActive) return;
          canvas.width = window.innerWidth;
          canvas.height = window.innerHeight;
          var ctx = canvas.getContext('2d');
          if (!ctx) return;
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.font = '16px sans-serif';
          ctx.fillStyle = '#0f172a';
          ctx.rotate(-25 * Math.PI / 180);

          var text = (student.mssv || 'TEST') + ' - ' + (student.hoTen || '') + ' - ' + (student.lop || '');
          if (attemptSuffix) text += ' #' + attemptSuffix;
          if (student.email) text += ' - ' + student.email;
          for (var x = -500; x < canvas.width + 500; x += 300) {
            for (var y = -500; y < canvas.height + 500; y += 140) {
              ctx.fillText(text, x, y);
            }
          }
        }
        draw();
        _bind(window, 'resize', draw);

        // Chống can thiệp DOM
        if (typeof MutationObserver !== 'undefined') {
          observer = new MutationObserver(function() {
            if (!isActive) return;
            if (canvas.style.display === 'none' || canvas.style.opacity === '0') {
              canvas.style.display = 'block';
              canvas.style.opacity = '0.08';
              _logNonThresholdViolation('WATERMARK_TAMPER', 'Can thiệp Watermark');
            }
          });
          observer.observe(canvas, { attributes: true, attributeFilter: ['style', 'class'] });
        }
      }

      function _logNonThresholdViolation(type, detail) {
        if (!isActive) return;
        EventBus.emit('onViolationDetected', {
          type: type,
          detail: detail,
          threshold: false
        });
      }

      function setViolationCount(count) {
        if (typeof count === 'number' && !isNaN(count) && count >= 0) {
          violationCount = count;
        }
      }

      function destroy() {
        isActive = false;
        isAway = false;
        isHandlingModal = false;
        _clearAwayTimers();
        if (resizeTimer) {
          clearTimeout(resizeTimer);
          resizeTimer = null;
        }
        _unbindAll();
        _hidePrivacyCurtain();

        if (document.body) {
          document.body.classList.remove('exam-protected');
          document.body.classList.remove('exam-blurred');
        }
        if (observer) {
          observer.disconnect();
          observer = null;
        }
        var canvas = document.getElementById('watermarkCanvas');
        if (canvas) canvas.style.display = 'none';
      }

      return {
        init: init,
        destroy: destroy,
        setViolationCount: setViolationCount,
        setModalActive: function(active) {
          isHandlingModal = !!active;
          if (isHandlingModal) {
            _clearAwayTimers();
            _hidePrivacyCurtain();
            isAway = false;
          }
        }
      };
    })();

    if (typeof window !== 'undefined') {
      window.AntiCheatModule = AntiCheatModule;
    }
