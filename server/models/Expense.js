import mongoose from 'mongoose';

const expenseSchema = new mongoose.Schema(
  {
    tripId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Trip',
      required: [true, 'Trip ID is required'],
      index: true
    },
    description: {
      type: String,
      required: [true, 'Expense description is required'],
      trim: true
    },
    amount: {
      type: Number,
      required: [true, 'Expense amount is required'],
      min: [0, 'Expense amount cannot be negative']
    },
    paidBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'paidBy user reference is required']
    },
    category: {
      type: String,
      enum: ['Transport', 'Accommodation', 'Food', 'Activities', 'Permits', 'Other'],
      default: 'Other'
    },
    receiptUrl: {
      type: String,
      default: null
    },
    splitAmong: [
      {
        userId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
          required: true
        },
        amount: {
          type: Number,
          required: true
        }
      }
    ],
    isSettlement: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true
  }
);

export default mongoose.model('Expense', expenseSchema);
