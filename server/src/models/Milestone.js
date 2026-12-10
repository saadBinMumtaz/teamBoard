import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    session: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', required: true },
    name: { type: String, required: true },
    description: { type: String },
    deadline: { type: Date, required: true },
    fileRequired: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default mongoose.model('Milestone', schema);
