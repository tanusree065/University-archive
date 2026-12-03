const Project = require('../models/Project');
const jwt = require('jsonwebtoken');
const path = require('path');
const fs = require('fs');
const { uploadsDir } = require('../middleware/upload');
const { analyzeProjectSimilarity } = require('../services/similarityService');

const removeStoredFile = (filename) => {
  if (!filename) return;
  const safePath = path.resolve(uploadsDir, path.basename(filename));
  if (!safePath.startsWith(path.resolve(uploadsDir) + path.sep)) return;
  fs.unlink(safePath, (err) => {
    if (err && err.code !== 'ENOENT') {
      console.error('Failed to remove stored file:', err.message);
    }
  });
};


const getOptionalUser = (req) => {
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    try {
      const token = req.headers.authorization.split(' ')[1];
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'super_secret_key_123_university_archive');
      return decoded;
    } catch (err) {
      
      return null;
    }
  }
  return null;
};


exports.getProjects = async (req, res, next) => {
  try {
    const { search, department, technology } = req.query;
    const query = {};

    
    const user = getOptionalUser(req);
    if (!user) {
      query.status = 'Reviewed';
    } else if (user.role === 'student') {
      
      query.$or = [
        { status: 'Reviewed' },
        { uploadedBy: user.id }
      ];
    }

    
    if (department) {
      query.department = department;
    }

    
    if (technology) {
      
      query.technology = { $in: [new RegExp(`^${technology}$`, 'i')] };
    }

    
    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
      ];
    }

    
    const projects = await Project.find(query)
      .populate('uploadedBy', 'name email department')
      .sort({ uploadDate: -1 });

    res.status(200).json({
      success: true,
      count: projects.length,
      data: projects
    });
  } catch (error) {
    next(error);
  }
};



exports.getProjectById = async (req, res, next) => {
  try {
    const project = await Project.findById(req.params.id)
      .populate('uploadedBy', 'name email department');

    if (!project) {
      return res.status(404).json({
        success: false,
        message: 'Project not found'
      });
    }

    
    if (project.status === 'Pending') {
      const user = getOptionalUser(req);
      if (!user || user.role !== 'teacher') {
        
        if (!user || user.id !== project.uploadedBy._id.toString()) {
          return res.status(403).json({
            success: false,
            message: 'Not authorized to view pending projects'
          });
        }
      }
    }

    res.status(200).json({
      success: true,
      data: project
    });
  } catch (error) {
    next(error);
  }
};


exports.uploadProject = async (req, res, next) => {
  try {
    const { title, description, technology, department, batch, year, githubLink } = req.body;

    
    let techArray = [];
    if (Array.isArray(technology)) {
      techArray = technology;
    } else if (typeof technology === 'string') {
      techArray = technology.split(',').map(tech => tech.trim()).filter(tech => tech.length > 0);
    }

    let documentData;
    if (req.file) {
      const ext = path.extname(req.file.originalname).toLowerCase();
      const fileType = ext === '.pdf' ? 'pdf' : 'docx';
      const mimeType =
        fileType === 'pdf'
          ? 'application/pdf'
          : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

      documentData = {
        filename: req.file.filename,
        originalName: req.file.originalname,
        mimeType,
        size: req.file.size,
        fileType
      };
    }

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
  } catch (error) {
    if (req.file) {
      removeStoredFile(req.file.filename);
    }
    next(error);
  }
};


exports.checkSimilarity = async (req, res, next) => {
  try {
    const { title, description, excludeId, threshold } = req.body;
    const report = await analyzeProjectSimilarity({
      title,
      description,
      excludeId: excludeId || null,
      threshold
    });

    res.status(200).json({
      success: true,
      data: report
    });
  } catch (error) {
    next(error);
  }
};


exports.recheckProjectSimilarity = async (req, res, next) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({
        success: false,
        message: 'Project not found'
      });
    }

    const report = await analyzeProjectSimilarity({
      title: project.title,
      description: project.description,
      excludeId: project._id,
      threshold: req.body?.threshold
    });

    project.similarityReport = {
      maxScore: report.maxScore,
      maxPercent: report.maxPercent,
      isFlagged: report.isFlagged,
      threshold: report.threshold,
      checkedAt: report.checkedAt,
      matches: report.matches.map((m) => ({
        projectId: m.projectId,
        title: m.title,
        department: m.department,
        similarity: m.similarity,
        similarityPercent: m.similarityPercent
      }))
    };

    await project.save();

    res.status(200).json({
      success: true,
      message: 'Similarity analysis completed',
      data: project.similarityReport
    });
  } catch (error) {
    next(error);
  }
};


exports.getProjectDocument = async (req, res, next) => {
  try {
    const project = await Project.findById(req.params.id);

    if (!project) {
      return res.status(404).json({
        success: false,
        message: 'Project not found'
      });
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

    const contentType =
      project.document.mimeType ||
      (project.document.fileType === 'pdf'
        ? 'application/pdf'
        : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');

    const fallbackName = (project.document.originalName || safeName).replace(/["\\]/g, '_');
    const encodedName = encodeURIComponent(project.document.originalName || safeName);

    res.setHeader('Content-Type', contentType);
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${fallbackName}"; filename*=UTF-8''${encodedName}`
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');

    return res.sendFile(filePath);
  } catch (error) {
    next(error);
  }
};


exports.reviewProject = async (req, res, next) => {
  try {
    const { marks, teacherComment } = req.body;

    if (marks === undefined || marks === null) {
      return res.status(400).json({
        success: false,
        message: 'Please provide marks'
      });
    }

    const numericMarks = Number(marks);
    if (isNaN(numericMarks) || numericMarks < 0 || numericMarks > 100) {
      return res.status(400).json({
        success: false,
        message: 'Marks must be a number between 0 and 100'
      });
    }

    const project = await Project.findById(req.params.id);

    if (!project) {
      return res.status(404).json({
        success: false,
        message: 'Project not found'
      });
    }

    project.marks = numericMarks;
    project.teacherComment = teacherComment || '';
    project.status = 'Reviewed';

    await project.save();

    res.status(200).json({
      success: true,
      message: 'Project reviewed successfully',
      data: project
    });
  } catch (error) {
    next(error);
  }
};


exports.deleteProject = async (req, res, next) => {
  try {
    const project = await Project.findById(req.params.id);

    if (!project) {
      return res.status(404).json({
        success: false,
        message: 'Project not found'
      });
    }

    // Check ownership: students can only delete their own projects, teachers can delete any project
    if (req.user.role === 'student' && project.uploadedBy.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to delete this project'
      });
    }

    if (project.document && project.document.filename) {
      removeStoredFile(project.document.filename);
    }

    await project.deleteOne();

    res.status(200).json({
      success: true,
      message: 'Project deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};


exports.getSubmittedStudents = async (req, res, next) => {
  try {
    const User = require('../models/User');

    
    const studentIds = await Project.distinct('uploadedBy');

    
    const students = await User.find({
      _id: { $in: studentIds },
      role: 'student'
    }).select('name email department');

    
    const studentsWithCount = await Promise.all(
      students.map(async (student) => {
        const count = await Project.countDocuments({ uploadedBy: student._id });
        return {
          ...student.toObject(),
          submissionCount: count
        };
      })
    );

    res.status(200).json({
      success: true,
      count: studentsWithCount.length,
      data: studentsWithCount
    });
  } catch (error) {
    next(error);
  }
};
