const express = require('express');
const fs = require('fs');
const { body, validationResult } = require('express-validator');
const { protect, authorize } = require('../middleware/auth');
const { uploadProjectDocument } = require('../middleware/upload');
const {
  getProjects,
  getProjectById,
  getProjectDocument,
  checkSimilarity,
  recheckProjectSimilarity,
  uploadProject,
  reviewProject,
  deleteProject,
  getSubmittedStudents
} = require('../controllers/projectController');

const router = express.Router();

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    if (req.file && req.file.path) {
      fs.unlink(req.file.path, () => {});
    }
    return res.status(400).json({
      success: false,
      message: errors.array()[0].msg,
      errors: errors.array()
    });
  }
  next();
};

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


router.delete('/:id', protect, authorize('student', 'teacher'), deleteProject);


router.get('/students', protect, authorize('teacher'), getSubmittedStudents);

module.exports = router;
