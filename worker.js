import { onRequestPost } from "./functions/api.js";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/api" || url.pathname === "/api/upload") {
      return onRequestPost({ request, env, ctx });
    }
    return env.ASSETS.fetch(request);
  }
};
