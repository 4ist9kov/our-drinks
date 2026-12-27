import { onRequestPost } from "./functions/api.js";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      try {
        const response = await fetch("https://api.telegram.org/bot" + env.BOT_TOKEN + "/getMe");
        const data = await response.json();
        return new Response(JSON.stringify({
          ok: Boolean(data.ok),
          bot_id: data.result?.id || null,
          bot_username: data.result?.username || null,
          has_bot_token: Boolean(env.BOT_TOKEN),
          has_supabase_url: Boolean(env.SUPABASE_URL),
          has_supabase_key: Boolean(env.SUPABASE_SERVICE_ROLE_KEY),
          has_allowed_users: Boolean(env.ALLOWED_USER_IDS)
        }), {
          headers: {"Content-Type": "application/json", "Cache-Control": "no-store"}
        });
      } catch (e) {
        return new Response(JSON.stringify({ok:false,error:"Telegram token check failed"}), {
          status: 500,
          headers: {"Content-Type":"application/json","Cache-Control":"no-store"}
        });
      }
    }

    if (url.pathname === "/api" || url.pathname === "/api/upload") {
      return onRequestPost({ request, env, ctx });
    }

    return env.ASSETS.fetch(request);
  }
};
