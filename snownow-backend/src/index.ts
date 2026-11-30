import path from 'node:path';
import express from 'express';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import cors from 'cors';

import resortRoutes from './routes/resortRoutes.js';
import skierRoutes from './routes/skierRoutes.js';
import skierSessionRoutes from './routes/skierSessionRoutes.js';
import slopeRoutes from './routes/slopeRoutes.js';
import rentalRoutes from './routes/rentalRoutes.js';
import { startSlopesLive } from './realtime/slopesLive.js';
import { liveTestPage } from './realtime/liveTestPage.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || '';

app.use(cors());
app.use(express.json());

// Rutes de l'API
app.use('/api/resorts', resortRoutes);
app.use('/api/skiers', skierRoutes);
app.use('/api/skier-sessions', skierSessionRoutes);
app.use('/api/rentals', rentalRoutes);
app.use('/api/slopes', slopeRoutes);

// Mòdul 1: mapa 3D (/mapa) i panell de l'operari (/operari), a la carpeta public/
app.use(express.static(path.join(__dirname, '..', 'public'), { extensions: ['html'] }));

// Pàgina de prova del temps real (mòdul 1): http://localhost:5000/proves/pistes-en-directe
app.get('/proves/pistes-en-directe', liveTestPage);

// Ruta de prova de salut
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', app: 'SnowNow API' });
});

// Connexió amb MongoDB Atlas
mongoose
  .connect(MONGO_URI)
  .then(() => {
    console.log(' Connectat correctament a MongoDB Atlas (SnowNow)');
    const server = app.listen(PORT, () => {
      console.log(` Servidor backend escoltant al port ${PORT}`);
      // Mòdul 1: Change Streams + WebSocket al mateix port (ws://<IP>:PORT/ws/slopes)
      startSlopesLive(server);
    });
  })
  .catch((err) => {
    console.error(' Error connectant a MongoDB Atlas:', err.message);
  });