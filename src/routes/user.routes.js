const express = require("express");

const userController = require("../controllers/user.controller");
const {
  validateCreateUser,
  validateLogin,
} = require("../middleware/validateUser.middleware");

const router = express.Router();

// Register new user
router.post("/", validateCreateUser, userController.registerUser);

// Exchange email + password for a JWT
router.post("/login", validateLogin, userController.loginUser);

module.exports = router;
