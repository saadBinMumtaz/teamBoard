import { Router } from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import Group from '../models/Group.js';
import Session from '../models/Session.js';
import Task from '../models/Task.js';
import Commit from '../models/Commit.js';
import { getSetting } from '../utils/settings.js';
import { emitToGroup } from '../utils/socket.js';
import { logActivity } from '../utils/activity.js';
import { notify } from '../utils/notify.js';

const router = Router();

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function safeHttpUrl(value) {
  return typeof value === 'string' && /^https?:\/\//i.test(value.trim()) ? value.trim() : '';
}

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
    if (!mongoose.isValidObjectId(req.params.groupId)) {
      return res.status(404).json({ message: 'Group not found' });
    }
    const group = await Group.findById(req.params.groupId).select('+githubSecret');
    if (!group) {
      return res.status(404).json({ message: 'Group not found' });
    }

    const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
    const signature = req.headers['x-hub-signature-256'];
    if (!isValidSignature(rawBody, group.githubSecret, signature)) {
      return res.status(401).json({ message: 'Invalid webhook signature' });
    }

    const session = await Session.findById(group.session).select('status');
    if (group.status === 'completed' || (session && session.status !== 'open')) {
      return res.status(400).json({ message: 'This session is closed' });
    }

    const commits = Array.isArray(req.body?.commits) ? req.body.commits : [];
    const keywordsRaw = await getSetting('githubKeywords', 'fixes,closes,resolves');
    const keywordRegexes = String(keywordsRaw)
      .split(',')
      .map((w) => w.trim())
      .filter(Boolean)
      .map((kw) => new RegExp(`\\b${escapeRegex(kw)}\\b`, 'i'));

    let linked = 0;

    for (const item of commits) {
      if (!item || typeof item !== 'object') continue;
      const message = typeof item.message === 'string' ? item.message : '';
      const matches = message.match(/TB-\d+/gi);
      if (!matches) continue;

      const uniqueIds = Array.from(new Set(matches.map((m) => m.toUpperCase())));
      const shouldMoveToReview = keywordRegexes.some((rx) => rx.test(message));

      for (const taskId of uniqueIds) {
        const task = await Task.findOne({ group: group._id, taskId });
        if (!task) continue;

        const sha = typeof item.id === 'string' ? item.id : typeof item.sha === 'string' ? item.sha : '';
        const exists = sha
          ? await Commit.findOne({ group: group._id, task: task._id, sha })
          : null;

        let changed = false;
        if (!exists) {
          const parsedDate = item.timestamp ? new Date(item.timestamp) : new Date();
          await Commit.create({
            group: group._id,
            task: task._id,
            sha,
            message,
            author:
              item.author?.name ||
              item.author?.username ||
              (typeof item.author === 'string' ? item.author : 'Unknown'),
            url: safeHttpUrl(item.url),
            date: Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate,
          });
          linked += 1;
          changed = true;
        }

        if (shouldMoveToReview && !['review', 'done'].includes(task.status)) {
          task.status = 'review';
          await task.save();
          changed = true;
          await logActivity(group._id, group.leader, `${task.taskId} moved to review by GitHub commit`);
          if (task.needsApproval && group.supervisor) {
            await notify(
              group.supervisor,
              `${task.taskId} in ${group.name} is ready for review`,
              `/groups/${group._id}/board`
            );
          }
        }

        if (changed) {
          emitToGroup(group._id, 'task:changed', task);
        }
      }
    }

    return res.json({ ok: true, linked });
  } catch (error) {
    return res.status(500).json({ message: 'Could not process webhook' });
  }
});

export default router;
