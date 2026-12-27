import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    session: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', required: true },
    leader: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    members: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    supervisor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    inviteCode: { type: String, unique: true },
    status: { type: String, enum: ['forming', 'pending', 'approved', 'completed'], default: 'forming' },
    title: { type: String },
    description: { type: String },
    repoUrl: { type: String },
    githubSecret: { type: String, select: false },
    taskCounter: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export default mongoose.model('Group', schema);
