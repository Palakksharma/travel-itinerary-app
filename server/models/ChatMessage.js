import mongoose from 'mongoose';

const chatMessageSchema = new mongoose.Schema(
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
      required: [true, 'User name is required']
    },
    text: {
      type: String,
      required: [true, 'Message text is required'],
      trim: true
    }
  },
  {
    timestamps: true
  }
);

// Index on tripId and createdAt for high performance history loading
chatMessageSchema.index({ tripId: 1, createdAt: 1 });

export default mongoose.model('ChatMessage', chatMessageSchema);
