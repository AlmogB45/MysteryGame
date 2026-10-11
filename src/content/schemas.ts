/**
 * Zod schemas for all authored content. Every YAML file under content/ is an object whose top-level
 * keys are collections from `ContentFileSchema`; files are merged by key (arrays concatenated).
 */
import { z } from 'zod';

export const Id = z.string().regex(/^[a-z0-9][a-z0-9_.-]*$/i, 'ids are alphanumeric with _ . -');

// ---------------- names ----------------
export const FamilyNamesSchema = z.object({
  surnames: z.array(z.string().min(1)).min(5),
  maiden: z.array(z.string().min(1)).min(5),
  husband: z.array(z.string().min(1)).min(5),
  wife: z.array(z.string().min(1)).min(5),
  sons: z.array(z.string().min(1)).min(5),
  daughters: z.array(z.string().min(1)).min(5),
});

export const PopulationNamesSchema = z.object({
  male: z.array(z.string()).min(20),
  female: z.array(z.string()).min(20),
  common: z.array(z.string()).min(50),
  district: z.record(z.string(), z.array(z.string())),
});

// ---------------- districts ----------------
export const DistrictSchema = z.object({
  id: Id,
  name: z.string(),
  prefix: z.string().length(2),
  listed: z.boolean(),
  postal: z.array(z.tuple([z.number().int(), z.number().int()])).min(1),
  blurb: z.string(),
  dialect: z.string(),
  economy: z.string(),
  streets: z.array(z.string()).min(4),
  occupations: z.record(z.string(), z.number().positive()),
  mortality: z.number().min(0).max(1),
});

// ---------------- strings ----------------
export const StringsSchema = z.record(z.string(), z.string());

// The full set of collections. Later milestones extend this object.
export const ContentFileSchema = z
  .object({
    familyNames: FamilyNamesSchema.optional(),
    populationNames: PopulationNamesSchema.optional(),
    districts: z.array(DistrictSchema).optional(),
    strings: StringsSchema.optional(),
  })
  .strict();

export type FamilyNames = z.infer<typeof FamilyNamesSchema>;
export type PopulationNames = z.infer<typeof PopulationNamesSchema>;
export type District = z.infer<typeof DistrictSchema>;
export type ContentFile = z.infer<typeof ContentFileSchema>;
