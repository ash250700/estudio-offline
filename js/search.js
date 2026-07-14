// search.js — trocea el texto en fragmentos, los indexa (embeddings) y
// busca los fragmentos más relevantes para una pregunta.

const CHUNK_MAX_WORDS = 220;
const CHUNK_OVERLAP_WORDS = 40;

function extractPages(fullText) {
  const regex = /\[Página (\d+)\]\n([\s\S]*?)(?=\n\n\[Página \d+\]|$)/g;
  const pages = [];
  let match;
  while ((match = regex.exec(fullText)) !== null) {
    pages.push({ page: parseInt(match[1], 10), text: match[2].trim() });
  }
  if (pages.length === 0) {
    pages.push({ page: null, text: fullText.trim() });
  }
  return pages;
}

function chunkPageText(text) {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  if (words.length <= CHUNK_MAX_WORDS) return [text];

  const chunks = [];
  let start = 0;
  while (start < words.length) {
    const end = Math.min(start + CHUNK_MAX_WORDS, words.length);
    chunks.push(words.slice(start, end).join(' '));
    if (end === words.length) break;
    start = end - CHUNK_OVERLAP_WORDS;
  }
  return chunks;
}

const CHUNK_MIN_WORDS = 30;

function mergeShortChunks(chunks) {
  const merged = [];
  let buffer = null;

  for (const c of chunks) {
    if (buffer) {
      buffer.text = `${buffer.text}\n${c.text}`;
      const wc = buffer.text.split(/\s+/).filter(Boolean).length;
      if (wc >= CHUNK_MIN_WORDS) {
        merged.push(buffer);
        buffer = null;
      }
      continue;
    }

    const wc = c.text.split(/\s+/).filter(Boolean).length;
    if (wc < CHUNK_MIN_WORDS) {
      buffer = { ...c };
    } else {
      merged.push(c);
    }
  }

  if (buffer) {
    if (merged.length > 0) {
      merged[merged.length - 1].text = `${merged[merged.length - 1].text}\n${buffer.text}`;
    } else {
      merged.push(buffer);
    }
  }

  return merged;
}

function buildChunks(fullText) {
  const pages = extractPages(fullText);
  const chunks = [];
  for (const p of pages) {
    const pieces = chunkPageText(p.text);
    for (const piece of pieces) {
      if (piece.trim().length < 5) continue;
      chunks.push({ page: p.page, text: piece });
    }
  }
  return mergeShortChunks(chunks);
}

async function indexDocument(doc, onProgress) {
  await Storage.deleteChunksByFolder(doc.folderId);
  const rawChunks = buildChunks(doc.fullText);

  for (let i = 0; i < rawChunks.length; i++) {
    if (onProgress) onProgress(i + 1, rawChunks.length);
    const embedding = await embedText(rawChunks[i].text);
    await Storage.saveChunk({
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + i,
      folderId: doc.folderId,
      docId: doc.id,
      docName: doc.name,
      page: rawChunks[i].page,
      text: rawChunks[i].text,
      embedding,
    });
  }

  return rawChunks.length;
}

function cosineSimilarity(a, b) {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB) + 1e-8);
}

async function searchFolder(folderId, questionText, topK = 4) {
  const questionEmbedding = await embedText(questionText);
  const chunks = await Storage.listChunksByFolder(folderId);

  const scored = chunks.map((c) => ({
    ...c,
    score: cosineSimilarity(c.embedding, questionEmbedding),
  }));

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK);
}

window.SemanticSearch = { indexDocument, searchFolder, buildChunks };
