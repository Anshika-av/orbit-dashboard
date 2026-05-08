
// ============================================================
// CONFIGURATION — ADD YOUR API KEYS HERE
// ============================================================
const CONFIG = {//console.anthropic.com
};
// ============================================================

const state = {
  issPositions: [],
  issSpeed: 0,
  speedHistory: [],
  people: { number: 0, people: [] },
  news: {},
  currentCategory: 'technology',
  chatOpen: false,
  chatHistory: JSON.parse(localStorage.getItem('orbitChat') || '[]'),
  newsCount: {}
};

const NEWS_CATEGORIES = ['technology','science','business','health','entertainment'];
const NEWS_CACHE_TTL = 15 * 60 * 1000;

// ===================== THEME =====================
function toggleTheme() {
  const html = document.documentElement;
  const isDark = html.getAttribute('data-theme') === 'dark';
  html.setAttribute('data-theme', isDark ? 'light' : 'dark');
  document.querySelector('.theme-btn').innerHTML = isDark ? '🌙 Dark' : '☀️ Light';
  localStorage.setItem('orbitTheme', isDark ? 'light' : 'dark');
  if (speedChartBigInstance) updateSpeedChartBig();
  if (newsChartInstance) updateNewsChart();
  if (speedChartSmallInstance) updateSpeedChartSmall();
}

(function initTheme() {
  const t = localStorage.getItem('orbitTheme') || 'dark';
  document.documentElement.setAttribute('data-theme', t);
  document.querySelector('.theme-btn').innerHTML = t === 'dark' ? '☀️ Light' : '🌙 Dark';
})();

// ===================== TOAST =====================
function showToast(msg, type = 'info') {
  const c = document.getElementById('toastContainer');
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  const icons = { success:'✅', error:'❌', info:'ℹ️' };
  t.innerHTML = `<span>${icons[type]||'ℹ️'}</span><span>${msg}</span>`;
  c.appendChild(t);
  setTimeout(() => {
    t.style.animation = 'slideOut .3s ease forwards';
    setTimeout(() => t.remove(), 300);
  }, 3000);
}

// ===================== HAVERSINE =====================
function haversine(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat/2)**2 + Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLon/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}

// ===================== MAP =====================
let map, issMarker, pathLine;
function initMap() {
  map = L.map('iss-map', { zoomControl: true, scrollWheelZoom: true });
  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
    attribution: '© CartoDB', maxZoom: 18
  }).addTo(map);
  map.setView([0, 0], 2);
  const issIcon = L.divIcon({
    html: '<div style="font-size:28px;filter:drop-shadow(0 0 8px #7c6aff)">🛸</div>',
    className: '', iconSize: [32,32], iconAnchor: [16,16]
  });
  issMarker = L.marker([0,0], { icon: issIcon }).addTo(map);
  pathLine = L.polyline([], { color: '#7c6aff', weight: 2, opacity: 0.7, dashArray: '5,5' }).addTo(map);
}

// ===================== ISS =====================
async function fetchISS() {
  try {
    const res = await fetch('https://api.wheretheiss.at/v1/satellites/25544', {
    cache: 'no-cache'
    });

    if (!res.ok) {
      throw new Error(`HTTP error! status: ${res.status}`);
    }

    const data = await res.json();

    const lat = data.latitude;
    const lon = data.longitude;
    const speed = Math.round(data.velocity || 27600);
    const ts = Date.now() / 1000;

    if (lat == null || lon == null) {
      throw new Error('Invalid ISS data');
    }

    state.issSpeed = speed;

    state.issPositions.push({ lat, lon, ts });

    if (state.issPositions.length > 15) {
      state.issPositions.shift();
    }

    state.speedHistory.push({
      time: new Date().toLocaleTimeString(),
      speed
    });

    if (state.speedHistory.length > 30) {
      state.speedHistory.shift();
    }

    document.getElementById('statLat').textContent =
      lat.toFixed(4) + '°';

    document.getElementById('statLon').textContent =
      lon.toFixed(4) + '°';

    document.getElementById('statSpeed').textContent =
      speed + ' km/h';

    document.getElementById('statTrack').textContent =
      `Tracked: ${state.issPositions.length} pts`;

    updateLocation(lat, lon);

    if (issMarker) {
  issMarker.setLatLng([lat, lon]);
}

if (map) {
  map.flyTo([lat, lon], 3, {
    animate: true,
    duration: 2
  });
}

if (pathLine) {
  pathLine.setLatLngs(
    state.issPositions.map(p => [p.lat, p.lon])
  );
}

    updateSpeedChartSmall();
    updateSpeedChartBig();

  } catch (e) {
    console.error(e);

    showToast('Failed to fetch ISS data', 'error');
  }
}

