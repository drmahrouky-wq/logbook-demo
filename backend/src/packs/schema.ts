import { z } from 'zod';

export const CompetencyLevelSchema = z.object({
  code: z.string().trim().min(1, 'Competency code is required').max(6, 'Competency code max 6 chars'),
  label: z.string().trim().min(1, 'Competency label is required')
});

export const OperativeStepSchema = z.object({
  id: z.number().int().positive('Step ID must be a positive integer'),
  label: z.string().trim().min(1, 'Step label is required')
});

export const TemplateSchema = z
  .object({
    steps: z.array(OperativeStepSchema).min(1, 'Template must define at least one step'),
    difficulties_and_complications: z
      .array(z.string().trim().min(1))
      .min(1, 'Template must define at least one difficulty/complication option')
  })
  .superRefine((template, ctx) => {
    const seenStepIds = new Set<number>();
    template.steps.forEach((step, idx) => {
      if (seenStepIds.has(step.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['steps', idx, 'id'],
          message: `Duplicate step id ${step.id} in template`
        });
      }
      seenStepIds.add(step.id);
    });
  });

export const ProcedureSchema = z.object({
  id: z
    .string()
    .trim()
    .regex(/^[a-z0-9_]+$/, 'Procedure id must contain only lowercase letters, numbers, and underscores'),
  name: z.string().trim().min(1, 'Procedure name is required'),
  category: z.string().trim().min(1, 'Procedure category is required'),
  template: z.string().trim().min(1, 'Procedure template reference is required'),
  active_steps: z
    .array(z.number().int().positive())
    .min(1, 'Procedure must enable at least one active step')
});

export const SpecialtyPackSchema = z
  .object({
    specialty_id: z
      .string()
      .trim()
      .min(2)
      .max(64)
      .regex(/^[a-z0-9_]+$/, 'specialty_id must contain only lowercase letters, numbers, and underscores'),
    specialty_name: z.string().trim().min(2, 'specialty_name is required'),
    competency_levels: z
      .array(CompetencyLevelSchema)
      .min(1, 'At least one competency level is required'),
    templates: z
      .record(z.string().min(1), TemplateSchema)
      .refine((obj) => Object.keys(obj).length > 0, {
        message: 'At least one operative template is required'
      }),
    procedures: z
      .array(ProcedureSchema)
      .min(1, 'At least one procedure must be defined')
  })
  .superRefine((pack, ctx) => {
    const seenCodes = new Set<string>();
    pack.competency_levels.forEach((lvl, idx) => {
      if (seenCodes.has(lvl.code)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['competency_levels', idx, 'code'],
          message: `Duplicate competency level code "${lvl.code}"`
        });
      }
      seenCodes.add(lvl.code);
    });

    const seenProcIds = new Set<string>();
    pack.procedures.forEach((proc, pIdx) => {
      if (seenProcIds.has(proc.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['procedures', pIdx, 'id'],
          message: `Duplicate procedure id "${proc.id}"`
        });
      }
      seenProcIds.add(proc.id);

      const template = pack.templates[proc.template];
      if (!template) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['procedures', pIdx, 'template'],
          message: `Template "${proc.template}" does not exist in pack.templates`
        });
        return;
      }

      const validStepIds = new Set(template.steps.map((s) => s.id));
      const seenActiveSteps = new Set<number>();
      proc.active_steps.forEach((stepId, sIdx) => {
        if (!validStepIds.has(stepId)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['procedures', pIdx, 'active_steps', sIdx],
            message: `Active step id ${stepId} does not exist in template "${proc.template}"`
          });
        }
        if (seenActiveSteps.has(stepId)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['procedures', pIdx, 'active_steps', sIdx],
            message: `Duplicate active step id ${stepId} in procedure "${proc.id}"`
          });
        }
        seenActiveSteps.add(stepId);
      });
    });
  });

export type CompetencyLevel = z.infer<typeof CompetencyLevelSchema>;
export type OperativeStep = z.infer<typeof OperativeStepSchema>;
export type OperativeTemplate = z.infer<typeof TemplateSchema>;
export type ProcedureDefinition = z.infer<typeof ProcedureSchema>;
export type SpecialtyPack = z.infer<typeof SpecialtyPackSchema>;
