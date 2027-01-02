const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config();

const { seedDatabase } = require('./config/seed');
const authRoutes = require('./routes/authRoutes');
const studentRoutes = require('./routes/studentRoutes');
const teacherRoutes = require('./routes/teacherRoutes');
const adminRoutes = require('./routes/adminRoutes');
const superAdminRoutes = require('./routes/superAdminRoutes');
const documentRoutes = require('./routes/documentRoutes');
const supportRoutes = require('./routes/supportRoutes');
const operationsRoutes = require('./routes/operationsRoutes');
const recycleBinRoutes = require('./routes/recycleBinRoutes');
const projectRoutes = require('./routes/projectRoutes');
const collegeRoutes = require('./routes/collegeRoutes');
const feeRoutes = require('./routes/feeRoutes');
const birthdayRoutes = require('./routes/birthdayRoutes');

const app = express();
app.set('trust proxy', 1);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(
  cors({
    origin: process.env.CLIENT_URL ? [process.env.CLIENT_URL, 'http://localhost:5173', 'http://127.0.0.1:5173'] : true,
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan('dev'));

// Static uploaded files (company branding assets cached strongly; dynamic docs short cache)
app.use('/uploads/company', express.static(path.join(__dirname, '..', 'uploads', 'company'), { maxAge: '7d', etag: true }));
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads'), { maxAge: '1h', etag: true }));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'KairoEdge IMS API', timestamp: new Date().toISOString() });
});

app.use('/api/auth', authRoutes);
app.use('/api/student', studentRoutes);
app.use('/api/teacher', teacherRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/superadmin', superAdminRoutes);
app.use('/api/ops', operationsRoutes);
app.use('/api/recycle-bin', recycleBinRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/colleges', collegeRoutes);
app.use('/api/fees', feeRoutes);
app.use('/api/birthdays', birthdayRoutes);
app.use('/api', documentRoutes);
app.use('/api', supportRoutes);

app.use((err, req, res, next) => {
  console.error('Unhandled API Error:', err.code || err.status || '', err.message || err);
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: 'Uploaded file exceeds maximum allowed size (max 10 MB per file)' });
  }
  if (err.name === 'MulterError') {
    return res.status(400).json({ error: err.message || 'Invalid file upload' });
  }
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
});

const PORT = Number(process.env.PORT || 5000);

async function start() {
  try {
    const seedRes = await seedDatabase();
    console.log('[KairoEdge IMS]', seedRes.message);
    app.listen(PORT, () => {
      console.log(`[KairoEdge IMS] Backend server running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start backend server:', err);
    process.exit(1);
  }
}

start();
