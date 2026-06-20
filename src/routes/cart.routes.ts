import { Router } from 'express';
import { getCart, upsertItem, removeItem, checkout } from '../controllers/cart.controller';
import { validateDto } from '../middleware/validate';
import { UpsertItemDto } from '../dtos/UpsertItem.dto';
import { mutationLimiter, checkoutLimiter } from '../middleware/rateLimiter';

const router = Router();

/**
 * @swagger
 * /api/carts/{userId}:
 *   get:
 *     tags: [Cart]
 *     summary: Get a user's active cart
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: string
 *         description: UUID v4 of the user
 *     responses:
 *       200:
 *         description: Cart contents
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/ApiResponse'
 *                 - type: object
 *                   properties:
 *                     data:
 *                       $ref: '#/components/schemas/Cart'
 *       404:
 *         description: User not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiResponse'
 */
router.get('/:userId', getCart);

/**
 * @swagger
 * /api/carts/{userId}/items:
 *   post:
 *     tags: [Cart]
 *     summary: Add or update an item in the cart
 *     description: Upserts by itemId. If the item exists all fields are overwritten. If the cart was previously checked out, adding an item resets it to active.
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UpsertItemInput'
 *     responses:
 *       201:
 *         description: Item added to cart
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiResponse'
 *       200:
 *         description: Existing item updated
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiResponse'
 *       400:
 *         description: Validation failed
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ValidationError'
 *       404:
 *         description: User not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiResponse'
 */
router.post('/:userId/items', mutationLimiter, validateDto(UpsertItemDto), upsertItem);

/**
 * @swagger
 * /api/carts/{userId}/items/{itemId}:
 *   delete:
 *     tags: [Cart]
 *     summary: Remove an item from the cart
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: itemId
 *         required: true
 *         schema:
 *           type: string
 *         description: The itemId of the item to remove
 *     responses:
 *       200:
 *         description: Item removed
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiResponse'
 *       404:
 *         description: User or item not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiResponse'
 */
router.delete('/:userId/items/:itemId', mutationLimiter, removeItem);

/**
 * @swagger
 * /api/carts/{userId}/checkout:
 *   get:
 *     tags: [Cart]
 *     summary: Checkout — get pricing summary and mark cart as checked out
 *     description: Calculates tiered promotional pricing (value tier + category diversity bonus, capped at 25%). Marks the cart as checked_out. Returns 400 if cart is empty or already checked out.
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Checkout summary with applied discounts
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/ApiResponse'
 *                 - type: object
 *                   properties:
 *                     data:
 *                       $ref: '#/components/schemas/CheckoutSummary'
 *       400:
 *         description: Cart is empty or already checked out
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiResponse'
 *       404:
 *         description: User not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiResponse'
 */
router.get('/:userId/checkout', checkoutLimiter, checkout);

export default router;
