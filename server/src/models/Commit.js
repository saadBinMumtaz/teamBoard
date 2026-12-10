import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true },
    task: { type: mongoose.Schema.Types.ObjectId, ref: 'Task' },
    sha: { type: String },
    message: { type: String },
    author: { type: String },
    url: { type: String },
    date: { type: Date },
  },
  { timestamps: true }
);

export default mongoose.model('Commit', schema);
