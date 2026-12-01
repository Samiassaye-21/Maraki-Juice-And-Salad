import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function base64UrlEncode(data: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < data.length; i++) binary += String.fromCharCode(data[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function signJwt(payload: Record<string, unknown>, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const header = base64UrlEncode(enc.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const body = base64UrlEncode(enc.encode(JSON.stringify(payload)));
  const unsigned = `${header}.${body}`;
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(unsigned));
  return `${unsigned}.${base64UrlEncode(new Uint8Array(sig))}`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { role, pin } = await req.json();
    const rawRole = String(role || '').trim().toLowerCase();
    const normalizedRole =
      rawRole === 'shift' || rawRole === 'recon' ? 'reconciliation' : rawRole;
    const cleanPin = String(pin ?? '').trim();
    if (!normalizedRole || !cleanPin) {
      return new Response(JSON.stringify({ ok: false, error: 'ROLE_AND_PIN_REQUIRED' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const secretKey = Deno.env.get('SUPABASE_SECRET_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const jwtSecret = Deno.env.get('JWT_SECRET') ?? Deno.env.get('SUPABASE_JWT_SECRET') ?? '';

    if (!supabaseUrl || !secretKey || !jwtSecret) {
      const missing = [
        !supabaseUrl && 'SUPABASE_URL',
        !secretKey && 'SUPABASE_SERVICE_ROLE_KEY',
        !jwtSecret && 'JWT_SECRET',
      ].filter(Boolean);
      return new Response(JSON.stringify({ ok: false, error: 'SERVER_MISCONFIGURED', missing }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const admin = createClient(supabaseUrl, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data, error } = await admin.rpc('verify_staff_pin', {
      p_role: normalizedRole,
      p_pin: cleanPin,
    });

    if (error || !data?.ok) {
      const status = data?.error === 'LOCKED' ? 429 : 401;
      return new Response(JSON.stringify(data || { ok: false, error: 'INVALID_CREDENTIALS' }), {
        status,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const now = Math.floor(Date.now() / 1000);
    const expiresIn = 8 * 60 * 60; // 8-hour shift token
    const token = await signJwt(
      {
        aud: 'authenticated',
        role: 'authenticated',
        sub: data.staff_id,
        iat: now,
        exp: now + expiresIn,
        app_metadata: {
          role: data.role,
          full_name: data.full_name,
        },
      },
      jwtSecret
    );

    return new Response(
      JSON.stringify({
        ok: true,
        access_token: token,
        expires_in: expiresIn,
        staff: {
          id: data.staff_id,
          full_name: data.full_name,
          role: data.role,
        },
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, error: String(err) }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
