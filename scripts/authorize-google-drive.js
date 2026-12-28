require("dotenv").config();

const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");

const REDIRECT_URI = "http://localhost:53682/oauth2callback";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const DRIVE_API = "https://www.googleapis.com/drive/v3";
const SCOPE = "https://www.googleapis.com/auth/drive.file";
const crypto = require("node:crypto");

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error("Falta configurar " + name + " en el archivo .env.");
  return value;
}

async function requestJson(url, options = {}) {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error("Google respondió HTTP " + response.status + ": " + (data.error_description || data.error?.message || data.error || "Error desconocido"));
  return data;
}

async function main() {
  const clientId = required("GOOGLE_CLIENT_ID");
  const clientSecret = required("GOOGLE_CLIENT_SECRET");
  const outputPath = path.resolve(required("GOOGLE_DRIVE_OAUTH_FILE"));

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  const state = crypto.randomBytes(24).toString("hex");
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", REDIRECT_URI);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", SCOPE);
  authUrl.searchParams.set("access_type", "offline");
  authUrl.searchParams.set("prompt", "consent");

  const server = http.createServer(async (req, res) => {
    const callbackUrl = new URL(req.url, REDIRECT_URI);
    if (callbackUrl.pathname !== "/oauth2callback") {
      res.writeHead(404).end("No encontrado.");
      return;
    }
    const code = callbackUrl.searchParams.get("code");
    if (callbackUrl.searchParams.get("state") !== state) {
      res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("La verificación de seguridad no coincide. Volvé a ejecutar la autorización.");
      server.close();
      return;
    }
    const oauthError = callbackUrl.searchParams.get("error");
    if (oauthError || !code) {
      res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("No se pudo autorizar Google Drive: " + (oauthError || "falta el código de autorización."));
      server.close();
      return;
    }

    try {
      const tokens = await requestJson(TOKEN_URL, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: REDIRECT_URI,
          grant_type: "authorization_code"
        })
      });
      if (!tokens.refresh_token) {
        throw new Error("Google no devolvió un refresh token. Revocá el acceso anterior de la app y volvé a autorizarla.");
      }

      const driveHeaders = {
        Authorization: "Bearer " + tokens.access_token,
        "Content-Type": "application/json"
      };
      const folderSearch = new URL(DRIVE_API + "/files");
      folderSearch.searchParams.set("q", "name = 'Sistema Calcos - Backups' and mimeType = 'application/vnd.google-apps.folder' and trashed = false");
      folderSearch.searchParams.set("pageSize", "10");
      folderSearch.searchParams.set("fields", "files(id,name)");
      const foundFolders = await requestJson(folderSearch.toString(), { headers: { Authorization: driveHeaders.Authorization } });
      const folder = foundFolders.files?.[0] || await requestJson(DRIVE_API + "/files?fields=id,name", {
        method: "POST",
        headers: driveHeaders,
        body: JSON.stringify({
          name: "Sistema Calcos - Backups",
          mimeType: "application/vnd.google-apps.folder"
        })
      });

      const config = {
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: tokens.refresh_token,
        folder_id: folder.id
      };
      await fs.mkdir(path.dirname(outputPath), { recursive: true });
      await fs.writeFile(outputPath, JSON.stringify(config, null, 2), { encoding: "utf8", mode: 0o600 });

      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end("<!doctype html><html lang='es'><meta charset='utf-8'><title>Drive conectado</title><body style='font-family:Arial;padding:40px'><h2>Google Drive conectado correctamente.</h2><p>Ya podés cerrar esta pestaña y volver a la terminal.</p></body></html>");
      console.log("Autorización completada.");
      console.log("Carpeta creada: Sistema Calcos - Backups");
      console.log("Configuración guardada fuera del repositorio en: " + outputPath);
      server.close();
    } catch (error) {
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("No se pudo completar la configuración: " + error.message);
      console.error(error.message);
      server.close();
      process.exitCode = 1;
    }
  });

  server.listen(53682, "127.0.0.1", () => {
    console.log("Abrí este enlace para autorizar tu cuenta de Google:");
    console.log(authUrl.toString());
    console.log("Esperando la autorización en http://localhost:53682 ...");
  });
}

main().catch(error => {
  console.error("[Autorización Google Drive] ERROR:", error.message);
  process.exitCode = 1;
});
