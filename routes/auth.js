const express = require("express");
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const requireAuth = require("../middleware/requireAuth");

module.exports = function authRoutes(loginLimiter) {
  const router = express.Router();

  router.get("/login", (req, res) => {
    if (req.session.user) return res.redirect("/pedidos");
    res.render("login", { error: null, email: "" });
  });

  router.post("/login", loginLimiter, async (req, res, next) => {
    try {
      const email = String(req.body.email || "").trim().toLowerCase();
      const password = String(req.body.password || "");
      const user = await User.findOne({ email });

      if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
        return res.status(401).render("login", {
          error: "El correo o la contraseña no son correctos.",
          email
        });
      }

      req.session.regenerate((error) => {
        if (error) return next(error);
        req.session.user = {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          role: user.role
        };
        req.session.save((saveError) => {
          if (saveError) return next(saveError);
          res.redirect("/pedidos");
        });
      });
    } catch (error) {
      next(error);
    }
  });

  router.post("/logout", requireAuth, (req, res, next) => {
    req.session.destroy((error) => {
      if (error) return next(error);
      res.clearCookie("sistema_calcos.sid", { httpOnly: true, sameSite: "lax" });
      res.redirect("/login");
    });
  });

  return router;
};
