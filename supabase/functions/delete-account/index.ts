// delete-account: deletes the signed-in person's account for good, after a fresh sign-in code
// (spec §4). Order: storage files, then the auth user (every table row follows through the
// cascades). Safe to call again after a partial failure. The logic, including the method and
// configuration checks, lives in ../_shared/account-deletion.ts (tested from Node); this file
// only wires in the environment.
import { handleDeleteAccount } from '../_shared/account-deletion.ts';

Deno.serve((request) =>
  handleDeleteAccount(request, {
    fetch,
    url: Deno.env.get('SUPABASE_URL'),
    serviceKey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),
    nowSeconds: Math.floor(Date.now() / 1000),
  }),
);
