import { Router } from 'express';
import mongoose from 'mongoose';
import Message from '../models/Message.js';
import Group from '../models/Group.js';
import Task from '../models/Task.js';
import FileDoc from '../models/FileDoc.js';
import { protect } from '../middleware/auth.js';
import { canAccessGroup } from '../utils/groupAccess.js';
import { audit } from '../utils/audit.js';
import { emitToGroup, emitToUser } from '../utils/socket.js';

const router = Router();
router.use(protect);

const sameId = (a, b) => String(a?._id || a) === String(b?._id || b);

// Members (leader included) and the supervisor
function isGroupPerson(group, userId) {
  return sameId(group.supervisor, userId) || group.members.some((member) => sameId(member, userId));
}

function withDetails(query) {
  return query
    .populate('from', 'name role')
    .populate('file', 'name version')
    .populate('task', 'taskId title');
}

// A deleted message keeps its text in the database but is hidden in the response
function clean(message) {
  const obj = message.toObject ? message.toObject() : message;
  if (obj.deleted) {
    obj.text = '';
    obj.task = null;
    obj.file = null;
  }
  return obj;
}

async function loadGroup(groupId) {
  if (!mongoose.isValidObjectId(groupId)) return null;
  return Group.findById(groupId);
}

async function checkExtras(group, body) {
  if (body.task) {
    if (!mongoose.isValidObjectId(body.task)) return 'Invalid task';
    const task = await Task.findOne({ _id: body.task, group: group._id });
    if (!task) return 'This task is not in the group';
  }
  if (body.file) {
    if (!mongoose.isValidObjectId(body.file)) return 'Invalid file';
    const file = await FileDoc.findOne({ _id: body.file, group: group._id });
    if (!file) return 'This file is not in the group';
  }
  return null;
}

async function saveMessage(group, req, to) {
  const text = req.body.text?.trim();
  if (!text) return { error: 'Message text is required' };
  const extraError = await checkExtras(group, req.body);
  if (extraError) return { error: extraError };

  const created = await Message.create({
    group: group._id,
    from: req.user._id,
    to: to || undefined,
    text,
    task: req.body.task || undefined,
    file: req.body.file || undefined,
    readBy: [req.user._id],
  });
  const message = await withDetails(Message.findById(created._id));
  return { message: clean(message) };
}

// Checks the two people of a direct chat. Replies and returns null when not allowed.
async function directContext(req, res) {
  const group = await loadGroup(req.params.groupId);
  if (!group) {
    res.status(404).json({ message: 'Group not found' });
    return null;
  }
  const otherId = req.params.userId;
  if (!mongoose.isValidObjectId(otherId) || sameId(otherId, req.user._id)) {
    res.status(400).json({ message: 'Choose another person in the group' });
    return null;
  }
  if (!isGroupPerson(group, req.user._id) || !isGroupPerson(group, otherId)) {
    res.status(403).json({ message: 'You can only chat with people of your group' });
    return null;
  }
  return { group, otherId };
}

// GET /api/chat/unread: unread count for each of my groups
router.get('/unread', async (req, res) => {
  try {
    const me = req.user._id;
    const groups = await Group.find({
      $or: [{ leader: me }, { members: me }, { supervisor: me }],
    }).select('name');

    const counts = await Promise.all(
      groups.map(async (group) => ({
        group: group._id,
        name: group.name,
        unread: await Message.countDocuments({
          group: group._id,
          from: { $ne: me },
          readBy: { $ne: me },
          deleted: { $ne: true },
          $or: [{ to: null }, { to: me }],
        }),
      }))
    );
    return res.json(counts);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

// POST /api/chat/read/:groupId: mark the group channel and my direct messages as read
router.post('/read/:groupId', async (req, res) => {
  try {
    const group = await loadGroup(req.params.groupId);
    if (!group) return res.status(404).json({ message: 'Group not found' });
    if (!(await canAccessGroup(req.user, group._id))) {
      return res.status(403).json({ message: 'You are not allowed to use this chat' });
    }

    const me = req.user._id;
    const withUser = req.query.with;
    const filter = {
      group: group._id,
      from: { $ne: me },
      readBy: { $ne: me },
      deleted: { $ne: true },
    };
    if (withUser && mongoose.isValidObjectId(withUser)) {
      filter.from = withUser;
      filter.to = me;
    } else if (withUser === 'group') {
      filter.to = null;
    } else {
      filter.$or = [{ to: null }, { to: me }];
    }

    const result = await Message.updateMany(filter, { $addToSet: { readBy: me } });
    return res.json({ updated: result.modifiedCount });
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

// GET /api/chat/group/:groupId (group people and staff)
router.get('/group/:groupId', async (req, res) => {
  try {
    const group = await loadGroup(req.params.groupId);
    if (!group) return res.status(404).json({ message: 'Group not found' });
    if (!(await canAccessGroup(req.user, group._id))) {
      return res.status(403).json({ message: 'You are not allowed to read this chat' });
    }

    const messages = await withDetails(Message.find({ group: group._id, to: null }).sort({ createdAt: 1 }));
    return res.json(messages.map(clean));
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

// POST /api/chat/group/:groupId (members and supervisor only)
router.post('/group/:groupId', async (req, res) => {
  try {
    const group = await loadGroup(req.params.groupId);
    if (!group) return res.status(404).json({ message: 'Group not found' });
    if (!isGroupPerson(group, req.user._id)) {
      return res.status(403).json({ message: 'Only group members and the supervisor can send messages' });
    }

    const { message, error } = await saveMessage(group, req, null);
    if (error) return res.status(400).json({ message: error });

    emitToGroup(String(group._id), 'chat:new', message);
    return res.status(201).json(message);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

// GET /api/chat/direct/:groupId/:userId (only the two people)
router.get('/direct/:groupId/:userId', async (req, res) => {
  try {
    const context = await directContext(req, res);
    if (!context) return null;

    const me = req.user._id;
    const messages = await withDetails(
      Message.find({
        group: context.group._id,
        $or: [
          { from: me, to: context.otherId },
          { from: context.otherId, to: me },
        ],
      }).sort({ createdAt: 1 })
    );
    return res.json(messages.map(clean));
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

// POST /api/chat/direct/:groupId/:userId (only the two people)
router.post('/direct/:groupId/:userId', async (req, res) => {
  try {
    const context = await directContext(req, res);
    if (!context) return null;

    const { message, error } = await saveMessage(context.group, req, context.otherId);
    if (error) return res.status(400).json({ message: error });

    emitToUser(String(context.otherId), 'chat:new', message);
    return res.status(201).json(message);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

// DELETE /api/chat/:messageId (only the sender)
router.delete('/:messageId', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.messageId)) {
      return res.status(404).json({ message: 'Message not found' });
    }
    const message = await Message.findById(req.params.messageId);
    if (!message) return res.status(404).json({ message: 'Message not found' });
    if (!sameId(message.from, req.user._id)) {
      return res.status(403).json({ message: 'You can only delete your own messages' });
    }

    message.deleted = true;
    await message.save();
    await audit(req.user._id, 'chat.delete', `Deleted message ${message._id} in group ${message.group}`);

    const saved = await withDetails(Message.findById(message._id));
    const cleaned = clean(saved);
    if (message.to) {
      emitToUser(String(message.to), 'chat:new', cleaned);
    } else {
      emitToGroup(String(message.group), 'chat:new', cleaned);
    }
    return res.json(cleaned);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

export default router;