import { onRequestPost } from "./functions/api.js";

async function hmac(keyBytes, message) {
  const key = await crypto.subtle.importKey("raw", keyBytes, {name:"HMAC",hash:"SHA-256"}, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message)));
}
function hex(bytes){return Array.from(bytes).map(b=>b.toString(16).padStart(2,"0")).join("")}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      let telegram = {ok:false};
      try {
        const response = await fetch("https://api.telegram.org/bot" + env.BOT_TOKEN + "/getMe");
        telegram = await response.json();
      } catch (e) {}
      return new Response(JSON.stringify({
        ok:Boolean(telegram.ok),
        bot_username:telegram.result?.username||null,
        has_bot_token:Boolean(env.BOT_TOKEN),
        has_supabase_url:Boolean(env.SUPABASE_URL),
        has_supabase_key:Boolean(env.SUPABASE_SERVICE_ROLE_KEY),
        has_allowed_users:Boolean(env.ALLOWED_USER_IDS),
        allowed_count:(env.ALLOWED_USER_IDS||"").split(",").filter(Boolean).length
      }),{headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
    }

    if (url.pathname === "/debug") {
      const raw = request.headers.get("X-Telegram-Init-Data") || "";
      const p = new URLSearchParams(raw);
      const hash = p.get("hash");
      const signature = p.get("signature");
      let validWithoutSignature = false;
      let validWithSignature = false;
      if (hash && env.BOT_TOKEN) {
        const makeCheck = function(excludeSignature) {
          const q = new URLSearchParams(raw);
          q.delete("hash");
          if (excludeSignature) q.delete("signature");
          return Array.from(q.entries()).sort(function(a,b){return a[0].localeCompare(b[0])}).map(function(x){return x[0]+"="+x[1]}).join("\n");
        };
        const secret = await hmac(new TextEncoder().encode(env.BOT_TOKEN), "WebAppData");
        const a = await hmac(secret, makeCheck(false));
        const b = await hmac(secret, makeCheck(true));
        const target = hash.toLowerCase();
        validWithSignature = hex(a) === target;
        validWithoutSignature = hex(b) === target;
      }
      let userId=null;
      try { userId=JSON.parse(p.get("user")||"{}").id||null; } catch(e) {}
      return new Response(JSON.stringify({
        has_init_data:Boolean(raw),
        fields:Array.from(p.keys()).sort(),
        has_hash:Boolean(hash),
        has_signature:Boolean(signature),
        user_id:userId,
        valid_with_signature:validWithSignature,
        valid_without_signature:validWithoutSignature,
        bot_token_ok:Boolean(env.BOT_TOKEN)
      }),{headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
    }

    if (url.pathname === "/api" || url.pathname === "/api/upload") {
      return onRequestPost({request,env,ctx});
    }
    return env.ASSETS.fetch(request);
  }
};
