import { ICartItem } from '../models/Cart';

interface Tier {
  name: string;
  min: number;
  discount: number;
}

interface DiversityBonus {
  minCategories: number;
  bonus: number;
}

export interface Promotion {
  type: 'tier' | 'diversity' | 'cap';
  name: string;
  rate: number;
  description: string;
}

export interface CheckoutSummary {
  itemCount: number;
  subtotal: number;
  tier: string;
  tierDiscount: number;
  uniqueCategories: string[];
  diversityBonus: number;
  totalDiscountRate: number;
  discountAmount: number;
  total: number;
  appliedPromotions: Promotion[];
}

/**
 * Tiered Promotional Campaign Engine
 *
 * Tier thresholds — applied to cart subtotal (pre-discount):
 *   Bronze   $0–$49.99    → 0%
 *   Silver   $50–$99.99   → 5%
 *   Gold     $100–$199.99 → 10%
 *   Platinum $200+        → 15%
 *
 * Diversity bonus — applied on top of tier discount:
 *   2 unique categories → +2%
 *   3 unique categories → +4%
 *   4+ unique categories → +6%
 *
 * Combined discount is hard-capped at 25%.
 * finalTotal = subtotal × (1 – min(tierRate + diversityBonus, 0.25))
 */

const TIERS: Tier[] = [
  { name: 'Platinum', min: 200, discount: 0.15 },
  { name: 'Gold',     min: 100, discount: 0.10 },
  { name: 'Silver',   min: 50,  discount: 0.05 },
  { name: 'Bronze',   min: 0,   discount: 0.00 },
];

const DIVERSITY_BONUSES: DiversityBonus[] = [
  { minCategories: 4, bonus: 0.06 },
  { minCategories: 3, bonus: 0.04 },
  { minCategories: 2, bonus: 0.02 },
];

export const MAX_DISCOUNT = 0.25;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function calculateCheckout(items: ICartItem[]): CheckoutSummary {
  if (!items || items.length === 0) {
    return {
      itemCount: 0,
      subtotal: 0,
      tier: 'Bronze',
      tierDiscount: 0,
      uniqueCategories: [],
      diversityBonus: 0,
      totalDiscountRate: 0,
      discountAmount: 0,
      total: 0,
      appliedPromotions: [],
    };
  }

  const subtotal = round2(items.reduce((sum, i) => sum + i.price * i.quantity, 0));
  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);

  const tier = TIERS.find(t => subtotal >= t.min) as Tier;

  const uniqueCategories = [...new Set(items.map(i => i.category.toLowerCase()))];
  const diversityEntry = DIVERSITY_BONUSES.find(d => uniqueCategories.length >= d.minCategories);
  const diversityBonus = diversityEntry ? diversityEntry.bonus : 0;

  const rawRate = round2(tier.discount + diversityBonus);
  const totalDiscountRate = Math.min(rawRate, MAX_DISCOUNT);
  const discountAmount = round2(subtotal * totalDiscountRate);
  const total = round2(subtotal - discountAmount);

  const appliedPromotions: Promotion[] = [];

  if (tier.discount > 0) {
    appliedPromotions.push({
      type: 'tier',
      name: `${tier.name} Tier`,
      rate: tier.discount,
      description: `Cart value of $${subtotal} qualifies for the ${tier.name} tier (${tier.discount * 100}% off)`,
    });
  }

  if (diversityBonus > 0 && diversityEntry) {
    appliedPromotions.push({
      type: 'diversity',
      name: 'Category Diversity Bonus',
      rate: diversityBonus,
      description: `${uniqueCategories.length} unique categories unlock a ${diversityBonus * 100}% diversity bonus`,
    });
  }

  if (rawRate > MAX_DISCOUNT) {
    appliedPromotions.push({
      type: 'cap',
      name: 'Maximum Discount Cap',
      rate: MAX_DISCOUNT,
      description: `Combined discount capped at ${MAX_DISCOUNT * 100}%`,
    });
  }

  return {
    itemCount,
    subtotal,
    tier: tier.name,
    tierDiscount: tier.discount,
    uniqueCategories,
    diversityBonus,
    totalDiscountRate,
    discountAmount,
    total,
    appliedPromotions,
  };
}

export { TIERS, DIVERSITY_BONUSES };
