# Sistema Calcos

Aplicación web privada para organizar un emprendimiento de calcos de vinilo.

## Tecnologías
- Node.js + Express
- MongoDB + Mongoose
- EJS, HTML y CSS
- Sesiones almacenadas en MongoDB
- Contraseñas cifradas con bcrypt

## Requisitos
- Node.js 20.19 o superior
- MongoDB local o una instancia de MongoDB Atlas

## Instalación

1. Cloná el repositorio.
2. Instalá dependencias:
   ```bash
   npm install
   ```
3. Copiá `.env.example` a `.env` y completá las variables. Nunca publiques el archivo `.env`.
4. Definí `ADMIN_NAME`, `ADMIN_EMAIL` y `ADMIN_PASSWORD`. La contraseña inicial debe tener al menos 12 caracteres.
5. Creá el usuario administrador:
   ```bash
   npm run crear-admin
   ```
6. Iniciá el sistema:
   ```bash
   npm start
   ```
7. Abrí http://localhost:3000.

Para desarrollo con reinicio automático: `npm run dev`.

## Seguridad

- Las contraseñas se almacenan con hash bcrypt; nunca se guardan en texto plano.
- Las sesiones se almacenan en MongoDB y la sesión se regenera al iniciar sesión.
- Los formularios POST requieren token CSRF.
- Las cookies de sesión usan `httpOnly`, `sameSite=lax` y `secure` cuando `NODE_ENV=production`.
- El formulario de acceso limita intentos de inicio de sesión.
- El cuerpo de los formularios tiene un límite de 10 KB.
- Helmet configura cabeceras HTTP de seguridad.
- Los errores internos no exponen detalles al navegador en producción.
- Usá un `SESSION_SECRET` aleatorio de al menos 32 caracteres.
- En producción, publicá solamente detrás de HTTPS y configurá `NODE_ENV=production`.
- Si la aplicación está detrás de un único proxy HTTPS confiable, configurá `TRUST_PROXY=1`. No lo habilites si Node está expuesto directamente a Internet.
- Restringí el acceso de MongoDB Atlas a las IP necesarias y usá un usuario de base de datos con permisos mínimos.

## Comprobaciones locales

Después de instalar o actualizar dependencias:

```bash
npm audit
npm ls --depth=0
```

Conservá y versioná `package-lock.json` para fijar las versiones exactas instaladas.

## Estado

La primera etapa incluye inicio de sesión, cierre de sesión y un panel inicial. Los módulos de pedidos, inventario, compras y finanzas se incorporarán progresivamente.
