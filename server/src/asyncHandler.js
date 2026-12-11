// Express 4 does not forward rejected promises from async route handlers
// to the error middleware: a thrown error would hang the request and can
// crash Node on an unhandled rejection. This wrapper turns every async
// handler into one that forwards rejections to next(err), so the central
// error handler in app.js answers with a clean 500 instead.
function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

module.exports = { asyncHandler };
