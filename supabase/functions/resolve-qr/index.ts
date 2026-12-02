// Supabase Edge Function: Rate-limited & hardened QR token resolution
// Deploy with: supabase functions deploy resolve-qr
// Note: Uses SUPABASE_URL and SUPABASE_ANON_KEY (never exposes service role to client).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, message: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    const { token, clientHint } = await req.json();
    if (!token || typeof token !== 'string' || token.length < 16 || token.length > 128) {
      return new Response(JSON.stringify({ ok: false, status: 'invalid', message: 'Invalid token format.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const authHeader = req.headers.get('Authorization');

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: authHeader ? { Authorization: authHeader } : {} },
    });

    const { data, error } = await supabase.rpc('resolve_qr_token', {
      p_token: token,
      p_client_hint: typeof clientHint === 'string' ? clientHint.slice(0, 80) : 'Web Browser',
    });

    if (error) {
      return new Response(JSON.stringify({ ok: false, status: 'error', message: error.message }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify(data), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch {
    return new Response(JSON.stringify({ ok: false, status: 'error', message: 'Malformed request.' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
