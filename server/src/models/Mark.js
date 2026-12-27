import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    evaluation: { type: mongoose.Schema.Types.ObjectId, ref: 'Evaluation', required: true },
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    evaluator: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    scores: [{ criterion: { type: String }, marks: { type: Number } }],
    comment: { type: String },
    submitted: { type: Boolean, default: false },
    unlockReason: { type: String },
  },
  { timestamps: true }
);

schema.index({ evaluation: 1, group: 1, student: 1, evaluator: 1 }, { unique: true });

export default mongoose.model('Mark', schema);
