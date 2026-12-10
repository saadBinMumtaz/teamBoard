import express from 'express';
import cors from 'cors';
import routes from './routes/index.js';

const app = express();

app.use(cors({ origin: process.env.CLIENT_URL }));
app.use(express.json());

// test route
app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});

app.use('/api', routes);

export default app;