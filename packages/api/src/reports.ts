import type { ReportReason, ReportTarget } from '@finalmeal/core';
import type { FinalMealClient } from './client';
import { throwIfError } from './errors';

export interface ReportInput {
  targetType: ReportTarget;
  targetId: string;
  reason: ReportReason;
  /** Optional, up to 500 characters; blank is sent as null. */
  details?: string | null;
}

/**
 * Reports a pick, person, list or spot. Reports are private: nobody can read them back or is
 * told who sent one. Reporting the same thing twice is safe.
 */
export async function reportContent(client: FinalMealClient, input: ReportInput): Promise<void> {
  const details = input.details?.trim();
  const { error } = await client.rpc('report_content', {
    p_target_type: input.targetType,
    p_target_id: input.targetId,
    p_reason: input.reason,
    // The generated type leaves out `null` for a defaulted argument; the function accepts it.
    p_details: (details ? details : null) as string | undefined,
  });
  throwIfError(error);
}
