const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../app');
const Project = require('../models/Project');
const { connectTestDB, closeTestDB } = require('./setup');

const TARGET_LATENCY_MS = 300;
const SEED_COUNT = 250;
const ITERATIONS = 25;

const DEPARTMENTS = [
  'Computer Science',
  'Electrical Engineering',
  'Mechanical Engineering',
  'Civil Engineering',
  'Information Technology'
];

const TECH_POOLS = [
  ['Node.js', 'Express', 'MongoDB'],
  ['Python', 'PyTorch', 'FastAPI'],
  ['React', 'TypeScript', 'Tailwind'],
  ['MATLAB', 'Simulink', 'C++'],
  ['ROS2', 'OpenCV', 'Python']
];

async function seedProjects() {
  const dummyUserId = new mongoose.Types.ObjectId();
  const docs = [];

  for (let i = 0; i < SEED_COUNT; i++) {
    const dept = DEPARTMENTS[i % DEPARTMENTS.length];
    const tech = TECH_POOLS[i % TECH_POOLS.length];
    docs.push({
      title: `Research Archive Project #${i + 1}: ${i % 5 === 0 ? 'Autonomous Campus Navigation' : 'Distributed Systems Analysis'}`,
      description: `Comprehensive academic study #${i + 1} evaluating performance, scalability, and reliability in ${dept}.`,
      technology: tech,
      department: dept,
      batch: String(2022 + (i % 5)),
      year: '4th Year',
      uploadedBy: dummyUserId,
      status: 'Reviewed',
      marks: 75 + (i % 25)
    });
  }

  await Project.insertMany(docs);
}

function percentile(sortedArr, p) {
  const idx = Math.min(sortedArr.length - 1, Math.ceil((p / 100) * sortedArr.length) - 1);
  return sortedArr[idx];
}

async function measureEndpoint(label, path) {
  // Warmup
  for (let w = 0; w < 3; w++) {
    await request(app).get(path);
  }

  const timingsMs = [];
  for (let i = 0; i < ITERATIONS; i++) {
    const start = process.hrtime.bigint();
    const res = await request(app).get(path);
    const end = process.hrtime.bigint();

    if (res.status !== 200) {
      throw new Error(`Benchmark query failed for ${label}: HTTP ${res.status}`);
    }
    timingsMs.push(Number(end - start) / 1e6);
  }

  timingsMs.sort((a, b) => a - b);
  const sum = timingsMs.reduce((acc, v) => acc + v, 0);
  const avg = sum / timingsMs.length;
  const min = timingsMs[0];
  const max = timingsMs[timingsMs.length - 1];
  const p95 = percentile(timingsMs, 95);

  return {
    label,
    min: Number(min.toFixed(2)),
    avg: Number(avg.toFixed(2)),
    p95: Number(p95.toFixed(2)),
    max: Number(max.toFixed(2)),
    passed: avg < TARGET_LATENCY_MS && p95 < TARGET_LATENCY_MS
  };
}

async function runBenchmark() {
  console.log(`\n=== UniArchive Filter Latency Benchmark (Target < ${TARGET_LATENCY_MS} ms) ===`);
  console.log(`Seeding ${SEED_COUNT} reviewed projects into MongoDB...`);

  await connectTestDB();
  try {
    await seedProjects();

    const scenarios = [
      ['Unfiltered list', '/api/archive/documents'],
      ['Department filter', '/api/archive/documents?department=Computer%20Science'],
      ['Technology filter', '/api/archive/documents?technology=Node.js'],
      ['Keyword search', '/api/archive/documents?search=Autonomous'],
      [
        'Combined search+dept+tech',
        '/api/archive/documents?search=Autonomous&department=Computer%20Science&technology=Node.js'
      ]
    ];

    const results = [];
    for (const [label, url] of scenarios) {
      results.push(await measureEndpoint(label, url));
    }

    console.log(`\nResults over ${ITERATIONS} measured iterations per query:`);
    console.table(
      results.map((r) => ({
        Scenario: r.label,
        'Min (ms)': r.min,
        'Avg (ms)': r.avg,
        'P95 (ms)': r.p95,
        'Max (ms)': r.max,
        Status: r.passed ? 'PASS (<300ms)' : 'FAIL (>=300ms)'
      }))
    );

    const allPassed = results.every((r) => r.passed);
    if (!allPassed) {
      console.error(`\nBenchmark FAILED: One or more queries exceeded ${TARGET_LATENCY_MS} ms.`);
      process.exitCode = 1;
    } else {
      console.log(`\nBenchmark PASSED: All search/filter queries stayed well below ${TARGET_LATENCY_MS} ms.`);
    }
  } finally {
    await closeTestDB();
  }
}

runBenchmark().catch((err) => {
  console.error('Benchmark error:', err);
  process.exit(1);
});
