// pdf-extract.js — extrae el texto de un PDF usando pdf.js
// Si una página tiene muy poco texto real (normalmente porque es una
// diapositiva o un diagrama guardado como imagen dentro del PDF), se
// renderiza esa página como imagen y se le pasa OCR de refuerzo.
// onProgress(paginaActual, totalPaginas, etapa) es opcional

const MIN_WORDS_BEFORE_OCR = 40;

async function extractTextFromPDF(file, onProgress) {
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

  let fullText = '';
  const pageTexts = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    let pageText = content.items.map((it) => it.str).join(' ').trim();

    const wordCount = pageText.split(/\s+/).filter(Boolean).length;
    if (wordCount < MIN_WORDS_BEFORE_OCR) {
      if (onProgress) onProgress(i, pdf.numPages, 'leyendo imagen/diagrama de la página');
      try {
        const ocrText = await ocrPdfPage(page);
        if (ocrText) {
          pageText = pageText ? `${pageText}\n${ocrText}` : ocrText;
        } else {
          pageText = pageText
            ? `${pageText}\n[Aviso: el OCR se ejecutó en esta página pero no encontró texto legible]`
            : '[Aviso: el OCR se ejecutó en esta página pero no encontró texto legible]';
        }
      } catch (err) {
        console.warn(`OCR de refuerzo falló en la página ${i}:`, err);
        pageText = pageText
          ? `${pageText}\n[Aviso: el OCR de refuerzo de esta página falló — ${err.message}]`
          : `[Aviso: el OCR de refuerzo de esta página falló — ${err.message}]`;
      }
    }

    pageTexts.push(pageText);
    fullText += `\n\n[Página ${i}]\n${pageText}`;
    if (onProgress) onProgress(i, pdf.numPages);
  }

  return {
    fullText: fullText.trim(),
    pageTexts,
    numPages: pdf.numPages,
  };
}

async function ocrPdfPage(page) {
  const viewport = page.getViewport({ scale: 2 });
  const canvas = document.createElement('canvas');
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport }).promise;

  const { data } = await Tesseract.recognize(canvas, 'spa');
  return data.text.trim();
}

window.extractTextFromPDF = extractTextFromPDF;

