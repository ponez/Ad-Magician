// Some Divar apps are registered with redirect_uri = http://localhost:3000/callback
// This route aliases to the same handler as /api/oauth/callback.
export { GET, runtime } from "../api/oauth/callback/route";


