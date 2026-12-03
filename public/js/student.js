
let mySubmissions = [];

document.addEventListener('DOMContentLoaded', () => {
  
  if (!enforceGuard(['student'])) return;

  
  loadSubmissions();

  
  const form = document.getElementById('upload-form');
  if (form) {
    form.addEventListener('submit', handleUploadSubmit);
  }

  const fileInput = document.getElementById('projectFile');
  const clearFileBtn = document.getElementById('clear-file-btn');
  if (fileInput) {
    fileInput.addEventListener('change', updateSelectedFileUI);
  }
  if (clearFileBtn) {
    clearFileBtn.addEventListener('click', clearSelectedFile);
  }

  const checkSimBtn = document.getElementById('check-similarity-btn');
  if (checkSimBtn) {
    checkSimBtn.addEventListener('click', handlePreCheckSimilarity);
  }
});

function updateSelectedFileUI() {
  const fileInput = document.getElementById('projectFile');
  const infoBox = document.getElementById('selected-file-info');
  const nameEl = document.getElementById('selected-file-name');
  if (!fileInput || !infoBox || !nameEl) return;

  const file = fileInput.files && fileInput.files[0];
  if (!file) {
    infoBox.classList.add('hidden');
    nameEl.textContent = '';
    return;
  }

  const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
  nameEl.textContent = `${file.name} (${sizeMb} MB)`;
  infoBox.classList.remove('hidden');
}

function clearSelectedFile() {
  const fileInput = document.getElementById('projectFile');
  if (fileInput) fileInput.value = '';
  updateSelectedFileUI();
}


async function loadSubmissions() {
  const container = document.getElementById('submissions-list');
  const loading = document.getElementById('submissions-loading');
  const empty = document.getElementById('submissions-empty');

  if (container) container.innerHTML = '';
  if (loading) loading.classList.remove('hidden');
  if (empty) empty.classList.add('hidden');

  try {
    const user = api.getCurrentUser();
    
    const response = await api.get('/archive/documents');

    if (response.success) {
      
      const myProjects = response.data.filter(p => {
        const uploaderId = p.uploadedBy?._id || p.uploadedBy;
        return uploaderId === user.id;
      });

      if (myProjects.length === 0) {
        if (empty) empty.classList.remove('hidden');
      } else {
        mySubmissions = myProjects;
        renderSubmissions(myProjects);
      }
    }
  } catch (error) {
    showToast(error.message || 'Failed to load submissions', 'error');
    if (empty) empty.classList.remove('hidden');
  } finally {
    if (loading) loading.classList.add('hidden');
  }
}


function renderSubmissions(projects) {
  const container = document.getElementById('submissions-list');
  if (!container) return;

  container.innerHTML = '';

  projects.forEach(project => {
    const isReviewed = project.status === 'Reviewed';
    
    
    const statusBadge = isReviewed
      ? `<span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">Reviewed</span>`
      : `<span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-yellow-500/10 text-yellow-400 border border-yellow-500/30">Pending Review</span>`;

    
    const gradeSection = isReviewed && project.marks !== null
      ? `<div class="mt-3 py-2 px-3 bg-emerald-500/10 border border-emerald-500/20 text-xs rounded-lg flex items-center justify-between text-emerald-300">
          <span>Marks Awarded:</span>
          <span class="font-extrabold text-sm">${project.marks} / 100</span>
         </div>`
      : '';

    
    const feedbackSection = isReviewed && project.teacherComment
      ? `<div class="mt-2 text-xs italic text-gray-400 border-l-2 border-purple-500/40 pl-3 py-1">
          <strong>Reviewer Feedback:</strong> "${project.teacherComment}"
         </div>`
      : '';

  
    const techPills = project.technology.map(tech => 
      `<span class="px-2 py-0.5 rounded bg-slate-800 text-[10px] text-gray-400 border border-white/5">${tech}</span>`
    ).join('');

    const hasDocument = project.document && project.document.filename;
    const docBadgeLabel = project.document?.fileType === 'docx' ? '📝 View DOCX' : '📄 View PDF';

    const simReport = project.similarityReport;
    let similaritySection = '';
    if (simReport && simReport.checkedAt) {
      if (simReport.isFlagged) {
        const matchList = (simReport.matches || [])
          .slice(0, 2)
          .map(m => `<li>"${m.title}" (${m.similarityPercent}% match)</li>`)
          .join('');
        similaritySection = `
          <div class="mt-3 p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
            <div class="font-semibold flex items-center justify-between">
              <span>⚠️ Potential Similarity Detected</span>
              <span class="font-extrabold text-amber-300">${simReport.maxPercent}% max</span>
            </div>
            ${matchList ? `<ul class="mt-1 list-disc list-inside text-[11px] text-amber-200/80">${matchList}</ul>` : ''}
          </div>
        `;
      } else {
        similaritySection = `
          <div class="mt-3 py-1.5 px-3 rounded-lg bg-slate-800/70 border border-white/5 text-[11px] text-gray-300 flex items-center justify-between">
            <span>✓ Similarity Check Passed</span>
            <span class="text-emerald-400 font-semibold">${simReport.maxPercent}% max</span>
          </div>
        `;
      }
    }

    const item = document.createElement('div');
    item.className = 'glass-panel p-5 rounded-xl bg-slate-900/40 border-white/5';
    
    item.innerHTML = `
      <div class="flex items-start justify-between gap-4">
        <div>
          <span class="text-[9px] uppercase font-bold tracking-wider text-indigo-400 block mb-1">${project.department} &bull; Batch ${project.batch}</span>
          <h3 class="text-base font-bold text-white mb-2">${project.title}</h3>
          <p class="text-xs text-gray-400 line-clamp-2 mb-3">${project.description}</p>
          <div class="flex items-center gap-1.5 flex-wrap">
            ${techPills}
          </div>
        </div>
        <div class="flex flex-col items-end gap-2 shrink-0">
          ${statusBadge}
          ${hasDocument ? `<button type="button" onclick="previewStudentDocument('${project._id}')" class="text-[11px] font-semibold text-indigo-300 hover:text-white bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/30 px-2.5 py-1 rounded transition-colors">${docBadgeLabel}</button>` : ''}
          ${project.githubLink ? `<a href="${project.githubLink}" target="_blank" class="text-xs text-gray-400 hover:text-white transition-colors underline">Code link ↗</a>` : ''}
          <button 
            onclick="deleteSubmission('${project._id}')" 
            class="text-[11px] text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-colors mt-1 flex items-center gap-1 border border-red-500/20 bg-red-500/5 px-2 py-1 rounded"
          >
            🗑️ Delete
          </button>
        </div>
      </div>
      ${similaritySection}
      ${gradeSection}
      ${feedbackSection}
    `;

    container.appendChild(item);
  });
}