async function fetchPeople() {
  try {
    const res = await fetch('https://corsproxy.io/?https://api.open-notify.org/astros.json');
    const data = await res.json();
    state.people = data;
    document.getElementById('peopleCount').textContent = data.number;
    document.getElementById('astronautList').innerHTML =
      data.people.map(p => `<span class="astronaut-chip">${p.name}</span>`).join('');
    showToast(`${data.number} people currently in space 🚀`, 'success');
  } catch(e) {
    document.getElementById('peopleCount').textContent = '?';
    showToast('Could not fetch astronaut data', 'error');
  }
}

function updateLocation(lat, lon) {
  let location = 'Over Ocean';
  if (lat > 60) location = 'Near Arctic';
  else if (lat < -60) location = 'Near Antarctic';
  else if (lon > -15 && lon < 55 && lat > 10 && lat < 70) location = 'Over Europe/Africa';
  else if (lon > 55 && lon < 145 && lat > -10 && lat < 70) location = 'Over Asia';
  else if (lon > -170 && lon < -55 && lat > -60 && lat < 75) location = 'Over Americas';
  else if (lon > 110 && lon < 180 && lat > -50 && lat < -10) location = 'Over Australia/Pacific';
  document.getElementById('statLoc').textContent = location;
}

function refreshISS() {
  fetchISS();
  showToast('ISS data refreshed', 'success');
}

// ===================== NEWS =====================
async function fetchNews(category) {
  const cacheKey = `orbit_news_${category}`;
  const cached = localStorage.getItem(cacheKey);
  if (cached) {
    const { data, ts } = JSON.parse(cached);
    if (Date.now() - ts < NEWS_CACHE_TTL) {
      state.news[category] = data;
      if (state.currentCategory === category) renderNews(category);
      return;
    }
  }

  renderNewsSkeletons();
  try {
    let articles = [];

    // --- PRIMARY: NewsAPI ---
    try {
      const url = `https://newsapi.org/v2/top-headlines?category=${category}&pageSize=10&language=en&apiKey=${CONFIG.NEWS_API_KEY}`;
      const res = await fetch(url);
      const data = await res.json();
      if (data.status === 'ok' && data.articles) {
        articles = data.articles;
      } else {
        throw new Error(data.message || 'NewsAPI failed');
      }
    } catch(e) {
      // --- FALLBACK: GNews ---
      try {
        const res2 = await fetch(`https://gnews.io/api/v4/top-headlines?category=${category}&lang=en&max=10&token=demo`);
        const d2 = await res2.json();
        if (d2.articles) {
          articles = d2.articles.map(a => ({
            title: a.title,
            description: a.description,
            url: a.url,
            urlToImage: a.image,
            source: { name: a.source?.name },
            author: a.source?.name,
            publishedAt: a.publishedAt
          }));
        }
      } catch(e2) {
        // --- FINAL FALLBACK: mock data ---
        articles = generateFallbackNews(category);
      }
    }

    state.news[category] = articles;
    state.newsCount[category] = articles.length;
    localStorage.setItem(cacheKey, JSON.stringify({ data: articles, ts: Date.now() }));
    if (state.currentCategory === category) renderNews(category);
    updateNewsChart();
    showToast(`Loaded ${articles.length} ${category} articles`, 'success');
  } catch(e) {
    showError('newsGrid', `Failed to load ${category} news`, () => fetchNews(category));
  }
}

