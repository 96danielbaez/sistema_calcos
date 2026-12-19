const crypto = require("node:crypto");

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

module.exports = function csrfProtection(req, res, next) {
  if (!req.session) {
    return next(new Error("El middleware CSRF requiere sesiones."));
  }

  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(32).toString("hex");
  }

  res.locals.csrfToken = req.session.csrfToken;

  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  const submittedToken = req.body && req.body._csrf;
  const expectedToken = req.session.csrfToken;

  if (typeof submittedToken !== "string" || typeof expectedToken !== "string") {
    return res.status(403).send("Solicitud no válida. Actualizá la página e intentá nuevamente.");
  }

  const submitted = Buffer.from(submittedToken);
  const expected = Buffer.from(expectedToken);

  if (submitted.length !== expected.length || !crypto.timingSafeEqual(submitted, expected)) {
    return res.status(403).send("Solicitud no válida. Actualizá la página e intentá nuevamente.");
  }

  next();
};
