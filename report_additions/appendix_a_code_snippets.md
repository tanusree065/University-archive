# Appendix A: Core Implementation Code Snippets

This appendix contains verbatim excerpts from the **UniArchive** codebase covering database schemas, Express routes and controllers, in-app PDF/DOCX rendering, and the TF-IDF Cosine Similarity detection engine.

---

## A.1 Mongoose Data Models

### User Schema (`server/models/User.js`)

```javascript
const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Name is required'],
    trim: true
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    trim: true
  },
  password: {
    type: String,
    required: [true, 'Password is required']
  },
  role: {
    type: String,
    enum: ['student', 'teacher', 'guest'],
    default: 'guest'
  },
  department: {
    type: String,
    trim: true,
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model('User', UserSchema);
```

### Project Schema (`server/models/Project.js`)

```javascript
const mongoose = require('mongoose');

const ProjectSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Project title is required'],
    trim: true
  },
  description: {
    type: String,
    required: [true, 'Project description is required'],
    trim: true
  },
  technology: {
    type: [String],
    required: [true, 'Technology tags are required'],
    validate: {
      validator: function(v) {
        return Array.isArray(v) && v.length > 0;
      },
      message: 'At least one technology tag is required'
    }
  },
  department: {
    type: String,
    required: [true, 'Department is required'],
    trim: true
  },
  batch: {
    type: String,
    required: [true, 'Batch is required'],
    trim: true
  },
  year: {
    type: String,
    required: [true, 'Year is required'],
    trim: true
  },
  githubLink: {
    type: String,
    trim: true,
    default: ''
  },
  document: {
    filename: { type: String, default: '' },
    originalName: { type: String, default: '' },
    mimeType: { type: String, default: '' },
    size: { type: Number, default: 0 },
    fileType: { type: String, enum: ['', 'pdf', 'docx'], default: '' }
  },
  uploadedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  uploadDate: {
    type: Date,
    default: Date.now
  },
  status: {
    type: String,
    enum: ['Pending', 'Reviewed'],
    default: 'Pending'
  },
  teacherComment: {
    type: String,
    default: ''
  },
  marks: {
    type: Number,
    min: [0, 'Marks cannot be less than 0'],
    max: [100, 'Marks cannot exceed 100'],
    default: null
  },
  similarityReport: {
    maxScore: { type: Number, default: 0 },
    maxPercent: { type: Number, default: 0 },
    isFlagged: { type: Boolean, default: false },
    threshold: { type: Number, default: 0.4 },
    checkedAt: { type: Date, default: null },
    matches: [
      {
        projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project' },
        title: { type: String, default: '' },
        department: { type: String, default: '' },
        similarity: { type: Number, default: 0 },
        similarityPercent: { type: Number, default: 0 }
      }
    ]
  }
});

ProjectSchema.index({ title: 'text', description: 'text' });

module.exports = mongoose.model('Project', ProjectSchema);
```

---

## A.2 Express Routes (`server/routes/archive.js`)

```javascript
router.get('/documents', getProjects);

router.post(
  '/check-similarity',
  protect,
  authorize('student', 'teacher'),
  [
    body('title', 'Project title is required for similarity check').notEmpty().trim(),
    body('description', 'Project description is required for similarity check').notEmpty().trim()
  ],
  validate,
  checkSimilarity
);

router.post(
  '/document/:id/check-similarity',
  protect,
  authorize('teacher'),
  recheckProjectSimilarity
);

router.get('/document/:id/file', getProjectDocument);
router.get('/document/:id', getProjectById);

router.post(
  '/upload',
  protect,
  authorize('student'),
  uploadProjectDocument,
  [
    body('title', 'Project title is required').notEmpty().trim(),
    body('description', 'Project description is required').notEmpty().trim(),
    body('technology', 'Technology tags are required').notEmpty(),
    body('department', 'Department is required').notEmpty().trim(),
    body('batch', 'Batch is required').notEmpty().trim(),
    body('year', 'Year is required').notEmpty().trim(),
    body('githubLink', 'GitHub link must be a valid URL if provided').optional({ checkFalsy: true }).isURL()
  ],
  validate,
  uploadProject
);

router.put(
  '/review/:id',
  protect,
  authorize('teacher'),
  [
    body('marks', 'Marks are required and must be between 0 and 100').notEmpty().isInt({ min: 0, max: 100 }),
    body('teacherComment').optional().trim()
  ],
  validate,
  reviewProject
);
```

---

## A.3 Project Submission, Similarity Check & Secure File Serving (`server/controllers/projectController.js`)

```javascript
const similarityReport = await analyzeProjectSimilarity({ title, description });

const project = await Project.create({
  title,
  description,
  technology: techArray,
  department,
  batch,
  year,
  githubLink: githubLink || '',
  ...(documentData ? { document: documentData } : {}),
  similarityReport: {
    maxScore: similarityReport.maxScore,
    maxPercent: similarityReport.maxPercent,
    isFlagged: similarityReport.isFlagged,
    threshold: similarityReport.threshold,
    checkedAt: similarityReport.checkedAt,
    matches: similarityReport.matches.map((m) => ({
      projectId: m.projectId,
      title: m.title,
      department: m.department,
      similarity: m.similarity,
      similarityPercent: m.similarityPercent
    }))
  },
  uploadedBy: req.user.id,
  status: 'Pending'
});

res.status(201).json({
  success: true,
  message: similarityReport.isFlagged
    ? 'Project uploaded successfully, but potential similarity with existing archive(s) was detected.'
    : 'Project uploaded successfully and is pending review',
  similarityWarning: similarityReport.isFlagged,
  data: project
});
```

