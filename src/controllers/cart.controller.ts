import { Request, Response } from 'express';
import User, { IUser } from '../models/User';
import Cart, { ICart } from '../models/Cart';
import { calculateCheckout } from '../services/pricing.service';
import asyncHandler from '../middleware/asyncHandler';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

async function resolveUserAndCart(userId: string): Promise<{ user: IUser | null; cart: ICart | null }> {
  const user = await User.findOne({ userId });
  if (!user) return { user: null, cart: null };
  let cart = await Cart.findOne({ userId: user._id });
  if (!cart) cart = await Cart.create({ userId: user._id });
  return { user, cart };
}

const getCart = asyncHandler(async (req: Request, res: Response) => {
  const { user, cart } = await resolveUserAndCart(req.params.userId as string);
  if (!user || !cart) {
    res.sendError(404, 'User not found.');
    return;
  }
  res.sendSuccess({
    cartId: cart._id,
    userId: user.userId,
    status: cart.status,
    itemCount: cart.items.reduce((s, i) => s + i.quantity, 0),
    items: cart.items,
    expiresAt: cart.expiresAt,
    updatedAt: cart.updatedAt,
  });
});

const upsertItem = asyncHandler(async (req: Request, res: Response) => {
  const { user, cart } = await resolveUserAndCart(req.params.userId as string);
  if (!user || !cart) {
    res.sendError(404, 'User not found.');
    return;
  }

  const { itemId, name, category, price, quantity } = req.body as {
    itemId: string; name: string; category: string; price: number; quantity: number;
  };

  if (cart.status === 'checked_out') {
    cart.items = [];
    cart.status = 'active';
  }

  const existingIdx = cart.items.findIndex(i => i.itemId === itemId);
  const isUpdate = existingIdx !== -1;

  if (isUpdate) {
    cart.items[existingIdx].name = name;
    cart.items[existingIdx].category = category.toLowerCase();
    cart.items[existingIdx].price = price;
    cart.items[existingIdx].quantity = quantity;
    cart.markModified('items');
  } else {
    cart.items.push({ itemId, name, category: category.toLowerCase(), price, quantity, addedAt: new Date() });
  }

  cart.expiresAt = new Date(Date.now() + SEVEN_DAYS_MS);
  await cart.save();

  res.sendSuccess(
    { cartId: cart._id, itemCount: cart.items.reduce((s, i) => s + i.quantity, 0), items: cart.items },
    isUpdate ? 'Item updated in cart.' : 'Item added to cart.',
    isUpdate ? 200 : 201
  );
});

const removeItem = asyncHandler(async (req: Request, res: Response) => {
  const { user, cart } = await resolveUserAndCart(req.params.userId as string);
  if (!user || !cart) {
    res.sendError(404, 'User not found.');
    return;
  }

  const { itemId } = req.params;
  const originalLength = cart.items.length;
  cart.items = cart.items.filter(i => i.itemId !== itemId);

  if (cart.items.length === originalLength) {
    res.sendError(404, 'Item not found in cart.');
    return;
  }

  cart.expiresAt = new Date(Date.now() + SEVEN_DAYS_MS);
  await cart.save();

  res.sendSuccess({
    cartId: cart._id,
    itemCount: cart.items.reduce((s, i) => s + i.quantity, 0),
    items: cart.items,
  }, 'Item removed from cart.');
});

const checkout = asyncHandler(async (req: Request, res: Response) => {
  const { user, cart } = await resolveUserAndCart(req.params.userId as string);
  if (!user || !cart) {
    res.sendError(404, 'User not found.');
    return;
  }

  if (cart.status === 'checked_out') {
    res.sendError(400, 'Cart has already been checked out.');
    return;
  }

  if (cart.items.length === 0) {
    res.sendError(400, 'Cannot checkout an empty cart.');
    return;
  }

  const summary = calculateCheckout(cart.items);
  cart.status = 'checked_out';
  await cart.save();

  res.sendSuccess({
    cartId: cart._id,
    userId: user.userId,
    checkedOutAt: new Date().toISOString(),
    ...summary,
  });
});

export { getCart, upsertItem, removeItem, checkout };
