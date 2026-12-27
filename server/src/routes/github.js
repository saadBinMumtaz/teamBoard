import { Router } from 'express';
import crypto from 'crypto';
import Group from '../models/Group.js';
import Task from '../models/Task.js';
import Commit from '../models/Commit.js';
import { getSetting } from '../utils/settings.js';
import { emitToGroup } from '../utils/socket.js';

const router = Router();

function isValidSignature(rawBody, secret, signature) {
  if (!signature || !secret) return false;
  const expected =
    'sha256=' + crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const expectedBuf = Buffer.from(expected);
  const actualBuf = Buffer.from(String(signature));
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

// GitHub push webhook (no login; verified via HMAC sha256 signature)
router.post('/:groupId', async (req, res) => {
  try {
    const group = await Group.findById(req.params.groupId);
    if (!group) {
      return res.status(404).json({ message: 'Group not found' });
    }

    const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
    const signature = req.headers['x-hub-signature-256'];
    if (!isValidSignature(rawBody, group.githubSecret, signature)) {
      return res.status(401).json({ message: 'Invalid webhook signature' });
    }

    const commits = Array.isArray(req.body?.commits) ? req.body.commits : [];
    const keywordsRaw = await getSetting('githubKeywords', 'fixes,closes,resolves');
    const keywords = String(keywordsRaw)
      .split(',')
      .map((w) => w.trim().toLowerCase())
      .filter(Boolean);

    let linked = 0;

    for (const item of commits) {
      const message = item.message || '';
      const matches = message.match(/TB-\d+/gi);
      if (!matches) continue;

      const uniqueIds = Array.from(new Set(matches.map((m) => m.toUpperCase())));
      const lowerMsg = message.toLowerCase();
      const shouldMoveToReview = keywords.some((kw) => lowerMsg.includes(kw));

      for (const taskId of uniqueIds) {
        const task = await Task.findOne({ group: group._id, taskId });
        if (!task) continue;

        const sha = item.id || item.sha || '';
        const exists = sha
          ? await Commit.findOne({ group: group._id, task: task._id, sha })
          : null;

        if (!exists) {
          await Commit.create({
            group: group._id,
            task: task._id,
            sha,
            message,
            author:
              item.author?.name ||
              item.author?.username ||
              (typeof item.author === 'string' ? item.author : 'Unknown'),
            url: item.url || '',
            date: item.timestamp ? new Date(item.timestamp) : new Date(),
          });
          linked += 1;
        }

        if (shouldMoveToReview && !['review', 'done'].includes(task.status)) {
          task.status = 'review';
          await task.save();
        }

        emitToGroup(group._id, 'task:changed', task);
      }
    }

    return res.json({ ok: true, linked });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

export default router;