```javascript
exports.getProjectDocument = async (req, res, next) => {
  try {
    const project = await Project.findById(req.params.id);

    if (!project) {
      return res.status(404).json({ success: false, message: 'Project not found' });
    }

    if (project.status === 'Pending') {
      const user = getOptionalUser(req);
      const uploaderId = project.uploadedBy ? project.uploadedBy.toString() : '';
      if (!user || (user.role !== 'teacher' && user.id !== uploaderId)) {
        return res.status(403).json({
          success: false,
          message: 'Not authorized to view pending project documents'
        });
      }
    }

    if (!project.document || !project.document.filename) {
      return res.status(404).json({
        success: false,
        message: 'No document attached to this project'
      });
    }

    const safeName = path.basename(project.document.filename);
    const filePath = path.resolve(uploadsDir, safeName);
    const resolvedUploadsDir = path.resolve(uploadsDir);

    if (!filePath.startsWith(resolvedUploadsDir + path.sep) || !fs.existsSync(filePath)) {
      return res.status(404).json({
        success: false,
        message: 'Document file not found on server'
      });
    }

    res.setHeader('Content-Type', project.document.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.sendFile(filePath);
  } catch (error) {
    next(error);
  }
};
```

---

## A.4 TF-IDF & Cosine Similarity Engine (`server/services/similarityService.js`)

```javascript
function buildTFIDFVector(tokens, idf) {
  const tf = computeTF(tokens);
  const vector = new Map();
  for (const [term, tfVal] of tf.entries()) {
    const idfVal = idf.get(term) || 1;
    vector.set(term, tfVal * idfVal);
  }
  return vector;
}

function cosineSimilarity(vecA, vecB) {
  if (vecA.size === 0 || vecB.size === 0) return 0;

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (const [term, valA] of vecA.entries()) {
    normA += valA * valA;
    const valB = vecB.get(term);
    if (valB !== undefined) {
      dotProduct += valA * valB;
    }
  }

  for (const valB of vecB.values()) {
    normB += valB * valB;
  }

  const denominator = Math.sqrt(normA) * Math.sqrt(normB);
  if (denominator === 0) return 0;

  return Math.min(1, Math.max(0, dotProduct / denominator));
}

async function analyzeProjectSimilarity({ title, description, excludeId = null, threshold: overrideThreshold } = {}) {
  const threshold = getSimilarityThreshold(overrideThreshold);
  const candidateTokens = tokenize(`${title || ''} ${description || ''}`);

  const query = excludeId ? { _id: { $ne: excludeId } } : {};
  const existingProjects = await Project.find(query)
    .select('title description department batch year status uploadedBy')
    .populate('uploadedBy', 'name email')
    .lean();

  if (existingProjects.length === 0 || candidateTokens.length === 0) {
    return {
      maxScore: 0,
      maxPercent: 0,
      isFlagged: false,
      threshold,
      checkedAt: new Date(),
      comparedCount: existingProjects.length,
      matches: []
    };
  }

  const existingTokenLists = existingProjects.map((proj) =>
    tokenize(`${proj.title || ''} ${proj.description || ''}`)
  );

  const idf = computeIDF([candidateTokens, ...existingTokenLists]);
  const candidateVector = buildTFIDFVector(candidateTokens, idf);

  const scored = existingProjects.map((proj, idx) => {
    const existingVector = buildTFIDFVector(existingTokenLists[idx], idf);
    const score = cosineSimilarity(candidateVector, existingVector);
    const roundedScore = Number(score.toFixed(4));
    return {
      projectId: proj._id,
      title: proj.title,
      department: proj.department,
      batch: proj.batch,
      year: proj.year,
      status: proj.status,
      uploadedByName: proj.uploadedBy?.name || 'Anonymous',
      similarity: roundedScore,
      similarityPercent: Math.round(roundedScore * 100)
    };
  });

  scored.sort((a, b) => b.similarity - a.similarity);

  const maxScore = scored.length > 0 ? scored[0].similarity : 0;
  const maxPercent = Math.round(maxScore * 100);
  const flaggedMatches = scored.filter((item) => item.similarity >= threshold).slice(0, 5);

  return {
    maxScore,
    maxPercent,
    isFlagged: flaggedMatches.length > 0,
    threshold,
    checkedAt: new Date(),
    comparedCount: existingProjects.length,
    matches: flaggedMatches
  };
}
```

---

## A.5 In-App PDF.js & Mammoth.js Document Viewer (`public/js/docViewer.js`)

```javascript
if (fileType === 'pdf') {
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER_URL;
  const pdfDoc = await window.pdfjsLib.getDocument({
    data: new Uint8Array(buffer.slice(0))
  }).promise;

  currentPdfDoc = pdfDoc;
  pdfControls.classList.remove('hidden');
  loading.classList.add('hidden');
  await renderPdfPages(pdfDoc, currentScale, gen);
} else {
  const result = await window.mammoth.convertToHtml({ arrayBuffer: buffer });
  const template = document.createElement('template');
  template.innerHTML = result.value || '<p><em>This document appears to be empty.</em></p>';
  template.content.querySelectorAll('script').forEach((el) => el.remove());

  docxSheet.innerHTML = '';
  docxSheet.appendChild(template.content);
  docxSheet.classList.remove('hidden');
  loading.classList.add('hidden');
}
```
