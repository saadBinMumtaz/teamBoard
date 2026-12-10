import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true },
    version: { type: Number, default: 1 },
    title: { type: String, required: true },
    abstract: { type: String },
    problem: { type: String },
    tech: { type: String },
    fileUrl: { type: String },
    status: { type: String, enum: ['submitted', 'changes', 'rejected', 'supervisorApproved', 'approved'], default: 'submitted' },
    feedback: { type: String },
  },
  { timestamps: true }
);

export default mongoose.model('Proposal', schema);
