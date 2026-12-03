/**
 * In-App Document Viewer for PDF (.pdf via PDF.js) and Word (.docx via Mammoth.js).
 * Expects /js/api.js and /js/ui.js to be loaded first.
 */
(function () {
  const PDF_WORKER_URL =
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

  let currentBuffer = null;
  let currentProject = null;
  let currentPdfDoc = null;
  let currentScale = 1.2;
  let renderGeneration = 0;

  function ensureViewerModal() {
    let modal = document.getElementById('document-viewer-modal');
    if (modal) return modal;

    modal = document.createElement('div');
    modal.id = 'document-viewer-modal';
    modal.className =
      'fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/90 backdrop-blur-md p-3 sm:p-6 hidden';

    modal.innerHTML = `
      <div class="w-full max-w-5xl h-[90vh] glass-panel bg-slate-900/95 rounded-2xl border border-white/10 flex flex-col overflow-hidden shadow-2xl">
        <!-- Toolbar Header -->
        <div class="px-4 sm:px-6 py-3.5 border-b border-white/10 bg-slate-900/80 flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <span id="doc-viewer-badge" class="px-2.5 py-1 rounded-md text-[11px] font-bold uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 shrink-0">DOC</span>
            <div class="min-w-0">
              <h3 id="doc-viewer-title" class="text-sm sm:text-base font-bold text-white truncate">Document Preview</h3>
              <p id="doc-viewer-subtitle" class="text-[11px] text-gray-400 truncate"></p>
            </div>
          </div>

          <div class="flex items-center gap-2 sm:gap-3 ml-auto">
            <!-- PDF Zoom & Page Controls -->
            <div id="doc-viewer-pdf-controls" class="hidden flex items-center gap-1.5 bg-slate-800/80 border border-white/10 rounded-lg px-2 py-1">
              <span id="doc-viewer-page-info" class="text-[11px] text-gray-300 font-medium px-1.5">0 pages</span>
              <span class="text-white/10">|</span>
              <button type="button" id="doc-viewer-zoom-out" class="px-2 py-0.5 text-xs font-bold text-gray-300 hover:text-white hover:bg-slate-700 rounded transition-colors" title="Zoom Out">−</button>
              <span id="doc-viewer-zoom-label" class="text-[11px] text-gray-300 font-semibold min-w-[42px] text-center">120%</span>
              <button type="button" id="doc-viewer-zoom-in" class="px-2 py-0.5 text-xs font-bold text-gray-300 hover:text-white hover:bg-slate-700 rounded transition-colors" title="Zoom In">+</button>
            </div>

            <button type="button" id="doc-viewer-download" class="px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors flex items-center gap-1.5">
              ⬇ Download
            </button>
            <button type="button" id="doc-viewer-close" class="px-2.5 py-1.5 text-sm font-semibold text-gray-400 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors" title="Close Viewer">
              ✕
            </button>
          </div>
        </div>

        <!-- Viewer Content -->
        <div id="doc-viewer-scroll" class="flex-grow overflow-y-auto bg-slate-950/70 p-4 sm:p-6 relative">
          <!-- Loading -->
          <div id="doc-viewer-loading" class="hidden flex flex-col items-center justify-center h-full py-16">
            <div class="w-10 h-10 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin mb-3"></div>
            <p class="text-xs text-gray-400 font-medium">Rendering document...</p>
          </div>

          <!-- Error -->
          <div id="doc-viewer-error" class="hidden max-w-md mx-auto my-12 p-5 rounded-xl bg-red-500/10 border border-red-500/30 text-center">
            <p class="text-sm font-bold text-red-300 mb-1">Unable to Preview Document</p>
            <p id="doc-viewer-error-msg" class="text-xs text-red-200/80"></p>
          </div>

          <!-- PDF Pages Container -->
          <div id="doc-viewer-pdf-pages" class="hidden flex flex-col items-center gap-4"></div>

          <!-- DOCX Paper Sheet Container -->
          <div id="doc-viewer-docx-sheet" class="hidden max-w-4xl mx-auto bg-white text-slate-900 rounded-xl shadow-2xl p-6 sm:p-10 docx-prose"></div>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    document.getElementById('doc-viewer-close').addEventListener('click', closeDocumentViewer);
    document.getElementById('doc-viewer-download').addEventListener('click', downloadCurrentDocument);
    document.getElementById('doc-viewer-zoom-in').addEventListener('click', () => changePdfZoom(0.2));
    document.getElementById('doc-viewer-zoom-out').addEventListener('click', () => changePdfZoom(-0.2));

    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        closeDocumentViewer();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !modal.classList.contains('hidden')) {
        closeDocumentViewer();
      }
    });

    return modal;
  }

  function formatBytes(bytes) {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function resetViewerContent() {
    const loading = document.getElementById('doc-viewer-loading');
    const errorBox = document.getElementById('doc-viewer-error');
    const pdfPages = document.getElementById('doc-viewer-pdf-pages');
    const docxSheet = document.getElementById('doc-viewer-docx-sheet');
    const pdfControls = document.getElementById('doc-viewer-pdf-controls');

    if (loading) loading.classList.add('hidden');
    if (errorBox) errorBox.classList.add('hidden');
    if (pdfPages) {
      pdfPages.classList.add('hidden');
      pdfPages.innerHTML = '';
    }
    if (docxSheet) {
      docxSheet.classList.add('hidden');
      docxSheet.innerHTML = '';
    }
    if (pdfControls) pdfControls.classList.add('hidden');
  }

  async function renderPdfPages(pdfDoc, scale, generationId) {
    const pdfPages = document.getElementById('doc-viewer-pdf-pages');
    const zoomLabel = document.getElementById('doc-viewer-zoom-label');
    const pageInfo = document.getElementById('doc-viewer-page-info');
    if (!pdfPages) return;

    pdfPages.innerHTML = '';
    pdfPages.classList.remove('hidden');
    if (zoomLabel) zoomLabel.textContent = `${Math.round(scale * 100)}%`;
    if (pageInfo) pageInfo.textContent = `${pdfDoc.numPages} ${pdfDoc.numPages === 1 ? 'page' : 'pages'}`;

    const dpr = window.devicePixelRatio || 1;

    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
      if (generationId !== renderGeneration) return;

      const page = await pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale });

      const pageWrapper = document.createElement('div');
      pageWrapper.className = 'relative bg-white rounded-lg shadow-xl overflow-hidden';

      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;

      context.setTransform(dpr, 0, 0, dpr, 0, 0);

      const pageBadge = document.createElement('span');
      pageBadge.className =
        'absolute bottom-2 right-2 px-2 py-0.5 rounded bg-slate-900/75 text-white text-[10px] font-semibold';
      pageBadge.textContent = `${pageNum} / ${pdfDoc.numPages}`;

      pageWrapper.appendChild(canvas);
      pageWrapper.appendChild(pageBadge);
      pdfPages.appendChild(pageWrapper);

      await page.render({ canvasContext: context, viewport }).promise;
    }
  }

  async function changePdfZoom(delta) {
    if (!currentPdfDoc) return;
    const nextScale = Math.min(2.4, Math.max(0.6, +(currentScale + delta).toFixed(2)));
    if (nextScale === currentScale) return;
    currentScale = nextScale;
    const gen = ++renderGeneration;
    await renderPdfPages(currentPdfDoc, currentScale, gen);
  }

  async function renderDocx(buffer) {
    if (typeof window.mammoth === 'undefined') {
      throw new Error('Mammoth DOCX renderer library failed to load.');
    }
    const result = await window.mammoth.convertToHtml({ arrayBuffer: buffer });
    const docxSheet = document.getElementById('doc-viewer-docx-sheet');
    if (!docxSheet) return;

    // Strip any script tags as defense-in-depth
    const template = document.createElement('template');
    template.innerHTML = result.value || '<p><em>This document appears to be empty.</em></p>';
    template.content.querySelectorAll('script').forEach((el) => el.remove());

    docxSheet.innerHTML = '';
    docxSheet.appendChild(template.content);
    docxSheet.classList.remove('hidden');
  }

  function downloadCurrentDocument() {
    if (!currentBuffer || !currentProject) return;
    const doc = currentProject.document || {};
    const mime =
      doc.mimeType ||
      (doc.fileType === 'pdf'
        ? 'application/pdf'
        : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    const blob = new Blob([currentBuffer], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = doc.originalName || `${currentProject.title || 'document'}.${doc.fileType || 'pdf'}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  window.openDocumentViewer = async function (project) {
    if (!project || !project.document || !project.document.filename) {
      if (typeof showToast === 'function') {
        showToast('No document attached to this project', 'error');
      }
      return;
    }

    const modal = ensureViewerModal();
    resetViewerContent();

    currentProject = project;
    currentBuffer = null;
    currentPdfDoc = null;
    currentScale = 1.2;
    const gen = ++renderGeneration;

    const doc = project.document;
    const fileType = (doc.fileType || '').toLowerCase() === 'docx' ? 'docx' : 'pdf';

    document.getElementById('doc-viewer-badge').textContent = fileType.toUpperCase();
    document.getElementById('doc-viewer-title').textContent = project.title || 'Project Document';
    document.getElementById('doc-viewer-subtitle').textContent = [
      doc.originalName || 'Attached document',
      formatBytes(doc.size)
    ]
      .filter(Boolean)
      .join(' • ');

    const loading = document.getElementById('doc-viewer-loading');
    const errorBox = document.getElementById('doc-viewer-error');
    const errorMsg = document.getElementById('doc-viewer-error-msg');
    const pdfControls = document.getElementById('doc-viewer-pdf-controls');

    modal.classList.remove('hidden');
    loading.classList.remove('hidden');

    try {
      const { buffer } = await api.fetchArrayBuffer(`/archive/document/${project._id}/file`);
      if (gen !== renderGeneration) return;

      currentBuffer = buffer;

      if (fileType === 'pdf') {
        if (typeof window.pdfjsLib === 'undefined') {
          throw new Error('PDF.js library failed to load.');
        }
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER_URL;
        const pdfDoc = await window.pdfjsLib.getDocument({ data: new Uint8Array(buffer.slice(0)) }).promise;
        if (gen !== renderGeneration) return;

        currentPdfDoc = pdfDoc;
        pdfControls.classList.remove('hidden');
        loading.classList.add('hidden');
        await renderPdfPages(pdfDoc, currentScale, gen);
      } else {
        await renderDocx(buffer);
        loading.classList.add('hidden');
      }
    } catch (err) {
      loading.classList.add('hidden');
      errorMsg.textContent = err.message || 'An unexpected error occurred while rendering the document.';
      errorBox.classList.remove('hidden');
    }
  };

  window.closeDocumentViewer = function () {
    renderGeneration++;
    const modal = document.getElementById('document-viewer-modal');
    if (modal) {
      modal.classList.add('hidden');
    }
    resetViewerContent();
    currentBuffer = null;
    currentProject = null;
    currentPdfDoc = null;
  };
})();