function generateFallbackNews(category) {
  const items = {
    technology: [
      { title: 'AI Advances Continue to Shape Tech Industry', description: 'Major breakthroughs in artificial intelligence continue to reshape how we interact with technology daily.', source: { name: 'Tech Today' }, publishedAt: new Date().toISOString(), author: 'Tech Reporter', url: '#' },
      { title: 'New Quantum Computing Milestone Achieved', description: 'Researchers have achieved a new breakthrough in quantum computing stability and error correction.', source: { name: 'Science Wire' }, publishedAt: new Date(Date.now()-86400000).toISOString(), author: 'Dr. Smith', url: '#' },
      { title: 'Electric Vehicle Adoption Hits Record Highs', description: 'Global EV sales have surpassed expectations in the latest quarter across all major markets.', source: { name: 'Auto News' }, publishedAt: new Date(Date.now()-172800000).toISOString(), author: 'Jane Doe', url: '#' },
    ],
    science: [
      { title: 'Mars Rover Discovers New Rock Formations', description: 'NASA Perseverance rover has identified unusual rock formations that may indicate ancient water activity on Mars.', source: { name: 'NASA News' }, publishedAt: new Date().toISOString(), author: 'Space Reporter', url: '#' },
      { title: 'Scientists Map Complete Human Brain Connectivity', description: 'A landmark study has produced the most detailed map of neural connections in the human brain to date.', source: { name: 'Science Daily' }, publishedAt: new Date(Date.now()-86400000).toISOString(), author: 'Dr. Johnson', url: '#' },
    ],
    business: [
      { title: 'Global Markets Show Strong Recovery Signs', description: 'Major stock indices posted significant gains as economic indicators showed broad improvement.', source: { name: 'Market Watch' }, publishedAt: new Date().toISOString(), author: 'Finance Editor', url: '#' },
      { title: 'Startup Funding Reaches New Quarterly Record', description: 'Venture capital investment hit a new high as AI startups attracted unprecedented funding rounds.', source: { name: 'Business Wire' }, publishedAt: new Date(Date.now()-86400000).toISOString(), author: 'VC Reporter', url: '#' },
    ],
    health: [
      { title: 'New Vaccine Shows Promise Against Multiple Strains', description: 'Clinical trials have shown highly positive results for a broad-spectrum vaccine targeting multiple variants.', source: { name: 'Health News' }, publishedAt: new Date().toISOString(), author: 'Dr. Medical', url: '#' },
      { title: 'Study Links Exercise to Improved Cognitive Function', description: 'New research from leading universities confirms the significant cognitive benefits of regular physical exercise.', source: { name: 'Wellness Today' }, publishedAt: new Date(Date.now()-86400000).toISOString(), author: 'Health Editor', url: '#' },
    ],
    entertainment: [
      { title: 'Box Office Records Broken This Summer Season', description: 'Multiple films have shattered box office records as audiences return to theaters in record numbers.', source: { name: 'Entertainment Weekly' }, publishedAt: new Date().toISOString(), author: 'Film Critic', url: '#' },
      { title: 'Streaming Wars Heat Up With New Platform Launch', description: 'A major tech company has entered the streaming market with a massive exclusive content library.', source: { name: 'Variety' }, publishedAt: new Date(Date.now()-86400000).toISOString(), author: 'Media Reporter', url: '#' },
    ]
  };
  return items[category] || items.technology;
}

