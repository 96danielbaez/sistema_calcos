require("dotenv").config();

const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const { createReadStream, createWriteStream } = require("node:fs");
const { pipeline } = require("node:stream/promises");
const path = require("node:path");

async function main() {
  const encryptedPath = process.argv[2];
  const outputPath = process.argv[3];
  const keyHex = process.env.BACKUP_ENCRYPTION_KEY;
  if (!encryptedPath || !outputPath) {
    throw new Error("Uso: node scripts/decrypt-backup.js archivo.archive.gz.enc salida.archive.gz");
  }
  if (!/^[a-f\d]{64}$/i.test(keyHex || "")) {
    throw new Error("Definí BACKUP_ENCRYPTION_KEY (64 caracteres hexadecimales) en el .env.");
  }

  const stat = await fs.stat(encryptedPath);
  if (stat.size < 32) throw new Error("El archivo cifrado está incompleto.");
  const handle = await fs.open(encryptedPath, "r");
  const header = Buffer.alloc(16);
  const tag = Buffer.alloc(16);
  try {
    await handle.read(header, 0, 16, 0);
    await handle.read(tag, 0, 16, stat.size - 16);
  } finally {
    await handle.close();
  }
  if (header.subarray(0, 4).toString("ascii") !== "SCB1") {
    throw new Error("El archivo no tiene un encabezado de respaldo Sistema Calcos válido.");
  }

  const decipher = crypto.createDecipheriv("aes-256-gcm", Buffer.from(keyHex, "hex"), header.subarray(4, 16));
  decipher.setAuthTag(tag);
  try {
    await pipeline(
      createReadStream(encryptedPath, { start: 16, end: stat.size - 17 }),
      decipher,
      createWriteStream(path.resolve(outputPath))
    );
  } catch (error) {
    await fs.rm(outputPath, { force: true });
    throw new Error("No se pudo descifrar el respaldo. La clave puede ser incorrecta o el archivo estar dañado.");
  }
  console.log("Respaldo descifrado correctamente:", path.resolve(outputPath));
}

main().catch(error => {
  console.error("[Descifrado de respaldo] ERROR:", error.message);
  process.exitCode = 1;
});
