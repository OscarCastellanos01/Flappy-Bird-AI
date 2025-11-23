import { LeaderboardEntry } from "../types";

let db: any = null;
let SQL: any = null;

// Configuration
const DB_STORAGE_KEY = "flappy_bird_sqlite_db_b64"; // Key for LocalStorage
const API_URL = "/api"; // Base URL for your external Backend (e.g., Laravel)

// Helper: Convert Uint8Array to Base64 string for LocalStorage
const u8ToBase64 = (u8: Uint8Array): string => {
  let binary = "";
  const len = u8.byteLength;
  // Chunking to avoid stack overflow on large files
  const chunkSize = 0x8000;
  for (let i = 0; i < len; i += chunkSize) {
    binary += String.fromCharCode.apply(
      null,
      Array.from(u8.subarray(i, i + chunkSize))
    );
  }
  return window.btoa(binary);
};

// Helper: Convert Base64 string to Uint8Array
const base64ToU8 = (b64: string): Uint8Array => {
  const binary = window.atob(b64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
};

// --- Persistence Layer (Local) ---

const saveDatabaseToLocal = () => {
  if (!db) return;
  try {
    const data = db.export();
    const b64 = u8ToBase64(data);
    localStorage.setItem(DB_STORAGE_KEY, b64);
  } catch (e) {
    console.error("Failed to save DB to LocalStorage (Quota exceeded?)", e);
  }
};

const loadDatabaseFromLocal = (): Uint8Array | null => {
  try {
    const b64 = localStorage.getItem(DB_STORAGE_KEY);
    if (b64) {
      return base64ToU8(b64);
    }
  } catch (e) {
    console.error("Failed to load DB from LocalStorage", e);
  }
  return null;
};

// --- API Layer (Global) ---

const postGlobalScore = async (name: string, score: number) => {
  try {
    // Example Endpoint: POST /api/scores { name: "ABC", score: 10 }
    const response = await fetch(`${API_URL}/scores`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, score }),
    });
    if (!response.ok) throw new Error("API Error");
    console.log("Score synced to Global Server");
  } catch (e) {
    console.warn("Could not sync to server (Offline Mode):", e);
  }
};

const fetchGlobalLeaderboard = async (
  limit: number
): Promise<LeaderboardEntry[] | null> => {
  try {
    // Example Endpoint: GET /api/leaderboard?limit=10
    const response = await fetch(`${API_URL}/leaderboard?limit=${limit}`);
    if (response.ok) {
      const data = await response.json();
      // Ensure format matches
      return data.map((item: any, index: number) => ({
        id: item.id || index,
        name: item.name,
        score: item.score,
        date: item.date || new Date().toISOString(),
      }));
    }
  } catch (e) {
    // Ignore errors, fall back to local
  }
  return null;
};

// --- Main Database Logic ---

export const initDatabase = async (): Promise<boolean> => {
  if (db) return true;

  try {
    if (typeof window.initSqlJs === "undefined") {
      console.error("SQL.js not loaded");
      return false;
    }

    SQL = await window.initSqlJs({
      locateFile: (file: string) =>
        `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.8.0/${file}`,
    });

    // 1. Try to load existing Local DB
    let initialData = loadDatabaseFromLocal();

    if (initialData) {
      console.log("Loaded database from LocalStorage");
    } else {
      // 2. If no local DB, try to fetch a 'template' from server (optional)
      // or just start empty.
      console.log("No local database found, initializing new SQLite DB...");
    }

    if (initialData) {
      db = new SQL.Database(initialData);
    } else {
      db = new SQL.Database();
      db.run(`
            CREATE TABLE IF NOT EXISTS scores (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                score INTEGER NOT NULL,
                date TEXT DEFAULT CURRENT_TIMESTAMP
            );
        `);
      saveDatabaseToLocal();
    }

    return true;
  } catch (e) {
    console.error("Database initialization failed", e);
    return false;
  }
};

export const addScore = async (name: string, score: number) => {
  // 1. Save to Local SQLite
  if (db) {
    const stmt = db.prepare("SELECT score FROM scores WHERE name = ?");
    stmt.bind([name]);
    let exists = false;
    let currentBest = -1;
    if (stmt.step()) {
      exists = true;
      currentBest = stmt.getAsObject().score as number;
    }
    stmt.free();

    const dateStr = new Date().toISOString().split("T")[0];

    if (exists) {
      if (score > currentBest) {
        db.run("UPDATE scores SET score = ?, date = ? WHERE name = ?", [
          score,
          dateStr,
          name,
        ]);
      }
    } else {
      db.run("INSERT INTO scores (name, score, date) VALUES (?, ?, ?)", [
        name,
        score,
        dateStr,
      ]);
    }
    saveDatabaseToLocal();
  }

  // 2. Sync with Global Server (Fire and Forget)
  await postGlobalScore(name, score);
};

export const renameUser = async (oldName: string, newName: string) => {
  if (!db) return;
  if (oldName === newName) return;

  // Update Local
  const stmt = db.prepare("SELECT score FROM scores WHERE name = ?");
  stmt.bind([newName]);

  let newNameExists = false;
  let newNameScore = -1;

  if (stmt.step()) {
    newNameExists = true;
    newNameScore = stmt.getAsObject().score as number;
  }
  stmt.free();

  if (newNameExists) {
    const oldStmt = db.prepare("SELECT score FROM scores WHERE name = ?");
    oldStmt.bind([oldName]);
    let oldScore = -1;
    if (oldStmt.step()) {
      oldScore = oldStmt.getAsObject().score as number;
    }
    oldStmt.free();

    const bestScore = Math.max(oldScore, newNameScore);

    db.run("UPDATE scores SET score = ? WHERE name = ?", [bestScore, newName]);
    db.run("DELETE FROM scores WHERE name = ?", [oldName]);
  } else {
    db.run("UPDATE scores SET name = ? WHERE name = ?", [newName, oldName]);
  }

  saveDatabaseToLocal();

  // Note: Renaming on Global API depends on API implementation.
  // Usually requires a dedicated endpoint like PUT /api/users/rename
  // For now, we assume the server handles new score submissions with the new name.
};

export const getLeaderboard = async (
  limit: number = 10
): Promise<LeaderboardEntry[]> => {
  // 1. Try Global API first
  const globalData = await fetchGlobalLeaderboard(limit);
  if (globalData) {
    return globalData;
  }

  // 2. Fallback to Local SQLite
  if (!db) return [];

  const stmt = db.prepare(
    "SELECT * FROM scores ORDER BY score DESC, date DESC LIMIT ?"
  );
  stmt.bind([limit]);

  const results: LeaderboardEntry[] = [];
  while (stmt.step()) {
    const row = stmt.getAsObject();
    results.push({
      id: row.id,
      name: row.name,
      score: row.score,
      date: row.date,
    });
  }
  stmt.free();
  return results;
};
