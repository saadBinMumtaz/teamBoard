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
    res.status(500).json({ message: error.message });
  }
});

// save settings (admin)
router.put('/', protect, allowRoles('admin'), async (req, res) => {
  try {
    for (const key of Object.keys(defaults)) {
      let value = req.body[key];
      if (value === undefined) continue;

      if (typeof defaults[key] === 'number') {
        value = Number(value);
        if (isNaN(value) || value <= 0) {
          return res.status(400).json({ message: key + ' must be a number above 0' });
        }
      }

      await Setting.findOneAndUpdate({ key }, { value }, { upsert: true });
    }

    await audit(req.user._id, 'change settings', JSON.stringify(req.body));
    res.json(await readAll());
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;