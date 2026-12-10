import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    session: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', required: true },
    name: { type: String, required: true },
    type: { type: String, enum: ['mid', 'final'], default: 'mid' },
    rubric: [{ criterion: { type: String }, maxMarks: { type: Number } }],
    panels: [
      {
        evaluators: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
        groups: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Group' }],
        date: { type: Date },
        time: { type: String },
        room: { type: String },
      },
    ],
  },
  { timestamps: true }
);

export default mongoose.model('Evaluation', schema);
