# Copias de seguridad de Sistema Calcos (MongoDB M0 + Google Drive)

El respaldo independiente se ejecuta desde una PC o servidor que tenga acceso de red a MongoDB Atlas y a Google Drive. Usa mongodump, cifrado AES-256-GCM antes de salir del equipo y la API de Google Drive con autorización OAuth de tu propia cuenta. No depende de los backups administrados de Atlas.

## Requisitos

- Node.js 20.19 o superior.
- MongoDB Database Tools, con mongodump disponible en el PATH.
- Un proyecto de Google Cloud con Google Drive API habilitada.
- Un cliente OAuth 2.0 de tipo Desktop app.
- La IP pública del equipo que ejecuta el respaldo debe estar autorizada en Network Access de MongoDB Atlas.

## Configurar Google Drive (una sola vez)

1. Abrí Google Cloud Console y creá un proyecto.
2. Habilitá Google Drive API.
3. Configurá la pantalla de consentimiento OAuth. Si la aplicación es externa, agregá tu cuenta como usuario de prueba mientras la configurás.
4. Creá un OAuth Client ID de tipo Desktop app.
5. Copiá el Client ID y el Client Secret al archivo .env local:

   GOOGLE_CLIENT_ID=CLIENT_ID_DE_GOOGLE
   GOOGLE_CLIENT_SECRET=CLIENT_SECRET_DE_GOOGLE
   GOOGLE_DRIVE_OAUTH_FILE=C:\SistemaCalcos-secrets\google-drive-oauth.json

6. Configurá el estado de publicación de la aplicación OAuth como In production antes de depender de ella a largo plazo. Los refresh tokens emitidos a aplicaciones externas que permanecen en Testing pueden expirar a los 7 días.
7. Ejecutá desde la carpeta raíz del proyecto:

   node scripts/authorize-google-drive.js

8. El programa mostrará un enlace. Abrilo, elegí tu cuenta de Google y autorizá el acceso solicitado.
9. Se creará automáticamente la carpeta Sistema Calcos - Backups en tu Drive y se guardará el refresh token en el archivo indicado por GOOGLE_DRIVE_OAUTH_FILE, fuera del repositorio.
10. Generá una clave de cifrado única con este comando y guardala en BACKUP_ENCRYPTION_KEY dentro del .env:

   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"

   Guardá también esa clave en un gestor de contraseñas o en un lugar seguro fuera del equipo. Sin ella no se pueden descifrar los respaldos. No la subas a GitHub ni la guardes dentro de la misma carpeta de Drive.

El permiso solicitado es drive.file: la aplicación puede crear y administrar los archivos que genera para esta función, no acceder a todo tu Drive.

## Configurar MongoDB

1. Instalá MongoDB Database Tools.
2. Verificá desde una terminal que mongodump --version funcione.
3. Confirmá que la IP pública del equipo esté permitida en Atlas > Network Access.
4. La variable MONGODB_URI debe ser la misma URI de conexión que utiliza la aplicación. El nombre de la base se obtiene de la ruta de la URI; si no está presente, definí MONGODB_DATABASE.

## Primera copia manual

Ejecutá:

   node scripts/backup-mongodb-drive.js

Confirmá que el archivo .archive.gz.enc aparezca en la carpeta Sistema Calcos - Backups y que el comando termine sin errores. El contenido se cifra localmente con AES-256-GCM antes de subirlo.

## Programación diaria en Windows

El repositorio incluye un instalador de la tarea programada y un ejecutor que guarda registros locales.

1. Abrí PowerShell como tu usuario habitual (no hace falta ejecutarlo como administrador en una instalación personal).
2. Ubicate en la carpeta raíz del proyecto.
3. Ejecutá:

   npm run backup:task:install

   Por defecto, Windows programará la copia todos los días a las 03:00. Para elegir otro horario, ejecutá:

   powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\install-backup-task.ps1 -Time "02:30"

4. Para iniciar una prueba manual desde el Programador de tareas:

   Start-ScheduledTask -TaskName "Sistema Calcos - Backup Google Drive"

5. Para consultar el estado de la última ejecución:

   Get-ScheduledTaskInfo -TaskName "Sistema Calcos - Backup Google Drive"

6. Los registros quedan en logs\backups, dentro del proyecto. Se conservan los últimos 60 días.

La tarea se registra para tu usuario de Windows, usa la ruta completa de Node.js detectada al instalarla, intenta ejecutarse al volver de una ausencia y solicita despertar la PC si Windows y el plan de energía permiten los temporizadores de activación. La tarea no se ejecutará si la PC está apagada; para que pueda usar las credenciales del usuario, mantené la sesión de Windows iniciada (podés bloquearla).

Antes de instalar la tarea, completá el .env, autorizá Google Drive y ejecutá una primera copia manual correctamente. Si la PC está suspendida, WakeToRun depende de que los temporizadores de activación estén habilitados en Windows/BIOS.

## Retención

Después de cada copia, el script conserva:
- Las últimas 7 fechas diarias.
- La copia más reciente de cada una de las últimas 4 semanas.
- La copia más reciente de cada uno de los últimos 3 meses.

Las copias sobrantes se eliminan de la carpeta de respaldos.

## Restauración de emergencia

1. Descargá el archivo .archive.gz.enc deseado desde Drive.
2. Detené Sistema Calcos y cualquier proceso que escriba en la base.
3. Con la misma BACKUP_ENCRYPTION_KEY, descifrá el archivo:

   node scripts/decrypt-backup.js archivo.archive.gz.enc database.archive.gz

4. Ejecutá mongorestore apuntando a la URI de destino y al archivo descifrado:

   mongorestore --uri="MONGODB_URI_DE_DESTINO" --gzip --archive="database.archive.gz" --drop

5. Verificá los datos antes de volver a habilitar el sistema.

Importante: --drop elimina las colecciones existentes que se restauran. Usalo solamente sobre la base de destino correcta y después de comprobar la URI. Hacé primero una prueba de restauración sobre una base de prueba, nunca sobre producción.

El respaldo incluye documentos, índices y colecciones de la base de datos de la aplicación. No incluye usuarios ni roles internos de admin.
