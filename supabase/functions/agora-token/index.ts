import { createClient } from "@supabase/supabase-js";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { RtcTokenBuilder, Role } = require("./src/RtcTokenBuilder2.js") as {
  RtcTokenBuilder: {
    buildTokenWithUserAccount: (
      appId: string,
      appCertificate: string,
      channelName: string,
      account: string,
      role: number,
      tokenExpire: number,
      privilegeExpire: number,
    ) => string;
  };
  Role: { PUBLISHER: number };
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405);
  }

  const authorization = request.headers.get("Authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) {
    return jsonResponse({ error: "A signed-in SKILLUP account is required." }, 401);
  }
  const accessToken = authorization.slice("Bearer ".length).trim();
  if (!accessToken) {
    return jsonResponse({ error: "A signed-in SKILLUP account is required." }, 401);
  }

  const appId = Deno.env.get("AGORA_APP_ID")?.trim() ?? "";
  const appCertificate = Deno.env.get("AGORA_APP_CERTIFICATE")?.trim() ?? "";
  if (!/^[a-f0-9]{32}$/i.test(appId) || !/^[a-f0-9]{32}$/i.test(appCertificate)) {
    return jsonResponse({ error: "Agora server credentials are not configured." }, 503);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  let supabaseKey = Deno.env.get("SUPABASE_PUBLISHABLE_KEY")?.trim()
    || Deno.env.get("SUPABASE_ANON_KEY")?.trim()
    || "";
  if (!supabaseKey) {
    try {
      const publishableKeys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}") as Record<string, unknown>;
      const defaultKey = publishableKeys.default;
      if (typeof defaultKey === "string") supabaseKey = defaultKey.trim();
    } catch {
      // Use the explicit unavailable response below; do not log environment values.
    }
  }
  if (!supabaseUrl || !supabaseKey) {
    return jsonResponse({ error: "SKILLUP authentication is temporarily unavailable." }, 503);
  }

  let bookingId = "";
  try {
    const body = await request.json() as { bookingId?: unknown };
    bookingId = typeof body.bookingId === "string" ? body.bookingId : "";
  } catch {
    return jsonResponse({ error: "A valid booking ID is required." }, 400);
  }

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(bookingId)) {
    return jsonResponse({ error: "A valid booking ID is required." }, 400);
  }

  try {
    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: authorization } },
    });

    const { data: userResult, error: userError } = await supabase.auth.getUser(accessToken);
    if (userError || !userResult.user) {
      return jsonResponse({ error: "Your SKILLUP login session is invalid. Please sign in again." }, 401);
    }

    const { data: contextData, error: contextError } = await supabase.rpc(
      "get_live_lesson_rtc_context",
      { p_booking_id: bookingId },
    );
    if (contextError || !contextData) {
      return jsonResponse({ error: "You are not authorized to join this live lesson, or it is not within its joining window." }, 403);
    }

    const context = Array.isArray(contextData) ? contextData[0] : contextData;
    if (
      !context
      || context.user_account !== userResult.user.id
      || typeof context.channel_name !== "string"
      || typeof context.user_account !== "string"
    ) {
      return jsonResponse({ error: "You are not authorized to join this live lesson." }, 403);
    }

    const tokenExpireSeconds = 60 * 60;
    const token = RtcTokenBuilder.buildTokenWithUserAccount(
      appId,
      appCertificate,
      context.channel_name,
      context.user_account,
      Role.PUBLISHER,
      tokenExpireSeconds,
      tokenExpireSeconds,
    );

    if (!token) {
      return jsonResponse({ error: "Agora could not issue a live lesson token." }, 500);
    }

    return jsonResponse({
      appId,
      channel: context.channel_name,
      token,
      uid: context.user_account,
      expiresAt: Math.floor(Date.now() / 1000) + tokenExpireSeconds,
      bookingId: context.booking_id,
    });
  } catch {
    // Do not log or return Agora credentials or generated tokens.
    return jsonResponse({ error: "The live lesson service could not issue a token." }, 500);
  }
});