async function handleUploadSubmit(e) {
  e.preventDefault();

  const title = document.getElementById('title').value.trim();
  const description = document.getElementById('description').value.trim();
  const technology = document.getElementById('technology').value.trim();
  const department = document.getElementById('department').value;
  const batch = document.getElementById('batch').value.trim();
  const year = document.getElementById('year').value;
  const githubLink = document.getElementById('githubLink').value.trim();
  const fileInput = document.getElementById('projectFile');
  const file = fileInput && fileInput.files ? fileInput.files[0] : null;

  
  if (!title || !description || !technology || !department || !batch || !year) {
    showToast('Please fill in all required fields', 'error');
    return;
  }

  if (file) {
    const ext = file.name.split('.').pop().toLowerCase();
    if (ext !== 'pdf' && ext !== 'docx') {
      showToast('Only .pdf and .docx files are supported', 'error');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      showToast('Document size must not exceed 15 MB', 'error');
      return;
    }
  }

  const formData = new FormData();
  formData.append('title', title);
  formData.append('description', description);
  formData.append('technology', technology);
  formData.append('department', department);
  formData.append('batch', batch);
  formData.append('year', year);
  if (githubLink) {
    formData.append('githubLink', githubLink);
  }
  if (file) {
    formData.append('document', file);
  }

  try {
    showLoader();
    
    const response = await api.postForm('/archive/upload', formData);
    
    if (response.success) {
      if (response.similarityWarning) {
        showToast(
          `Uploaded, but ${response.data?.similarityReport?.maxPercent || 0}% similarity with an existing project was flagged for faculty review.`,
          'info'
        );
      } else {
        showToast('Project uploaded successfully for faculty review!', 'success');
      }
      
      
      document.getElementById('upload-form').reset();
      clearSelectedFile();
      const simBox = document.getElementById('similarity-check-result');
      if (simBox) simBox.classList.add('hidden');
      
      
      loadSubmissions();
    }
  } catch (error) {
    showToast(error.message || 'Submission failed. Please try again.', 'error');
  } finally {
    hideLoader();
  }
}

async function handlePreCheckSimilarity() {
  const title = document.getElementById('title').value.trim();
  const description = document.getElementById('description').value.trim();
  const resultBox = document.getElementById('similarity-check-result');

  if (!title || !description) {
    showToast('Enter both Project Title and Description to check similarity', 'error');
    return;
  }

  try {
    showLoader();
    const response = await api.post('/archive/check-similarity', { title, description });
    if (response.success && resultBox) {
      const report = response.data;
      const thresholdPct = Math.round((report.threshold || 0.4) * 100);
      resultBox.classList.remove(
        'hidden',
        'bg-amber-500/10',
        'border-amber-500/30',
        'text-amber-200',
        'bg-emerald-500/10',
        'border-emerald-500/30',
        'text-emerald-200'
      );

      if (report.isFlagged) {
        resultBox.classList.add('bg-amber-500/10', 'border-amber-500/30', 'text-amber-200');
        const matchesHtml = (report.matches || [])
          .map(m => `<li><strong>${m.title}</strong> (${m.department}) — <span class="font-bold">${m.similarityPercent}%</span></li>`)
          .join('');
        resultBox.innerHTML = `
          <div class="font-bold mb-1">⚠️ Potential Near-Duplicate Found (${report.maxPercent}% max, threshold ${thresholdPct}%)</div>
          <ul class="list-disc list-inside space-y-0.5 text-[11px]">${matchesHtml}</ul>
        `;
      } else {
        resultBox.classList.add('bg-emerald-500/10', 'border-emerald-500/30', 'text-emerald-200');
        resultBox.innerHTML = `
          <div class="font-semibold">✓ Low Similarity (${report.maxPercent}% max across ${report.comparedCount} existing projects, threshold ${thresholdPct}%)</div>
        `;
      }
    }
  } catch (error) {
    showToast(error.message || 'Similarity check failed', 'error');
  } finally {
    hideLoader();
  }
}

window.previewStudentDocument = function(projectId) {
  const project = mySubmissions.find(p => p._id === projectId);
  if (project && typeof openDocumentViewer === 'function') {
    openDocumentViewer(project);
  }
};

window.deleteSubmission = async function(projectId) {
  if (!confirm('Are you sure you want to delete this project submission? This action cannot be undone.')) {
    return;
  }

  try {
    showLoader();
    const response = await api.delete(`/archive/${projectId}`);
    
    if (response.success) {
      showToast('Project deleted successfully', 'success');
      loadSubmissions();
    } else {
      showToast(response.message || 'Failed to delete project', 'error');
    }
  } catch (error) {
    showToast(error.message || 'Failed to delete project', 'error');
  } finally {
    hideLoader();
  }
};
