require("dotenv").config();

const dns = require("node:dns");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const User = require("../models/User");

// Mantiene la misma configuración DNS utilizada por server.js.
if (process.env.DNS_SERVERS) {
  const dnsServers = process.env.DNS_SERVERS.split(",").map((server) => server.trim()).filter(Boolean);
  if (dnsServers.length > 0) {
    dns.setServers(dnsServers);
    console.log("Servidores DNS configurados:", dnsServers.join(", "));
  }
}

async function main() {
  const { MONGODB_URI, ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;

  if (!MONGODB_URI || !ADMIN_NAME || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
    throw new Error("Completá MONGODB_URI, ADMIN_NAME, ADMIN_EMAIL y ADMIN_PASSWORD en .env.");
  }
  if (ADMIN_PASSWORD.length < 12) {
    throw new Error("La contraseña inicial debe tener al menos 12 caracteres.");
  }

  await mongoose.connect(MONGODB_URI);
  const email = ADMIN_EMAIL.trim().toLowerCase();
  const existing = await User.findOne({ email });

  if (existing) {
    console.log("Ya existe un usuario con ese correo. No se realizaron cambios.");
    return;
  }

  const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 12);
  await User.create({ name: ADMIN_NAME.trim(), email, passwordHash, role: "admin" });
  console.log(`Usuario administrador creado: ${email}`);
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(async () => mongoose.disconnect());
