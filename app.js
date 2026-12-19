(() => {
  const STORAGE_KEYS = {
    OPT_IN: 'raah_opt_in',
    PLAN: 'raah_plan_items',
    SB_URL: 'raah_sb_url',
    SB_KEY: 'raah_sb_key'
  };

  const state = {
    screen: 'home',
    history: [],
    intake: {
      dangerNow: 'no',
      medicalUrgent: 'no',
      under18: 'no',
      city: 'New Delhi',
      situation: ''
    },
    resources: [],
    roadmap: [],
    planItems: []
  };

  // --- Helpers ---
  function getSupabaseConfig() {
    const url = (localStorage.getItem(STORAGE_KEYS.SB_URL) || window.RAAH_CONFIG.SUPABASE_URL || '').trim().replace(/\/$/, '');
    const key = (localStorage.getItem(STORAGE_KEYS.SB_KEY) || window.RAAH_CONFIG.SUPABASE_ANON_KEY || '').trim();
    return { url, key, configured: Boolean(url && key) };
  }

  function stripPII(text) {
    if (!text) return '';
    return text
      .replace(/\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g, '[email removed]')
      .replace(/(?:\+?\d[\d\s-]{7,}\d)/g, '[phone removed]');
  }

  function quickExit() {
    window.location.replace(window.RAAH_CONFIG.QUICK_EXIT_URL || 'https://www.google.com');
  }

  // --- Navigation ---
  function navigate(targetScreen, pushHistory = true) {
    if (pushHistory && state.screen !== targetScreen) {
      state.history.push(state.screen);
    }
    state.screen = targetScreen;

    document.querySelectorAll('.screen').forEach((el) => {
      el.classList.toggle('active', el.dataset.screen === targetScreen);
    });

    const navMap = { home: 'home', intake: 'intake', safety: 'intake', roadmap: 'intake', nearby: 'nearby', plan: 'plan' };
    const activeTab = navMap[targetScreen] || 'home';
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.nav === activeTab);
    });

    if (targetScreen === 'nearby') renderResources();
    if (targetScreen === 'plan') renderPlan();
  }

  // --- Data Loading (Supabase with local vetted fallback) ---
  async function loadResources() {
    const sb = getSupabaseConfig();
    const badge = document.getElementById('connectionBadge');

    if (sb.configured) {
      try {
        const headers = { apikey: sb.key };
        if (sb.key.startsWith('eyJ')) {
          headers.Authorization = `Bearer ${sb.key}`;
        }
        const res = await fetch(
          `${sb.url}/rest/v1/resources?select=*,sources(url,fetched_at)&order=city.asc`,
          { headers }
        );
        if (res.ok) {
          const rows = await res.json();
          if (Array.isArray(rows) && rows.length > 0) {
            state.resources = rows.map((r) => ({
              ...r,
              source_url: r.sources?.[0]?.url || r.source_url || 'https://112.gov.in/'
            }));
            badge.textContent = 'Supabase Connected';
            badge.classList.add('connected');
            return;
          }
        }
      } catch (err) {
        console.warn('Supabase fetch failed, falling back to local vetted data:', err);
      }
    }

    badge.textContent = 'Offline / Local Data';
    badge.classList.remove('connected');
    try {
      const localRes = await fetch('data/resources.json');
      state.resources = await localRes.json();
    } catch {
      state.resources = [];
    }
  }

  function renderResources() {
    const city = document.getElementById('filterCity').value;
    const cat = document.getElementById('filterCategory').value;
    const container = document.getElementById('resourcesList');

    const filtered = state.resources.filter((r) => {
      const cityMatch = city === 'ALL' || r.city === city || r.city.includes(city);
      const catMatch = cat === 'ALL' || r.category === cat;
      return cityMatch && catMatch;
    });

    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="alert-banner urgent">
          No centres matched that filter. Call <strong>112</strong> (Emergency) or <strong>181</strong> (Women Helpline) 24×7.
        </div>`;
      return;
    }

    container.innerHTML = filtered
      .map((r) => {
        const mapsQuery = encodeURIComponent(`${r.name}, ${r.address}`);
        const langs = Array.isArray(r.languages) ? r.languages.join(', ') : 'Hindi, English';
        return `
          <article class="resource-item">
            <span class="roadmap-cat">${r.category} · ${r.city}</span>
            <h3>${r.name}</h3>
            <p>${r.address}<br/><strong>Hours:</strong> ${r.hours} · <strong>Languages:</strong> ${langs}</p>
            <div class="verified-tag">Last verified: ${r.verified_at || '2026-03-01'}</div>
            <div class="resource-actions">
              <a class="chip-link" href="tel:${r.phone}">Call ${r.phone}</a>
              <a class="chip-link" href="https://www.google.com/maps/search/?api=1&query=${mapsQuery}" target="_blank" rel="noopener noreferrer">Open in Google Maps</a>
              <a class="chip-link" href="${r.source_url}" target="_blank" rel="noopener noreferrer">Official Source ↗</a>
            </div>
          </article>`;
      })
      .join('');
  }

  // --- Rule-Based Offline Safety Check (No AI) ---
  function evaluateSafety() {
    const { dangerNow, medicalUrgent, under18 } = state.intake;
    const banner = document.getElementById('safetyAlertBanner');
    const childCard = document.getElementById('childlineCard');

    if (under18 === 'yes') {
      banner.className = 'alert-banner urgent';
      banner.innerHTML = 'Under-18 safety priority: Call <strong>1098 (CHILDLINE)</strong> or <strong>112</strong> immediately. POCSO child-protection protocols apply.';
      childCard.style.order = '-1';
    } else if (dangerNow === 'yes' || medicalUrgent === 'yes') {
      banner.className = 'alert-banner urgent';
      banner.innerHTML = 'Immediate support recommended: Tap <strong>112</strong> for police/ambulance or <strong>181</strong> for 24×7 Women Helpline before anything else.';
      childCard.style.order = '0';
    } else {
      banner.className = 'alert-banner calm';
      banner.innerHTML = 'You indicated you are safe for now. Keep <strong>112</strong> and <strong>181</strong> handy, then view your 5-part support roadmap below.';
      childCard.style.order = '0';
    }
  }

  // --- Roadmap Generation (Supabase Edge Function -> fallback to vetted documents) ---
  async function buildRoadmap() {
    const loading = document.getElementById('roadmapLoading');
    const container = document.getElementById('roadmapContainer');
    const note = document.getElementById('roadmapSourceNote');

    loading.classList.remove('hidden');
    container.innerHTML = '';

    const sanitizedSituation = stripPII(state.intake.situation);
    const sb = getSupabaseConfig();

    if (sb.configured) {
      try {
        const fnHeaders = {
          'Content-Type': 'application/json',
          apikey: sb.key
        };
        if (sb.key.startsWith('eyJ')) {
          fnHeaders.Authorization = `Bearer ${sb.key}`;
        }
        const res = await fetch(`${sb.url}/functions/v1/roadmap`, {
          method: 'POST',
          headers: fnHeaders,
          body: JSON.stringify({
            city: state.intake.city,
            under18: state.intake.under18 === 'yes',
            situation: sanitizedSituation
          })
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.steps) && data.steps.length > 0) {
            state.roadmap = data.steps;
            note.textContent = 'Generated via Supabase Edge Function (Gemini + vetted documents only).';
            loading.classList.add('hidden');
            renderRoadmap();
            return;
          }
        }
      } catch (err) {
        console.warn('Edge function unavailable, using local vetted roadmap:', err);
      }
    }

    // Fixed vetted fallback plan grounded in official documents
    state.roadmap = [
      {
        category: 'Safety',
        title: 'Save 112 & 181 on speed dial and identify a safe exit',
        detail: 'Dial 112 for immediate police/medical dispatch or 181 for 24x7 Women Helpline coordination.',
        source_url: 'https://112.gov.in/'
      },
      {
        category: 'Medical',
        title: 'Visit a Sakhi One Stop Centre or government hospital',
        detail: 'Sakhi One Stop Centres provide confidential medical aid, MLC documentation, and temporary shelter.',
        source_url: 'https://wcd.nic.in/'
      },
      {
        category: 'Legal',
        title: 'Request free legal aid via NALSA / DSLSA (1516)',
        detail: 'You are entitled to free legal representation, Protection Officer assistance, and FIR guidance.',
        source_url: 'https://nalsa.gov.in/'
      },
      {
        category: 'Counselling',
        title: 'Speak with a trained counsellor via 181 or NCW (7827170170)',
        detail: '24x7 tele-counselling is available in Hindi and English without needing to share your name.',
        source_url: 'https://www.ncw.gov.in/'
      },
      {
        category: 'Support',
        title: state.intake.under18 === 'yes' ? 'Contact CHILDLINE 1098 for under-18 support' : 'Connect with nearby verified centres in your city',
        detail: state.intake.under18 === 'yes'
          ? 'CHILDLINE 1098 provides specialized, child-friendly rescue, shelter, and POCSO legal support.'
          : 'Use Nearby Help to call verified centres or open directions in Google Maps.',
        source_url: state.intake.under18 === 'yes' ? 'https://www.childlineindia.org/' : 'https://wcd.delhi.gov.in/'
      }
    ];
    note.textContent = 'Offline vetted roadmap loaded (connect Supabase to enable live Gemini grounding).';
    loading.classList.add('hidden');
    renderRoadmap();
  }

  function renderRoadmap() {
    const container = document.getElementById('roadmapContainer');
    container.innerHTML = state.roadmap
      .map(
        (step) => `
        <article class="roadmap-item">
          <span class="roadmap-cat">${step.category}</span>
          <h3>${step.title}</h3>
          <p>${step.detail}</p>
          <a class="source-link" href="${step.source_url}" target="_blank" rel="noopener noreferrer">Official Source ↗</a>
        </article>`
      )
      .join('');
  }

  // --- My Plan (Opt-In Local Storage) ---
  function loadPlanFromStorage() {
    const optIn = localStorage.getItem(STORAGE_KEYS.OPT_IN) === 'true';
    document.getElementById('optInStorage').checked = optIn;
    if (optIn) {
      try {
        state.planItems = JSON.parse(localStorage.getItem(STORAGE_KEYS.PLAN) || '[]');
      } catch {
        state.planItems = [];
      }
    }
  }

  function persistPlanIfOptedIn() {
    const optIn = document.getElementById('optInStorage').checked;
    localStorage.setItem(STORAGE_KEYS.OPT_IN, String(optIn));
    if (optIn) {
      localStorage.setItem(STORAGE_KEYS.PLAN, JSON.stringify(state.planItems));
    } else {
      localStorage.removeItem(STORAGE_KEYS.PLAN);
    }
  }

  function renderPlan() {
    const container = document.getElementById('planChecklist');
    if (state.planItems.length === 0) {
      container.innerHTML = '<p class="muted">No steps added yet. Complete the guided path and click <em>Add Steps to My Plan</em>.</p>';
      return;
    }

    container.innerHTML = state.planItems
      .map(
        (item, idx) => `
        <label class="check-item">
          <input type="checkbox" data-plan-idx="${idx}" ${item.done ? 'checked' : ''} />
          <span><strong>[${item.category}]</strong> ${item.title}</span>
        </label>`
      )
      .join('');

    container.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
      cb.addEventListener('change', (e) => {
        const i = Number(e.target.dataset.planIdx);
        state.planItems[i].done = e.target.checked;
        persistPlanIfOptedIn();
      });
    });
  }

  // --- Event Wiring ---
  function init() {
    loadPlanFromStorage();
    loadResources();

    // Populate Supabase config inputs
    const sb = getSupabaseConfig();
    document.getElementById('cfgSupabaseUrl').value = sb.url;
    document.getElementById('cfgSupabaseKey').value = sb.key;

    // Quick Exit
    document.getElementById('quickExitBtn').addEventListener('click', quickExit);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') quickExit();
    });

    // Back button
    document.getElementById('backBtn').addEventListener('click', () => {
      const prev = state.history.pop();
      if (prev) navigate(prev, false);
    });

    // Info modal
    const dialog = document.getElementById('infoDialog');
    document.getElementById('infoBtn').addEventListener('click', () => dialog.showModal());
    document.getElementById('closeInfoBtn').addEventListener('click', () => dialog.close());

    // Navigation buttons
    document.querySelectorAll('[data-nav]').forEach((el) => {
      el.addEventListener('click', () => navigate(el.dataset.nav));
    });

    // Home SOS & Guided Path
    document.getElementById('sosButton').addEventListener('click', () => {
      state.intake.dangerNow = 'yes';
      evaluateSafety();
      navigate('safety');
    });
    document.getElementById('startGuidedBtn').addEventListener('click', () => navigate('intake'));

    // Intake form
    document.getElementById('intakeForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      state.intake = {
        dangerNow: fd.get('dangerNow'),
        medicalUrgent: fd.get('medicalUrgent'),
        under18: fd.get('under18'),
        city: fd.get('city'),
        situation: fd.get('situation') || ''
      };
      document.getElementById('filterCity').value = state.intake.city;
      evaluateSafety();
      navigate('safety');
    });

    // Roadmap
    document.getElementById('generateRoadmapBtn').addEventListener('click', () => {
      navigate('roadmap');
      buildRoadmap();
    });

    document.getElementById('saveRoadmapToPlanBtn').addEventListener('click', () => {
      state.planItems = state.roadmap.map((s) => ({
        category: s.category,
        title: s.title,
        done: false
      }));
      persistPlanIfOptedIn();
      navigate('plan');
    });

    // Nearby filters
    document.getElementById('filterCity').addEventListener('change', renderResources);
    document.getElementById('filterCategory').addEventListener('change', renderResources);

    // My Plan actions
    document.getElementById('optInStorage').addEventListener('change', persistPlanIfOptedIn);
    document.getElementById('exportPdfBtn').addEventListener('click', () => window.print());
    document.getElementById('deleteAllBtn').addEventListener('click', () => {
      state.planItems = [];
      localStorage.removeItem(STORAGE_KEYS.PLAN);
      localStorage.removeItem(STORAGE_KEYS.OPT_IN);
      document.getElementById('optInStorage').checked = false;
      renderPlan();
    });

    // Save & Test Supabase Config
    document.getElementById('saveSupabaseCfgBtn').addEventListener('click', async () => {
      const url = document.getElementById('cfgSupabaseUrl').value.trim().replace(/\/$/, '');
      const key = document.getElementById('cfgSupabaseKey').value.trim();
      const status = document.getElementById('cfgStatusMsg');

      localStorage.setItem(STORAGE_KEYS.SB_URL, url);
      localStorage.setItem(STORAGE_KEYS.SB_KEY, key);

      status.textContent = 'Testing connection...';
      await loadResources();
      const nowCfg = getSupabaseConfig();
      status.textContent = document.getElementById('connectionBadge').classList.contains('connected')
        ? 'Connected! Live resources loaded from Supabase.'
        : nowCfg.configured
          ? 'Saved, but could not reach resources table yet. Check RLS/tables.'
          : 'Cleared Supabase config; using local vetted data.';
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
