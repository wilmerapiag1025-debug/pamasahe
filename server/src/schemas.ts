import { z } from "zod";

const nonnegative = z.number().finite().min(0);
const actualFareMaximum = 9999999999.99;
const actualFare = z.number().finite().min(0).max(actualFareMaximum).superRefine((value, context) => {
  const cents = value * 100;
  if (Math.abs(cents - Math.round(cents)) > 1e-7) {
    context.addIssue({
      code: "custom",
      message: "Actual fare must have no more than two decimal places."
    });
  }
});
const uuid = z.string().uuid();
const date = z.iso.date();
const location = z.string().trim().min(2).max(160);
const distanceTiers = z.array(z.object({
  upToKm: z.number().finite().positive().nullable(),
  fare: nonnegative
}).strict()).min(1).superRefine((tiers, context) => {
  if (tiers.at(-1)?.upToKm !== null) {
    context.addIssue({ code: "custom", message: "The final distance tier must have upToKm set to null." });
  }
  for (let index = 1; index < tiers.length; index += 1) {
    const previous = tiers[index - 1].upToKm;
    const current = tiers[index].upToKm;
    if (previous === null || current === null || current <= previous) {
      context.addIssue({ code: "custom", path: [index, "upToKm"], message: "Distance tier limits must increase strictly." });
    }
  }
});

export const estimateSchema = z.object({
  pickup: location,
  destination: location,
  transportTypeId: uuid
}).strict();

export const tripSchema = estimateSchema.extend({
  tripDate: z.iso.datetime({ offset: true }).optional()
}).strict();

export const tripActualFarePatchSchema = z.object({
  actualFare: actualFare
}).strict();

export const fareRuleCreateSchema = z.object({
  transportTypeId: uuid,
  ruleName: z.string().trim().min(1).max(120),
  baseFare: nonnegative.nullable().optional(),
  includedDistanceKm: nonnegative.nullable().optional(),
  additionalRatePerKm: nonnegative.nullable().optional(),
  distanceTiers: distanceTiers.nullable().optional(),
  sourceName: z.string().trim().min(1).max(160),
  sourceUrl: z.url().refine((value) => ["http:", "https:"].includes(new URL(value).protocol), "Source URL must use HTTP or HTTPS."),
  effectiveDate: date,
  expirationDate: date.nullable().optional()
}).strict().superRefine((rule, context) => {
  const baseFormula = rule.baseFare != null
    && rule.includedDistanceKm != null
    && rule.additionalRatePerKm != null
    && rule.distanceTiers == null;
  const tierFormula = rule.baseFare == null
    && rule.includedDistanceKm == null
    && rule.additionalRatePerKm == null
    && Array.isArray(rule.distanceTiers)
    && rule.distanceTiers.length > 0;
  if (!baseFormula && !tierFormula) {
    context.addIssue({ code: "custom", message: "Provide either all base/per-kilometer fields or a distance-tier schedule, not both." });
  }
  if (rule.expirationDate && rule.expirationDate < rule.effectiveDate) {
    context.addIssue({ code: "custom", path: ["expirationDate"], message: "Expiration date must be on or after the effective date." });
  }
});

export const fareRulePatchSchema = z.object({
  ruleName: z.string().trim().min(1).max(120).optional(),
  baseFare: nonnegative.nullable().optional(),
  includedDistanceKm: nonnegative.nullable().optional(),
  additionalRatePerKm: nonnegative.nullable().optional(),
  distanceTiers: distanceTiers.nullable().optional(),
  sourceName: z.string().trim().min(1).max(160).optional(),
  sourceUrl: z.url().refine((value) => ["http:", "https:"].includes(new URL(value).protocol), "Source URL must use HTTP or HTTPS.").optional(),
  effectiveDate: date.optional(),
  expirationDate: date.nullable().optional(),
  status: z.enum(["draft", "verified", "rejected", "retired"]).optional()
}).strict().refine((value) => Object.keys(value).length > 0, "Provide at least one field to update.");

export const fareRuleQuerySchema = z.object({
  transportTypeId: uuid.optional()
}).strict();

export const transportTypeCreateSchema = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(500).nullable().optional()
}).strict();

export const transportTypePatchSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  isActive: z.boolean().optional()
}).strict().refine((value) => Object.keys(value).length > 0, "Provide at least one field to update.");

export const explanationSchema = z.object({
  question: z.string().trim().min(3).max(1200),
  transportTypeId: uuid.optional(),
  tripId: uuid.optional()
}).strict();
