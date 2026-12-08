/* Registro PCI Local — capa de datos (IndexedDB).
 * Todos los datos se guardan solo en este dispositivo.
 * Para cambios futuros de estructura: subir DB_VERSION y añadir un bloque
 * "if (old < N)" en onupgradeneeded. Nunca borrar almacenes existentes:
 * así una actualización de la aplicación no pierde registros.
 */
(function () {
  'use strict';

  const DB_NAME = 'registro-pci-local';
  const DB_VERSION = 1;
  const STORES = ['establecimientos', 'extintores', 'fotos'];
  let dbPromise = null;

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = req.result;
        const old = e.oldVersion;
        if (old < 1) {
          const est = db.createObjectStore('establecimientos', { keyPath: 'id' });
          est.createIndex('fechaVisita', 'fechaVisita');
          const ext = db.createObjectStore('extintores', { keyPath: 'id' });
          ext.createIndex('establecimientoId', 'establecimientoId');
          const fotos = db.createObjectStore('fotos', { keyPath: 'id' });
          fotos.createIndex('ownerId', 'ownerId');
          fotos.createIndex('establecimientoId', 'establecimientoId');
        }
        // if (old < 2) { ...migraciones futuras... }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => { db.close(); location.reload(); };
        resolve(db);
      };
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('La base de datos está abierta en otra pestaña. Ciérrala y vuelve a intentarlo.'));
    });
    return dbPromise;
  }

  function reqP(req) {
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  function txDone(tx) {
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Operación cancelada'));
    });
  }

  async function getAll(store) {
    const db = await open();
    return reqP(db.transaction(store).objectStore(store).getAll());
  }

  async function get(store, id) {
    const db = await open();
    return reqP(db.transaction(store).objectStore(store).get(id));
  }

  async function byIndex(store, index, value) {
    const db = await open();
    return reqP(db.transaction(store).objectStore(store).index(index).getAll(value));
  }

  async function put(store, obj) {
    const db = await open();
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).put(obj);
    await txDone(tx);
    return obj;
  }

  async function del(store, id) {
    const db = await open();
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).delete(id);
    await txDone(tx);
  }

  /* Ejecuta varias operaciones en una única transacción (todo o nada). */
  async function batch(fn) {
    const db = await open();
    const tx = db.transaction(STORES, 'readwrite');
    const s = {};
    STORES.forEach((n) => { s[n] = tx.objectStore(n); });
    fn(s, tx);
    await txDone(tx);
  }

  /* Borra un establecimiento con sus extintores y todas las fotos asociadas. */
  async function deleteEstablecimiento(id) {
    const exts = await byIndex('extintores', 'establecimientoId', id);
    const fotos = await byIndex('fotos', 'establecimientoId', id);
    await batch((s) => {
      exts.forEach((x) => s.extintores.delete(x.id));
      fotos.forEach((f) => s.fotos.delete(f.id));
      s.establecimientos.delete(id);
    });
  }

  async function deleteExtintor(id) {
    const fotos = await byIndex('fotos', 'ownerId', id);
    await batch((s) => {
      fotos.forEach((f) => s.fotos.delete(f.id));
      s.extintores.delete(id);
    });
  }

  window.DB = { open, getAll, get, byIndex, put, del, batch, deleteEstablecimiento, deleteExtintor, STORES };
})();
