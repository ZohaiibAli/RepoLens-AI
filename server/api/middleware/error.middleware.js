// eslint-disable-next-line no-unused-vars -- Express identifies error handlers by arity (4 args).
const errorHandler = (err, req, res, next) => {
  let statusCode = err.statusCode || (res.statusCode !== 200 ? res.statusCode : 500);
  let message = err.message || "Server error";

  // A malformed :id in the URL reaches Mongoose as a CastError. Without this it
  // surfaces as a 500 with a driver-internal message; it is really a bad request.
  if (err.name === "CastError") {
    statusCode = 400;
    message = "Invalid identifier in request URL";
  }

  // Duplicate key on the unique email index — report it as the conflict it is.
  if (err.code === 11000) {
    statusCode = 409;
    message = "That value is already taken";
  }

  if (err.name === "ValidationError") {
    statusCode = 400;
    message = Object.values(err.errors || {}).map(e => e.message).join(", ") || message;
  }

  if (statusCode >= 500) console.error(err);

  res.status(statusCode).json({
    message,
    stack: process.env.NODE_ENV === "development" ? err.stack : undefined
  });
};

module.exports = errorHandler;
