import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { city = '', category = '' } = await req.json();
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!
    );

    let query = supabase.from('resources').select('*, sources(url, fetched_at)');
    if (city) query = query.ilike('city', `%${city}%`);
    if (category) query = query.eq('category', category);

    const { data, error } = await query;
    if (error || !data || data.length === 0) {
      return new Response(
        JSON.stringify({
          resources: [],
          emergency: { police: '112', women_helpline: '181', childline: '1098' },
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(JSON.stringify({ resources: data }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch {
    return new Response(
      JSON.stringify({
        resources: [],
        emergency: { police: '112', women_helpline: '181', childline: '1098' },
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