function renderNewsSkeletons() {
  document.getElementById('newsGrid').innerHTML = Array(6).fill(0).map(() => `
    <div class="skeleton-card">
      <div class="skeleton" style="height:160px"></div>
      <div style="padding:14px">
        <div class="skeleton" style="height:12px;width:60%;margin-bottom:8px"></div>
        <div class="skeleton" style="height:16px;width:90%;margin-bottom:6px"></div>
        <div class="skeleton" style="height:16px;width:70%;margin-bottom:10px"></div>
        <div class="skeleton" style="height:12px;width:80%;margin-bottom:6px"></div>
        <div class="skeleton" style="height:12px;width:50%"></div>
      </div>
    </div>`).join('');
}

function renderNews(category) {
  const articles = state.news[category] || [];
  const search = document.getElementById('newsSearch').value.toLowerCase();
  const sort = document.getElementById('newsSort').value;

  let filtered = articles.filter(a =>
    !search || a.title?.toLowerCase().includes(search) || a.description?.toLowerCase().includes(search)
  );

  if (sort === 'date') filtered.sort((a,b) => new Date(b.publishedAt) - new Date(a.publishedAt));
  else if (sort === 'source') filtered.sort((a,b) => (a.source?.name||'').localeCompare(b.source?.name||''));

  const grid = document.getElementById('newsGrid');
  if (!filtered.length) {
    grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;color:var(--text3);padding:40px">No articles found</div>';
    return;
  }
  grid.innerHTML = filtered.slice(0,10).map(a => {
    const date = a.publishedAt ? new Date(a.publishedAt).toLocaleDateString() : '';
    const imgHtml = a.urlToImage
      ? `<img class="news-img" src="${a.urlToImage}" alt="${a.title||''}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'"><div class="news-img-placeholder" style="display:none">📰</div>`
      : `<div class="news-img-placeholder">📰</div>`;
    return `
      <div class="news-card">
        ${imgHtml}
        <div class="news-body">
          <div class="news-meta">
            <span class="news-source">${a.source?.name||'Unknown'}</span>
            <span class="news-date">${date}</span>
          </div>
          <div class="news-title">${a.title||'No title'}</div>
          <div class="news-desc">${a.description||'No description available.'}</div>
          <div class="news-footer">
            <span class="news-author">${a.author ? '✍ '+a.author.substring(0,30) : ''}</span>
            ${a.url && a.url !== '#' ? `<a href="${a.url}" target="_blank" class="btn btn-sm btn-accent">Read More →</a>` : ''}
          </div>
        </div>
      </div>`;
  }).join('');
}

function filterNews() { renderNews(state.currentCategory); }

function refreshNews() {
  localStorage.removeItem(`orbit_news_${state.currentCategory}`);
  fetchNews(state.currentCategory);
  showToast('Refreshing news...', 'info');
}

function showError(containerId, msg, retryFn) {
  document.getElementById(containerId).innerHTML = `
    <div class="error-box" style="grid-column:1/-1">
      <span>⚠️ ${msg}</span>
      <button class="btn btn-sm" onclick="(${retryFn.toString()})()">Retry</button>
    </div>`;
}

// ===================== CHARTS =====================
let speedChartSmallInstance, speedChartBigInstance, newsChartInstance;

function getChartColors() {
  const dark = document.documentElement.getAttribute('data-theme') === 'dark';
  return {
    grid: dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)',
    text: dark ? '#9090a8' : '#4a4a6a',
    bg: dark ? 'rgba(124,106,255,0.15)' : 'rgba(124,106,255,0.08)'
  };
}

function updateSpeedChartSmall() {
  const ctx = document.getElementById('speedChart');
  if (!ctx) return;
  const c = getChartColors();
  const labels = state.speedHistory.map(d => d.time);
  const data = state.speedHistory.map(d => d.speed);
  if (speedChartSmallInstance) {
    speedChartSmallInstance.data.labels = labels;
    speedChartSmallInstance.data.datasets[0].data = data;
    speedChartSmallInstance.update('none');
    return;
  }
  speedChartSmallInstance = new Chart(ctx, {
    type: 'line',
    data: { labels, datasets: [{ label: 'Speed (km/h)', data, borderColor: '#7c6aff', backgroundColor: c.bg, borderWidth: 2, fill: true, tension: 0.4, pointRadius: 0 }]},
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { display: false },
        y: { grid: { color: c.grid }, ticks: { color: c.text, font: { family: 'JetBrains Mono', size: 10 } } }
      }
    }
  });
}

