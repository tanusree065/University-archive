const fs = require('fs');
const path = require('path');
const request = require('supertest');
const app = require('../app');
const { uploadsDir } = require('../middleware/upload');
const { connectTestDB, clearTestDB, closeTestDB } = require('./setup');

describe('Archive Routes (/api/archive)', () => {
  let studentToken;
  let otherStudentToken;
  let teacherToken;

  beforeAll(async () => {
    await connectTestDB();
  });

  beforeEach(async () => {
    const s1 = await request(app).post('/api/auth/register').send({
      name: 'Alice Student',
      email: 'alice@uni.edu',
      password: 'password123',
      role: 'student',
      department: 'Computer Science'
    });
    studentToken = s1.body.token;

    const s2 = await request(app).post('/api/auth/register').send({
      name: 'Bob Student',
      email: 'bob@uni.edu',
      password: 'password123',
      role: 'student',
      department: 'Electrical Engineering'
    });
    otherStudentToken = s2.body.token;

    const t1 = await request(app).post('/api/auth/register').send({
      name: 'Dr. Smith',
      email: 'smith@uni.edu',
      password: 'password123',
      role: 'teacher',
      department: 'Computer Science'
    });
    teacherToken = t1.body.token;
  });

  afterEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await closeTestDB();
  });

  describe('Project Submission & File Upload', () => {
    it('blocks unauthenticated uploads with 401 and teacher uploads with 403', async () => {
      const payload = {
        title: 'Smart Grid Optimizer',
        description: 'Optimizing microgrid power distribution.',
        technology: 'Python, TensorFlow',
        department: 'Electrical Engineering',
        batch: '2026',
        year: '4th Year'
      };

      const unauthRes = await request(app).post('/api/archive/upload').send(payload);
      expect(unauthRes.status).toBe(401);

      const teacherRes = await request(app)
        .post('/api/archive/upload')
        .set('Authorization', `Bearer ${teacherToken}`)
        .send(payload);
      expect(teacherRes.status).toBe(403);
    });

    it('allows student JSON project upload and defaults status to Pending', async () => {
      const res = await request(app)
        .post('/api/archive/upload')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          title: 'Campus Wayfinding App',
          description: 'Indoor navigation for university buildings using BLE beacons.',
          technology: 'Node.js, Express, MongoDB',
          department: 'Computer Science',
          batch: '2026',
          year: '4th Year',
          githubLink: 'https://github.com/alice/wayfinding'
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('Pending');
      expect(res.body.data.technology).toEqual(['Node.js', 'Express', 'MongoDB']);
      expect(res.body.data.similarityReport).toBeDefined();
    });

    it('uploads a .pdf document, serves it securely based on RBAC, and cleans up on delete', async () => {
      const pdfBuffer = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');

      const uploadRes = await request(app)
        .post('/api/archive/upload')
        .set('Authorization', `Bearer ${studentToken}`)
        .field('title', 'PDF Thesis Report')
        .field('description', 'Detailed thesis PDF report on distributed consensus.')
        .field('technology', 'Go, Raft')
        .field('department', 'Computer Science')
        .field('batch', '2026')
        .field('year', '4th Year')
        .attach('document', pdfBuffer, {
          filename: 'thesis.pdf',
          contentType: 'application/pdf'
        });

      expect(uploadRes.status).toBe(201);
      expect(uploadRes.body.data.document.fileType).toBe('pdf');
      const projectId = uploadRes.body.data._id;
      const storedFilename = uploadRes.body.data.document.filename;

      // Guest cannot access pending PDF
      const guestFileRes = await request(app).get(`/api/archive/document/${projectId}/file`);
      expect(guestFileRes.status).toBe(403);

      // Teacher can access pending PDF
      const teacherFileRes = await request(app)
        .get(`/api/archive/document/${projectId}/file`)
        .set('Authorization', `Bearer ${teacherToken}`);
      expect(teacherFileRes.status).toBe(200);
      expect(teacherFileRes.headers['content-type']).toContain('application/pdf');

      // Delete project and verify file cleanup
      const delRes = await request(app)
        .delete(`/api/archive/${projectId}`)
        .set('Authorization', `Bearer ${studentToken}`);
      expect(delRes.status).toBe(200);

      await new Promise((r) => setTimeout(r, 150));
      expect(fs.existsSync(path.join(uploadsDir, storedFilename))).toBe(false);
    });

    it('rejects unsupported file extensions (.txt) with 400', async () => {
      const res = await request(app)
        .post('/api/archive/upload')
        .set('Authorization', `Bearer ${studentToken}`)
        .field('title', 'Invalid Doc')
        .field('description', 'Should fail validation.')
        .field('technology', 'Node.js')
        .field('department', 'Computer Science')
        .field('batch', '2026')
        .field('year', '4th Year')
        .attach('document', Buffer.from('plain text'), {
          filename: 'notes.txt',
          contentType: 'text/plain'
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });

  describe('Plagiarism / Similarity Detection', () => {
    it('flags near-duplicate submissions and exposes similarityReport', async () => {
      await request(app)
        .post('/api/archive/upload')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          title: 'Autonomous Campus Delivery Robot Using Computer Vision',
          description:
            'Designing an autonomous wheeled delivery robot navigating university walkways using stereo computer vision and SLAM.',
          technology: 'ROS2, Python',
          department: 'Computer Science',
          batch: '2026',
          year: '4th Year'
        });

      const checkRes = await request(app)
        .post('/api/archive/check-similarity')
        .set('Authorization', `Bearer ${otherStudentToken}`)
        .send({
          title: 'Autonomous Campus Delivery Robot with Computer Vision',
          description:
            'Building an autonomous wheeled delivery robot navigating university walkways using stereo computer vision and SLAM.'
        });

      expect(checkRes.status).toBe(200);
      expect(checkRes.body.data.isFlagged).toBe(true);
      expect(checkRes.body.data.maxPercent).toBeGreaterThanOrEqual(40);

      const dupUpload = await request(app)
        .post('/api/archive/upload')
        .set('Authorization', `Bearer ${otherStudentToken}`)
        .send({
          title: 'Autonomous Campus Delivery Robot with Computer Vision',
          description:
            'Building an autonomous wheeled delivery robot navigating university walkways using stereo computer vision and SLAM.',
          technology: 'ROS2, OpenCV',
          department: 'Electrical Engineering',
          batch: '2026',
          year: '4th Year'
        });

      expect(dupUpload.status).toBe(201);
      expect(dupUpload.body.similarityWarning).toBe(true);
      expect(dupUpload.body.data.similarityReport.isFlagged).toBe(true);
    });
  });

  describe('Search, Filter, Grading & RBAC', () => {
    let csProjectId;
    let eeProjectId;

    beforeEach(async () => {
      const p1 = await request(app)
        .post('/api/archive/upload')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          title: 'Neural Machine Translation Engine',
          description: 'Transformer-based translation for low-resource languages.',
          technology: 'Python, PyTorch',
          department: 'Computer Science',
          batch: '2026',
          year: '4th Year'
        });
      csProjectId = p1.body.data._id;

      const p2 = await request(app)
        .post('/api/archive/upload')
        .set('Authorization', `Bearer ${otherStudentToken}`)
        .send({
          title: 'Solar Microgrid Inverter',
          description: 'High-efficiency inverter control for campus solar arrays.',
          technology: 'MATLAB, Simulink',
          department: 'Electrical Engineering',
          batch: '2025',
          year: '3rd Year'
        });
      eeProjectId = p2.body.data._id;

      // Teacher reviews only the CS project
      await request(app)
        .put(`/api/archive/review/${csProjectId}`)
        .set('Authorization', `Bearer ${teacherToken}`)
        .send({ marks: 94, teacherComment: 'Excellent architecture.' });
    });

    it('enforces visibility by role (guest sees reviewed only, teacher sees all)', async () => {
      const guestRes = await request(app).get('/api/archive/documents');
      expect(guestRes.status).toBe(200);
      expect(guestRes.body.count).toBe(1);
      expect(guestRes.body.data[0]._id).toBe(csProjectId);

      const teacherRes = await request(app)
        .get('/api/archive/documents')
        .set('Authorization', `Bearer ${teacherToken}`);
      expect(teacherRes.status).toBe(200);
      expect(teacherRes.body.count).toBe(2);
    });

    it('filters projects by search, department, and technology', async () => {
      const deptRes = await request(app)
        .get('/api/archive/documents?department=Electrical%20Engineering')
        .set('Authorization', `Bearer ${teacherToken}`);
      expect(deptRes.body.count).toBe(1);
      expect(deptRes.body.data[0]._id).toBe(eeProjectId);

      const techRes = await request(app)
        .get('/api/archive/documents?technology=pytorch')
        .set('Authorization', `Bearer ${teacherToken}`);
      expect(techRes.body.count).toBe(1);
      expect(techRes.body.data[0]._id).toBe(csProjectId);

      const searchRes = await request(app)
        .get('/api/archive/documents?search=Microgrid')
        .set('Authorization', `Bearer ${teacherToken}`);
      expect(searchRes.body.count).toBe(1);
      expect(searchRes.body.data[0]._id).toBe(eeProjectId);
    });

    it('enforces RBAC on grading, student list, and project deletion', async () => {
      // Student cannot grade
      const studentGradeRes = await request(app)
        .put(`/api/archive/review/${eeProjectId}`)
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ marks: 90 });
      expect(studentGradeRes.status).toBe(403);

      // Invalid marks rejected
      const badMarksRes = await request(app)
        .put(`/api/archive/review/${eeProjectId}`)
        .set('Authorization', `Bearer ${teacherToken}`)
        .send({ marks: 150 });
      expect(badMarksRes.status).toBe(400);

      // Student cannot access /api/archive/students
      const studentListForbidden = await request(app)
        .get('/api/archive/students')
        .set('Authorization', `Bearer ${studentToken}`);
      expect(studentListForbidden.status).toBe(403);

      // Teacher can access /api/archive/students
      const studentListOk = await request(app)
        .get('/api/archive/students')
        .set('Authorization', `Bearer ${teacherToken}`);
      expect(studentListOk.status).toBe(200);
      expect(studentListOk.body.count).toBe(2);

      // Student cannot delete another student's project
      const deleteForbidden = await request(app)
        .delete(`/api/archive/${eeProjectId}`)
        .set('Authorization', `Bearer ${studentToken}`);
      expect(deleteForbidden.status).toBe(403);
    });
  });
});
