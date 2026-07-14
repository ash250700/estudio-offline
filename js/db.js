// db.js — capa de almacenamiento persistente (IndexedDB)
// Guarda carpetas (asignaturas) y el documento base de cada una.
// Todo esto vive en el propio navegador: no depende de internet.

const DB_NAME = 'estudio-offline-db';
const DB_VERSION = 2;

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (event) => {
      const db = event.target.result;

      if (!db.objectStoreNames.contains('folders')) {
        const folders = db.createObjectStore('folders', { keyPath: 'id' });
        folders.createIndex('createdAt', 'createdAt');
      }

      if (!db.objectStoreNames.contains('documents')) {
        // un documento por carpeta como máximo (lo controla la app, no la DB)
        const docs = db.createObjectStore('documents', { keyPath: 'id' });
        docs.createIndex('folderId', 'folderId');
      }

      if (!db.objectStoreNames.contains('chunks')) {
        // preparado para la fase 3 (búsqueda semántica), vacío por ahora
        const chunks = db.createObjectStore('chunks', { keyPath: 'id' });
        chunks.createIndex('folderId', 'folderId');
      }

      if (!db.objectStoreNames.contains('history')) {
        const history = db.createObjectStore('history', { keyPath: 'id' });
        history.createIndex('folderId', 'folderId');
        history.createIndex('createdAt', 'createdAt');
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx(db, storeName, mode) {
  return db.transaction(storeName, mode).objectStore(storeName);
}

function uid() {
  return crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2);
}

const Storage = {
  async listFolders() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const store = tx(db, 'folders', 'readonly');
      const req = store.getAll();
      req.onsuccess = () => {
        const folders = req.result.sort((a, b) => a.createdAt - b.createdAt);
        resolve(folders);
      };
      req.onerror = () => reject(req.error);
    });
  },

  async createFolder(name) {
    const db = await openDB();
    const folder = { id: uid(), name: name.trim(), createdAt: Date.now(), pinned: false, color: null };
    return new Promise((resolve, reject) => {
      const store = tx(db, 'folders', 'readwrite');
      const req = store.add(folder);
      req.onsuccess = () => resolve(folder);
      req.onerror = () => reject(req.error);
    });
  },

  async saveFolder(folder) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const store = tx(db, 'folders', 'readwrite');
      const req = store.put(folder);
      req.onsuccess = () => resolve(folder);
      req.onerror = () => reject(req.error);
    });
  },

  async deleteFolder(folderId) {
    const db = await openDB();
    // borra la carpeta, su documento y sus fragmentos
    await new Promise((resolve, reject) => {
      const store = tx(db, 'folders', 'readwrite');
      const req = store.delete(folderId);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });

    const doc = await Storage.getDocumentByFolder(folderId);
    if (doc) await Storage.deleteDocument(doc.id);
  },

  async getDocumentByFolder(folderId) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const store = tx(db, 'documents', 'readonly');
      const idx = store.index('folderId');
      const req = idx.get(folderId);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  },

  async saveDocument(doc) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const store = tx(db, 'documents', 'readwrite');
      const req = store.put(doc);
      req.onsuccess = () => resolve(doc);
      req.onerror = () => reject(req.error);
    });
  },

  async deleteDocument(docId) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const store = tx(db, 'documents', 'readwrite');
      const req = store.delete(docId);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  },
  async deleteChunksByFolder(folderId) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const store = tx(db, 'chunks', 'readwrite');
      const idx = store.index('folderId');
      const req = idx.openCursor(IDBKeyRange.only(folderId));
      req.onsuccess = (e) => {
        const cursor = e.target.result;
        if (cursor) {
          cursor.delete();
          cursor.continue();
        } else {
          resolve();
        }
      };
      req.onerror = () => reject(req.error);
    });
  },

  async saveChunk(chunk) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const store = tx(db, 'chunks', 'readwrite');
      const req = store.put(chunk);
      req.onsuccess = () => resolve(chunk);
      req.onerror = () => reject(req.error);
    });
  },

  async listChunksByFolder(folderId) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const store = tx(db, 'chunks', 'readonly');
      const idx = store.index('folderId');
      const req = idx.getAll(IDBKeyRange.only(folderId));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  },

  async addHistoryEntry(entry) {
    const db = await openDB();
    const record = { id: uid(), createdAt: Date.now(), ...entry };
    return new Promise((resolve, reject) => {
      const store = tx(db, 'history', 'readwrite');
      const req = store.add(record);
      req.onsuccess = () => resolve(record);
      req.onerror = () => reject(req.error);
    });
  },

  async listHistoryByFolder(folderId) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const store = tx(db, 'history', 'readonly');
      const idx = store.index('folderId');
      const req = idx.getAll(IDBKeyRange.only(folderId));
      req.onsuccess = () => {
        const items = req.result.sort((a, b) => b.createdAt - a.createdAt);
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  },

  async deleteHistoryEntry(entryId) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const store = tx(db, 'history', 'readwrite');
      const req = store.delete(entryId);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  },

  async clearHistoryByFolder(folderId) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const store = tx(db, 'history', 'readwrite');
      const idx = store.index('folderId');
      const req = idx.openCursor(IDBKeyRange.only(folderId));
      req.onsuccess = (e) => {
        const cursor = e.target.result;
        if (cursor) {
          cursor.delete();
          cursor.continue();
        } else {
          resolve();
        }
      };
      req.onerror = () => reject(req.error);
    });
  },
  async exportAll() {
    const folders = await this.listFolders();
    const bundles = [];

    for (const folder of folders) {
      const document = await this.getDocumentByFolder(folder.id);
      const chunks = await this.listChunksByFolder(folder.id);
      const history = await this.listHistoryByFolder(folder.id);
      bundles.push({ folder, document, chunks, history });
    }

    return {
      app: 'Leto',
      version: 1,
      exportedAt: Date.now(),
      folders: bundles,
    };
  },

  async importAll(data) {
    if (!data || !Array.isArray(data.folders)) {
      throw new Error('El archivo no tiene el formato esperado.');
    }

    let importedFolders = 0;

    for (const bundle of data.folders) {
      if (!bundle.folder || !bundle.folder.name) continue;

      const newFolder = {
        id: uid(),
        name: bundle.folder.name,
        createdAt: bundle.folder.createdAt || Date.now(),
        pinned: !!bundle.folder.pinned,
        color: bundle.folder.color || null,
      };
      await this.saveFolder(newFolder);
      importedFolders++;

      if (bundle.document) {
        const newDoc = { ...bundle.document, id: uid(), folderId: newFolder.id };
        await this.saveDocument(newDoc);
      }

      if (Array.isArray(bundle.chunks)) {
        for (const chunk of bundle.chunks) {
          await this.saveChunk({ ...chunk, id: uid(), folderId: newFolder.id });
        }
      }

      if (Array.isArray(bundle.history)) {
        for (const entry of bundle.history) {
          const db2 = await openDB();
          await new Promise((resolve, reject) => {
            const store = tx(db2, 'history', 'readwrite');
            const req = store.add({ ...entry, id: uid(), folderId: newFolder.id });
            req.onsuccess = () => resolve();
            req.onerror = () => reject(req.error);
          });
        }
      }
    }

    return importedFolders;
  },
};

window.Storage = Storage;