function updateSpeedChartBig() {
  const ctx = document.getElementById('speedChartBig');
  if (!ctx) return;
  const c = getChartColors();
  const labels = state.speedHistory.map(d => d.time);
  const data = state.speedHistory.map(d => d.speed);
  if (speedChartBigInstance) {
    speedChartBigInstance.data.labels = labels;
    speedChartBigInstance.data.datasets[0].data = data;
    speedChartBigInstance.update('none');
    return;
  }
  speedChartBigInstance = new Chart(ctx, {
    type: 'line',
    data: { labels, datasets: [{ label: 'Speed km/h', data, borderColor: '#7c6aff', backgroundColor: c.bg, borderWidth: 2.5, fill: true, tension: 0.4, pointRadius: 3, pointBackgroundColor: '#7c6aff' }]},
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { color: c.grid }, ticks: { color: c.text, font: { size: 10 }, maxTicksLimit: 8 } },
        y: { grid: { color: c.grid }, ticks: { color: c.text, font: { family: 'JetBrains Mono', size: 11 }, callback: v => v.toLocaleString() + ' km/h' } }
      }
    }
  });
}

function updateNewsChart() {
  const ctx = document.getElementById('newsChart');
  if (!ctx) return;
  const cats = NEWS_CATEGORIES;
  const counts = cats.map(cat => state.newsCount[cat] || 0);
  const colors = ['#7c6aff','#5de0b3','#ff6b6b','#ffc857','#a78bfa'];

  document.getElementById('newsLegend').innerHTML = cats.map((cat,i) => `
    <span style="display:flex;align-items:center;gap:4px;cursor:pointer" onclick="switchCategory('${cat}')">
      <span style="width:10px;height:10px;border-radius:2px;background:${colors[i]}"></span>
      ${cat.charAt(0).toUpperCase()+cat.slice(1)} (${counts[i]})
    </span>`).join('');

  if (newsChartInstance) {
    newsChartInstance.data.datasets[0].data = counts;
    newsChartInstance.update();
    return;
  }
  newsChartInstance = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: cats.map(c => c.charAt(0).toUpperCase()+c.slice(1)),
      datasets: [{ data: counts, backgroundColor: colors, borderWidth: 2, borderColor: 'transparent', hoverOffset: 8 }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: ctx => ` ${ctx.label}: ${ctx.parsed} articles` } }
      },
      onClick: (e, el) => { if (el.length) switchCategory(cats[el[0].index]); }
    }
  });
}

// ===================== CHATBOT =====================
function toggleChat() {
  state.chatOpen = !state.chatOpen;
  document.getElementById('chatWindow').classList.toggle('hidden', !state.chatOpen);
  document.getElementById('chatFab').textContent = state.chatOpen ? '✕' : '🤖';
  if (state.chatOpen) restoreChatHistory();
}

function clearChat() {
  state.chatHistory = [];
  localStorage.removeItem('orbitChat');
  document.getElementById('chatMessages').innerHTML = '<div class="chat-msg bot">Chat cleared. Ask me about the ISS or news! 🚀</div>';
  showToast('Chat cleared', 'info');
}

function restoreChatHistory() {
  if (state.chatHistory.length === 0) return;
  const msgs = document.getElementById('chatMessages');
  msgs.innerHTML = '';
  state.chatHistory.forEach(m => addChatMessage(m.text, m.role, false));
  msgs.scrollTop = msgs.scrollHeight;
}

function addChatMessage(text, role, save = true) {
  const msgs = document.getElementById('chatMessages');
  const div = document.createElement('div');
  div.className = `chat-msg ${role}`;
  div.textContent = text;
  msgs.appendChild(div);
  msgs.scrollTop = msgs.scrollHeight;
  if (save) {
    state.chatHistory.push({ text, role });
    if (state.chatHistory.length > 30) state.chatHistory.shift();
    localStorage.setItem('orbitChat', JSON.stringify(state.chatHistory));
  }
}

