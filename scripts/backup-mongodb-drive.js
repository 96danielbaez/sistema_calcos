require("dotenv").config();

const crypto = require("node:crypto");
const { spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");

const DRIVE_API = "https://www.googleapis.com/drive/v3";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const BACKUP_PREFIX = "sistema-calcos-backup-";

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error("Falta configurar " + name + " en el archivo .env.");
  return value;
}

function base64url(value) {
  return Buffer.from(value).toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function isoDateParts(date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
  }).formatToParts(date).reduce((out, part) => {
    out[part.type] = part.value;
    return out;
  }, {});
  return parts;
}

function backupName(date) {
  const p = isoDateParts(date);
  return BACKUP_PREFIX + p.year + "-" + p.month + "-" + p.day + "_" + p.hour + "-" + p.minute + "-" + p.second + ".archive.gz";
}

function getDatabaseName(uri) {
  const parsed = new URL(uri);
  const name = decodeURIComponent(parsed.pathname.replace(/^\/+/, "").split("/")[0] || "");
  if (!name || name === "admin" || name === "local" || name === "config") {
    throw new Error("No se pudo determinar la base de datos de la URI. Definí MONGODB_DATABASE con el nombre correcto.");
  }
  return name;
}

async function getDriveAccessToken(serviceAccount) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64url(JSON.stringify({
    iss: serviceAccount.client_email,
    scope: "https://www.googleapis.com/auth/drive",
    aud: TOKEN_URL,
    iat: now,
    exp: now + 3600
  }));
  const unsigned = header + "." + claims;
  const signature = crypto.sign("RSA-SHA256", Buffer.from(unsigned), serviceAccount.private_key);
  const assertion = unsigned + "." + signature.toString("base64url");

  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion
    })
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) {
    throw new Error("Google no autorizó el acceso a Drive: " + (data.error_description || data.error || response.status));
  }
  return data.access_token;
}

function runMongodump(uri, database, archivePath) {
  return new Promise((resolve, reject) => {
    const args = ["--uri=" + uri, "--db=" + database, "--archive=" + archivePath, "--gzip"];
    const child = spawn("mongodump", args, { stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
    let stderr = "";
    child.stderr.on("data", chunk => {
      stderr += chunk.toString();
      if (stderr.length > 12000) stderr = stderr.slice(-12000);
    });
    child.on("error", error => {
      if (error.code === "ENOENT") return reject(new Error("No se encontró mongodump. Instalá MongoDB Database Tools y agregá su carpeta bin al PATH."));
      reject(error);
    });
    child.on("close", code => {
      if (code === 0) resolve();
      else reject(new Error("mongodump terminó con código " + code + ". " + stderr.trim()));
    });
  });
}

async function driveRequest(url, token, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { Authorization: "Bearer " + token, ...(options.headers || {}) }
  });
  if (!response.ok) {
    const message = await response.text();
    throw new Error("Google Drive respondió HTTP " + response.status + ": " + message.slice(0, 1200));
  }
  if (response.status === 204) return null;
  return response.json();
}

async function uploadBackup(token, folderId, filePath, fileName) {
  const boundary = "sc_backup_" + crypto.randomBytes(12).toString("hex");
  const metadata = Buffer.from(JSON.stringify({
    name: fileName,
    mimeType: "application/gzip",
    parents: [folderId],
    description: "Copia automática de la base de datos de Sistema Calcos."
  }));
  const file = await fs.readFile(filePath);
  const body = Buffer.concat([
    Buffer.from("--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"),
    metadata,
    Buffer.from("\r\n--" + boundary + "\r\nContent-Type: application/gzip\r\n\r\n"),
    file,
    Buffer.from("\r\n--" + boundary + "--")
  ]);
  return driveRequest(DRIVE_API + "/files?uploadType=multipart&fields=id,name,size,createdTime,webViewLink", token, {
    method: "POST",
    headers: { "Content-Type": "multipart/related; boundary=" + boundary },
    body
  });
}

function isoWeekKey(date) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  return d.getUTCFullYear() + "-W" + String(week).padStart(2, "0");
}

async function listBackupFiles(token, folderId) {
  const query = "'" + folderId.replace(/'/g, "\\'") + "' in parents and trashed = false and name contains '" + BACKUP_PREFIX + "'";
  const url = new URL(DRIVE_API + "/files");
  url.searchParams.set("q", query);
  url.searchParams.set("pageSize", "1000");
  url.searchParams.set("orderBy", "createdTime desc");
  url.searchParams.set("fields", "files(id,name,createdTime,size),nextPageToken");
  const files = [];
  let pageToken = "";
  do {
    if (pageToken) url.searchParams.set("pageToken", pageToken);
    const data = await driveRequest(url.toString(), token);
    files.push(...(data.files || []));
    pageToken = data.nextPageToken || "";
  } while (pageToken);
  return files;
}

async function applyRetention(token, folderId) {
  const files = (await listBackupFiles(token, folderId))
    .filter(file => file.name.startsWith(BACKUP_PREFIX))
    .sort((a, b) => new Date(b.createdTime) - new Date(a.createdTime));
  const keep = new Set();
  const daily = new Set();
  const weekly = new Set();
  const monthly = new Set();

  for (const file of files) {
    const dayKey = new Date(file.createdTime).toISOString().slice(0, 10);
    if (!daily.has(dayKey) && daily.size < 7) { daily.add(dayKey); keep.add(file.id); }
  }
  for (const file of files) {
    const key = isoWeekKey(new Date(file.createdTime));
    if (!weekly.has(key) && weekly.size < 4) { weekly.add(key); keep.add(file.id); }
  }
  for (const file of files) {
    const key = new Date(file.createdTime).toISOString().slice(0, 7);
    if (!monthly.has(key) && monthly.size < 3) { monthly.add(key); keep.add(file.id); }
  }

  let deleted = 0;
  for (const file of files) {
    if (keep.has(file.id)) continue;
    await driveRequest(DRIVE_API + "/files/" + encodeURIComponent(file.id), token, { method: "DELETE" });
    deleted++;
  }
  console.log("Retención aplicada. Copias conservadas:", keep.size, "| eliminadas:", deleted);
}

async function main() {
  const uri = required("MONGODB_URI");
  const folderId = required("DRIVE_BACKUP_FOLDER_ID");
  const serviceAccountPath = required("GOOGLE_SERVICE_ACCOUNT_FILE");
  const database = process.env.MONGODB_DATABASE || getDatabaseName(uri);
  const serviceAccount = JSON.parse(await fs.readFile(path.resolve(serviceAccountPath), "utf8"));
  if (!serviceAccount.client_email || !serviceAccount.private_key) {
    throw new Error("El JSON de la cuenta de servicio de Google no contiene client_email y private_key.");
  }

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "sistema-calcos-backup-"));
  const archivePath = path.join(tempDir, "database.archive.gz");
  const name = backupName(new Date());

  try {
    console.log("Iniciando copia de seguridad de la base de datos " + database + "...");
    await runMongodump(uri, database, archivePath);
    const stats = await fs.stat(archivePath);
    if (!stats.size) throw new Error("mongodump generó un archivo vacío.");

    const token = await getDriveAccessToken(serviceAccount);
    const uploaded = await uploadBackup(token, folderId, archivePath, name);
    console.log("Copia subida correctamente:", uploaded.name, "|", uploaded.size, "bytes");
    console.log("Enlace de Drive:", uploaded.webViewLink || "Disponible desde la carpeta de copias.");
    await applyRetention(token, folderId);
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
}

main().catch(error => {
  console.error("[Backup Sistema Calcos] ERROR:", error.message);
  process.exitCode = 1;
});
