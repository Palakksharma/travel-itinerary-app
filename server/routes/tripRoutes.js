import { Router } from 'express';
import mongoose from 'mongoose';
import fs from 'fs';
import path from 'path';
import Trip from '../models/Trip.js';
import Activity from '../models/Activity.js';
import Expense from '../models/Expense.js';
import DiaryEntry from '../models/DiaryEntry.js';
import ChatMessage from '../models/ChatMessage.js';
import simplifyDebts from '../utils/debtSimplifier.js';
import protect, { authorize } from '../middleware/auth.js';
import { validate, tripSchema, activitySchema, expenseSchema } from '../middleware/validators.js';
import upload from '../middleware/upload.js';

const router = Router();

// ─── Helper: delete a local upload file safely ───────────────────────────────
const deleteUploadedFile = (filePath) => {
  if (!filePath) return;
  // filePath stored as '/uploads/filename.jpg' — strip leading slash for fs
  const localPath = path.join('uploads', path.basename(filePath));
  fs.unlink(localPath, (err) => {
    if (err && err.code !== 'ENOENT') {
      console.error('Failed to delete old cover image:', err.message);
    }
  });
};

// ─── @route   POST /api/trips ────────────────────────────────────────────────
// @desc    Create a new trip (supports optional cover image upload)
// @access  Private (Requires token)
router.post(
  '/',
  protect,
  authorize('operator'),
  upload.single('coverImage'),
  validate(tripSchema),
  async (req, res, next) => {
    try {
      const { title, destination, startDate, endDate } = req.body;

      // 1. Basic validation
      if (!title || !destination || !startDate || !endDate) {
        return res.status(400).json({
          success: false,
          message: 'Please provide title, destination, startDate, and endDate.',
        });
      }

      // 2. Validate dates
      const start = new Date(startDate);
      const end = new Date(endDate);
      if (end < start) {
        return res.status(400).json({
          success: false,
          message: 'End date must be greater than or equal to start date.',
        });
      }

      // 3. Build cover image URL if a file was uploaded
      const coverImage = req.file ? `/uploads/${req.file.filename}` : null;

      // 4. Create the trip
      const trip = await Trip.create({
        title,
        destination,
        startDate,
        endDate,
        userId: req.user.id,
        participants: [req.user.id],
        coverImage,
      });

      res.status(201).json({
        success: true,
        data: trip,
      });
    } catch (err) {
      next(err);
    }
  }
);

// ─── @route   GET /api/trips ─────────────────────────────────────────────────
// @desc    Get all trips belonging to or shared with the logged-in user
// @access  Private (Requires token)
router.get('/', protect, async (req, res, next) => {
  try {
    console.log('GET /api/trips request received. req.user:', req.user);

    // Find trips where user is the creator OR a participant
    // Populate virtual activities and expenses to compute costs on the client/dashboard if needed
    const trips = await Trip.find({
      $or: [
        { userId: req.user.id },
        { participants: req.user.id }
      ]
    })
    .populate('activities')
    .populate('expenses')
    .sort({ startDate: 1 });

    console.log(`Successfully found ${trips.length} trips for user: ${req.user.id}`);

    res.status(200).json({
      success: true,
      count: trips.length,
      data: trips,
    });
  } catch (err) {
    console.error('Error in GET /api/trips route:', err);
    next(err);
  }
});

