import { z } from "zod";
import { NICHES } from "./types";

const optionalUrl = z
  .string()
  .trim()
  .max(300)
  .url("Enter a full link starting with https://")
  .or(z.literal(""));

export const signupSchema = z
  .object({
    name: z.string().trim().min(2, "Enter at least 2 characters").max(100),
    email: z.string().trim().email("Enter a valid email").max(255),
    password: z.string().min(8, "Use at least 8 characters").max(72),
    confirmPassword: z.string(),
  })
  .superRefine(({ password, confirmPassword }, ctx) => {
    if (password !== confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["confirmPassword"],
        message: "Passwords do not match",
      });
    }
  });

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Enter a valid email").max(255),
});

export const resetPasswordSchema = z
  .object({
    password: z.string().min(8, "Use at least 8 characters").max(72),
    confirmPassword: z.string(),
  })
  .superRefine(({ password, confirmPassword }, ctx) => {
    if (password !== confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["confirmPassword"],
        message: "Passwords do not match",
      });
    }
  });

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email").max(255),
  password: z.string().min(1, "Enter your password"),
});

export const bidSchema = z.object({
  priceUsd: z.coerce
    .number({ invalid_type_error: "Enter a number" })
    .positive("Price must be above 0")
    .max(1_000_000),
  pitch: z.string().trim().min(30, "Write at least 30 characters").max(2000),
});

export const creatorProfileSchema = z.object({
  displayName: z.string().trim().min(2).max(80),
  bio: z.string().trim().max(1000),
  location: z.string().trim().max(100),
  gender: z.enum([
    "",
    "woman",
    "man",
    "non_binary",
    "genderqueer",
    "another_identity",
    "prefer_not_to_say",
  ]),
  age: z.union([z.literal(""), z.coerce.number().int().min(13).max(120)]),
  tiktok: optionalUrl,
  instagram: optionalUrl,
  youtube: optionalUrl,
  niches: z.array(z.enum(NICHES)).min(1).max(NICHES.length),
  followers: z.coerce.number().int().min(0),
  avgViews: z.coerce.number().int().min(0),
  engagementRate: z.coerce.number().min(0).max(100),
  portfolioUrl: optionalUrl,
  askingRateUsd: z.coerce.number().positive("Rate must be above 0"),
});

export const brandProfileSchema = z.object({
  companyName: z.string().trim().min(2).max(100),
  website: optionalUrl,
  industry: z.string().trim().min(2).max(60),
  description: z.string().trim().max(1000),
});
