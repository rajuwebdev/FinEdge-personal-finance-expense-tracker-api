const asyncHandler = require("../utils/asyncHandler");
const userService = require("../services/user.service");

const registerUser = asyncHandler(async (req, res) => {
  const user = await userService.registerUser(req.body);

  res.status(201).json({
    success: true,
    message: "User registered successfully",
    data: user,
  });
});

const loginUser = asyncHandler(async (req, res) => {
  const authData = await userService.loginUser(req.body);

  res.status(200).json({
    success: true,
    message: "Login successful",
    data: authData,
  });
});

module.exports = {
  registerUser,
  loginUser,
};
