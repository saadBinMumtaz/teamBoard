import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    text: { type: String, required: true },
    audience: { type: String, enum: ['all', 'students', 'supervisors', 'group'], default: 'all' },
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export default mongoose.model('Announcement', schema);