// ─── @route   GET /api/trips/geocode ─────────────────────────────────────────
// @desc    Geocode a location using Nominatim (server-side proxy to avoid blocking)
// @access  Public
router.get('/geocode', async (req, res, next) => {
  try {
    const { q } = req.query;
    if (!q) {
      return res.status(400).json({
        success: false,
        message: 'Query parameter q is required.',
      });
    }

    const response = await fetch(
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=1`,
      {
        headers: {
          'User-Agent': 'TravelItineraryApp/1.0 (contact@travelitineraryapp.com)',
        },
      }
    );

    if (!response.ok) {
      return res.status(response.status).json({
        success: false,
        message: 'Geocoding service error.',
      });
    }

    const data = await response.json();
    res.status(200).json({
      success: true,
      data,
    });
  } catch (err) {
    console.error('Error in GET /api/trips/geocode:', err);
    next(err);
  }
});

// ─── @route   GET /api/trips/share/:id ───────────────────────────────────────
// @desc    Get public sanitized trip details by ID (No auth required)
// @access  Public
router.get('/share/:id', async (req, res, next) => {
  try {
    const trip = await Trip.findById(req.params.id)
      .populate('userId', 'name email')
      .populate('participants', 'name email')
      .populate('activities')
      .populate('diaryEntries')
      .populate('packingList.assignedTo', 'name email')
      .populate('settledParticipants', 'name email')
      .populate({
        path: 'expenses',
        populate: { path: 'paidBy', select: 'name email' }
      });

    if (!trip) {
      return res.status(404).json({
        success: false,
        message: 'Trip not found.',
      });
    }

    // Run aggregation to calculate total cost
    const activitiesAggregation = await Activity.aggregate([
      { $match: { tripId: new mongoose.Types.ObjectId(req.params.id) } },
      { $group: { _id: null, total: { $sum: '$cost' } } }
    ]);
    const expensesAggregation = await Expense.aggregate([
      { $match: { tripId: new mongoose.Types.ObjectId(req.params.id) } },
      { $group: { _id: null, total: { $sum: '$amount' } } }
    ]);

    const totalCost = (activitiesAggregation[0]?.total || 0) + (expensesAggregation[0]?.total || 0);

    const tripObj = trip.toObject();
    tripObj.totalCost = totalCost;
    tripObj.simplifiedDebts = simplifyDebts(trip);

    res.status(200).json({
      success: true,
      data: tripObj,
    });
  } catch (err) {
    console.error('Error in GET /api/trips/share/:id:', err);
    next(err);
  }
});

// ─── @route   GET /api/trips/:id ─────────────────────────────────────────────
// @desc    Get a single trip by ID with populated participants and virtual activities/expenses
// @access  Private (Requires token)
router.get('/:id', protect, async (req, res, next) => {
  try {
    const trip = await Trip.findById(req.params.id)
      .populate('userId', 'name email')
      .populate('participants', 'name email')
      .populate('activities')
      .populate('diaryEntries')
      .populate('packingList.assignedTo', 'name email')
      .populate('settledParticipants', 'name email')
      .populate({
        path: 'expenses',
        populate: { path: 'paidBy', select: 'name email' }
      });

    if (!trip) {
      return res.status(404).json({
        success: false,
        message: 'Trip not found.',
      });
    }

    // Verify ownership or participation
    const isOwner = (trip.userId._id || trip.userId).toString() === req.user.id;
    const isParticipant = trip.participants.some(
      (p) => p._id.toString() === req.user.id
    );

    if (!isOwner && !isParticipant) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized. You are not a collaborator on this trip.',
      });
    }

    // Run aggregation to calculate total cost by summing activities and expenses
    const activitiesAggregation = await Activity.aggregate([
      { $match: { tripId: new mongoose.Types.ObjectId(req.params.id) } },
      { $group: { _id: null, total: { $sum: '$cost' } } }
    ]);
    const expensesAggregation = await Expense.aggregate([
      { $match: { tripId: new mongoose.Types.ObjectId(req.params.id) } },
      { $group: { _id: null, total: { $sum: '$amount' } } }
    ]);

    const totalCost = (activitiesAggregation[0]?.total || 0) + (expensesAggregation[0]?.total || 0);

    const tripObj = trip.toObject();
    tripObj.totalCost = totalCost;
    tripObj.simplifiedDebts = simplifyDebts(trip);

    // Calculate logged-in user's net balance from the simplified debts
    let userNetBalance = 0;
    tripObj.simplifiedDebts.forEach(debt => {
      if (debt.from === req.user.id) {
        userNetBalance -= debt.amount;
      } else if (debt.to === req.user.id) {
        userNetBalance += debt.amount;
      }
    });
    tripObj.userNetBalance = Math.round(userNetBalance * 100) / 100;

    res.status(200).json({
      success: true,
      data: tripObj,
    });
  } catch (err) {
    console.error('Error in GET /api/trips/:id route:', err);
    next(err);
  }
});

// ─── @route   PUT /api/trips/:id ──────────────────────────────────────────────
// @desc    Update an existing trip details (supports optional cover image replacement)
// @access  Private (Requires token)
router.put(
  '/:id',
  protect,
  upload.single('coverImage'),
  validate(tripSchema),
  async (req, res, next) => {
    try {
      const { title, destination, startDate, endDate } = req.body;

      const trip = await Trip.findById(req.params.id);

      if (!trip) {
        return res.status(404).json({
          success: false,
          message: 'Trip not found.',
        });
      }

      // Only the creator/owner can modify general trip settings
      if (trip.userId.toString() !== req.user.id) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden. Only the owner can modify trip details.',
        });
      }

      if (!title || !destination || !startDate || !endDate) {
        return res.status(400).json({
          success: false,
          message: 'Please provide title, destination, startDate, and endDate.',
        });
      }

      const start = new Date(startDate);
      const end = new Date(endDate);
      if (end < start) {
        return res.status(400).json({
          success: false,
          message: 'End date must be greater than or equal to start date.',
        });
      }

      trip.title = title;
      trip.destination = destination;
      trip.startDate = startDate;
      trip.endDate = endDate;

      // If a new cover image was uploaded, delete the old one and update
      if (req.file) {
        deleteUploadedFile(trip.coverImage);
        trip.coverImage = `/uploads/${req.file.filename}`;
      }

      await trip.save();

      res.status(200).json({
        success: true,
        data: trip,
      });
    } catch (err) {
      console.error('Error in PUT /api/trips/:id route:', err);
      next(err);
    }
  }
);

// ─── @route   DELETE /api/trips/:id ──────────────────────────────────────────
// @desc    Delete a trip and cascade delete activities/expenses
// @access  Private (Requires token)
router.delete('/:id', protect, authorize('operator'), async (req, res, next) => {
  try {
    const trip = await Trip.findById(req.params.id);

    if (!trip) {
      return res.status(404).json({
        success: false,
        message: 'Trip not found.',
      });
    }

    // Only owner can delete
    if (trip.userId.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden. Only the owner can delete this trip.',
      });
    }

    // Delete the trip document
    await Trip.deleteOne({ _id: req.params.id });

    // Cascade delete associated activities and expenses from their collections
    await Activity.deleteMany({ tripId: req.params.id });
    await Expense.deleteMany({ tripId: req.params.id });

    res.status(200).json({
      success: true,
      message: 'Trip and all its relational records deleted successfully.',
    });
  } catch (err) {
    console.error('Error in DELETE /api/trips/:id route:', err);
    next(err);
  }
});

// ─── @route   POST /api/trips/:id/expense ───────────────────────────────────
// @desc    Add an expense to a trip (saved in Expense collection)
// @access  Private (Requires token)
router.post(
  '/:id/expense',
  protect,
  authorize('operator'),
  upload.single('receipt'),
  validate(expenseSchema),
  async (req, res, next) => {
    try {
      const { description, amount, category, splitAmong, isSettlement } = req.body;
      const trip = await Trip.findById(req.params.id);

      if (!trip) {
        if (req.file) deleteUploadedFile(`/uploads/${req.file.filename}`);
        return res.status(404).json({
          success: false,
          message: 'Trip not found.',
        });
      }

      // Only the trip owner (organizer) can log expenses/settlements
      const isOwner = trip.userId.toString() === req.user.id;
      if (!isOwner) {
        if (req.file) deleteUploadedFile(`/uploads/${req.file.filename}`);
        return res.status(403).json({
          success: false,
          message: 'Forbidden. Only the trip organizer can log expenses or settlements.',
        });
      }

      if (!description || typeof amount !== 'number' || amount < 0) {
        if (req.file) deleteUploadedFile(`/uploads/${req.file.filename}`);
        return res.status(400).json({
          success: false,
          message: 'Please provide a valid description and non-negative amount.',
        });
      }

      const receiptUrl = req.file ? `/uploads/${req.file.filename}` : null;

      // CENTRALIZED BILLING:
      // Always paid by the trip owner (operator/organizer)
      const paidBy = trip.userId.toString();

      // Split equally strictly among participants (owner is operator/agent who does not pay a share of the trip expenses)
      const ownerIdStr = trip.userId.toString();
      const participantsExcludingOwner = trip.participants
        .map(p => p.toString())
        .filter(pId => pId !== ownerIdStr);
      
      const uniqueParticipants = [...new Set(participantsExcludingOwner)];
      
      let parsedSplitAmong = [];
      if (uniqueParticipants.length > 0) {
        const splitCount = uniqueParticipants.length;
        const splitShare = Math.round((amount / splitCount) * 100) / 100;
        let totalAssigned = 0;
        parsedSplitAmong = uniqueParticipants.map((memberId, idx) => {
          const shareAmount = idx === uniqueParticipants.length - 1 
            ? Math.round((amount - totalAssigned) * 100) / 100 
            : splitShare;
          totalAssigned += shareAmount;
          return { userId: memberId, amount: shareAmount };
        });
      } else {
        // Fallback: if no participants exist, split with the owner themselves
        parsedSplitAmong = [{ userId: ownerIdStr, amount }];
      }

      // Save as independent document in Expense collection
      await Expense.create({
        tripId: req.params.id,
        description,
        amount,
        category: isSettlement ? 'Other' : (category || 'Other'),
        receiptUrl,
        paidBy,
        splitAmong: parsedSplitAmong,
        isSettlement: !!isSettlement
      });

      // Retrieve all expenses for this trip to return to frontend
      const expenses = await Expense.find({ tripId: req.params.id }).populate(
        'paidBy',
        'name email'
      );

      res.status(200).json({
        success: true,
        data: expenses,
      });
    } catch (err) {
      if (req.file) deleteUploadedFile(`/uploads/${req.file.filename}`);
      console.error('Error in POST /api/trips/:id/expense:', err);
      next(err);
    }
  }
);

// ─── @route   DELETE /api/trips/:id/expense/:expenseId ────────────────────────
// @desc    Delete an expense from a trip
// @access  Private (Requires token)
router.delete('/:id/expense/:expenseId', protect, authorize('operator'), async (req, res, next) => {
  try {
    const trip = await Trip.findById(req.params.id);

    if (!trip) {
      return res.status(404).json({
        success: false,
        message: 'Trip not found.',
      });
    }

    // Find the expense to get its paidBy details and receiptUrl
    const expense = await Expense.findById(req.params.expenseId);
    if (!expense) {
      return res.status(404).json({
        success: false,
        message: 'Expense not found.',
      });
    }

    // Verify permission: trip organizer OR expense creator (paidBy)
    const isOwner = trip.userId.toString() === req.user.id;
    const isExpenseCreator = expense.paidBy.toString() === req.user.id;
    if (!isOwner && !isExpenseCreator) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden. Only the trip organizer or the person who paid can delete this expense.',
      });
    }

    // Safely delete associated receipt upload file
    if (expense.receiptUrl) {
      deleteUploadedFile(expense.receiptUrl);
    }

    await Expense.deleteOne({ _id: req.params.expenseId, tripId: req.params.id });

    // Retrieve all remaining expenses for this trip to return to frontend
    const expenses = await Expense.find({ tripId: req.params.id }).populate(
      'paidBy',
      'name email'
    );

    res.status(200).json({
      success: true,
      data: expenses,
    });
  } catch (err) {
    console.error('Error in DELETE /api/trips/:id/expense/:expenseId:', err);
    next(err);
  }
});

// ─── @route   POST /api/trips/:id/activity ──────────────────────────────────
// @desc    Add an activity directly to a trip (saved in Activity collection)
// @access  Private (Requires token)
router.post('/:id/activity', protect, authorize('operator'), validate(activitySchema), async (req, res, next) => {
  try {
    const { title, time, cost, location, latitude, longitude } = req.body;
    const trip = await Trip.findById(req.params.id);

    if (!trip) {
      return res.status(404).json({
        success: false,
        message: 'Trip not found.',
      });
    }

    // Verify ownership
    if (trip.userId.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden. Only the owner can add activities to this trip.',
      });
    }

    if (!title || !time) {
      return res.status(400).json({
        success: false,
        message: 'Please provide activity title and time.',
      });
    }

    // Save as independent document in Activity collection
    await Activity.create({
      tripId: req.params.id,
      title,
      time,
      cost: typeof cost === 'number' ? cost : 0,
      location: location || '',
      latitude: latitude !== undefined ? latitude : null,
      longitude: longitude !== undefined ? longitude : null
    });

    // Retrieve all activities for this trip to return to frontend
    const activities = await Activity.find({ tripId: req.params.id }).sort({ time: 1 });

    res.status(200).json({
      success: true,
      data: activities,
    });
  } catch (err) {
    console.error('Error in POST /api/trips/:id/activity:', err);
    next(err);
  }
});

// ─── @route   DELETE /api/trips/:id/activity/:activityId ──────────────────────
// @desc    Delete an activity from a trip
// @access  Private (Requires token)
router.delete('/:id/activity/:activityId', protect, authorize('operator'), async (req, res, next) => {
  try {
    const trip = await Trip.findById(req.params.id);

    if (!trip) {
      return res.status(404).json({
        success: false,
        message: 'Trip not found.',
      });
    }

    // Verify ownership
    if (trip.userId.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden. Only the owner can delete activities from this trip.',
      });
    }

    const result = await Activity.deleteOne({ _id: req.params.activityId, tripId: req.params.id });
    if (result.deletedCount === 0) {
      return res.status(404).json({
        success: false,
        message: 'Activity not found.',
      });
    }

    // Retrieve all remaining activities for this trip to return to frontend
    const activities = await Activity.find({ tripId: req.params.id }).sort({ time: 1 });

    res.status(200).json({
      success: true,
      data: activities,
    });
  } catch (err) {
    console.error('Error in DELETE /api/trips/:id/activity/:activityId:', err);
    next(err);
  }
});

// ─── @route   PUT /api/trips/:id/activity/:activityId/upvote ─────────────────
// @desc    Toggle upvote on an activity
// @access  Private (Requires token & collaborator)
router.put('/:id/activity/:activityId/upvote', protect, async (req, res, next) => {
  try {
    const trip = await Trip.findById(req.params.id);
    if (!trip) {
      return res.status(404).json({ success: false, message: 'Trip not found.' });
    }

    const isOwner = trip.userId.toString() === req.user.id;
    const isParticipant = trip.participants.some(p => p.toString() === req.user.id);
    if (!isOwner && !isParticipant) {
      return res.status(403).json({ success: false, message: 'Forbidden. You are not a collaborator on this trip.' });
    }

    const activity = await Activity.findOne({ _id: req.params.activityId, tripId: req.params.id });
    if (!activity) {
      return res.status(404).json({ success: false, message: 'Activity not found.' });
    }

    const userIndex = activity.upvotes.indexOf(req.user.id);
    if (userIndex > -1) {
      activity.upvotes.splice(userIndex, 1);
    } else {
      activity.upvotes.push(req.user.id);
    }

    await activity.save();

    const activities = await Activity.find({ tripId: req.params.id }).sort({ time: 1 });
    res.status(200).json({ success: true, data: activities });
  } catch (err) {
    console.error('Error in PUT /api/trips/:id/activity/:activityId/upvote:', err);
    next(err);
  }
});

// ─── @route   POST /api/trips/:id/activity/:activityId/comment ───────────────
// @desc    Add a comment to an activity
// @access  Private (Requires token & collaborator)
router.post('/:id/activity/:activityId/comment', protect, async (req, res, next) => {
  try {
    const { text } = req.body;
    if (!text || !text.trim()) {
      return res.status(400).json({ success: false, message: 'Comment text is required.' });
    }

    const trip = await Trip.findById(req.params.id);
    if (!trip) {
      return res.status(404).json({ success: false, message: 'Trip not found.' });
    }

    const isOwner = trip.userId.toString() === req.user.id;
    const isParticipant = trip.participants.some(p => p.toString() === req.user.id);
    if (!isOwner && !isParticipant) {
      return res.status(403).json({ success: false, message: 'Forbidden. You are not a collaborator on this trip.' });
    }

    const activity = await Activity.findOne({ _id: req.params.activityId, tripId: req.params.id });
    if (!activity) {
      return res.status(404).json({ success: false, message: 'Activity not found.' });
    }

    activity.comments.push({
      userId: req.user.id,
      name: req.user.name,
      text: text.trim()
    });

    await activity.save();

    const activities = await Activity.find({ tripId: req.params.id }).sort({ time: 1 });
    res.status(200).json({ success: true, data: activities });
  } catch (err) {
    console.error('Error in POST /api/trips/:id/activity/:activityId/comment:', err);
    next(err);
  }
});

// ─── @route   DELETE /api/trips/:id/activity/:activityId/comment/:commentId ───
// @desc    Delete a comment from an activity
// @access  Private (Requires token & authorized user)
router.delete('/:id/activity/:activityId/comment/:commentId', protect, async (req, res, next) => {
  try {
    const trip = await Trip.findById(req.params.id);
    if (!trip) {
      return res.status(404).json({ success: false, message: 'Trip not found.' });
    }

    const isOwner = trip.userId.toString() === req.user.id;
    const isParticipant = trip.participants.some(p => p.toString() === req.user.id);
    if (!isOwner && !isParticipant) {
      return res.status(403).json({ success: false, message: 'Forbidden. You are not a collaborator on this trip.' });
    }

    const activity = await Activity.findOne({ _id: req.params.activityId, tripId: req.params.id });
    if (!activity) {
      return res.status(404).json({ success: false, message: 'Activity not found.' });
    }

    const comment = activity.comments.id(req.params.commentId);
    if (!comment) {
      return res.status(404).json({ success: false, message: 'Comment not found.' });
    }

    const isCommentCreator = comment.userId.toString() === req.user.id;
    if (!isOwner && !isCommentCreator) {
      return res.status(403).json({ success: false, message: 'Forbidden. Only the comment author or the trip organizer can delete this comment.' });
    }

    activity.comments.pull(req.params.commentId);
    await activity.save();

    const activities = await Activity.find({ tripId: req.params.id }).sort({ time: 1 });
    res.status(200).json({ success: true, data: activities });
  } catch (err) {
    console.error('Error in DELETE /api/trips/:id/activity/:activityId/comment/:commentId:', err);
    next(err);
  }
});

// ─── @route   POST /api/trips/:id/join ───────────────────────────────────────
// @desc    Join an existing trip by ID
// @access  Private (Requires token)
router.post('/:id/join', protect, async (req, res, next) => {
  try {
    const trip = await Trip.findById(req.params.id);

    if (!trip) {
      return res.status(404).json({
        success: false,
        message: 'Trip not found. Please verify the Trip ID.',
      });
    }

    // Check if already a participant or owner
    const alreadyParticipant = trip.participants.some(
      (p) => p.toString() === req.user.id
    );

    if (alreadyParticipant || trip.userId.toString() === req.user.id) {
      return res.status(400).json({
        success: false,
        message: 'User is already an owner or member',
      });
    }

    trip.participants.push(req.user.id);
    await trip.save();

    res.status(200).json({
      success: true,
      message: 'Successfully joined the group itinerary!',
      data: trip,
    });
  } catch (err) {
    console.error('Error in POST /api/trips/:id/join:', err);
    next(err);
  }
});

// ─── @route   POST /api/trips/:id/diary ──────────────────────────────────────
// @desc    Add a diary memory to a trip (supports optional photo upload)
// @access  Private (Requires token & collaborator)
router.post(
  '/:id/diary',
  protect,
  upload.single('media'),
  async (req, res, next) => {
    try {
      const { text, activityId } = req.body;
      const trip = await Trip.findById(req.params.id);

      if (!trip) {
        if (req.file) deleteUploadedFile(`/uploads/${req.file.filename}`);
        return res.status(404).json({ success: false, message: 'Trip not found.' });
      }

      // Verify collaborator status
      const isOwner = trip.userId.toString() === req.user.id;
      const isParticipant = trip.participants.some(p => p.toString() === req.user.id);
      if (!isOwner && !isParticipant) {
        if (req.file) deleteUploadedFile(`/uploads/${req.file.filename}`);
        return res.status(403).json({
          success: false,
          message: 'Forbidden. You must be a contributor to post in the diary.',
        });
      }

      if (!text || !text.trim()) {
        if (req.file) deleteUploadedFile(`/uploads/${req.file.filename}`);
        return res.status(400).json({ success: false, message: 'Memory text description is required.' });
      }

      const mediaUrl = req.file ? `/uploads/${req.file.filename}` : null;

      await DiaryEntry.create({
        tripId: req.params.id,
        userId: req.user.id,
        userName: req.user.name,
        text: text.trim(),
        mediaUrl,
        activityId: activityId || null,
      });

      // Retrieve and return all diary entries for the trip
      const diaryEntries = await DiaryEntry.find({ tripId: req.params.id }).sort({ createdAt: -1 });

      res.status(200).json({
        success: true,
        data: diaryEntries,
      });
    } catch (err) {
      if (req.file) deleteUploadedFile(`/uploads/${req.file.filename}`);
      console.error('Error in POST /api/trips/:id/diary:', err);
      next(err);
    }
  }
);

// ─── @route   DELETE /api/trips/:id/diary/:entryId ───────────────────────────
// @desc    Delete a diary entry
// @access  Private (Requires token & collaborator)
router.delete(
  '/:id/diary/:entryId',
  protect,
  async (req, res, next) => {
    try {
      const trip = await Trip.findById(req.params.id);
      if (!trip) {
        return res.status(404).json({ success: false, message: 'Trip not found.' });
      }

      const entry = await DiaryEntry.findById(req.params.entryId);
      if (!entry) {
        return res.status(404).json({ success: false, message: 'Diary entry not found.' });
      }

      // Verify permission: only trip organizer or entry creator can delete
      const isOwner = trip.userId.toString() === req.user.id;
      const isEntryCreator = entry.userId.toString() === req.user.id;
      if (!isOwner && !isEntryCreator) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden. Only the trip organizer or the memory creator can delete this entry.',
        });
      }

      // Delete media file from disk
      if (entry.mediaUrl) {
        deleteUploadedFile(entry.mediaUrl);
      }

      await DiaryEntry.deleteOne({ _id: req.params.entryId });

      const diaryEntries = await DiaryEntry.find({ tripId: req.params.id }).sort({ createdAt: -1 });

      res.status(200).json({
        success: true,
        data: diaryEntries,
      });
    } catch (err) {
      console.error('Error in DELETE /api/trips/:id/diary/:entryId:', err);
      next(err);
    }
  }
);

// ─── Packing List Routes ──────────────────────────────────────────────────────

// @route   POST /api/trips/:id/packing
// @desc    Add packing item to trip (Organizer only)
// @access  Private
router.post('/:id/packing', protect, authorize('operator'), async (req, res, next) => {
  try {
    const { item, assignedTo } = req.body;
    if (!item || !item.trim()) {
      return res.status(400).json({ success: false, message: 'Packing item description is required.' });
    }

    const trip = await Trip.findById(req.params.id);
    if (!trip) {
      return res.status(404).json({ success: false, message: 'Trip not found.' });
    }

    const isOwner = trip.userId.toString() === req.user.id;
    if (!isOwner) {
      return res.status(403).json({ success: false, message: 'Forbidden. Only the organizer can manage packing items.' });
    }

    const newItem = { item: item.trim(), checked: false };
    if (assignedTo) {
      newItem.assignedTo = assignedTo;
    }

    trip.packingList.push(newItem);
    await trip.save();

    const updatedTrip = await Trip.findById(req.params.id).populate('packingList.assignedTo', 'name email');
    res.status(200).json({ success: true, data: updatedTrip.packingList });
  } catch (err) {
    next(err);
  }
});

// @route   PUT /api/trips/:id/packing/:itemId/check
// @desc    Toggle check status of packing item (Collaborators only)
// @access  Private
router.put('/:id/packing/:itemId/check', protect, async (req, res, next) => {
  try {
    const { checked } = req.body;
    const trip = await Trip.findById(req.params.id);
    if (!trip) {
      return res.status(404).json({ success: false, message: 'Trip not found.' });
    }

    const isOwner = trip.userId.toString() === req.user.id;
    const isParticipant = trip.participants.some(p => p.toString() === req.user.id);
    if (!isOwner && !isParticipant) {
      return res.status(403).json({ success: false, message: 'Forbidden. You are not a collaborator on this trip.' });
    }

    const packingItem = trip.packingList.id(req.params.itemId);
    if (!packingItem) {
      return res.status(404).json({ success: false, message: 'Packing item not found.' });
    }

    // Participants can only toggle items assigned to themselves (or unassigned items)
    if (!isOwner) {
      if (packingItem.assignedTo && packingItem.assignedTo.toString() !== req.user.id) {
        return res.status(403).json({ success: false, message: 'Forbidden. You can only check off items assigned to you.' });
      }
    }

    packingItem.checked = checked === true || checked === 'true';
    await trip.save();

    const updatedTrip = await Trip.findById(req.params.id).populate('packingList.assignedTo', 'name email');
    res.status(200).json({ success: true, data: updatedTrip.packingList });
  } catch (err) {
    next(err);
  }
});

// @route   DELETE /api/trips/:id/packing/:itemId
// @desc    Delete a packing item (Organizer only)
// @access  Private
router.delete('/:id/packing/:itemId', protect, authorize('operator'), async (req, res, next) => {
  try {
    const trip = await Trip.findById(req.params.id);
    if (!trip) {
      return res.status(404).json({ success: false, message: 'Trip not found.' });
    }

    const isOwner = trip.userId.toString() === req.user.id;
    if (!isOwner) {
      return res.status(403).json({ success: false, message: 'Forbidden. Only the organizer can manage packing items.' });
    }

    trip.packingList.pull(req.params.itemId);
    await trip.save();

    const updatedTrip = await Trip.findById(req.params.id).populate('packingList.assignedTo', 'name email');
    res.status(200).json({ success: true, data: updatedTrip.packingList });
  } catch (err) {
    next(err);
  }
});

// @route   PUT /api/trips/:id/settle-member
// @desc    Toggle participant's payment settlement status (Operator/Owner only)
// @access  Private
router.put('/:id/settle-member', protect, authorize('operator'), async (req, res, next) => {
  try {
    const { memberId, settled } = req.body;
    if (!memberId) {
      return res.status(400).json({ success: false, message: 'Member ID is required.' });
    }

    const trip = await Trip.findById(req.params.id);
    if (!trip) {
      return res.status(404).json({ success: false, message: 'Trip not found.' });
    }

    // Only trip owner can mark participants as settled
    const isOwner = trip.userId.toString() === req.user.id;
    if (!isOwner) {
      return res.status(403).json({ success: false, message: 'Forbidden. Only the organizer can settle member payments.' });
    }

    // Ensure memberId is a participant or owner
    const isParticipant = trip.participants.some(p => p.toString() === memberId);
    const isTripOwner = trip.userId.toString() === memberId;
    if (!isParticipant && !isTripOwner) {
      return res.status(400).json({ success: false, message: 'User is not a member of this trip.' });
    }

    if (settled === true || settled === 'true') {
      // Add to settledParticipants if not already there
      if (!trip.settledParticipants.includes(memberId)) {
        trip.settledParticipants.push(memberId);
      }
    } else {
      // Remove from settledParticipants
      trip.settledParticipants.pull(memberId);
    }

    await trip.save();

    const updatedTrip = await Trip.findById(req.params.id)
      .populate('userId', 'name email')
      .populate('participants', 'name email')
      .populate('activities')
      .populate('diaryEntries')
      .populate('packingList.assignedTo', 'name email')
      .populate('settledParticipants', 'name email')
      .populate({
        path: 'expenses',
        populate: { path: 'paidBy', select: 'name email' }
      });

    res.status(200).json({ success: true, data: updatedTrip });
  } catch (err) {
    next(err);
  }
});

// ─── @route   GET /api/trips/:id/chat ────────────────────────────────────────
// @desc    Get trip chat history
// @access  Private (Requires token & collaborator)
router.get('/:id/chat', protect, async (req, res, next) => {
  try {
    const trip = await Trip.findById(req.params.id);
    if (!trip) {
      return res.status(404).json({ success: false, message: 'Trip not found.' });
    }

    const isOwner = trip.userId.toString() === req.user.id;
    const isParticipant = trip.participants.some(p => p.toString() === req.user.id);
    if (!isOwner && !isParticipant) {
      return res.status(403).json({ success: false, message: 'Forbidden. You are not a collaborator on this trip.' });
    }

    const messages = await ChatMessage.find({ tripId: req.params.id })
      .sort({ createdAt: 1 })
      .limit(100);

    res.status(200).json({ success: true, data: messages });
  } catch (err) {
    next(err);
  }
});

export default router;
