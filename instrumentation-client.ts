// Vercel BotID: protects the public forms (see lib/botcheck.ts for the server side).
import { initBotId } from 'botid/client/core';

initBotId({
  protect: [
    { path: '/api/enquire', method: 'POST' },
    { path: '/api/apply', method: 'POST' },
  ],
});
