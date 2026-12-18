    // --- 4. TIMER MODULE ---
    var TimerModule = (function() {
      var timerId = null;
      var remaining = 0;
      var total = 0;

      function start(totalSeconds, deadlineEpoch, onTick, onExpired) {
        stop();
        total = Number(totalSeconds) || 1200;
        var now = Date.now();
        var dTime = 0;
        if (typeof deadlineEpoch === 'number') {
          dTime = deadlineEpoch;
        } else if (typeof deadlineEpoch === 'string' && deadlineEpoch.trim() !== '') {
          var parsed = new Date(deadlineEpoch).getTime();
          if (!isNaN(parsed)) dTime = parsed;
        }

        if (dTime && !isNaN(dTime) && dTime > now) {
          remaining = Math.max(0, Math.round((dTime - now) / 1000));
        } else {
          remaining = total;
        }

        var mainContainer = document.getElementById('timerContainer');
        if (mainContainer) mainContainer.style.display = 'block';

        _updateUI(remaining, total);

        timerId = setInterval(function() {
          remaining--;
          _updateUI(remaining, total);
          if (onTick) onTick(remaining);

          if (remaining <= 0) {
            stop();
            if (onExpired) onExpired();
          }
        }, 1000);
      }

      function stop() {
        if (timerId) { clearInterval(timerId); timerId = null; }
        var mainContainer = document.getElementById('timerContainer');
        if (mainContainer) mainContainer.style.display = 'none';
      }

      function _updateUI(rem, tot) {
        if (isNaN(rem) || rem < 0) rem = 0;
        if (isNaN(tot) || tot <= 0) tot = 1200;

        var m = Math.floor(rem / 60);
        var s = rem % 60;
        var timeStr = (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;

        // Cập nhật tất cả các phần tử hiển thị thời gian
        var textEls = document.querySelectorAll('.timer-text-display');
        textEls.forEach(function(el) { el.innerText = timeStr; });
        var defaultTextEl = document.getElementById('timerText');
        if (defaultTextEl) defaultTextEl.innerText = timeStr;

        var pct = tot > 0 ? (rem / tot) : 1;
        var progressEl = document.getElementById('timerProgress');
        if (progressEl) progressEl.setAttribute('stroke-dasharray', Math.max(0, Math.min(100, pct * 100)) + ', 100');

        var widgets = document.querySelectorAll('.timer-widget');
        widgets.forEach(function(widget) {
          widget.className = 'timer-widget';
          if (pct <= 0.10) {
            widget.classList.add('danger');
          } else if (pct <= 0.25) {
            widget.classList.add('warning');
          }
        });

        var sidebarBox = document.getElementById('sidebarTimerBox');
        if (sidebarBox) {
          if (pct <= 0.10) {
            sidebarBox.style.background = '#fef2f2';
            sidebarBox.style.borderColor = '#ef4444';
          } else if (pct <= 0.25) {
            sidebarBox.style.background = '#fffbeb';
            sidebarBox.style.borderColor = '#f59e0b';
          } else {
            sidebarBox.style.background = '#f8fafc';
            sidebarBox.style.borderColor = '#e2e8f0';
          }
        }
      }

      return { start: start, stop: stop };
    })();

    if (typeof window !== 'undefined') {
      window.TimerModule = TimerModule;
      window.ExamTimer = TimerModule;
    }
