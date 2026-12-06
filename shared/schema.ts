import { z } from 'zod';
import { categories } from './types.js';

export const evidenceSchema = z.object({
  quote: z.string().min(1).max(8000), start: z.number().int().min(0), end: z.number().int().min(1),
}).strict();
export const extractionSchema = z.object({
  requirements: z.array(z.object({
    category: z.enum(categories),
    status: z.enum(['confirmed', 'unclear', 'missing']),
    issue: z.enum(['none', 'ambiguous', 'conditional', 'contradiction', 'injection', 'missing']),
    evidence: z.array(evidenceSchema).max(8),
  }).strict()).max(80),
}).strict();
export type Extraction = z.infer<typeof extractionSchema>;
export const analyseRequestSchema = z.object({
  source: z.string().min(1).max(8000).refine(value => value.trim().length > 0, 'Enter a client request.'),
  mode: z.enum(['live', 'demo']), exampleId: z.string().min(1).max(80).optional(),
}).strict();
export const extractionJsonSchema = z.toJSONSchema(extractionSchema);
