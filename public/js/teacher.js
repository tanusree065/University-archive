
let allProjects = [];
let pendingQueue = [];
let reviewedQueue = [];
let allStudents = [];
let activeTab = 'pending'; 
let currentReviewId = null;

document.addEventListener('DOMContentLoaded', () => {
  
  if (!enforceGuard(['teacher'])) return;

  
  loadDashboardData();

  
  const tabPending = document.getElementById('tab-pending');
  const tabReviewed = document.getElementById('tab-reviewed');
  const tabStudents = document.getElementById('tab-students');

  if (tabPending && tabReviewed && tabStudents) {
    tabPending.addEventListener('click', () => {
      switchTab('pending');
    });
    tabReviewed.addEventListener('click', () => {
      switchTab('reviewed');
    });
    tabStudents.addEventListener('click', () => {
      switchTab('students');
    });
  }

  
  const reviewForm = document.getElementById('review-form');
  if (reviewForm) {
    reviewForm.addEventListener('submit', handleReviewSubmit);
  }
});


function switchTab(tab) {
  activeTab = tab;
  const tabPending = document.getElementById('tab-pending');
  const tabReviewed = document.getElementById('tab-reviewed');
  const tabStudents = document.getElementById('tab-students');

  const tabs = [
    { el: tabPending, id: 'pending' },
    { el: tabReviewed, id: 'reviewed' },
    { el: tabStudents, id: 'students' }
  ];

  tabs.forEach(t => {
    if (t.el) {
      if (t.id === tab) {
        t.el.className = "px-6 py-3.5 text-sm font-semibold border-b-2 border-indigo-500 text-indigo-400 transition-all focus:outline-none";
      } else {
        t.el.className = "px-6 py-3.5 text-sm font-semibold border-b-2 border-transparent text-gray-400 hover:text-white transition-all focus:outline-none";
      }
    }
  });

  if (tab === 'students') {
    renderStudents();
  } else {
    renderQueue();
  }
}


async function loadDashboardData() {
  const loading = document.getElementById('queue-loading');
  const empty = document.getElementById('queue-empty');
  const queueList = document.getElementById('projects-queue');

  if (queueList) queueList.innerHTML = '';
  if (loading) loading.classList.remove('hidden');
  if (empty) empty.classList.add('hidden');

  try {
    
    const [response, studentsResponse] = await Promise.all([
      api.get('/archive/documents'),
      api.get('/archive/students')
    ]);

    if (response.success) {
      allProjects = response.data;
      
      
      pendingQueue = allProjects.filter(p => p.status === 'Pending');
      reviewedQueue = allProjects.filter(p => p.status === 'Reviewed');
      
      
      document.getElementById('stat-pending').textContent = pendingQueue.length;
      document.getElementById('stat-reviewed').textContent = reviewedQueue.length;
    }

    if (studentsResponse.success) {
      allStudents = studentsResponse.data;
      const statStudents = document.getElementById('stat-students');
      if (statStudents) {
        statStudents.textContent = studentsResponse.count || allStudents.length;
      }
    }

    if (activeTab === 'students') {
      renderStudents();
    } else {
      renderQueue();
    }
  } catch (error) {
    showToast(error.message || 'Failed to load project archives', 'error');
  } finally {
    if (loading) loading.classList.add('hidden');
  }
}



