// Inspelningar i webbläsarens IndexedDB tills de exporteras. Nyckel: "NNN.språk.lager".
const DB = 'havamal-recordings';
const STORE = 'rec';

let opening = null; // en anslutning återanvänds för alla anrop
function open() {
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); opening = null; };
      resolve(db);
    };
    req.onerror = () => { opening = null; reject(req.error); };
  });
  return opening;
}

// fn(store) returnerar en förfrågan (eller en lista); svaret ges när transaktionen är klar.
async function tx(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(Array.isArray(req) ? req.map(r => r.result) : req?.result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error ?? new Error('transaktionen avbröts'));
  });
}

// rec: { blob, mime, reader, date, secs }
export const putRecording = (key, rec) => tx('readwrite', s => s.put(rec, key));
export const getRecording = key => tx('readonly', s => s.get(key));
export const deleteRecording = key => tx('readwrite', s => s.delete(key));
export const recordingKeys = () => tx('readonly', s => s.getAllKeys());
export async function allRecordings() {
  const [keys, values] = await tx('readonly', s => [s.getAllKeys(), s.getAll()]);
  return keys.map((key, i) => ({ key, ...values[i] }));
}
