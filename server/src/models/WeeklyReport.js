import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true },
    weekStart: { type: Date, required: true },
    data: { type: mongoose.Schema.Types.Mixed },
    remarks: { type: String },
    signedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    signedAt: { type: Date },
  },
  { timestamps: true }
);

export default mongoose.model('WeeklyReport', schema);
