// app.js — pega la interfaz con el almacenamiento y la extracción de texto

let currentFolderId = null;

const el = {
  folderList: document.getElementById('folder-list'),
  newFolderBtn: document.getElementById('new-folder-btn'),
  main: document.getElementById('main-panel'),
  emptyState: document.getElementById('empty-state'),
  exportBtn: document.getElementById('export-btn'),
  importInput: document.getElementById('import-input'),
};

async function init() {
  await renderFolderList();
  el.newFolderBtn.addEventListener('click', onCreateFolder);
  el.exportBtn.addEventListener('click', onExportAll);
  el.importInput.addEventListener('change', onImportFile);
}

async function onExportAll() {
  const data = await Storage.exportAll();
  if (data.folders.length === 0) {
    alert('No hay nada que exportar todavía.');
    return;
  }
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const date = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `leto-datos-${date}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

async function onImportFile(e) {
  const file = e.target.files[0];
  if (!file) return;

  try {
    const text = await file.text();
    const data = JSON.parse(text);
    const count = await Storage.importAll(data);
    alert(`Importado correctamente: ${count} carpeta(s) añadida(s).`);
    await renderFolderList();
  } catch (err) {
    alert(`No se pudo importar el archivo: ${err.message}`);
  } finally {
    e.target.value = '';
  }
}

async function onCreateFolder() {
  const name = prompt('Nombre de la carpeta (ej. Laboreo, Mineralogía...)');
  if (!name || !name.trim()) return;
  const folder = await Storage.createFolder(name);
  await renderFolderList();
  selectFolder(folder.id);
}

const FOLDER_COLORS = ['#3b6d4f', '#9c3b2e', '#c9862c', '#2c5f9c', '#7a3b9c', '#2c8a7a', '#6b6a62'];

let openMenuFolderId = null;

async function renderFolderList() {
  const folders = await Storage.listFolders();
  folders.sort((a, b) => {
    if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1;
    return a.createdAt - b.createdAt;
  });
  el.folderList.innerHTML = '';

  if (folders.length === 0) {
    const li = document.createElement('li');
    li.className = 'folder-hint';
    li.textContent = 'Aún no tienes carpetas. Crea una para empezar.';
    el.folderList.appendChild(li);
  }

  for (const folder of folders) {
    const li = document.createElement('li');
    li.className = 'folder-item' + (folder.id === currentFolderId ? ' active' : '');
    li.dataset.id = folder.id;

    if (folder.color) {
      li.style.borderLeft = `4px solid ${folder.color}`;
      li.style.background = hexToRgba(folder.color, 0.14);
    } else {
      li.style.borderLeft = '4px solid transparent';
    }

    const nameSpan = document.createElement('span');
    nameSpan.className = 'folder-name';
    nameSpan.textContent = (folder.pinned ? '📌 ' : '') + folder.name;
    nameSpan.addEventListener('click', () => selectFolder(folder.id));

    const menuBtn = document.createElement('button');
    menuBtn.className = 'folder-menu-btn';
    menuBtn.textContent = '⋮';
    menuBtn.title = 'Opciones de la carpeta';
    menuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openMenuFolderId = openMenuFolderId === folder.id ? null : folder.id;
      renderFolderList();
    });

    const delBtn = document.createElement('button');
    delBtn.className = 'folder-delete';
    delBtn.textContent = '✕';
    delBtn.title = 'Eliminar carpeta';
    delBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!confirm(`¿Eliminar la carpeta "${folder.name}" y su contenido?`)) return;
      await Storage.deleteFolder(folder.id);
      if (currentFolderId === folder.id) {
        currentFolderId = null;
        showEmptyState();
      }
      await renderFolderList();
    });

    li.appendChild(nameSpan);
    li.appendChild(menuBtn);
    li.appendChild(delBtn);
    el.folderList.appendChild(li);

    if (openMenuFolderId === folder.id) {
      el.folderList.appendChild(buildFolderMenu(folder));
    }
  }
}

function hexToRgba(hex, alpha) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function buildFolderMenu(folder) {
  const menu = document.createElement('li');
  menu.className = 'folder-menu';

  const renameRow = document.createElement('div');
  renameRow.className = 'folder-menu-row';
  const nameInput = document.createElement('input');
  nameInput.type = 'text';
  nameInput.className = 'folder-rename-input';
  nameInput.value = folder.name;
  const saveBtn = document.createElement('button');
  saveBtn.className = 'btn-secondary';
  saveBtn.textContent = 'Guardar';
  saveBtn.addEventListener('click', async () => {
    const newName = nameInput.value.trim();
    if (!newName) return;
    folder.name = newName;
    await Storage.saveFolder(folder);
    await renderFolderList();
    if (currentFolderId === folder.id) await renderMainPanel();
  });
  renameRow.appendChild(nameInput);
  renameRow.appendChild(saveBtn);

  const pinBtn = document.createElement('button');
  pinBtn.className = 'btn-secondary folder-menu-full';
  pinBtn.textContent = folder.pinned ? '📌 Quitar de fijadas' : '📌 Fijar arriba';
  pinBtn.addEventListener('click', async () => {
    folder.pinned = !folder.pinned;
    await Storage.saveFolder(folder);
    await renderFolderList();
  });

  const colorRow = document.createElement('div');
  colorRow.className = 'folder-color-row';
  FOLDER_COLORS.forEach((color) => {
    const swatch = document.createElement('button');
    swatch.className = 'folder-color-swatch' + (folder.color === color ? ' selected' : '');
    swatch.style.background = color;
    swatch.title = 'Elegir este color';
    swatch.addEventListener('click', async () => {
      folder.color = folder.color === color ? null : color;
      await Storage.saveFolder(folder);
      await renderFolderList();
    });
    colorRow.appendChild(swatch);
  });

  menu.appendChild(renameRow);
  menu.appendChild(pinBtn);
  menu.appendChild(colorRow);
  return menu;
}

function showEmptyState() {
  el.emptyState.hidden = false;
  el.main.hidden = true;
}

async function selectFolder(folderId) {
  currentFolderId = folderId;
  await renderFolderList();
  await renderMainPanel();
}

async function renderMainPanel() {
  el.emptyState.hidden = true;
  el.main.hidden = false;

  const folders = await Storage.listFolders();
  const folder = folders.find((f) => f.id === currentFolderId);
  const doc = await Storage.getDocumentByFolder(currentFolderId);

  el.main.innerHTML = '';

  const title = document.createElement('h2');
  title.textContent = folder.name;
  if (folder.color) {
    title.style.borderBottom = `3px solid ${folder.color}`;
    title.style.paddingBottom = '8px';
    title.style.display = 'inline-block';
  }
  el.main.appendChild(title);

  if (!doc || doc.status === 'error') {
    el.main.appendChild(buildUploadZone());
    if (doc && doc.status === 'error') {
      const err = document.createElement('p');
      err.className = 'status-error';
      err.textContent = `No se pudo procesar el archivo anterior: ${doc.error || 'error desconocido'}`;
      el.main.appendChild(err);
    }
    return;
  }

  el.main.appendChild(buildDocumentCard(doc));

  if (doc.status === 'listo' && !doc.indexStatus) {
    // documento de una prueba anterior a la Fase 3: indexar ahora
    doc.indexStatus = 'indexando';
    await Storage.saveDocument(doc);
    SemanticSearch.indexDocument(doc, (actual, total) => {
      updateStatusLabel(`Indexando... generando índice de búsqueda ${actual}/${total}`);
    }).then(async (totalChunks) => {
      doc.indexStatus = 'listo';
      doc.chunkCount = totalChunks;
      await Storage.saveDocument(doc);
      await renderMainPanel();
    });
    return;
  }

  if (doc.status === 'listo' && doc.indexStatus === 'listo') {
    el.main.appendChild(buildQuestionPanel());
  }
}

function buildQuestionPanel() {
  const wrap = document.createElement('div');
  wrap.className = 'question-panel';

  wrap.innerHTML = `
    <h3>Preguntar</h3>
    <textarea id="question-text" class="question-textarea"
      placeholder="Escribe tu pregunta, o adjunta una foto de la pregunta abajo..."></textarea>
    <div class="question-actions">
      <label class="btn-secondary photo-question-label">
        Adjuntar foto(s) de la pregunta
        <input type="file" id="question-photo-input" accept="image/*" multiple hidden>
      </label>
      <button id="ask-btn" class="btn-primary">Buscar respuesta</button>
    </div>
    <div id="question-ocr-status" class="question-ocr-status" hidden></div>
    <div id="question-result" class="question-result" hidden></div>
    <p class="model-disclaimer">
      ⚠️ El modelo que redacta es pequeño y corre en tu dispositivo — puede
      equivocarse en cualquier tipo de dato, incluida cultura general básica
      (capitales, fechas...), y sobre todo con números, rangos o
      clasificaciones del documento. No te fíes a ciegas de ningún dato
      importante (exámenes incluidos): comprueba el fragmento original en
      "Ver fragmentos usados como fuente", o verifica por tu cuenta si es
      cultura general.
      <button id="forget-model-btn" class="forget-model-btn">Olvidar modelo detectado y volver a probar</button>
    </p>
    <div id="history-section" class="history-section"></div>
  `;

  const historySection = wrap.querySelector('#history-section');
  const folderIdForHistory = currentFolderId;
  renderHistoryList(historySection, folderIdForHistory);

  const forgetModelBtn = wrap.querySelector('#forget-model-btn');
  forgetModelBtn.addEventListener('click', (e) => {
    e.preventDefault();
    try {
      localStorage.removeItem('estudio-offline-preferred-model');
    } catch {}
    alert('Listo. La próxima pregunta volverá a probar desde el modelo más grande.');
  });
  const photoInput = wrap.querySelector('#question-photo-input');
  const textarea = wrap.querySelector('#question-text');
  const ocrStatus = wrap.querySelector('#question-ocr-status');
  const askBtn = wrap.querySelector('#ask-btn');
  const resultBox = wrap.querySelector('#question-result');

  photoInput.addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    ocrStatus.hidden = false;
    ocrStatus.textContent = `Leyendo ${files.length > 1 ? 'las fotos' : 'la foto'} de la pregunta...`;

    const texts = [];
    for (let i = 0; i < files.length; i++) {
      ocrStatus.textContent = `Leyendo foto ${i + 1}/${files.length}...`;
      try {
        const { fullText } = await extractTextFromImage(files[i], (progress) => {
          ocrStatus.textContent = `Leyendo foto ${i + 1}/${files.length}... ${Math.round(progress * 100)}%`;
        });
        texts.push(fullText);
      } catch (err) {
        texts.push(`[No se pudo leer la foto ${i + 1}: ${err.message}]`);
      }
    }

    ocrStatus.hidden = true;
    const combined = texts.filter(Boolean).join('\n\n');
    textarea.value = textarea.value ? `${textarea.value}\n\n${combined}` : combined;
  });

  askBtn.addEventListener('click', async () => {
    const question = textarea.value.trim();
    if (!question) {
      alert('Escribe una pregunta o adjunta una foto primero.');
      return;
    }

    resultBox.hidden = false;
    resultBox.innerHTML = '<p class="result-pending">Buscando en el documento...</p>';
    askBtn.disabled = true;

    try {
      const matches = await SemanticSearch.searchFolder(currentFolderId, question, 4);

      if (matches.length === 0) {
        resultBox.innerHTML = '<p class="result-pending">No hay nada indexado todavía en esta carpeta.</p>';
        return;
      }

      const RELEVANCE_THRESHOLD = 0.35;
      const isRelevant = matches[0] && matches[0].score >= RELEVANCE_THRESHOLD;
      const contextForModel = isRelevant ? matches : [];

      const sourcesHtml = matches.map((m) => {
        const pageLabel = m.page ? `Página ${m.page}` : 'Documento';
        const pct = Math.round(m.score * 100);
        return `
          <div class="match-item">
            <div class="match-meta">${escapeHtml(pageLabel)} · relevancia ${pct}%</div>
            <div class="match-text">${escapeHtml(m.text)}</div>
          </div>
        `;
      }).join('');

      resultBox.innerHTML = `
        <div id="answer-box" class="answer-box">
          <p class="result-pending">Preparando el modelo local...</p>
        </div>
        <details class="sources-details">
          <summary>${isRelevant ? 'Ver fragmentos usados como fuente' : 'Ver fragmentos encontrados (poco relevantes, no usados)'}</summary>
          ${sourcesHtml}
        </details>
      `;

      const answerBox = resultBox.querySelector('#answer-box');

      try {
        const answer = await LocalLLM.generateAnswer(
          question,
          contextForModel,
          (partial) => {
            answerBox.innerHTML = `<div class="answer-text">${escapeHtml(partial)}</div>`;
          },
          (report) => {
            const pct = report.progress ? Math.round(report.progress * 100) : null;
            answerBox.innerHTML = `<p class="result-pending">${escapeHtml(report.text || 'Descargando/preparando el modelo local...')}${pct !== null ? ` (${pct}%)` : ''}</p>`;
          }
        );

        answerBox.innerHTML = `<div class="answer-text">${escapeHtml(answer)}</div>`;

        const modelUsed = LocalLLM.getActiveModel();
        if (modelUsed) {
          const modelNote = document.createElement('div');
          modelNote.className = 'model-note';
          const labels = {
            [LocalLLM.MODEL_XL]: 'Respondido con el modelo grande (8B) — la mejor calidad disponible en este dispositivo.',
            [LocalLLM.MODEL_PRIMARY]: 'Respondido con el modelo intermedio (3B) — el grande no cabía en este dispositivo.',
            [LocalLLM.MODEL_FALLBACK]: 'Respondido con el modelo ligero (1B).',
            [LocalLLM.MODEL_TINY]: 'Respondido con el modelo diminuto (360M) — pensado para móviles con poca memoria. La calidad es más limitada.',
          };
          modelNote.textContent = labels[modelUsed] || `Respondido con ${modelUsed}.`;
          answerBox.appendChild(modelNote);
        }

        await Storage.addHistoryEntry({
          folderId: currentFolderId,
          question,
          answer,
          sources: matches.map((m) => ({ page: m.page, text: m.text, score: m.score })),
          modelUsed: modelUsed || null,
        });
        renderHistoryList(historySection, currentFolderId);
      } catch (llmErr) {
        console.warn('No se pudo generar respuesta con el modelo local, mostrando fragmentos en crudo:', llmErr);
        answerBox.innerHTML = `
          <p class="result-note">
            Este dispositivo no puede ejecutar el modelo que redacta la respuesta
            (${escapeHtml(llmErr.message)}). Aquí tienes los fragmentos más relevantes
            del documento en su lugar:
          </p>
        `;
        const details = resultBox.querySelector('.sources-details');
        if (details) details.open = true;

        await Storage.addHistoryEntry({
          folderId: currentFolderId,
          question,
          answer: null,
          sources: matches.map((m) => ({ page: m.page, text: m.text, score: m.score })),
          modelUsed: null,
        });
        renderHistoryList(historySection, currentFolderId);
      }
    } catch (err) {
      resultBox.innerHTML = `
        <p class="status-error">${escapeHtml(err.message)}</p>
        <p class="status-error">Si el error menciona el modelo o WebGPU, cierra esta pestaña
        del todo, ábrela de nuevo y prueba otra vez — reintentar varias veces seguidas en la
        misma pestaña puede dejar la conexión con la tarjeta gráfica en mal estado.</p>
      `;
    } finally {
      askBtn.disabled = false;
    }
  });

  return wrap;
}

async function renderHistoryList(container, folderId) {
  const items = await Storage.listHistoryByFolder(folderId);

  if (items.length === 0) {
    container.innerHTML = '';
    return;
  }

  const entriesHtml = items.map((item) => {
    const date = new Date(item.createdAt).toLocaleString('es-ES', {
      day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit',
    });
    const answerHtml = item.answer
      ? `<div class="history-answer">${escapeHtml(item.answer)}</div>`
      : `<div class="history-answer history-answer-note">Sin respuesta redactada (solo fragmentos, ver fuentes).</div>`;

    const sourcesHtml = (item.sources || []).map((s) => {
      const pageLabel = s.page ? `Página ${s.page}` : 'Documento';
      return `
        <div class="match-item">
          <div class="match-meta">${escapeHtml(pageLabel)}</div>
          <div class="match-text">${escapeHtml(s.text)}</div>
        </div>
      `;
    }).join('');

    return `
      <div class="history-entry" data-id="${item.id}">
        <div class="history-question"><strong>${escapeHtml(item.question)}</strong></div>
        ${answerHtml}
        <div class="history-meta">
          ${escapeHtml(date)}
          <button class="history-delete-btn" data-id="${item.id}">Borrar</button>
        </div>
        <details class="sources-details">
          <summary>Ver fragmentos usados como fuente</summary>
          ${sourcesHtml}
        </details>
      </div>
    `;
  }).join('');

  container.innerHTML = `
    <div class="history-header">
      <h3>Historial (${items.length})</h3>
      <button id="clear-history-btn" class="btn-secondary">Borrar todo el historial</button>
    </div>
    ${entriesHtml}
  `;

  container.querySelector('#clear-history-btn').addEventListener('click', async () => {
    if (!confirm('¿Borrar todo el historial de preguntas de esta carpeta?')) return;
    await Storage.clearHistoryByFolder(folderId);
    renderHistoryList(container, folderId);
  });

  container.querySelectorAll('.history-delete-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await Storage.deleteHistoryEntry(btn.dataset.id);
      renderHistoryList(container, folderId);
    });
  });
}

function buildUploadZone() {
  const wrap = document.createElement('div');
  wrap.className = 'upload-zone';

  const label = document.createElement('label');
  label.className = 'upload-label';
  label.innerHTML = `
    <span class="upload-title">Sube el documento base de esta carpeta</span>
    <span class="upload-sub">PDF o imagen (foto de apuntes, escaneo...)</span>
  `;

  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.pdf,image/*';
  input.hidden = true;
  input.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) handleFileUpload(file);
  });

  label.appendChild(input);
  wrap.appendChild(label);
  return wrap;
}

function buildDocumentCard(doc) {
  const card = document.createElement('div');
  card.className = 'doc-card';

  const status = doc.status === 'listo'
    ? (doc.indexStatus === 'listo'
        ? `Listo · ${doc.wordCount} palabras · ${doc.chunkCount || 0} fragmentos indexados`
        : `Documento leído · generando índice de búsqueda...`)
    : doc.status === 'procesando'
      ? `Procesando... ${doc.progressLabel || ''}`
      : doc.status;

  card.innerHTML = `
    <div class="doc-card-header">
      <span class="doc-icon">${doc.type === 'pdf' ? '📄' : '🖼️'}</span>
      <div>
        <div class="doc-name">${escapeHtml(doc.name)}</div>
        <div class="doc-status">${escapeHtml(status)}</div>
      </div>
    </div>
  `;

  if (doc.status === 'listo') {
    const toggleBtn = document.createElement('button');
    toggleBtn.className = 'btn-secondary';
    toggleBtn.textContent = 'Ver texto extraído';
    const preview = document.createElement('pre');
    preview.className = 'text-preview';
    preview.hidden = true;
    preview.textContent = doc.fullText;

    toggleBtn.addEventListener('click', () => {
      preview.hidden = !preview.hidden;
      toggleBtn.textContent = preview.hidden ? 'Ver texto extraído' : 'Ocultar texto extraído';
    });

    card.appendChild(toggleBtn);
    card.appendChild(preview);
  }

  if (doc.status === 'listo' && doc.indexStatus === 'listo') {
    const reindexBtn = document.createElement('button');
    reindexBtn.className = 'btn-secondary';
    reindexBtn.textContent = 'Regenerar índice de búsqueda';
    reindexBtn.addEventListener('click', async () => {
      doc.indexStatus = 'indexando';
      await Storage.saveDocument(doc);
      await renderMainPanel();
      const totalChunks = await SemanticSearch.indexDocument(doc, (actual, total) => {
        updateStatusLabel(`Indexando... generando índice de búsqueda ${actual}/${total}`);
      });
      doc.indexStatus = 'listo';
      doc.chunkCount = totalChunks;
      await Storage.saveDocument(doc);
      await renderMainPanel();
    });
    card.appendChild(reindexBtn);
  }

  const replaceBtn = document.createElement('button');
  replaceBtn.className = 'btn-danger';
  replaceBtn.textContent = 'Eliminar y sustituir documento';
  replaceBtn.addEventListener('click', async () => {
    await Storage.deleteDocument(doc.id);
    await renderMainPanel();
  });
  card.appendChild(replaceBtn);

  return card;
}

async function handleFileUpload(file) {
  const isPDF = file.type === 'application/pdf';
  const isImage = file.type.startsWith('image/');

  if (!isPDF && !isImage) {
    alert('Solo se admiten archivos PDF o imágenes.');
    return;
  }

  const existing = await Storage.getDocumentByFolder(currentFolderId);
  if (existing) await Storage.deleteDocument(existing.id);

  const doc = {
    id: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())),
    folderId: currentFolderId,
    name: file.name,
    type: isPDF ? 'pdf' : 'image',
    status: 'procesando',
    progressLabel: '',
    fullText: '',
    wordCount: 0,
    createdAt: Date.now(),
  };
  await Storage.saveDocument(doc);
  await renderMainPanel();

  try {
    let result;
    if (isPDF) {
      result = await extractTextFromPDF(file, async (pagina, total, etapa) => {
        doc.progressLabel = etapa ? `página ${pagina}/${total} · ${etapa}` : `página ${pagina}/${total}`;
        await Storage.saveDocument(doc);
        updateStatusLabel(doc.progressLabel);
      });
    } else {
      result = await extractTextFromImage(file, async (progress) => {
        doc.progressLabel = `${Math.round(progress * 100)}%`;
        await Storage.saveDocument(doc);
        updateStatusLabel(doc.progressLabel);
      });
    }

    doc.fullText = result.fullText;
    doc.wordCount = result.fullText.split(/\s+/).filter(Boolean).length;
    doc.status = 'listo';
    doc.indexStatus = 'indexando';
    await Storage.saveDocument(doc);
    await renderMainPanel();

    const totalChunks = await SemanticSearch.indexDocument(doc, async (actual, total) => {
      doc.progressLabel = `generando índice de búsqueda ${actual}/${total}`;
      updateStatusLabel(`Indexando... ${doc.progressLabel}`);
    });

    doc.indexStatus = 'listo';
    doc.chunkCount = totalChunks;
  } catch (err) {
    console.error(err);
    doc.status = 'error';
    doc.error = err.message;
  }

  await Storage.saveDocument(doc);
  await renderMainPanel();
}

function updateStatusLabel(text) {
  const statusEl = document.querySelector('.doc-status');
  if (statusEl) statusEl.textContent = `Procesando... ${text}`;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

init();
