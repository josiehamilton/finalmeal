// attest-device: records a silent device check for the signed-in person (public.device_attestations),
// one input to earning trust (spec §4). The logic lives in ../_shared/attest-device-handler.ts
// (tested from Node); this file wires in the environment. The verifier comes from the
// ATTESTATION_VERIFIER secret (see _shared/attestation.ts) and is built once, so Play Integrity
// keeps its access token between calls. `deno.json` next to this file maps the packages that App
// Attest needs; no other function imports from the network.
import { verifierFromEnv } from '../_shared/attestation.ts';
import { handleAttestDevice } from '../_shared/attest-device-handler.ts';

const url = Deno.env.get('SUPABASE_URL');
const verifier = verifierFromEnv({
  ATTESTATION_VERIFIER: Deno.env.get('ATTESTATION_VERIFIER'),
  SUPABASE_URL: url,
  APPLE_TEAM_ID: Deno.env.get('APPLE_TEAM_ID'),
  IOS_BUNDLE_ID: Deno.env.get('IOS_BUNDLE_ID'),
  APP_ATTEST_ENV: Deno.env.get('APP_ATTEST_ENV'),
  ANDROID_PACKAGE: Deno.env.get('ANDROID_PACKAGE'),
  GOOGLE_SERVICE_ACCOUNT_JSON: Deno.env.get('GOOGLE_SERVICE_ACCOUNT_JSON'),
});

Deno.serve((request) =>
  handleAttestDevice(request, {
    fetch,
    url,
    serviceKey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),
    verifier,
  }),
);
