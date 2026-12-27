import express from 'express';
import cors from 'cors';
import routes from './routes/index.js';

const app = express();

app.set('trust proxy', 1);
app.use(cors({ origin: process.env.CLIENT_URL || '*' }));
app.use(
  express.json({
    verify: (req, res, buf) => {
      req.rawBody = buf;
    },
  })
);

// test route
app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});

app.use('/api', routes);

// Global JSON error handler (malformed JSON or unhandled Express 5 errors)
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err?.type === 'entity.parse.failed' || err instanceof SyntaxError) {
    return res.status(400).json({ message: 'Invalid JSON request body' });
  }
  return res.status(err?.status || 500).json({ message: 'Internal server error' });
});

export default app;
