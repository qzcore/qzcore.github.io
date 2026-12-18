    // --- 3. RENDERER (KATEX & MARKDOWN) ---
    var Renderer = (function() {
      function renderMath(element) {
        if (!element) return;
        function _doRender() {
          if (typeof renderMathInElement !== 'undefined') {
            renderMathInElement(element, {
              delimiters: [
                { left: '$$', right: '$$', display: true },
                { left: '$', right: '$', display: false },
                { left: '\\[', right: '\\]', display: true },
                { left: '\\(', right: '\\)', display: false }
              ],
              throwOnError: false
            });
          }
        }
        if (typeof renderMathInElement !== 'undefined') {
          _doRender();
        } else {
          setTimeout(_doRender, 200);
        }
      }

      function isMathContent_(inside) {
        if (!inside || inside.indexOf('\n') !== -1) return false;
        if (/\\[a-zA-Z]+|[\\^_{}=+*<>\/|~:!%]/.test(inside)) return true;
        if (/[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(inside)) return false;
        if (/\b(and|or|is|are|the|of|in|to|with|for|at|from|by|va|cua|la|trong|voi|cho|khi|neu)\b/i.test(inside)) return false;
        return true;
      }

      function formatMarkdown(text) {
        if (!text) return '';
        var s = String(text);

        // 1. Tự động chuẩn hóa dấu phẩy số thập phân (khử khoảng trắng thừa: 12, 8 -> 12,8)
        s = s.replace(/(\d+),\s+(\d+)/g, '$1,$2');

        // 1b. Tự động sửa lỗi Double superscript của phân phối Chi-bình phương (\chi^2_{...}^{(...)} -> {\chi^2_{...}}^{(...)})
        s = s.replace(/\\chi\^2_(\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}|[a-zA-Z0-9\\]+)\^(\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}|[a-zA-Z0-9])/g, '{\\chi^2_$1}^$2');

        // 2. Bộ lọc tiền tệ thông minh (Context-Aware Currency Filter): Chỉ escape \$ khi thực sự là tiền tệ trần, giữ nguyên KaTeX math
        s = s.replace(/(^|[\s(])\$(\d+(?:[.,]\d+)?)/g, function(match, prefix, num, offset, fullStr) {
          var after = fullStr.substring(offset + match.length);
          var closeIdx = after.indexOf('$');
          if (closeIdx !== -1) {
            var inside = num + after.substring(0, closeIdx);
            if (isMathContent_(inside)) return match;
          }
          return prefix + '\\$' + num;
        });

        // 3. Tự động bao bọc công thức hóa học \ce{...} vào $...$ nếu viết tự do ngoài dấu toán
        if (s.indexOf('\\ce{') !== -1) {
          var parts = s.split('$');
          for (var pi = 0; pi < parts.length; pi += 2) {
            parts[pi] = parts[pi].replace(/\\ce\{([^}]+)\}/g, '$\\ce{$1}$');
          }
          s = parts.join('$');
        }

        // 3b. BẢO VỆ CÔNG THỨC TOÁN HỌC (Math Tokenizer): Trích xuất toàn bộ KaTeX ($$...$$, $...$, \[...\], \(...\))
        // Tránh để bộ lọc Markdown (in nghiêng *, in đậm **, bảng, code) phá vỡ các ký hiệu toán mang dấu sao như $Q^*$, $P^*$, $x^*$, v.v.
        var mathBlocks = [];
        s = s.replace(/(\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\])/g, function(match) {
          var idx = mathBlocks.length;
          mathBlocks.push(match);
          return '@@@MATH_BLOCK_' + idx + '@@@';
        });
        s = s.replace(/(^|[^\\])\$((?:\\\$|[^\$\r\n])+?)\$/g, function(match, prefix, content) {
          var idx = mathBlocks.length;
          mathBlocks.push('$' + content + '$');
          return prefix + '@@@MATH_BLOCK_' + idx + '@@@';
        });
        s = s.replace(/\\\([\s\S]*?\\\)/g, function(match) {
          var idx = mathBlocks.length;
          mathBlocks.push(match);
          return '@@@MATH_BLOCK_' + idx + '@@@';
        });

        // 4. Khối mã nguồn đa dòng (Fenced code blocks) - Tin học & CNTT (Python, C++, Java, SQL, R)
        var codeBlocks = [];
        s = s.replace(/```([a-zA-Z0-9_\-]*)\r?\n([\s\S]*?)```/g, function(match, lang, code) {
          var safeCode = code.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
          var langBadge = lang ? '<div style="font-size:11px;color:#94a3b8;margin-bottom:6px;text-transform:uppercase;font-weight:600;letter-spacing:0.5px;">' + lang + '</div>' : '';
          var idx = codeBlocks.length;
          codeBlocks.push('<pre class="code-block" style="background:#0f172a;color:#f8fafc;padding:12px 16px;border-radius:8px;overflow-x:auto;font-family:Consolas, Monaco, monospace;font-size:13px;line-height:1.5;margin:10px 0;border:1px solid #334155;text-align:left;">' + langBadge + '<code>' + safeCode + '</code></pre>');
          return '@@@CODE_BLOCK_' + idx + '@@@';
        });

        // 5. Trình phát âm thanh HTML5 native [audio](url) hoặc [audio: url] - Ngoại ngữ & Âm nhạc (Thẩm âm)
        // Lưu vào mediaBlocks để chống bị các quy tắc Markdown (*, \n) làm hỏng Data URI hoặc URL Drive
        var mediaBlocks = [];
        function escAttr(v) {
          return String(v || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        }
        function resolveUrl(u) {
          var clean = String(u || '').trim();
          if (typeof window !== 'undefined' && window.SyncModule && typeof window.SyncModule.resolveMediaUrl === 'function') {
            return window.SyncModule.resolveMediaUrl(clean);
          }
          return clean;
        }
        s = s.replace(/\[audio(?::\s*|\s*\]\()([^)\s\]]+)[\)\]]/gi, function(match, url) {
          var safeUrl = escAttr(resolveUrl(url));
          var idx = mediaBlocks.length;
          mediaBlocks.push('<div class="audio-player-wrap" style="margin:10px 0;padding:8px 12px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;display:flex;align-items:center;gap:10px;"><span style="font-size:20px;">🎵</span><audio controls preload="metadata" controlsList="nodownload" src="' + safeUrl + '" style="width:100%;max-width:380px;height:36px;"><source src="' + safeUrl + '">Trình duyệt không hỗ trợ phát âm thanh.</audio></div>');
          return '@@@MEDIA_BLOCK_' + idx + '@@@';
        });

        // 6. Hình ảnh minh họa Markdown ![alt](url) - Vật lý, Sinh học, Địa lý, Khuông nhạc
        s = s.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, function(match, alt, url) {
          var safeUrl = escAttr(resolveUrl(url));
          var safeAlt = escAttr(alt.trim());
          var caption = safeAlt ? '<div style="font-size:12px;color:#64748b;margin-top:4px;font-style:italic;text-align:center;">' + safeAlt + '</div>' : '';
          var idx = mediaBlocks.length;
          mediaBlocks.push('<div style="text-align:center;margin:12px 0;"><img src="' + safeUrl + '" alt="' + safeAlt + '" loading="lazy" title="Chạm để phóng to" style="max-width:100%;max-height:360px;border-radius:8px;border:1px solid #cbd5e1;box-shadow:0 2px 4px rgba(0,0,0,0.05);display:inline-block;cursor:zoom-in;">' + caption + '</div>');
          return '@@@MEDIA_BLOCK_' + idx + '@@@';
        });

        // 7. Markdown tables
        s = s.replace(/((?:^|\n)\|[^\n]+\|\r?\n\|[-:\s|]+\|\r?\n(?:\|[^\n]+\|\r?\n?)+)/g, function(tableBlock) {
          var lines = tableBlock.trim().split('\n').map(function(l) { return l.trim(); }).filter(Boolean);
          if (lines.length < 2) return tableBlock;
          var headerCols = lines[0].split('|').slice(1, -1).map(function(c) { return c.trim(); });
          var html = '<div class="table-responsive" style="overflow-x:auto; margin: 12px 0;"><table class="md-table" style="border-collapse:collapse;width:100%;max-width:550px;border:1px solid #cbd5e1;font-size:13px;background:#ffffff;">';
          html += '<thead><tr style="background:#f8fafc;">' + headerCols.map(function(c) { return '<th style="border:1px solid #cbd5e1;padding:6px 12px;text-align:center;font-weight:600;color:#334155;">' + c + '</th>'; }).join('') + '</tr></thead><tbody>';
          for (var i = 2; i < lines.length; i++) {
            var rowCols = lines[i].split('|').slice(1, -1).map(function(c) { return c.trim(); });
            html += '<tr style="border-bottom:1px solid #e2e8f0;">' + rowCols.map(function(c) { return '<td style="border:1px solid #cbd5e1;padding:6px 12px;text-align:center;color:#1e293b;">' + c + '</td>'; }).join('') + '</tr>';
          }
          html += '</tbody></table></div>';
          return '\n' + html + '\n';
        });

        // 8. Headers
        s = s.replace(/^### (.*$)/gim, '<h5 style="margin:12px 0 6px;color:#0f766e;font-size:14px;font-weight:700;">$1</h5>');
        s = s.replace(/^## (.*$)/gim, '<h4 style="margin:14px 0 8px;color:#0f766e;font-size:15px;font-weight:700;">$1</h4>');

        // 9. Lists
        s = s.replace(/^\s*[-*]\s+(.*$)/gim, '<li style="margin-left:18px;margin-bottom:4px;">$1</li>');

        // 10. Inline formatting
        s = s.replace(/`([^`]+)`/g, '<code style="background:#f1f5f9;padding:2px 5px;border-radius:4px;font-size:12px;color:#0f766e;">$1</code>');
        s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
        s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');

        // 11. Line breaks
        s = s.replace(/\n/g, '<br>');
        s = s.replace(/<br>\s*(<div class="table-responsive"[\s\S]*?<\/div>)\s*<br>/g, '$1');
        s = s.replace(/(<\/h[45]>)\s*<br>/g, '$1');
        s = s.replace(/(<\/li>)\s*<br>/g, '$1');

        // 12. Restore media blocks, code blocks & math blocks
        if (mediaBlocks.length > 0) {
          s = s.replace(/@@@MEDIA_BLOCK_(\d+)@@@/g, function(match, idx) {
            return mediaBlocks[Number(idx)];
          });
        }
        if (codeBlocks.length > 0) {
          s = s.replace(/@@@CODE_BLOCK_(\d+)@@@/g, function(match, idx) {
            return codeBlocks[Number(idx)];
          });
        }
        if (mathBlocks.length > 0) {
          s = s.replace(/@@@MATH_BLOCK_(\d+)@@@/g, function(match, idx) {
            return mathBlocks[Number(idx)];
          });
        }

        return s;
      }

      return {
        renderMath: renderMath,
        formatMarkdown: formatMarkdown
      };
    })();

    if (typeof window !== 'undefined') {
      window.Renderer = Renderer;
      window.QuestionRenderer = Renderer;
    }
