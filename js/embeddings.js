// embeddings.js — genera vectores (embeddings) de texto, localmente en el
// navegador, usando transformers.js con un modelo pequeño (all-MiniLM-L6-v2).
// La primera llamada descarga el modelo (~90MB) y lo deja cacheado por el
// navegador; las siguientes son rápidas.

let extractorPromise = null;

async function ensureExtractor(onProgress) {
  if (!extractorPromise) {
    extractorPromise = (async () => {
      const { pipeline, env } = await import('https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2');
      env.allowLocalModels = false;
      const extractor = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', {
        progress_callback: (data) => {
          if (onProgress && data.status === 'progress') {
            onProgress(Math.round(data.progress || 0));
          }
        },
      });
      return extractor;
    })();
  }
  return extractorPromise;
}

async function embedText(text, onProgress) {
  const extractor = await ensureExtractor(onProgress);
  const output = await extractor(text, { pooling: 'mean', normalize: true });
  return Array.from(output.data);
}

window.embedText = embedText;
