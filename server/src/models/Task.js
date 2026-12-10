import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true },
    taskNo: { type: Number },
    taskId: { type: String },
    title: { type: String, required: true },
    description: { type: String },
    status: { type: String, enum: ['todo', 'inprogress', 'review', 'done'], default: 'todo' },
    assignee: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    priority: { type: String, enum: ['high', 'medium', 'low'], default: 'medium' },
    dueDate: { type: Date },
    milestone: { type: mongoose.Schema.Types.ObjectId, ref: 'Milestone' },
    needsApproval: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reviewNote: { type: String },
  },
  { timestamps: true }
);

export default mongoose.model('Task', schema);
