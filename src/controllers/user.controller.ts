import { v4 as uuidv4 } from 'uuid';
import { Request, Response } from 'express';
import User from '../models/User';
import Cart from '../models/Cart';
import asyncHandler from '../middleware/asyncHandler';

const createUser = asyncHandler(async (req: Request, res: Response) => {
  const { name, email } = req.body as { name: string; email: string };

  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    res.sendError(409, 'A user with this email already exists.');
    return;
  }

  const user = await User.create({ userId: uuidv4(), name, email });
  await Cart.create({ userId: user._id });

  res.sendSuccess(
    { userId: user.userId, name: user.name, email: user.email, createdAt: user.createdAt },
    'User created successfully.',
    201
  );
});

const getUser = asyncHandler(async (req: Request, res: Response) => {
  const user = await User.findOne({ userId: req.params.userId });
  if (!user) {
    res.sendError(404, 'User not found.');
    return;
  }
  res.sendSuccess({ userId: user.userId, name: user.name, email: user.email, createdAt: user.createdAt });
});

export { createUser, getUser };
