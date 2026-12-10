import express from 'express';
import cors from 'cors';

const app = express();

app.use(cors({ origin: process.env.CLIENT_URL }));
app.use(express.json());

// test route
app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});

// commit 3 will add: app.use('/api', routes);

export default app;
