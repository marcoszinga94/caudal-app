import { createKoiosHandlers } from "../../src/lib/api/koiosProxy.js";

// Vercel detecta este handler y sirve `/api/koios/*`. La app nunca habla
// cross-origin con Koios; el proxy aplica allowlist y rate limit por IP.
const handlers = createKoiosHandlers();

export const GET = handlers.GET;
export const POST = handlers.POST;
