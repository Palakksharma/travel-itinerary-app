import { z } from 'zod';

// ─── Registration Schema ──────────────────────────────────────────────────────
export const registerSchema = z.object({
  name: z
    .string()
    .min(2, { message: 'Name must be at least 2 characters long' })
    .max(50, { message: 'Name cannot exceed 50 characters' }),
  email: z.string().email({ message: 'Please provide a valid email address' }),
  password: z.string().min(8, { message: 'Password must be at least 8 characters long' }),
});

// ─── Login Schema ─────────────────────────────────────────────────────────────
export const loginSchema = z.object({
  email: z.string().email({ message: 'Please provide a valid email address' }),
  password: z.string().min(1, { message: 'Password is required' }),
});

// ─── Upgrade Schema ───────────────────────────────────────────────────────────
export const upgradeSchema = z.object({
  secretToken: z.string().min(1, { message: 'Secret upgrade token is required' }),
});

// ─── Trip Schema ──────────────────────────────────────────────────────────────
export const tripSchema = z
  .object({
    title: z
      .string()
      .min(1, { message: 'Trip title is required' })
      .max(100, { message: 'Title cannot exceed 100 characters' }),
    destination: z.string().min(1, { message: 'Destination is required' }),
    startDate: z.string().min(1, { message: 'Start date is required' }),
    endDate: z.string().min(1, { message: 'End date is required' }),
  })
  .refine(
    (data) => {
      const start = new Date(data.startDate);
      const end = new Date(data.endDate);
      return !isNaN(start.getTime()) && !isNaN(end.getTime()) && end >= start;
    },
    {
      message: 'End date must be greater than or equal to start date',
      path: ['endDate'],
    }
  );

// ─── Activity Schema ──────────────────────────────────────────────────────────
export const activitySchema = z.object({
  title: z.string().min(1, { message: 'Activity title is required' }),
  time: z.string().min(1, { message: 'Activity time is required' }),
  cost: z
    .union([z.number(), z.string()])
    .transform((val) => {
      const num = parseFloat(val);
      return isNaN(num) ? 0 : num;
    })
    .pipe(z.number().nonnegative({ message: 'Cost cannot be negative' }))
    .optional()
    .default(0),
  location: z.string().optional().default(''),
  latitude: z.number().nullable().optional().default(null),
  longitude: z.number().nullable().optional().default(null),
});

// ─── Expense Schema ───────────────────────────────────────────────────────────
export const expenseSchema = z.object({
  description: z.string().min(1, { message: 'Expense description is required' }),
  amount: z
    .union([z.number(), z.string()])
    .transform((val) => {
      const num = parseFloat(val);
      return val === '' ? 0 : isNaN(num) ? 0 : num;
    })
    .pipe(z.number().nonnegative({ message: 'Amount must be non-negative' })),
  category: z.enum(['Transport', 'Accommodation', 'Food', 'Activities', 'Permits', 'Other']).optional().default('Other'),
  receiptUrl: z.string().nullable().optional().default(null),
  splitAmong: z.union([z.string(), z.array(z.any())]).optional(),
  isSettlement: z.union([z.boolean(), z.string()]).transform(val => val === 'true' || val === true).optional().default(false),
  paidBy: z.string().optional()
});

// ─── Middleware: Validate ─────────────────────────────────────────────────────
export const validate = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body);
  if (!result.success) {
    const errorMessages = result.error.issues.map((err) => err.message).join(', ');
    return res.status(400).json({
      success: false,
      message: errorMessages,
      errors: result.error.format(),
    });
  }
  // Inject parsed/transformed data back into request body
  req.body = result.data;
  next();
};
