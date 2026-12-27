import 'dotenv/config';
import bcrypt from 'bcryptjs';
import connectDB from './config/db.js';
import User from './models/User.js';
import Session from './models/Session.js';
import Milestone from './models/Milestone.js';
import Group from './models/Group.js';
import Proposal from './models/Proposal.js';
import Task from './models/Task.js';
import Activity from './models/Activity.js';
import Announcement from './models/Announcement.js';
import Setting from './models/Setting.js';
import Comment from './models/Comment.js';
import Commit from './models/Commit.js';
import SupervisorRequest from './models/SupervisorRequest.js';
import Notification from './models/Notification.js';
import AuditLog from './models/AuditLog.js';
import Meeting from './models/Meeting.js';
import FileDoc from './models/FileDoc.js';
import Message from './models/Message.js';
import Submission from './models/Submission.js';
import WeeklyReport from './models/WeeklyReport.js';
import Evaluation from './models/Evaluation.js';
import Mark from './models/Mark.js';

const DEMO_PASSWORD = 'password123';

async function seed() {
  if (process.env.NODE_ENV === 'production' && !process.argv.includes('--force')) {
    console.error('Refusing to wipe production database without --force flag.');
    process.exit(1);
  }

  await connectDB();

  await Promise.all([
    User.deleteMany({}),
    Session.deleteMany({}),
    Milestone.deleteMany({}),
    Group.deleteMany({}),
    Proposal.deleteMany({}),
    Task.deleteMany({}),
    Activity.deleteMany({}),
    Announcement.deleteMany({}),
    Setting.deleteMany({}),
    Comment.deleteMany({}),
    Commit.deleteMany({}),
    SupervisorRequest.deleteMany({}),
    Notification.deleteMany({}),
    AuditLog.deleteMany({}),
    Meeting.deleteMany({}),
    FileDoc.deleteMany({}),
    Message.deleteMany({}),
    Submission.deleteMany({}),
    WeeklyReport.deleteMany({}),
    Evaluation.deleteMany({}),
    Mark.deleteMany({}),
  ]);

  const password = await bcrypt.hash(DEMO_PASSWORD, 10);

  const admin = await User.create({
    name: 'System Admin',
    email: 'admin@teamboard.edu',
    password,
    role: 'admin',
  });

  const coordinator = await User.create({
    name: 'Dr. Sana Tariq',
    email: 'coordinator@teamboard.edu',
    password,
    role: 'coordinator',
  });

  const supervisors = await User.insertMany([
    {
      name: 'Dr. Bilal Ahmed',
      email: 'sup1@teamboard.edu',
      password,
      role: 'supervisor',
      area: 'Artificial Intelligence & Machine Learning',
    },
    {
      name: 'Prof. Ayesha Siddiqui',
      email: 'sup2@teamboard.edu',
      password,
      role: 'supervisor',
      area: 'Web Engineering & Cloud Systems',
    },
    {
      name: 'Dr. Kamran Malik',
      email: 'sup3@teamboard.edu',
      password,
      role: 'supervisor',
      area: 'Cybersecurity & Distributed Systems',
    },
  ]);

  const studentNames = [
    'Ali Raza',
    'Fatima Noor',
    'Hassan Mahmood',
    'Zainab Khalid',
    'Usman Farooq',
    'Hira Shahzad',
    'Omar Javed',
    'Maryam Asif',
    'Hamza Nadeem',
  ];

  const students = await User.insertMany(
    studentNames.map((name, i) => ({
      name,
      email: `student${i + 1}@teamboard.edu`,
      regNo: `FA23-BCS-00${i + 1}`,
      password,
      role: 'student',
    }))
  );

  const now = new Date();
  const day = 24 * 60 * 60 * 1000;

  const session = await Session.create({
    name: 'Fall 2026',
    startDate: new Date(now.getTime() - 30 * day),
    endDate: new Date(now.getTime() + 150 * day),
    minGroupSize: 2,
    maxGroupSize: 4,
    maxGroupsPerSupervisor: 5,
    coordinators: [coordinator._id],
    status: 'open',
  });

  const milestones = await Milestone.insertMany([
    {
      session: session._id,
      name: 'Proposal Defense',
      description: 'Submit and defend the initial project proposal.',
      deadline: new Date(now.getTime() + 10 * day),
      fileRequired: true,
    },
    {
      session: session._id,
      name: 'SRS Documentation',
      description: 'Complete Software Requirements Specification document.',
      deadline: new Date(now.getTime() + 35 * day),
      fileRequired: true,
    },
    {
      session: session._id,
      name: 'Design & Prototype',
      description: 'System architecture diagrams and clickable prototype.',
      deadline: new Date(now.getTime() + 65 * day),
      fileRequired: true,
    },
    {
      session: session._id,
      name: 'Mid Evaluation',
      description: 'Working core modules demonstration to the panel.',
      deadline: new Date(now.getTime() + 95 * day),
      fileRequired: false,
    },
    {
      session: session._id,
      name: 'Final Submission & Thesis',
      description: 'Final codebase, deployment link, and bound thesis report.',
      deadline: new Date(now.getTime() + 140 * day),
      fileRequired: true,
    },
  ]);

  const groupSpecs = [
    {
      name: 'Alpha AI',
      inviteCode: 'ALP101',
      title: 'Smart Campus Attendance System',
      description: 'Face-recognition attendance and analytics dashboard for classrooms.',
      tech: 'React, Node.js, Python, MongoDB',
      supervisor: supervisors[0]._id,
      members: students.slice(0, 3),
    },
    {
      name: 'CloudForge',
      inviteCode: 'CLD202',
      title: 'University Lab Resource Scheduler',
      description: 'Real-time lab booking, equipment tracking, and conflict alerts.',
      tech: 'React, Express, Socket.io, MongoDB',
      supervisor: supervisors[1]._id,
      members: students.slice(3, 6),
    },
    {
      name: 'NetShield',
      inviteCode: 'NET303',
      title: 'Campus Network Anomaly Monitor',
      description: 'Automated traffic inspection and real-time alert panel for IT admins.',
      tech: 'React, Node.js, Tailwind, Recharts',
      supervisor: supervisors[2]._id,
      members: students.slice(6, 9),
    },
  ];

  for (const spec of groupSpecs) {
    const memberIds = spec.members.map((m) => m._id);
    const group = await Group.create({
      name: spec.name,
      session: session._id,
      leader: memberIds[0],
      members: memberIds,
      supervisor: spec.supervisor,
      inviteCode: spec.inviteCode,
      status: 'approved',
      title: spec.title,
      description: spec.description,
      taskCounter: 4,
    });

    await Proposal.create({
      group: group._id,
      version: 1,
      title: spec.title,
      abstract: spec.description,
      problem: 'Manual tracking causes delays and lack of visibility.',
      tech: spec.tech,
      status: 'approved',
      feedback: 'Approved for Fall 2026.',
    });

    const sampleTasks = [
      {
        taskNo: 1,
        taskId: 'TB-1',
        title: 'Set up repository and base project',
        description: 'Initialize client and server folders and configure linting.',
        status: 'done',
        assignee: memberIds[0],
        priority: 'high',
        dueDate: new Date(now.getTime() + 5 * day),
        milestone: milestones[0]._id,
        needsApproval: false,
      },
      {
        taskNo: 2,
        taskId: 'TB-2',
        title: 'Design database schema and API contract',
        description: 'Document Mongoose models and REST endpoints.',
        status: 'review',
        assignee: memberIds[1],
        priority: 'high',
        dueDate: new Date(now.getTime() + 12 * day),
        milestone: milestones[1]._id,
        needsApproval: true,
      },
      {
        taskNo: 3,
        taskId: 'TB-3',
        title: 'Build authentication and role UI',
        description: 'Implement login, registration, and protected navigation.',
        status: 'inprogress',
        assignee: memberIds[2],
        priority: 'medium',
        dueDate: new Date(now.getTime() + 20 * day),
        milestone: milestones[2]._id,
        needsApproval: false,
      },
      {
        taskNo: 4,
        taskId: 'TB-4',
        title: 'Prepare mid-evaluation demo deck',
        description: 'Draft slides and test deployment flow.',
        status: 'todo',
        assignee: memberIds[0],
        priority: 'low',
        dueDate: new Date(now.getTime() + 45 * day),
        milestone: milestones[3]._id,
        needsApproval: true,
      },
    ];

    await Task.insertMany(
      sampleTasks.map((t) => ({
        ...t,
        group: group._id,
        createdBy: memberIds[0],
      }))
    );

    await Activity.create({
      group: group._id,
      user: memberIds[0],
      text: `Seeded group ${group.name} with initial tasks`,
    });
  }

  await Announcement.create({
    title: 'Welcome to Fall 2026 FYP Session',
    text: 'Please review the milestone deadlines and keep your Kanban board updated weekly.',
    audience: 'all',
    createdBy: coordinator._id,
  });

  await Setting.insertMany([
    { key: 'imbalancePercent', value: 50 },
    { key: 'inactiveDays', value: 10 },
    { key: 'meetingGapDays', value: 21 },
    { key: 'githubKeywords', value: 'fixes,closes,resolves' },
  ]);

  console.log('Seed complete!');
  console.log('Password for all test accounts:', DEMO_PASSWORD);
  console.log('Admin:       ', admin.email);
  console.log('Coordinator: ', coordinator.email);
  console.log('Supervisors: ', supervisors.map((s) => s.email).join(', '));
  console.log('Students:     student1@teamboard.edu .. student9@teamboard.edu');
  process.exit(0);
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
