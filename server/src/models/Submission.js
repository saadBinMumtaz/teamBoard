import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    milestone: { type: mongoose.Schema.Types.ObjectId, ref: 'Milestone', required: true },
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true },
    version: { type: Number, default: 1 },
    files: [{ name: { type: String }, path: { type: String } }],
    note: { type: String },
    status: { type: String, enum: ['submitted', 'accepted', 'changes'], default: 'submitted' },
    feedback: { type: String },
    isLate: { type: Boolean, default: false },
    submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export default mongoose.model('Submission', schema);
