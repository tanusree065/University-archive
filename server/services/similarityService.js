const Project = require('../models/Project');

const DEFAULT_SIMILARITY_THRESHOLD = 0.4;

const STOPWORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'been', 'being', 'by', 'can',
  'could', 'did', 'do', 'does', 'done', 'for', 'from', 'had', 'has', 'have',
  'he', 'her', 'here', 'hers', 'him', 'his', 'how', 'i', 'if', 'in', 'into',
  'is', 'it', 'its', 'just', 'may', 'me', 'might', 'more', 'most', 'my',
  'no', 'nor', 'not', 'of', 'on', 'or', 'our', 'ours', 'out', 'over',
  'shall', 'she', 'should', 'so', 'some', 'such', 'than', 'that', 'the',
  'their', 'theirs', 'them', 'then', 'there', 'these', 'they', 'this',
  'those', 'through', 'to', 'too', 'under', 'up', 'use', 'used', 'using',
  'very', 'was', 'we', 'were', 'what', 'when', 'where', 'which', 'while',
  'who', 'whom', 'why', 'will', 'with', 'would', 'you', 'your', 'yours'
]);

/**
 * Resolves the similarity threshold from argument, env var, or default (0.4).
 */
function getSimilarityThreshold(overrideThreshold) {
  if (overrideThreshold !== undefined && overrideThreshold !== null && overrideThreshold !== '') {
    const parsed = Number(overrideThreshold);
    if (!Number.isNaN(parsed) && parsed > 0 && parsed <= 1) {
      return parsed;
    }
  }
  const envVal = Number(process.env.SIMILARITY_THRESHOLD);
  if (!Number.isNaN(envVal) && envVal > 0 && envVal <= 1) {
    return envVal;
  }
  return DEFAULT_SIMILARITY_THRESHOLD;
}

/**
 * Normalizes and tokenizes text into meaningful lowercase terms.
 */
function tokenize(text) {
  if (!text || typeof text !== 'string') return [];
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 2 && !STOPWORDS.has(token));
}

/**
 * Computes normalized Term Frequency (TF) map for a token array.
 */
function computeTF(tokens) {
  const tf = new Map();
  if (tokens.length === 0) return tf;
  for (const token of tokens) {
    tf.set(token, (tf.get(token) || 0) + 1);
  }
  const total = tokens.length;
  for (const [term, count] of tf.entries()) {
    tf.set(term, count / total);
  }
  return tf;
}

/**
 * Computes smooth Inverse Document Frequency (IDF) across a corpus of token arrays.
 * IDF(t) = ln((N + 1) / (df(t) + 1)) + 1
 */
function computeIDF(corpusTokens) {
  const df = new Map();
  const totalDocs = corpusTokens.length;

  for (const tokens of corpusTokens) {
    const uniqueTerms = new Set(tokens);
    for (const term of uniqueTerms) {
      df.set(term, (df.get(term) || 0) + 1);
    }
  }

  const idf = new Map();
  for (const [term, docFreq] of df.entries()) {
    idf.set(term, Math.log((totalDocs + 1) / (docFreq + 1)) + 1);
  }
  return idf;
}

/**
 * Builds a sparse TF-IDF vector (Map<term, weight>) for a document.
 */
function buildTFIDFVector(tokens, idf) {
  const tf = computeTF(tokens);
  const vector = new Map();
  for (const [term, tfVal] of tf.entries()) {
    const idfVal = idf.get(term) || 1;
    vector.set(term, tfVal * idfVal);
  }
  return vector;
}

/**
 * Computes Cosine Similarity between two sparse TF-IDF vectors.
 */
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

/**
 * Compares a candidate { title, description } against existing projects in MongoDB
 * using TF-IDF and Cosine Similarity.
 */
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

module.exports = {
  tokenize,
  computeTF,
  computeIDF,
  buildTFIDFVector,
  cosineSimilarity,
  getSimilarityThreshold,
  analyzeProjectSimilarity
};