function renderQueue() {
  const container = document.getElementById('projects-queue');
  const empty = document.getElementById('queue-empty');
  if (!container) return;

  container.innerHTML = '';

  const activeQueue = activeTab === 'pending' ? pendingQueue : reviewedQueue;

  if (activeQueue.length === 0) {
    const emptyTitle = document.getElementById('empty-title');
    const emptySubtitle = document.getElementById('empty-subtitle');

    if (activeTab === 'pending') {
      emptyTitle.textContent = 'Assessment Queue Clear';
      emptySubtitle.textContent = 'No pending project submissions need evaluation.';
    } else {
      emptyTitle.textContent = 'No Archives Graded';
      emptySubtitle.textContent = 'You have not evaluated any project archives yet.';
    }
    
    if (empty) empty.classList.remove('hidden');
    return;
  }

  if (empty) empty.classList.add('hidden');

  activeQueue.forEach(project => {
    
    const formattedDate = new Date(project.uploadDate).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });

    const isReviewed = project.status === 'Reviewed';

   
    const badgeColor = isReviewed 
      ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
      : 'bg-yellow-500/10 text-yellow-400 border border-yellow-500/20';

    
    let actionButtons = '';
    let gradeDisplay = '';

    if (isReviewed) {
      gradeDisplay = `
        <div class="mt-4 p-3 rounded-lg border border-emerald-500/20 bg-emerald-500/5 flex items-center justify-between text-emerald-300 text-xs">
          <span>Marks: <strong class="text-sm font-black">${project.marks}/100</strong></span>
          ${project.teacherComment ? `<span>Feedback: <span class="italic text-gray-400">"${project.teacherComment}"</span></span>` : ''}
        </div>
      `;
      actionButtons = `
        <button onclick="openReviewModal('${project._id}')" class="px-3.5 py-2 text-xs font-semibold text-white bg-slate-800 border border-slate-700 hover:bg-slate-700 rounded-lg transition-colors">
          Re-evaluate
        </button>
      `;
    } else {
      actionButtons = `
        <button onclick="openReviewModal('${project._id}')" class="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg shadow-lg shadow-indigo-600/20 transition-all">
          Grade & Review
        </button>
      `;
    }

    
    actionButtons += `
      <button onclick="deleteProjectEntry('${project._id}')" class="px-3.5 py-2 text-xs font-semibold text-red-400 bg-red-600/10 border border-red-500/20 hover:bg-red-600/20 rounded-lg transition-colors ml-2">
        Delete
      </button>
    `;

    const simReport = project.similarityReport;
    let similaritySection = '';
    if (simReport && simReport.checkedAt) {
      if (simReport.isFlagged) {
        const matchesHtml = (simReport.matches || [])
          .slice(0, 3)
          .map(m => `<li><strong>${m.title}</strong> (${m.department}) — <span class="font-bold">${m.similarityPercent}%</span></li>`)
          .join('');
        similaritySection = `
          <div class="mt-3 p-3 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-200 text-xs">
            <div class="flex items-center justify-between gap-2 font-bold mb-1">
              <span>⚠️ Potential Plagiarism / Near-Duplicate Flag (${simReport.maxPercent}% max)</span>
              <button type="button" onclick="recheckProjectSimilarity('${project._id}')" class="text-[11px] underline text-amber-300 hover:text-white">Re-check</button>
            </div>
            ${matchesHtml ? `<ul class="list-disc list-inside text-[11px] text-amber-100/90 space-y-0.5">${matchesHtml}</ul>` : ''}
          </div>
        `;
      } else {
        similaritySection = `
          <div class="mt-3 px-3 py-2 rounded-lg border border-white/5 bg-slate-800/50 text-[11px] text-gray-300 flex items-center justify-between">
            <span>✓ Originality Check: <strong class="text-emerald-400">Clear</strong> (${simReport.maxPercent}% max similarity)</span>
            <button type="button" onclick="recheckProjectSimilarity('${project._id}')" class="text-indigo-300 hover:text-white underline">Re-check</button>
          </div>
        `;
      }
    } else {
      similaritySection = `
        <div class="mt-3 px-3 py-2 rounded-lg border border-white/5 bg-slate-800/30 text-[11px] text-gray-400 flex items-center justify-between">
          <span>Similarity check not yet run for this entry.</span>
          <button type="button" onclick="recheckProjectSimilarity('${project._id}')" class="text-indigo-300 hover:text-white font-semibold underline">🔍 Run Similarity Check</button>
        </div>
      `;
    }

    const item = document.createElement('div');
    item.className = 'glass-panel p-6 rounded-xl bg-slate-900/40 border-white/5';
    
    item.innerHTML = `
      <div class="flex flex-col md:flex-row md:items-start justify-between gap-6">
        <div class="space-y-2">
          <div class="flex items-center gap-3">
            <span class="text-[9px] uppercase font-bold tracking-wider text-indigo-400">${project.department}</span>
            <span class="text-[9px] uppercase font-bold text-gray-500">Batch: ${project.batch} &bull; Year: ${project.year}</span>
            <span class="text-[9px] px-2 py-0.5 rounded-full capitalize ${badgeColor}">${project.status}</span>
          </div>
          
          <h3 class="text-lg font-bold text-white leading-snug">${project.title}</h3>
          <p class="text-xs text-gray-400 leading-relaxed">${project.description}</p>
          
          <div class="flex items-center gap-1.5 flex-wrap pt-2">
            ${project.technology.map(tech => `<span class="px-2 py-0.5 rounded bg-slate-800 text-[10px] text-gray-400 border border-white/5">${tech}</span>`).join('')}
          </div>

          <div class="pt-2 flex items-center gap-4 text-[11px] text-gray-500">
            <span>Uploaded By: <strong class="text-gray-300 font-medium">${project.uploadedBy?.name || 'Anonymous'}</strong> (${project.uploadedBy?.email || 'N/A'})</span>
            <span>Date: ${formattedDate}</span>
          </div>

          ${similaritySection}
          ${gradeDisplay}
        </div>
        
        <div class="flex md:flex-col items-stretch justify-end gap-2.5 shrink-0 self-stretch md:self-auto">
          ${project.document && project.document.filename ? `<button type="button" onclick="previewTeacherDocument('${project._id}')" class="px-3.5 py-2 text-xs font-semibold text-indigo-300 bg-indigo-500/10 border border-indigo-500/30 hover:bg-indigo-500/20 rounded-lg transition-colors">${project.document.fileType === 'docx' ? '📝 View DOCX' : '📄 View PDF'}</button>` : ''}
          ${project.githubLink ? `<a href="${project.githubLink}" target="_blank" class="text-xs text-center font-medium text-gray-400 hover:text-white transition-colors underline mb-1">Open Repository ↗</a>` : ''}
          <div class="flex justify-end gap-2">
            ${actionButtons}
          </div>
        </div>
      </div>
    `;

    container.appendChild(item);
  });
}

