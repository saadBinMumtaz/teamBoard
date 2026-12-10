import 'dotenv/config';
import http from 'http';
import app from './app.js';
import connectDB from './config/db.js';

const PORT = process.env.PORT || 5000;

// commit 3 will add setupSocket(server) and startJobs() here
const server = http.createServer(app);

await connectDB();
server.listen(PORT, () => {
  console.log('Server running on port ' + PORT);
});
