import mongoose, { Document, Schema } from 'mongoose';

export interface ICartItem {
  itemId: string;
  name: string;
  category: string;
  price: number;
  quantity: number;
  addedAt: Date;
}

export interface ICart extends Document {
  userId: mongoose.Types.ObjectId;
  status: 'active' | 'checked_out';
  items: ICartItem[];
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const cartItemSchema = new Schema<ICartItem>(
  {
    itemId: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true, lowercase: true },
    price: { type: Number, required: true, min: 0 },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      validate: { validator: Number.isInteger, message: 'Quantity must be a whole number' },
    },
    addedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

const cartSchema = new Schema<ICart>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    status: { type: String, enum: ['active', 'checked_out'], default: 'active' },
    items: [cartItemSchema],
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + SEVEN_DAYS_MS),
      index: { expireAfterSeconds: 0 },
    },
  },
  { timestamps: true }
);

export default mongoose.model<ICart>('Cart', cartSchema);