function renderStudents() {
  const container = document.getElementById('projects-queue');
  const empty = document.getElementById('queue-empty');
  if (!container) return;

  container.innerHTML = '';

  if (allStudents.length === 0) {
    const emptyTitle = document.getElementById('empty-title');
    const emptySubtitle = document.getElementById('empty-subtitle');
    if (emptyTitle) emptyTitle.textContent = 'No Submissions Yet';
    if (emptySubtitle) emptySubtitle.textContent = 'No students have submitted any project archives so far.';
    if (empty) empty.classList.remove('hidden');
    return;
  }

  if (empty) empty.classList.add('hidden');

  const grid = document.createElement('div');
  grid.className = 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6';

  allStudents.forEach(student => {
    const initials = student.name
      ? student.name.split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase()
      : 'ST';

    const colors = [
      'from-pink-500 to-rose-500',
      'from-purple-600 to-indigo-600',
      'from-blue-500 to-cyan-500',
      'from-emerald-400 to-teal-600',
      'from-amber-400 to-orange-600'
    ];
    const charSum = student.name ? student.name.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0) : 0;
    const gradient = colors[charSum % colors.length];

    const card = document.createElement('div');
    card.className = 'glass-panel p-6 rounded-2xl bg-slate-900/40 border border-white/5 hover:border-white/10 hover:bg-slate-900/60 transition-all duration-300 flex items-start gap-4';
    
    card.innerHTML = `
      <div class="w-12 h-12 rounded-xl bg-gradient-to-br ${gradient} flex items-center justify-center text-white font-extrabold text-sm shadow-lg shrink-0">
        ${initials}
      </div>
      <div class="space-y-1.5 min-w-0 flex-grow">
        <h4 class="text-base font-bold text-white truncate">${student.name}</h4>
        <p class="text-xs text-indigo-400 font-semibold tracking-wider uppercase">${student.department || 'General'}</p>
        <div class="flex items-center gap-1.5 text-[11px] text-gray-400 truncate">
          <span>📧</span>
          <span class="truncate hover:text-white transition-colors cursor-pointer" title="Click to copy email" onclick="navigator.clipboard.writeText('${student.email}'); showToast('Email copied to clipboard!', 'success')">${student.email}</span>
        </div>
        <div class="pt-3 flex items-center justify-between border-t border-white/5 mt-3">
          <span class="text-[10px] text-gray-500 uppercase font-bold tracking-wider">Submissions</span>
          <span class="px-2.5 py-0.5 rounded-full text-xs font-black bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
            ${student.submissionCount} ${student.submissionCount === 1 ? 'Project' : 'Projects'}
          </span>
        </div>
      </div>
    `;
    grid.appendChild(card);
  });

  container.appendChild(grid);
}



