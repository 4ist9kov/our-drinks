import { onRequestPost } from "./functions/api.js";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      let telegram = { ok: false };
      try {
        const response = await fetch("https://api.telegram.org/bot" + env.BOT_TOKEN + "/getMe");
        telegram = await response.json();
      } catch (e) {
        telegram = { ok: false };
      }

      return new Response(JSON.stringify({
        ok: Boolean(telegram.ok),
        bot_username: telegram.result?.username || null,
        has_bot_token: Boolean(env.BOT_TOKEN),
        has_supabase_url: Boolean(env.SUPABASE_URL),
        has_supabase_key: Boolean(env.SUPABASE_SERVICE_ROLE_KEY),
        has_allowed_users: Boolean(env.ALLOWED_USER_IDS),
        allowed_count: (env.ALLOWED_USER_IDS || "").split(",").filter(Boolean).length
      }), {
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store"
        }
      });
    }

    if (url.pathname === "/api" || url.pathname === "/api/upload") {
      return onRequestPost({ request, env, ctx });
    }

    return env.ASSETS.fetch(request);
  }
};
