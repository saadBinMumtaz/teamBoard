import { Router } from 'express';
import Setting from '../models/Setting.js';
import { protect } from '../middleware/auth.js';
import { allowRoles } from '../middleware/roles.js';
import { getSetting } from '../utils/settings.js';
import { audit } from '../utils/audit.js';

const router = Router();

// values used when nothing is saved yet
const defaults = {
  imbalancePercent: 50,
  inactiveDays: 10,
  meetingGapDays: 21,
  githubKeywords: 'fixes,closes,resolves',
};

async function readAll() {
  const result = {};
  for (const key of Object.keys(defaults)) {
    result[key] = await getSetting(key, defaults[key]);
  }
  return result;
}

// read all settings (any logged in user)
router.get('/', protect, async (req, res) => {
  try {
    res.json(await readAll());
  } catch (error) {
    res.status(500).json({ message: 'Could not load settings' });
  }
});

// save settings (admin) - validate all keys before persisting any change
router.put('/', protect, allowRoles('admin'), async (req, res) => {
  try {
    const body = req.body ?? {};
    const updates = {};

    for (const key of Object.keys(defaults)) {
      const raw = body[key];
      if (raw === undefined) continue;

      if (typeof defaults[key] === 'number') {
        const num = Number(raw);
        if (!Number.isFinite(num) || num <= 0) {
          return res.status(400).json({ message: `${key} must be a valid number above 0` });
        }
        if (key === 'imbalancePercent' && num > 100) {
          return res.status(400).json({ message: 'imbalancePercent cannot exceed 100' });
        }
        updates[key] = num;
      } else {
        if (typeof raw !== 'string' || !raw.trim()) {
          return res.status(400).json({ message: `${key} must be a non-empty text value` });
        }
        updates[key] = raw.trim();
      }
    }

    for (const [key, value] of Object.entries(updates)) {
      await Setting.findOneAndUpdate({ key }, { value }, { upsert: true });
    }

    await audit(req.user._id, 'change settings', JSON.stringify(updates));
    res.json(await readAll());
  } catch (error) {
    res.status(500).json({ message: 'Could not save settings' });
  }
});

export default router;
