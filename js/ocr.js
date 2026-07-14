// ocr.js — lee texto de una imagen usando Tesseract.js (OCR)
// onProgress(0..1) es opcional, para mostrar una barra de avance

async function extractTextFromImage(file, onProgress) {
  const { data } = await Tesseract.recognize(file, 'spa', {
    logger: (m) => {
      if (onProgress && m.status === 'recognizing text') {
        onProgress(m.progress);
      }
    },
  });

  return {
    fullText: data.text.trim(),
  };
}

window.extractTextFromImage = extractTextFromImage;
