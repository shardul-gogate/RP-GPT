// Last middleware: body-parser errors (malformed JSON, too large) become a JSON reply instead of an HTML stack trace.
export const jsonErrorHandler = (err, req, res, next) => {
    if (res.headersSent) return next(err);
    const status = err.status >= 400 && err.status < 500 ? err.status : 500;
    const message = status === 500 ? "Server error." : status === 413 ? "Request body too large." : "Invalid request body.";
    res.status(status).json({ ok: false, message });
};
