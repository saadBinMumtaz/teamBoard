import { Router } from 'express';
import crypto from 'crypto';
import multer from 'multer';
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import FileDoc from '../models/FileDoc.js';
import Group from '../models/Group.js';
import { protect } from '../middleware/auth.js';
import { canAccessGroup, isGroupOpen } from '../utils/groupAccess.js';
import { logActivity } from '../utils/activity.js';

const router = Router();
router.use(protect);

const here = path.dirname(fileURLToPath(import.meta.url));
const UPLOAD_ROOT = path.resolve(here, '../../uploads');
const allowedTypes = ['.pdf', '.docx', '.pptx', '.png', '.jpg', '.jpeg', '.zip'];

// Keep the file in memory first, so the group can be checked before saving to disk
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!allowedTypes.includes(ext)) {
      return cb(new Error('File type not allowed. Use pdf, docx, pptx, png, jpg or zip'));
    }
    return cb(null, true);
  },
});

function receiveFile(req, res, next) {
  upload.single('file')(req, res, (error) => {
    if (!error) return next();
    const message = error.code === 'LIMIT_FILE_SIZE' ? 'File is too large (20 MB max)' : error.message;
    return res.status(400).json({ message });
  });
}

// POST /api/files (form data: group and file)
router.post('/', receiveFile, async (req, res) => {
  let writtenPath = '';
  try {
    const groupId = req.body?.group;
    if (!groupId || !mongoose.isValidObjectId(groupId)) {
      return res.status(400).json({ message: 'A valid group is required' });
    }
    if (!req.file) return res.status(400).json({ message: 'Please choose a file' });

    const group = await Group.findById(groupId);
    if (!group) return res.status(404).json({ message: 'Group not found' });
    if (!(await canAccessGroup(req.user, group._id))) {
      return res.status(403).json({ message: 'You are not allowed to upload to this group' });
    }
    if (!(await isGroupOpen(group))) {
      return res.status(400).json({ message: 'This session is closed' });
    }

    const name = path.basename(req.file.originalname);
    const last = await FileDoc.findOne({ group: group._id, name }).sort({ version: -1 });
    const version = last ? last.version + 1 : 1;

    const safeName = name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storedName = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${safeName}`;
    const folder = path.join(UPLOAD_ROOT, String(group._id));
    await fsp.mkdir(folder, { recursive: true });
    writtenPath = path.join(folder, storedName);
    await fsp.writeFile(writtenPath, req.file.buffer);

    const file = await FileDoc.create({
      group: group._id,
      name,
      version,
      path: `${group._id}/${storedName}`,
      size: req.file.size,
      uploadedBy: req.user._id,
    });
    writtenPath = '';

    await logActivity(group._id, req.user._id, `${req.user.name} uploaded ${name} (version ${version})`);
    return res.status(201).json(file);
  } catch (error) {
    if (writtenPath) {
      await fsp.unlink(writtenPath).catch(() => {});
    }
    return res.status(400).json({ message: error.message });
  }
});

// GET /api/files?group=ID
router.get('/', async (req, res) => {
  try {
    const groupId = req.query.group;
    if (!groupId || !mongoose.isValidObjectId(groupId)) {
      return res.status(400).json({ message: 'A valid group is required' });
    }

    const group = await Group.findById(groupId);
    if (!group) return res.status(404).json({ message: 'Group not found' });
    if (!(await canAccessGroup(req.user, group._id))) {
      return res.status(403).json({ message: 'You are not allowed to view these files' });
    }

    const files = await FileDoc.find({ group: group._id })
      .sort({ name: 1, version: -1 })
      .populate('uploadedBy', 'name');
    return res.json(files);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

// GET /api/files/:id/download
router.get('/:id/download', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'File not found' });
    }
    const file = await FileDoc.findById(req.params.id);
    if (!file) return res.status(404).json({ message: 'File not found' });

    if (!(await canAccessGroup(req.user, file.group))) {
      return res.status(403).json({ message: 'You are not allowed to download this file' });
    }

    const fullPath = path.resolve(UPLOAD_ROOT, file.path);
    const rel = path.relative(UPLOAD_ROOT, fullPath);
    if (rel.startsWith('..') || path.isAbsolute(rel) || !fs.existsSync(fullPath)) {
      return res.status(404).json({ message: 'File is missing on the server' });
    }
    return res.download(fullPath, file.name, (err) => {
      if (err && !res.headersSent) {
        res.status(500).json({ message: 'Download failed' });
      }
    });
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

export default router;
