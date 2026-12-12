/**
 * Wraps an async controller so rejected promises are passed to Express's
 * error-handling middleware instead of becoming unhandled rejections.
 *
 * Without this wrapper every controller would need its own try/catch:
 *
 *   router.get("/", asyncHandler(controller.getThings));
 */
const asyncHandler = (handler) => {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
};

module.exports = asyncHandler;