function openReviewModal(id) {
  currentReviewId = id;
  const project = allProjects.find(p => p._id === id);
  if (!project) return;

  const modal = document.getElementById('review-modal');
  if (!modal) return;

  
  document.getElementById('review-project-dept').textContent = project.department;
  document.getElementById('review-project-title').textContent = project.title;
  document.getElementById('review-project-desc').textContent = project.description;

  const docContainer = document.getElementById('review-project-doc-container');
  if (docContainer) {
    if (project.document && project.document.filename) {
      const label = project.document.fileType === 'docx' ? '📝 Preview Attached DOCX' : '📄 Preview Attached PDF';
      docContainer.innerHTML = `
        <button type="button" onclick="previewTeacherDocument('${project._id}')" class="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-300 bg-indigo-500/10 border border-indigo-500/30 hover:bg-indigo-500/20 rounded-lg transition-colors">
          ${label}
        </button>
      `;
    } else {
      docContainer.innerHTML = '';
    }
  }

  const simContainer = document.getElementById('review-project-similarity');
  if (simContainer) {
    const sim = project.similarityReport;
    simContainer.className = 'hidden mt-3 p-3 rounded-xl text-xs border';
    if (sim && sim.checkedAt) {
      simContainer.classList.remove('hidden');
      if (sim.isFlagged) {
        simContainer.classList.add('bg-amber-500/10', 'border-amber-500/30', 'text-amber-200');
        const matches = (sim.matches || [])
          .slice(0, 3)
          .map(m => `<li>"${m.title}" (${m.similarityPercent}%)</li>`)
          .join('');
        simContainer.innerHTML = `
          <div class="font-bold mb-1">⚠️ Similarity Flagged: ${sim.maxPercent}% max match</div>
          ${matches ? `<ul class="list-disc list-inside text-[11px] text-amber-100/90">${matches}</ul>` : ''}
        `;
      } else {
        simContainer.classList.add('bg-emerald-500/10', 'border-emerald-500/30', 'text-emerald-200');
        simContainer.innerHTML = `<div class="font-semibold">✓ Originality Check Clear (${sim.maxPercent}% max similarity)</div>`;
      }
    }
  }

  
  const marksInput = document.getElementById('review-marks');
  const commentInput = document.getElementById('review-comment');

  if (project.status === 'Reviewed') {
    marksInput.value = project.marks;
    commentInput.value = project.teacherComment;
  } else {
    marksInput.value = '';
    commentInput.value = '';
  }

  modal.classList.remove('hidden');
}

function closeReviewModal() {
  const modal = document.getElementById('review-modal');
  if (modal) {
    modal.classList.add('hidden');
  }
  currentReviewId = null;
}


async function handleReviewSubmit(e) {
  e.preventDefault();

  if (!currentReviewId) return;

  const marks = document.getElementById('review-marks').value;
  const teacherComment = document.getElementById('review-comment').value.trim();

  try {
    showLoader();
    
    const response = await api.put(`/archive/review/${currentReviewId}`, {
      marks,
      teacherComment
    });

    if (response.success) {
      showToast('Project evaluated successfully!', 'success');
      closeReviewModal();
      loadDashboardData(); 
    }
  } catch (error) {
    showToast(error.message || 'Evaluation submission failed. Please try again.', 'error');
  } finally {
    hideLoader();
  }
}


window.previewTeacherDocument = function(id) {
  const project = allProjects.find(p => p._id === id);
  if (project && typeof openDocumentViewer === 'function') {
    openDocumentViewer(project);
  }
};

window.recheckProjectSimilarity = async function(id) {
  try {
    showLoader();
    const response = await api.post(`/archive/document/${id}/check-similarity`, {});
    if (response.success) {
      const report = response.data;
      showToast(
        report.isFlagged
          ? `Similarity flagged (${report.maxPercent}% max match)`
          : `Similarity check clear (${report.maxPercent}% max match)`,
        report.isFlagged ? 'info' : 'success'
      );
      loadDashboardData();
    }
  } catch (error) {
    showToast(error.message || 'Failed to run similarity check', 'error');
  } finally {
    hideLoader();
  }
};

async function deleteProjectEntry(id) {
  if (!confirm('Are you absolutely sure you want to permanently delete this project archive entry?')) {
    return;
  }

  try {
    showLoader();
    const response = await api.delete(`/archive/${id}`);
    
    if (response.success) {
      showToast('Project deleted successfully!', 'success');
      loadDashboardData(); 
    }
  } catch (error) {
    showToast(error.message || 'Failed to delete project.', 'error');
  } finally {
    hideLoader();
  }
}
