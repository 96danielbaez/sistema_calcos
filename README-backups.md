# Copias de seguridad de Sistema Calcos (MongoDB M0 + Google Drive)

El respaldo independiente se ejecuta desde una PC o servidor que tenga acceso de red a MongoDB Atlas y a Google Drive. No depende de los backups administrados de Atlas.

## Requisitos

- Node.js 20.19 o superior.
- MongoDB Database Tools, con mongodump disponible en el PATH.
- Un proyecto de Google Cloud con Google Drive API habilitada.
- Una cuenta de servicio de Google y su archivo JSON de credenciales.
- Una carpeta de Google Drive compartida con el correo de la cuenta de servicio como Editor.
- La IP pública del equipo que ejecuta el respaldo debe estar autorizada en Network Access de MongoDB Atlas.

## Configuración

1. En Google Cloud Console, habilitá Google Drive API.
2. Creá una cuenta de servicio y generá una clave JSON. Guardá el archivo fuera del repositorio, por ejemplo C:\SistemaCalcos-secrets\drive-service-account.json.
3. Creá una carpeta en Google Drive llamada Sistema Calcos - Backups.
4. Compartí esa carpeta con el correo client_email que aparece en el JSON, con permiso de Editor.
5. Copiá el ID de la carpeta desde su URL de Drive.
6. Agregá estas variables al .env local (nunca las subas a GitHub):

   GOOGLE_SERVICE_ACCOUNT_FILE=C:\SistemaCalcos-secrets\drive-service-account.json
   DRIVE_BACKUP_FOLDER_ID=ID_DE_LA_CARPETA
   MONGODB_DATABASE=sistema_calcos

   El script también obtiene el nombre de la base desde la ruta de MONGODB_URI si no definís MONGODB_DATABASE.

7. Instalá MongoDB Database Tools y verificá desde una terminal que mongodump --version funcione.
8. Ejecutá una primera copia manual desde la carpeta del proyecto:

   node scripts/backup-mongodb-drive.js

9. Confirmá que el archivo .archive.gz aparezca en la carpeta de Drive y que el comando termine sin errores.

## Programación diaria en Windows

Usá el Programador de tareas de Windows para ejecutar diariamente, por ejemplo a las 03:00:

- Programa: ruta completa a node.exe.
- Argumentos: ruta completa a scripts\backup-mongodb-drive.js.
- Iniciar en: carpeta raíz del proyecto.
- Ejecutar aunque el usuario no haya iniciado sesión, si el equipo y la cuenta lo permiten.
- Activar "Ejecutar lo antes posible después de un inicio programado perdido".

La PC debe estar encendida, conectada a Internet y no suspendida para que se ejecute la tarea.

## Retención

Después de cada copia, el script conserva:
- Las últimas 7 fechas diarias.
- La copia más reciente de cada una de las últimas 4 semanas.
- La copia más reciente de cada uno de los últimos 3 meses.

Las copias sobrantes se eliminan de la carpeta configurada.

## Restauración de emergencia

1. Descargá el archivo .archive.gz deseado desde Drive.
2. Detené Sistema Calcos y cualquier proceso que escriba en la base.
3. Ejecutá mongorestore apuntando a la URI de destino y al archivo descargado:

   mongorestore --uri="MONGODB_URI_DE_DESTINO" --gzip --archive="database.archive.gz" --drop

4. Verificá los datos antes de volver a habilitar el sistema.

Importante: --drop elimina las colecciones existentes que se restauran. Usalo solamente sobre la base de destino correcta y después de comprobar la URI. Hacé primero una prueba de restauración sobre una base de prueba, nunca sobre producción.

El respaldo no incluye usuarios ni roles internos de admin; incluye los documentos, índices y colecciones de la base de datos de la aplicación.
