import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    minGroupSize: { type: Number, default: 2 },
    maxGroupSize: { type: Number, default: 4 },
    maxGroupsPerSupervisor: { type: Number, default: 5 },
    coordinators: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    status: { type: String, enum: ['open', 'closed'], default: 'open' },
  },
  { timestamps: true }
);

export default mongoose.model('Session', schema);
