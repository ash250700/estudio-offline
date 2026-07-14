// llm.js — modelo de lenguaje local (WebLLM) que lee los fragmentos
// recuperados por la búsqueda semántica y redacta una respuesta.
// Requiere WebGPU (Chrome/Edge actualizados en PC, Safari 18+ en iPhone
// reciente). La primera vez descarga el modelo (~2GB) y queda cacheado
// por el navegador; después funciona sin conexión.

const MODEL_XL = 'Llama-3.1-8B-Instruct-q4f16_1-MLC';
const MODEL_PRIMARY = 'Llama-3.2-3B-Instruct-q4f16_1-MLC';
const MODEL_FALLBACK = 'Llama-3.2-1B-Instruct-q4f16_1-MLC';
const MODEL_TINY = 'SmolLM2-360M-Instruct-q4f16_1-MLC';
const WEBLLM_VERSION = '0.2.84';
const PREFERRED_MODEL_KEY = 'estudio-offline-preferred-model';

function isMobileDevice() {
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
}

// En móvil nos saltamos directamente los modelos grandes (no van a caber,
// y descargar varios GB para nada gasta datos y batería sin necesidad).
const MODEL_CHAIN = isMobileDevice()
  ? [MODEL_FALLBACK, MODEL_TINY]
  : [MODEL_XL, MODEL_PRIMARY, MODEL_FALLBACK, MODEL_TINY];

let enginePromise = null;
let activeModelId = null;

function getPreferredModel() {
  try {
    return localStorage.getItem(PREFERRED_MODEL_KEY) || null;
  } catch {
    return null;
  }
}

function setPreferredModel(modelId) {
  try {
    localStorage.setItem(PREFERRED_MODEL_KEY, modelId);
  } catch {
    // si el navegador bloquea localStorage, simplemente no se recuerda
  }
}

function isWebGPUSupported() {
  return typeof navigator !== 'undefined' && !!navigator.gpu;
}

async function loadModel(modelId, onProgress) {
  const webllm = await import(`https://esm.run/@mlc-ai/web-llm@${WEBLLM_VERSION}`);
  const engine = new webllm.MLCEngine();
  engine.setInitProgressCallback((report) => {
    if (onProgress) onProgress(report);
  });

  // Si reload() no lanza un error, el modelo se cargó correctamente.
  await engine.reload(modelId);
  return engine;
}

async function ensureEngine(onProgress) {
  if (!isWebGPUSupported()) {
    throw new Error(
      'Este navegador no soporta WebGPU, necesario para el modelo local. ' +
      'Prueba con Chrome o Edge actualizados en el PC, o Safari 18+ en un iPhone reciente.'
    );
  }

  if (!enginePromise) {
    enginePromise = (async () => {
      const remembered = getPreferredModel();

      if (remembered) {
        // ya sabemos qué modelo funciona en este dispositivo: vamos directos
        const engine = await loadModel(remembered, onProgress);
        activeModelId = remembered;
        return engine;
      }

      let lastError = null;
      for (const modelId of MODEL_CHAIN) {
        try {
          if (onProgress && modelId !== MODEL_CHAIN[0]) {
            onProgress({ text: `El modelo anterior no cabe en este dispositivo, probando uno más ligero (${modelId})...`, progress: 0 });
          }
          const engine = await loadModel(modelId, onProgress);
          activeModelId = modelId;
          setPreferredModel(modelId);
          return engine;
        } catch (err) {
          console.warn(`Fallo cargando ${modelId}:`, err);
          lastError = err;
        }
      }
      throw lastError || new Error('No se pudo cargar ningún modelo local.');
    })().catch((err) => {
      enginePromise = null; // permitir reintentar en el siguiente click
      throw err;
    });
  }

  return enginePromise;
}

function buildMessages(question, fragments) {
  const hasRelevantContext = fragments && fragments.length > 0;

  const context = hasRelevantContext
    ? fragments
        .map((f, i) => {
          const loc = f.page ? `página ${f.page}` : 'el documento';
          return `Fragmento ${i + 1} (${loc}):\n${f.text}`;
        })
        .join('\n\n')
    : null;

  const userContent = hasRelevantContext
    ? `Fragmentos del documento:\n\n${context}\n\nPregunta: ${question}`
    : `(No hay fragmentos del documento relacionados con esta pregunta — ` +
      `trátala como pregunta general, según la REGLA 1.)\n\nPregunta: ${question}`;

  return [
    {
      role: 'system',
      content:
        'Eres Leto, el asistente de estudio de esta app (slogan: "listo ' +
        'para cualquier reto"), corriendo localmente en el dispositivo, ' +
        'sin conexión tras la descarga inicial.\n\n' +
        'Si abajo hay fragmentos del documento: responde SOLO con lo que ' +
        'digan, en tus propias palabras y en español, citando el dato ' +
        'exacto (número, rango, categoría); si no aparece, dilo en vez de ' +
        'inventar.\n\n' +
        'Si NO hay fragmentos: es una pregunta general (charla, cultura ' +
        'general, matemáticas, o sobre ti mismo) — respóndela directamente ' +
        'con tu propio conocimiento, sin explicar tu razonamiento. Resuelve ' +
        'siempre las operaciones matemáticas. Ante preguntas personales sin ' +
        'dato fijo (tu edad, si duermes...) contesta con una frase graciosa ' +
        'y corta.\n\n' +
        'Respeta la longitud que te pidan (líneas, palabras, "resumen ' +
        'corto"...); si no dicen nada, sé breve.',
    },
    {
      role: 'user',
      content: userContent,
    },
  ];
}

async function generateAnswer(question, fragments, onToken, onProgress) {
  const engine = await ensureEngine(onProgress);
  const messages = buildMessages(question, fragments);

  const stream = await engine.chat.completions.create({
    messages,
    temperature: 0.3,
    max_tokens: 1500,
    stream: true,
  });

  let full = '';
  for await (const chunk of stream) {
    const piece = chunk.choices?.[0]?.delta?.content || '';
    if (piece) {
      full += piece;
      if (onToken) onToken(full);
    }
  }
  return full;
}

function getActiveModel() {
  return activeModelId;
}

window.LocalLLM = {
  ensureEngine,
  generateAnswer,
  isWebGPUSupported,
  getActiveModel,
  MODEL_XL,
  MODEL_PRIMARY,
  MODEL_FALLBACK,
  MODEL_TINY,
};
