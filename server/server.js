const path = require('path');
require('dotenv').config({
  path: path.resolve(__dirname, '.env'),
});

const express = require('express');
const cors = require('cors');
const { spawn } = require('child_process');

const connectDB = require('./src/config/db');

const authRoutes = require('./src/routes/authRoutes');
const spaceRoutes = require('./src/routes/spaceRoutes');
const bookingRoutes = require('./src/routes/bookingRoutes');
const adminRoutes = require('./src/routes/adminRoutes');
const contactRoutes = require('./src/routes/contactRoutes');
const jwt = require('jsonwebtoken');
const User = require('./src/models/User');
const getJwtSecret = require('./src/utils/jwtSecret');


const app = express();

const getAllowedOrigins = () => {
  const origins = [
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    process.env.CLIENT_URL,
    process.env.CORS_ORIGIN,
  ]
    .filter(Boolean)
    .flatMap((origin) => origin.split(','))
    .map((origin) => origin.trim())
    .filter(Boolean);

  return [...new Set(origins)];
};

const allowedOrigins = getAllowedOrigins();
const corsOptions = {
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(new Error(`Origin ${origin} is not allowed by CORS`));
  },
  credentials: true,
};

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  });
  next();
});
app.use(express.json());
app.use(cors(corsOptions));

const http = require('http');
const { Server } = require('socket.io');
const socketUtil = require('./src/utils/socket');
const { startBookingReminderScheduler } = require('./src/services/reminderService');

const PORT = process.env.PORT || 5000;
const MONGODB_URI = process.env.MONGODB_URI;

// health check
app.get('/', (_req, res) => {
  res.json({ service: 'ParkBandhu API', status: 'ok' });
});

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// api routes
app.use('/api/auth', authRoutes);
app.use('/api/spaces', spaceRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/contact', contactRoutes);

// Keep upload errors client-readable without exposing internal paths or stack traces.
app.use((error, _req, res, _next) => {
  if (error?.status === 400 || error?.name === 'MulterError' || error?.message?.startsWith('Only images')) {
    return res.status(400).json({ message: error.message || 'Invalid upload' });
  }
  console.error('Request error:', error?.message || error);
  return res.status(500).json({ message: 'Request could not be completed' });
});

// fallback handler
app.use((req, res) => {
  res.status(404).json({ message: `Route ${req.originalUrl} not found` });
});

const createAdminUser = () => {
  return new Promise((resolve, reject) => {
    const createAdmin = spawn('node', [path.join(__dirname, 'scripts/createAdmin.js')]);
    
    createAdmin.stdout.on('data', (data) => {
      console.log(`stdout: ${data}`);
    });
    
    createAdmin.stderr.on('data', (data) => {
      console.error(`stderr: ${data}`);
    });
    
    createAdmin.on('close', (code) => {
      if (code === 0) {
        console.log('Admin user check/creation completed');
        resolve();
      } else {
        reject(new Error(`Admin creation script exited with code ${code}`));
      }
    });
  });
};

const startServer = async () => {
  // Refuse to start with a known/default signing key: all sessions and sockets
  // must be signed with a deployment-specific secret.
  getJwtSecret();
  await connectDB(process.env.MONGODB_URI);
  console.log('Database connected');

  // Create admin user if not exists
  await createAdminUser();

  startBookingReminderScheduler();

  const server = http.createServer(app);

  const io = new Server(server, {
    cors: {
      origin: allowedOrigins.includes('*') ? '*' : allowedOrigins,
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (typeof token !== 'string' || !token) return next(new Error('Authentication required'));
      const decoded = jwt.verify(token, getJwtSecret());
      const user = await User.findById(decoded.id).select('_id');
      if (!user) return next(new Error('Authentication required'));
      socket.data.userId = String(user._id);
      return next();
    } catch (_error) {
      return next(new Error('Authentication required'));
    }
  });

  // store io instance for controllers
  socketUtil.setIO(io);

  io.on('connection', (socket) => {
    console.log('Socket connected:', socket.id);
    // Only the authenticated account's room is joined; clients cannot choose
    // another user's ID to subscribe to their private booking events.
    socket.join(socket.data.userId);
    socket.on('disconnect', () => {
      console.log('Socket disconnected:', socket.id);
    });
  });

  server.listen(PORT, () => {
    console.log(`🚀 PARKBANDHU server running on port ${PORT}`);
  });

  server.on('error', (err) => {
    console.error('Server error:', err);
  });
};

startServer().catch(err => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