function showTyping() {
  const msgs = document.getElementById('chatMessages');
  const div = document.createElement('div');
  div.className = 'chat-typing';
  div.id = 'typingIndicator';
  div.innerHTML = '<span></span><span></span><span></span>';
  msgs.appendChild(div);
  msgs.scrollTop = msgs.scrollHeight;
}

function hideTyping() {
  const t = document.getElementById('typingIndicator');
  if (t) t.remove();
}

function handleChatKey(e) {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendChat(); }
}

function buildDashboardContext() {
  const iss = state.issPositions.length > 0 ? state.issPositions[state.issPositions.length-1] : null;
  const recentNews = NEWS_CATEGORIES.flatMap(cat =>
    (state.news[cat]||[]).slice(0,3).map(a =>
      `[${cat.toUpperCase()}] "${a.title}" — ${a.source?.name||'Unknown'} (${a.publishedAt ? new Date(a.publishedAt).toLocaleDateString() : 'unknown date'})`)
  );
  return `DASHBOARD DATA SNAPSHOT (answer ONLY from this data, no external knowledge):

ISS POSITION:
- Latitude: ${iss ? iss.lat.toFixed(4) : 'unknown'}°
- Longitude: ${iss ? iss.lon.toFixed(4) : 'unknown'}°
- Speed: ${state.issSpeed || '~27600'} km/h
- Location: ${document.getElementById('statLoc')?.textContent || 'unknown'}
- Positions tracked: ${state.issPositions.length}

PEOPLE IN SPACE:
- Count: ${state.people.number || '?'}
- Names: ${state.people.people?.map(p=>p.name).join(', ')||'unknown'}

NEWS ON DASHBOARD:
${recentNews.join('\n') || 'No news loaded yet'}

News counts: ${NEWS_CATEGORIES.map(c=>`${c}:${state.newsCount[c]||0}`).join(', ')}

You are ORBIT AI. Answer ONLY from data above. If info is not here, say "I don't have that on the dashboard." Be concise.`;
}

async function sendChat() {
  const input = document.getElementById('chatInput');
  const msg = input.value.trim();
  if (!msg) return;
  input.value = '';
  addChatMessage(msg, 'user');
  showTyping();

  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': CONFIG.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 1000,
        system: buildDashboardContext(),
        messages: [
          ...state.chatHistory.slice(-6).map(m => ({
            role: m.role === 'bot' ? 'assistant' : 'user',
            content: m.text
          })),
          { role: 'user', content: msg }
        ]
      })
    });
    const data = await res.json();
    hideTyping();
    const reply = data.content?.[0]?.text || 'Sorry, could not process that.';
    addChatMessage(reply, 'bot');
  } catch(e) {
    hideTyping();
    addChatMessage('Connection error. Check your API key in CONFIG.', 'bot');
    showToast('Chat error — check API key', 'error');
  }
}

// ===================== TABS =====================
function switchCategory(cat) {
  state.currentCategory = cat;
  document.querySelectorAll('.tab').forEach(t => {
    t.classList.toggle('active', t.textContent.toLowerCase() === cat);
  });
  if (state.news[cat]) renderNews(cat);
  else fetchNews(cat);
}

document.querySelectorAll('.tab').forEach(btn => {
  btn.onclick = function() { switchCategory(this.textContent.toLowerCase()); };
});

// ===================== INIT =====================
async function init() {
  initMap();

  // fetch once only
  await fetchISS();

  // fetch astronauts
  await fetchPeople();

  // load news
  for (const cat of NEWS_CATEGORIES) {
    await fetchNews(cat);
    await new Promise(r => setTimeout(r, 300));
  }

  // refresh ISS every 30 sec
  setInterval(fetchISS, 30000);
}