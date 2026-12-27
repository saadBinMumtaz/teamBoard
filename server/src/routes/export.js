import { Router } from 'express';
import mongoose from 'mongoose';
import PDFDocument from 'pdfkit';
import ExcelJS from 'exceljs';
import Group from '../models/Group.js';
import Task from '../models/Task.js';
import Commit from '../models/Commit.js';
import Meeting from '../models/Meeting.js';
import Milestone from '../models/Milestone.js';
import Submission from '../models/Submission.js';
import { protect } from '../middleware/auth.js';
import { getGroupRole } from '../utils/groupAccess.js';
import { audit } from '../utils/audit.js';
import { getDepartmentData } from '../utils/exportData.js';

const router = Router();
router.use(protect);

const heading = (doc, text) => doc.moveDown().fontSize(14).fillColor('black').text(text).fontSize(10);
const line = (doc, text) => doc.fontSize(10).text(text);

function formatDate(value) {
  if (!value) return 'N/A';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? 'N/A' : d.toISOString().slice(0, 10);
}

function startPdf(res, filename) {
  const doc = new PDFDocument({ margin: 40 });
  doc.on('error', () => {
    if (!res.headersSent) res.status(500).json({ message: 'PDF generation failed' });
    else res.end();
  });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  doc.pipe(res);
  return doc;
}

// GET /api/export/group/:groupId: the group's supervisor, coordinator and admin
router.get('/group/:groupId', async (req, res) => {
  try {
    const { groupId } = req.params;
    if (!mongoose.isValidObjectId(groupId)) return res.status(404).json({ message: 'Group not found' });
    const group = await Group.findById(groupId).populate('supervisor', 'name').populate('members', 'name');
    if (!group) return res.status(404).json({ message: 'Group not found' });

    const staff = ['admin', 'coordinator'].includes(req.user.role);
    const isSupervisor =
      req.user.role === 'supervisor' && (await getGroupRole(req.user._id, groupId)) === 'supervisor';
    if (!staff && !isSupervisor) return res.status(403).json({ message: 'Not allowed' });

    const tasks = await Task.find({ group: groupId }).select('status');
    const commits = await Commit.find({ group: groupId }).select('author');
    const meetings = await Meeting.find({ group: groupId }).sort({ date: 1 });
    const milestones = await Milestone.find({ session: group.session }).sort({ deadline: 1 });
    const submissions = await Submission.find({ group: groupId }).sort({ version: -1 });

    const milestoneLines = milestones.map((m) => {
      const last = submissions.find((s) => String(s.milestone) === String(m._id));
      const state = last ? `${last.status}${last.isLate ? ' (late)' : ''}` : 'not submitted';
      return `${m.name} (deadline ${formatDate(m.deadline)}): ${state}`;
    });

    const perAuthor = new Map();
    commits.forEach((c) => {
      const author = c.author || 'Unknown';
      perAuthor.set(author, (perAuthor.get(author) || 0) + 1);
    });

    const meetingLines = meetings.map((m) => {
      const when = formatDate(m.date || m.createdAt);
      const mode = m.mode === 'online' ? 'online' : 'in person';
      return `${when} (${mode}): ${m.agenda || 'Meeting'}`;
    });

    await audit(req.user._id, 'export.group', `Exported PDF of group ${group.name}`);

    const doc = startPdf(res, 'group-report.pdf');
    doc.fontSize(18).text(`Group report: ${group.name}`);
    line(doc, `Supervisor: ${group.supervisor?.name || 'none'}`);
    line(doc, `Status: ${group.status}`);
    line(doc, `Members: ${group.members.map((m) => m.name).join(', ')}`);

    heading(doc, 'Milestones');
    milestoneLines.forEach((text) => line(doc, text));

    heading(doc, 'Contributions');
    line(doc, `Tasks: ${tasks.filter((t) => t.status === 'done').length} done of ${tasks.length}`);
    for (const [author, count] of perAuthor.entries()) {
      line(doc, `${author}: ${count} commits`);
    }
    if (commits.length === 0) line(doc, 'No commits yet');

    heading(doc, 'Meetings');
    line(doc, `Total meetings: ${meetings.length}`);
    meetingLines.forEach((text) => line(doc, text));
    doc.end();
  } catch (error) {
    if (!res.headersSent) return res.status(400).json({ message: error.message });
    return res.end();
  }
});

// GET /api/export/department?session=ID&type=xlsx|pdf: admin and coordinator
router.get('/department', async (req, res) => {
  try {
    if (!['admin', 'coordinator'].includes(req.user.role)) return res.status(403).json({ message: 'Not allowed' });
    const { session, type } = req.query;
    if (!mongoose.isValidObjectId(session)) return res.status(400).json({ message: 'A valid session is required' });
    if (!['xlsx', 'pdf'].includes(type)) return res.status(400).json({ message: 'Type must be xlsx or pdf' });
    const data = await getDepartmentData(session);
    if (!data) return res.status(404).json({ message: 'Session not found' });

    await audit(req.user._id, 'export.department', `Exported ${type} department report of ${data.session}`);

    if (type === 'xlsx') {
      const book = new ExcelJS.Workbook();
      const sheets = [
        ['Groups', ['group', 'supervisor', 'status'], data.groups],
        ['Supervisor load', ['supervisor', 'groups', 'max'], data.load],
        ['Overdue milestones', ['group', 'milestone', 'deadline'], data.overdue],
        ['Marks', ['evaluation', 'group', 'student', 'total'], data.marks],
      ];
      sheets.forEach(([name, keys, rows]) => {
        const sheet = book.addWorksheet(name);
        sheet.columns = keys.map((key) => ({ header: key, key, width: 24 }));
        rows.forEach((row) => sheet.addRow(row));
        sheet.getRow(1).font = { bold: true };
      });
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename="department-report.xlsx"');
      await book.xlsx.write(res);
      return res.end();
    }

    const doc = startPdf(res, 'department-report.pdf');
    doc.fontSize(18).text(`Department report: ${data.session}`);
    heading(doc, 'Groups');
    data.groups.forEach((r) => line(doc, `${r.group} | ${r.supervisor} | ${r.status}`));
    heading(doc, 'Supervisor load');
    data.load.forEach((r) => line(doc, `${r.supervisor}: ${r.groups} of ${r.max} groups`));
    heading(doc, 'Overdue milestones');
    if (data.overdue.length === 0) line(doc, 'None');
    data.overdue.forEach((r) => line(doc, `${r.group} | ${r.milestone} | ${r.deadline}`));
    heading(doc, 'Marks');
    if (data.marks.length === 0) line(doc, 'No submitted marks');
    data.marks.forEach((r) => line(doc, `${r.evaluation} | ${r.group} | ${r.student} | ${r.total}`));
    doc.end();
    return undefined;
  } catch (error) {
    if (!res.headersSent) return res.status(400).json({ message: error.message });
    return res.end();
  }
});

export default router;
