import mongoose from 'mongoose';

const tripSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Trip title is required'],
      trim: true,
      maxlength: [100, 'Title cannot exceed 100 characters']
    },
    destination: {
      type: String,
      required: [true, 'Destination is required'],
      trim: true
    },
    startDate: {
      type: Date,
      required: [true, 'Start date is required']
    },
    endDate: {
      type: Date,
      required: [true, 'End date is required'],
      validate: {
        validator: function (value) {
          return value >= this.startDate;
        },
        message: 'End date must be greater than or equal to start date'
      }
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID (reference to User) is required']
    },
    participants: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],
    coverImage: {
      type: String,
      default: null,
    },
    packingList: [
      {
        item: { type: String, required: true },
        assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        checked: { type: Boolean, default: false }
      }
    ],
    settledParticipants: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ]
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
  }
);

// Virtual populates for one-to-many relationships
tripSchema.virtual('activities', {
  ref: 'Activity',
  localField: '_id',
  foreignField: 'tripId',
  options: { sort: { time: 1 } }
});

tripSchema.virtual('expenses', {
  ref: 'Expense',
  localField: '_id',
  foreignField: 'tripId'
});

tripSchema.virtual('diaryEntries', {
  ref: 'DiaryEntry',
  localField: '_id',
  foreignField: 'tripId',
  options: { sort: { createdAt: -1 } }
});

// Indexes
tripSchema.index({ userId: 1 });
tripSchema.index({ participants: 1 });
tripSchema.index({ startDate: 1, endDate: 1 });

export default mongoose.model('Trip', tripSchema);
