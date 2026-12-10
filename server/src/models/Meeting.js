import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true },
    date: { type: Date, required: true },
    mode: { type: String, enum: ['inperson', 'online'], default: 'inperson' },
    attendees: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    agenda: { type: String },
    notes: { type: String },
    actionItems: [
      {
        text: { type: String },
        assignee: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        dueDate: { type: Date },
      },
    ],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export default mongoose.model('Meeting', schema);
