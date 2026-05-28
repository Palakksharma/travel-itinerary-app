import mongoose from 'mongoose';

const diaryEntrySchema = new mongoose.Schema(
  {
    tripId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Trip',
      required: [true, 'Trip ID is required'],
      index: true
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required']
    },
    userName: {
      type: String,
      required: [true, 'User Name is required'],
      trim: true
    },
    text: {
      type: String,
      required: [true, 'Memory description text is required'],
      trim: true
    },
    mediaUrl: {
      type: String,
      default: null
    },
    activityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Activity',
      default: null
    }
  },
  {
    timestamps: true
  }
);

// Compound index for retrieval sorted by date
diaryEntrySchema.index({ tripId: 1, createdAt: -1 });

export default mongoose.model('DiaryEntry', diaryEntrySchema);
