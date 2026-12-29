require("dotenv").config();

const crypto = require("node:crypto");
const { spawn } = require("node:child_process");
const { createReadStream, createWriteStream } = require("node:fs");
const { pipeline } = require("node:stream/promises");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");

const DRIVE_API = "https://www.googleapis.com/drive/v3";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const BACKUP_PREFIX = "sistema-calcos-backup-";

function required(name) {
  const value = process.env[name];
  if (!value)
    throw new Error("Falta configurar " + name + " en el archivo .env.");
  return value;
}

function isoDateParts(date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  })
    .formatToParts(date)
    .reduce((out, part) => {
      out[part.type] = part.value;
      return out;
    }, {});
  return parts;
}

function backupName(date) {
  const p = isoDateParts(date);
  return (
    BACKUP_PREFIX +
    p.year +
    "-" +
    p.month +
    "-" +
    p.day +
    "_" +
    p.hour +
    "-" +
    p.minute +
    "-" +
    p.second +
    ".archive.gz"
  );
}

function getDatabaseName(uri) {
  const parsed = new URL(uri);
  const name = decodeURIComponent(
    parsed.pathname.replace(/^\/+/, "").split("/")[0] || "",
  );
  if (!name || ["admin", "local", "config"].includes(name)) {
    throw new Error(
      "No se pudo determinar la base de datos de la URI. Definí MONGODB_DATABASE con el nombre correcto.",
    );
  }
  return name;
}

async function encryptArchive(sourcePath, encryptedPath, keyHex) {
  if (!/^[a-f0-9]{64}$/i.test(keyHex))
    throw new Error(
      "BACKUP_ENCRYPTION_KEY debe contener exactamente 64 caracteres hexadecimales.",
    );
  const key = Buffer.from(keyHex, "hex");
  const iv = crypto.randomBytes(12);
  await fs.writeFile(encryptedPath, Buffer.concat([Buffer.from("SCB1"), iv]));
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  await pipeline(
    createReadStream(sourcePath),
    cipher,
    createWriteStream(encryptedPath, { flags: "a" }),
  );
  await fs.appendFile(encryptedPath, cipher.getAuthTag());
}

async function getDriveAccessToken(config) {
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: config.client_id,
      client_secret: config.client_secret,
      refresh_token: config.refresh_token,
      grant_type: "refresh_token",
    }),
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) {
    throw new Error(
      "No se pudo renovar el acceso a Google Drive: " +
        (data.error_description || data.error || response.status) +
        ". Puede ser necesario volver a autorizar la cuenta.",
    );
  }
  return data.access_token;
}

function runMongodump(uri, database, archivePath) {
  return new Promise((resolve, reject) => {
    const args = [
      "--uri=" + uri,
      "--db=" + database,
      "--archive=" + archivePath,
      "--gzip",
    ];
    const child = spawn("mongodump", args, {
      stdio: ["ignore", "ignore", "pipe"],
      windowsHide: true,
    });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
      if (stderr.length > 12000) stderr = stderr.slice(-12000);
    });
    child.on("error", (error) => {
      if (error.code === "ENOENT")
        return reject(
          new Error(
            "No se encontró mongodump. Instalá MongoDB Database Tools y agregá su carpeta bin al PATH.",
          ),
        );
      reject(error);
    });
    child.on("close", (code) => {
      if (code === 0) resolve();
      else
        reject(
          new Error(
            "mongodump terminó con código " + code + ". " + stderr.trim(),
          ),
        );
    });
  });
}

async function driveJson(url, token, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { Authorization: "Bearer " + token, ...(options.headers || {}) },
  });
  if (!response.ok) {
    const message = await response.text();
    throw new Error(
      "Google Drive respondió HTTP " +
        response.status +
        ": " +
        message.slice(0, 1200),
    );
  }
  if (response.status === 204) return null;
  return response.json();
}

async function uploadBackup(token, folderId, filePath, fileName) {
  const stats = await fs.stat(filePath);
  const metadata = {
    name: fileName,
    mimeType: "application/octet-stream",
    parents: [folderId],
    description: "Copia automática de la base de datos de Sistema Calcos.",
  };
  const initResponse = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,size,createdTime,webViewLink", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Type": "application/octet-stream",
        "X-Upload-Content-Length": String(stats.size),
      },
      body: JSON.stringify(metadata),
    },
  );
  if (!initResponse.ok)
    throw new Error(
      "No se pudo iniciar la carga a Drive: HTTP " +
        initResponse.status +
        " " +
        (await initResponse.text()).slice(0, 1000),
    );
  const uploadUrl = initResponse.headers.get("location");

  if (!uploadUrl) {
    const details = await initResponse.text();

    throw new Error(
      "Google Drive no devolvió la URL de carga reanudable. " +
        "HTTP " +
        initResponse.status +
        " | Respuesta: " +
        details.slice(0, 1500),
    );
  }

  const uploadResponse = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/octet-stream",
      "Content-Length": String(stats.size),
    },
    body: createReadStream(filePath),
    duplex: "half",
  });
  if (!uploadResponse.ok)
    throw new Error(
      "Falló la carga del respaldo: HTTP " +
        uploadResponse.status +
        " " +
        (await uploadResponse.text()).slice(0, 1200),
    );
  return uploadResponse.json();
}

