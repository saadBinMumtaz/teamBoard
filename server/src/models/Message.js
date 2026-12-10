import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true },
    from: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    to: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    text: { type: String },
    task: { type: mongoose.Schema.Types.ObjectId, ref: 'Task' },
    file: { type: mongoose.Schema.Types.ObjectId, ref: 'FileDoc' },
    deleted: { type: Boolean, default: false },
    readBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: true }
);

export default mongoose.model('Message', schema);
