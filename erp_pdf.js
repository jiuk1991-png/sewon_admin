/**
 * 세원테크 ERP 공용 PDF 생성 & 사내 자료실(Google Drive → 시놀로지 NAS) 자동 저장 모듈
 * - 버튼 클릭 1회로 현재 A4 양식을 PDF로 변환 후 Apps Script(archiveUpload)로 전송
 * - Google Drive '세원테크_ERP_자료실' 저장 즉시 시놀로지 Cloud Sync로 사내 NAS에 자동 동기화
 */
(function () {
  const DEFAULT_GAS_URL = 'https://script.google.com/macros/s/AKfycbxuJ_5DnbLc4sFoU_wkjVOLKZY1jpf5_fq_CnoszyJKvMjQBHWpZQiIRxFYJlhtHm1LBw/exec';
  const HTML2PDF_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';

  let loadPromise = null;

  function ensureHtml2Pdf() {
    if (window.html2pdf) return Promise.resolve(window.html2pdf);
    if (loadPromise) return loadPromise;
    loadPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = HTML2PDF_CDN;
      s.async = true;
      s.onload = () => {
        if (window.html2pdf) resolve(window.html2pdf);
        else reject(new Error('PDF 라이브러리를 불러오지 못했습니다.'));
      };
      s.onerror = () => {
        loadPromise = null;
        reject(new Error('PDF 라이브러리(CDN) 로드에 실패했습니다. 인터넷 연결을 확인해 주세요.'));
      };
      document.head.appendChild(s);
    });
    return loadPromise;
  }

  function canSavePdf(sourceMenu) {
    if (!window.SEWON_AUTH) return true;
    if (sourceMenu === 'approval') return !!window.SEWON_AUTH.getSession();
    if (window.SEWON_AUTH.canEdit('archive')) return true;
    if (sourceMenu === 'monthly_report') return window.SEWON_AUTH.canEdit('production');
    if (sourceMenu) return window.SEWON_AUTH.canEdit(sourceMenu);
    return false;
  }

  function sanitizeFileName(name) {
    return String(name || '세원테크_문서.pdf')
      .replace(/[\\/:*?"<>|\r\n\t]+/g, '_')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function ensureOverlay() {
    let el = document.getElementById('sewonPdfBusyOverlay');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'sewonPdfBusyOverlay';
    el.className = 'no-print';
    el.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,0.58);backdrop-filter:blur(2px);display:none;align-items:center;justify-content:center;padding:20px;font-family:-apple-system,BlinkMacSystemFont,"Noto Sans KR","Malgun Gothic",sans-serif;';
    el.innerHTML = `
      <div style="background:#ffffff;border-radius:20px;padding:24px 28px;max-width:360px;width:100%;text-align:center;box-shadow:0 20px 50px rgba(0,0,0,0.25);border:1px solid #e2e8f0;">
        <div style="width:44px;height:44px;margin:0 auto 12px;border-radius:14px;background:#f0fdfa;color:#0d9488;display:flex;align-items:center;justify-content:center;font-size:22px;">📄</div>
        <div id="sewonPdfBusyTitle" style="font-size:15px;font-weight:900;color:#0f172a;">PDF 생성 중...</div>
        <div id="sewonPdfBusySub" style="font-size:12px;font-weight:600;color:#64748b;margin-top:6px;line-height:1.5;">잠시만 기다려 주세요.</div>
      </div>
    `;
    document.body.appendChild(el);
    return el;
  }

  function showBusy(title, sub) {
    const el = ensureOverlay();
    document.getElementById('sewonPdfBusyTitle').textContent = title || '처리 중...';
    document.getElementById('sewonPdfBusySub').textContent = sub || '';
    el.style.display = 'flex';
  }

  function hideBusy() {
    const el = document.getElementById('sewonPdfBusyOverlay');
    if (el) el.style.display = 'none';
  }

  function triggerLocalDownload(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      try { a.remove(); } catch (e) {}
      URL.revokeObjectURL(url);
    }, 1000);
  }

  function showResultBanner(opts) {
    const prev = document.getElementById('sewonPdfResultBanner');
    if (prev) prev.remove();

    const box = document.createElement('div');
    box.id = 'sewonPdfResultBanner';
    box.className = 'no-print';
    const isErr = !!opts.isError;
    box.style.cssText = `position:fixed;bottom:20px;right:20px;z-index:9998;max-width:410px;width:calc(100vw - 32px);background:#ffffff;border:2px solid ${isErr ? '#fca5a5' : '#5eead4'};border-radius:18px;padding:14px 16px;box-shadow:0 16px 40px rgba(15,23,42,0.18);font-family:-apple-system,BlinkMacSystemFont,"Noto Sans KR","Malgun Gothic",sans-serif;`;

    const safeText = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    box.innerHTML = `
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;">
        <div style="min-width:0;flex:1;">
          <div style="font-size:13px;font-weight:900;color:${isErr ? '#b91c1c' : '#0f766e'};">${safeText(opts.title)}</div>
          <div style="font-size:11.5px;font-weight:700;color:#475569;margin-top:4px;line-height:1.45;word-break:break-all;">${safeText(opts.message)}</div>
        </div>
        <button type="button" id="sewonPdfBannerClose" style="border:none;background:#f1f5f9;color:#475569;width:24px;height:24px;border-radius:8px;font-weight:900;cursor:pointer;flex-shrink:0;">×</button>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;">
        ${opts.viewUrl ? `<a href="${safeText(opts.viewUrl)}" target="_blank" rel="noopener noreferrer" style="padding:6px 11px;border-radius:10px;background:#0d9488;color:#ffffff;font-size:11.5px;font-weight:800;text-decoration:none;">📄 Drive 미리보기 ↗</a>` : ''}
        ${opts.pdfBlob ? `<button type="button" id="sewonPdfLocalSaveBtn" style="padding:6px 11px;border-radius:10px;background:#0f172a;color:#ffffff;border:none;font-size:11.5px;font-weight:800;cursor:pointer;">💾 내 PC에도 다운로드</button>` : ''}
      </div>
    `;
    document.body.appendChild(box);

    document.getElementById('sewonPdfBannerClose').addEventListener('click', () => box.remove());
    if (opts.pdfBlob) {
      document.getElementById('sewonPdfLocalSaveBtn').addEventListener('click', () => {
        triggerLocalDownload(opts.pdfBlob, opts.fileName || 'document.pdf');
      });
    }
    setTimeout(() => {
      if (document.body.contains(box)) box.remove();
    }, 15000);
  }

  function dataUriToBlob(dataUri) {
    const parts = dataUri.split(',');
    const byteStr = atob(parts[1] || '');
    const arr = new Uint8Array(byteStr.length);
    for (let i = 0; i < byteStr.length; i++) arr[i] = byteStr.charCodeAt(i);
    return new Blob([arr], { type: 'application/pdf' });
  }

  async function saveElementAsPdf(options) {
    const opt = options || {};
    const el = typeof opt.element === 'string' ? document.querySelector(opt.element) : opt.element;
    if (!el) {
      showResultBanner({ isError: true, title: 'PDF 저장 오류', message: '캡처할 서류 영역을 찾을 수 없습니다.' });
      return { ok: false };
    }
    if (!canSavePdf(opt.sourceMenu)) {
      showResultBanner({ isError: true, title: '저장 권한 없음', message: '사내 자료실 또는 해당 화면의 수정 권한이 있는 계정만 자료실 PDF 저장을 사용할 수 있습니다.' });
      return { ok: false };
    }

    const fileName = sanitizeFileName(opt.fileName || '세원테크_문서.pdf');
    const finalFileName = /\.pdf$/i.test(fileName) ? fileName : (fileName + '.pdf');
    const orientation = opt.orientation === 'landscape' ? 'landscape' : 'portrait';
    const marginMm = Array.isArray(opt.margin) ? opt.margin : [6, 6, 6, 6];
    const gasUrl = opt.gasUrl || DEFAULT_GAS_URL;

    showBusy('📄 A4 PDF 생성 중...', `${finalFileName} 양식을 고해상도 PDF로 변환하고 있습니다.`);

    let dataUri = '';
    let pdfBlob = null;
    try {
      await ensureHtml2Pdf();
      if (typeof opt.beforeCapture === 'function') {
        await opt.beforeCapture();
      }
      // 레이아웃 반영 대기
      await new Promise(r => setTimeout(r, 120));

      const worker = window.html2pdf()
        .set({
          margin: marginMm,
          filename: finalFileName,
          image: { type: 'jpeg', quality: 0.92 },
          html2canvas: {
            scale: 2,
            useCORS: true,
            logging: false,
            backgroundColor: '#ffffff',
            scrollX: 0,
            scrollY: 0,
            ignoreElements: (node) => !!(node && node.classList && (node.classList.contains('no-print') || node.id === 'sewonPdfBusyOverlay' || node.id === 'sewonPdfResultBanner' || node.id === 'sewonReadOnlyBar'))
          },
          jsPDF: { unit: 'mm', format: 'a4', orientation },
          pagebreak: { mode: ['css', 'legacy'] }
        })
        .from(el);

      dataUri = await worker.outputPdf('datauristring');
      pdfBlob = dataUriToBlob(dataUri);
    } catch (err) {
      hideBusy();
      showResultBanner({ isError: true, title: 'PDF 변환 실패', message: String(err && err.message ? err.message : err) });
      return { ok: false, error: String(err) };
    } finally {
      if (typeof opt.afterCapture === 'function') {
        try { await opt.afterCapture(); } catch (e) {}
      }
    }

    const base64Data = dataUri.replace(/^data:[^;]+;base64,/, '');
    const sizeKB = Math.max(1, Math.round(pdfBlob.size / 1024));
    showBusy('☁️ 자료실(Drive → 시놀로지 NAS) 저장 중...', `${finalFileName} (${sizeKB.toLocaleString()}KB) 업로드 중...`);

    try {
      const token = window.SEWON_AUTH ? window.SEWON_AUTH.getToken() : '';
      const resp = await fetch(gasUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        redirect: 'follow',
        body: JSON.stringify({
          type: 'archiveUpload',
          token,
          docKey: opt.docKey || opt.sourceMenu || '',
          docDate: opt.docDate || new Date().toISOString().slice(0, 10),
          useConfigRoute: opt.useConfigRoute !== false,
          category: opt.category || '생산관리',
          subFolder: opt.subFolder || '',
          fileName: finalFileName,
          mimeType: 'application/pdf',
          base64Data,
          memo: opt.memo || '',
          sourceMenu: opt.sourceMenu || '',
          sourceLabel: opt.sourceLabel || 'ERP 자동저장',
          overwriteSameName: opt.overwriteSameName !== false
        })
      });
      const res = await resp.json();
      hideBusy();

      if (res && res.ok && res.file) {
        showResultBanner({
          title: '✅ 자료실 PDF 저장 완료 (NAS 자동 동기화)',
          message: `세원테크_ERP_자료실 / ${res.file.pathLabel} / ${res.file.fileName} (${res.file.sizeKB.toLocaleString()}KB)`,
          viewUrl: res.file.viewUrl,
          pdfBlob,
          fileName: finalFileName
        });
        return res;
      }

      const errMsg = (res && res.error) || 'Apps Script(Code.gs)에 자료실 API가 아직 배포되지 않았습니다. 아래 버튼으로 PC에 먼저 내려받으실 수 있습니다.';
      showResultBanner({
        isError: true,
        title: '⚠️ 자료실 서버 저장 실패',
        message: errMsg,
        pdfBlob,
        fileName: finalFileName
      });
      return { ok: false, error: errMsg };
    } catch (err) {
      hideBusy();
      showResultBanner({
        isError: true,
        title: '⚠️ 서버 통신 오류',
        message: '네트워크 오류로 자료실 업로드에 실패했습니다. 아래 버튼으로 PC에 먼저 저장할 수 있습니다.',
        pdfBlob,
        fileName: finalFileName
      });
      return { ok: false, error: String(err) };
    }
  }

  window.SEWON_PDF = {
    canSavePdf,
    saveElementAsPdf,
    triggerLocalDownload
  };
})();