function isoWeekKey(date) {
  const d = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return d.getUTCFullYear() + "-W" + String(week).padStart(2, "0");
}

async function listBackupFiles(token, folderId) {
  const query =
    "'" +
    folderId.replace(/'/g, "\\'") +
    "' in parents and trashed = false and name contains '" +
    BACKUP_PREFIX +
    "'";
  const url = new URL(DRIVE_API + "/files");
  url.searchParams.set("q", query);
  url.searchParams.set("pageSize", "1000");
  url.searchParams.set("orderBy", "createdTime desc");
  url.searchParams.set(
    "fields",
    "files(id,name,createdTime,size),nextPageToken",
  );
  const files = [];
  let pageToken = "";
  do {
    if (pageToken) url.searchParams.set("pageToken", pageToken);
    const data = await driveJson(url.toString(), token);
    files.push(...(data.files || []));
    pageToken = data.nextPageToken || "";
  } while (pageToken);
  return files;
}

async function applyRetention(token, folderId) {
  const files = (await listBackupFiles(token, folderId))
    .filter((file) => file.name.startsWith(BACKUP_PREFIX))
    .sort((a, b) => new Date(b.createdTime) - new Date(a.createdTime));
  const keep = new Set();
  const daily = new Set();
  const weekly = new Set();
  const monthly = new Set();

  for (const file of files) {
    const dayKey = new Date(file.createdTime).toISOString().slice(0, 10);
    if (!daily.has(dayKey) && daily.size < 7) {
      daily.add(dayKey);
      keep.add(file.id);
    }
  }
  for (const file of files) {
    const key = isoWeekKey(new Date(file.createdTime));
    if (!weekly.has(key) && weekly.size < 4) {
      weekly.add(key);
      keep.add(file.id);
    }
  }
  for (const file of files) {
    const key = new Date(file.createdTime).toISOString().slice(0, 7);
    if (!monthly.has(key) && monthly.size < 3) {
      monthly.add(key);
      keep.add(file.id);
    }
  }

  let deleted = 0;
  for (const file of files) {
    if (keep.has(file.id)) continue;
    await driveJson(
      DRIVE_API + "/files/" + encodeURIComponent(file.id),
      token,
      { method: "DELETE" },
    );
    deleted++;
  }
  console.log(
    "Retención aplicada. Copias conservadas:",
    keep.size,
    "| eliminadas:",
    deleted,
  );
}

async function main() {
  const uri = required("MONGODB_URI");
  const oauthPath = path.resolve(required("GOOGLE_DRIVE_OAUTH_FILE"));
  const encryptionKey = required("BACKUP_ENCRYPTION_KEY");
  const database = process.env.MONGODB_DATABASE || getDatabaseName(uri);
  const config = JSON.parse(await fs.readFile(oauthPath, "utf8"));
  if (
    !config.client_id ||
    !config.client_secret ||
    !config.refresh_token ||
    !config.folder_id
  ) {
    throw new Error(
      "El archivo OAuth de Google Drive está incompleto. Volvé a ejecutar la autorización.",
    );
  }

  const tempDir = await fs.mkdtemp(
    path.join(os.tmpdir(), "sistema-calcos-backup-"),
  );
  const archivePath = path.join(tempDir, "database.archive.gz");
  const encryptedPath = path.join(tempDir, "database.archive.gz.enc");
  const name = backupName(new Date()).replace(".archive.gz", ".archive.gz.enc");

  try {
    console.log(
      "Iniciando copia de seguridad de la base de datos " + database + "...",
    );
    await runMongodump(uri, database, archivePath);
    const stats = await fs.stat(archivePath);
    if (!stats.size) throw new Error("mongodump generó un archivo vacío.");
    await encryptArchive(archivePath, encryptedPath, encryptionKey);
    await fs.rm(archivePath, { force: true });

    const token = await getDriveAccessToken(config);
    const uploaded = await uploadBackup(
      token,
      config.folder_id,
      encryptedPath,
      name,
    );
    console.log(
      "Copia cifrada subida correctamente:",
      uploaded.name,
      "|",
      uploaded.size,
      "bytes",
    );
    console.log(
      "Enlace de Drive:",
      uploaded.webViewLink ||
        "Disponible en la carpeta Sistema Calcos - Backups.",
    );
    await applyRetention(token, config.folder_id);
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error("[Backup Sistema Calcos] ERROR:", error.message);
  process.exitCode = 1;
});
