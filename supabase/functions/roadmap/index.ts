import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const FALLBACK_PLAN = [
  {
    category: 'Safety',
    title: 'Call 112 (Emergency) or 181 (Women Helpline)',
    detail: 'Both helplines operate 24x7 across India for immediate rescue and police dispatch.',
    source_url: 'https://112.gov.in/',
  },
  {
    category: 'Medical',
    title: 'Visit a Sakhi One Stop Centre or government hospital',
    detail: 'Receive confidential medical care, documentation, and temporary shelter.',
    source_url: 'https://wcd.nic.in/',
  },
  {
    category: 'Legal',
    title: 'Request free legal aid via 1516 (NALSA / DSLSA)',
    detail: 'Free legal representation and Protection Officer support are available without fees.',
    source_url: 'https://nalsa.gov.in/',
  },
  {
    category: 'Counselling',
    title: 'Speak with a 24x7 counsellor via 181 or NCW (7827170170)',
    detail: 'Confidential emotional and crisis support without needing to share your name.',
    source_url: 'https://www.ncw.gov.in/',
  },
  {
    category: 'Support',
    title: 'Contact CHILDLINE 1098 if anyone involved is under 18',
    detail: 'Specialized child-friendly protection and POCSO support.',
    source_url: 'https://www.childlineindia.org/',
  },
];

function stripPII(text: string): string {
  return text
    .replace(/\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g, '[email]')
    .replace(/(?:\+?\d[\d\s-]{7,}\d)/g, '[phone]');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { city = 'New Delhi', under18 = false, situation = '' } = await req.json();
    const cleanSituation = stripPII(String(situation).slice(0, 600));

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const geminiKey = Deno.env.get('GEMINI_API_KEY');
    const geminiModel = Deno.env.get('GEMINI_MODEL') || 'gemini-2.5-flash';

    const supabase = createClient(supabaseUrl, serviceRoleKey);
    const { data: docs, error } = await supabase.from('documents').select('title, url, content');

    if (error || !docs || docs.length === 0 || !geminiKey) {
      return new Response(JSON.stringify({ steps: FALLBACK_PLAN, fallback: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const allowedUrls = new Set(docs.map((d) => d.url));
    const docContext = docs
      .map((d) => `Title: ${d.title}\nURL: ${d.url}\nContent: ${d.content}`)
      .join('\n\n---\n\n');

    const prompt = `You are RAAH, a trauma-informed support guide. Using ONLY the vetted documents below, generate a 5-step JSON array (one step per category: Safety, Medical, Legal, Counselling, Support) for a user in ${city} (under18: ${under18}).
User note (anonymized): ${cleanSituation || 'General support requested.'}

Rules:
1. Every step MUST have: category, title, detail, source_url.
2. source_url MUST be copied verbatim from the vetted documents below.
3. Never invent phone numbers, centres, or URLs.

Vetted Documents:
${docContext}`;

    const aiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent?key=${geminiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      }
    );

    if (!aiRes.ok) {
      return new Response(JSON.stringify({ steps: FALLBACK_PLAN, fallback: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const aiJson = await aiRes.json();
    const rawText = aiJson?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
    const parsed = JSON.parse(rawText);
    const stepsArray = Array.isArray(parsed) ? parsed : parsed.steps || [];

    // Strict grounding check: drop any step whose source_url is not in documents
    const verifiedSteps = stepsArray.filter(
      (s: { source_url?: string; title?: string; detail?: string; category?: string }) =>
        s && s.source_url && allowedUrls.has(s.source_url) && s.title && s.detail
    );

    return new Response(
      JSON.stringify({
        steps: verifiedSteps.length > 0 ? verifiedSteps : FALLBACK_PLAN,
        fallback: verifiedSteps.length === 0,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch {
    return new Response(JSON.stringify({ steps: FALLBACK_PLAN, fallback: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
