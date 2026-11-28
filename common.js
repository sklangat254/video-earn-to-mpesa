/* Amoriva — shared logic (Firebase, auth guard, presence, helpers, nav, ads) */

// 1) Firebase web config (from Firebase Console → Project settings → Your apps).
//    The web apiKey is safe to expose; your data is protected by the database rules.
const firebaseConfig = {
  apiKey: "AIzaSyCQE9O57a5qXV_ttl5P1tJq17pqXjGdTqc",
  authDomain: "aviabustout.firebaseapp.com",
  databaseURL: "https://aviabustout-default-rtdb.firebaseio.com",
  projectId: "aviabustout",
  storageBucket: "aviabustout.appspot.com",
  messagingSenderId: "206186525313",
  appId: "1:206186525313:web:e298094387b9082c285380",
  measurementId: "G-P0ZYKGRRFB"
};

// All Amoriva data lives under this node so it never touches CowCash / PaidTasks data
const ROOT = "amoriva";

// 2) Ads — Google AdSense. Leave empty to hide ad slots until approved.
const ADS = { client: "", slot: "" }; // e.g. client: "ca-pub-1234567890", slot: "9876543210"

// 3) Video-call ICE servers. STUN works for many networks out of the box.
//    For reliable calls on mobile data (Safaricom etc.) add a TURN server — get free
//    credentials at https://www.metered.ca (Open Relay) or self-host coturn, then
//    uncomment and fill the TURN entry below.
const ICE_SERVERS = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }
  // , { urls: "turn:YOUR_TURN_HOST:3478", username: "YOUR_USER", credential: "YOUR_PASS" }
  // , { urls: "turn:YOUR_TURN_HOST:443?transport=tcp", username: "YOUR_USER", credential: "YOUR_PASS" }
];

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.database();
const TS = firebase.database.ServerValue.TIMESTAMP;
const ref = (path) => db.ref(ROOT + "/" + path);

/* ---------- Reference data ---------- */
const LANGUAGES = ["English", "Swahili", "French", "German", "Spanish", "Portuguese", "Italian",
  "Arabic", "Chinese", "Japanese", "Korean", "Hindi", "Russian", "Dutch", "Turkish", "Amharic", "Somali"];

const INTERESTS = ["Food & Cooking", "Music", "Football", "Athletics", "Travel", "Wildlife & Safari",
  "Movies & Series", "Books", "Tech", "Faith & Traditions", "Fashion", "Farming", "History",
  "Business", "Art & Design", "Photography", "Gaming", "Fitness"];

const COUNTRIES = [
  ["KE","Kenya"],["UG","Uganda"],["TZ","Tanzania"],["RW","Rwanda"],["ET","Ethiopia"],["SO","Somalia"],
  ["NG","Nigeria"],["GH","Ghana"],["ZA","South Africa"],["EG","Egypt"],["MA","Morocco"],["SN","Senegal"],
  ["US","United States"],["CA","Canada"],["MX","Mexico"],["BR","Brazil"],["AR","Argentina"],
  ["GB","United Kingdom"],["IE","Ireland"],["FR","France"],["DE","Germany"],["NL","Netherlands"],
  ["BE","Belgium"],["CH","Switzerland"],["AT","Austria"],["IT","Italy"],["ES","Spain"],["PT","Portugal"],
  ["SE","Sweden"],["NO","Norway"],["DK","Denmark"],["FI","Finland"],["PL","Poland"],["RU","Russia"],
  ["TR","Turkey"],["AE","United Arab Emirates"],["SA","Saudi Arabia"],["IN","India"],["PK","Pakistan"],
  ["CN","China"],["JP","Japan"],["KR","South Korea"],["PH","Philippines"],["ID","Indonesia"],
  ["AU","Australia"],["NZ","New Zealand"]
];

const CONVERSATION_STARTERS = [
  "Hi! How do you say “good morning” in your language?",
  "What's a typical breakfast where you live?",
  "What's one tradition from your country you love?",
  "Habari! Which language are you practising?",
  "What music is popular where you are right now?"
];

/* ---------- Helpers ---------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function flag(cc) {
  if (!cc || cc.length !== 2) return "🌍";
  return cc.toUpperCase().replace(/./g, (c) => String.fromCodePoint(127397 + c.charCodeAt(0)));
}
function countryName(cc) {
  const c = COUNTRIES.find((x) => x[0] === cc);
  return c ? c[1] : "";
}

function initials(name) {
  return String(name || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
}
function colorFor(str) {
  let h = 0;
  for (const ch of String(str)) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return `hsl(${h}, 55%, 45%)`;
}
function avatarHTML(user, uid, online, size = "") {
  // Initials always render underneath; a photo (if any) overlays them and, if it fails to load
  // (e.g. a missing pseudoN.png), removes itself so the initials show instead of a broken icon.
  const ini = esc(initials(user && user.name));
  const img = user && user.photo
    ? `<img src="${esc(user.photo)}" alt="" onerror="this.remove()" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:50%">`
    : "";
  return `<div class="avatar ${size}" style="background:${colorFor(uid || (user && user.name))}">
    <span>${ini}</span>${img}${online === undefined ? "" : `<span class="dot ${online ? "online" : ""}"></span>`}
  </div>`;
}

// Center-crop an image file to a square thumbnail data URL, so it fills the
// round avatar perfectly whatever the original shape (keeps the DB light too)
function resizeImage(file, size = 256, quality = 0.72) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith("image/")) return reject(new Error("Please choose an image file."));
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Couldn't read that file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("That image couldn't be loaded."));
      img.onload = () => {
        const side = Math.min(img.width, img.height);   // largest centered square that fits
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        const c = document.createElement("canvas");
        c.width = size; c.height = size;
        const ctx = c.getContext("2d");
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size); // crop square → scale to size×size
        resolve(c.toDataURL("image/jpeg", quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function timeAgo(ts) {
  if (!ts) return "";
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return Math.floor(s / 60) + "m ago";
  if (s < 86400) return Math.floor(s / 3600) + "h ago";
  if (s < 604800) return Math.floor(s / 86400) + "d ago";
  return new Date(ts).toLocaleDateString();
}
function clock(ts) {
  return ts ? new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
}

// App name used in invite codes (original name; not a real company's brand).
function toast(msg, isErr = false) {
  let t = $("#toast");
  if (!t) { t = document.createElement("div"); t.id = "toast"; t.className = "toast"; document.body.appendChild(t); }
  t.textContent = msg;
  t.classList.toggle("err", isErr);
  t.classList.add("show");
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove("show"), 2800);
}

function friendlyAuthError(e) {
  const map = {
    "auth/email-already-in-use": "That email already has an account. Try logging in.",
    "auth/invalid-email": "Please enter a valid email address.",
    "auth/weak-password": "Password must be at least 8 characters.",
    "auth/invalid-credential": "Email or password is incorrect.",
    "auth/wrong-password": "Email or password is incorrect.",
    "auth/user-not-found": "No account found with that email.",
    "auth/too-many-requests": "Too many attempts. Please wait a moment and try again.",
    "auth/network-request-failed": "No internet connection. Check your network.",
    "auth/requires-recent-login": "For security, please log out, log in again, then retry."
  };
  return map[e && e.code] || (e && e.message) || "Something went wrong.";
}

function chatIdFor(a, b) { return [a, b].sort().join("_"); }

function guessCountry() {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    const map = { "Africa/Nairobi": "KE", "Africa/Kampala": "UG", "Africa/Dar_es_Salaam": "TZ", "Africa/Kigali": "RW",
      "Africa/Lagos": "NG", "Africa/Accra": "GH", "Africa/Johannesburg": "ZA", "Europe/London": "GB",
      "Europe/Berlin": "DE", "Europe/Paris": "FR", "America/New_York": "US", "America/Chicago": "US",
      "America/Los_Angeles": "US", "America/Toronto": "CA", "Asia/Tokyo": "JP", "Australia/Sydney": "AU" };
    return map[tz] || "";
  } catch (e) { return ""; }
}

/* ---------- Theme (per-device convenience only) ---------- */
function applyTheme() {
  let t = null;
  try { t = localStorage.getItem("amoriva-theme"); } catch (e) {}
  if (t) document.documentElement.setAttribute("data-theme", t);
}
function toggleTheme() {
  const cur = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", cur);
  try { localStorage.setItem("amoriva-theme", cur); } catch (e) {}
  return cur;
}
applyTheme();

/* ---------- Auth guard + presence ---------- */
let CURRENT = { user: null, profile: null };

function requireAuth({ needProfile = true } = {}) {
  return new Promise((resolve) => {
    const off = auth.onAuthStateChanged(async (user) => {
      off();
      if (!user || user.isAnonymous) { location.replace("auth.html"); return; }
      const snap = await ref("users/" + user.uid).once("value");
      const profile = snap.val();
      if (needProfile && (!profile || !profile.profileComplete)) { location.replace("setup.html"); return; }
      CURRENT = { user, profile };
      startPresence(user.uid);
      if (!/call\.html$/.test(location.pathname)) listenForCalls(user.uid);
      resolve(CURRENT);
    });
  });
}

function startPresence(uid) {
  const statusRef = ref("status/" + uid);
  const seenRef = ref("users/" + uid + "/lastSeen");
  db.ref(".info/connected").on("value", (s) => {
    if (s.val() !== true) return;
    statusRef.onDisconnect().set({ state: "offline", at: TS }).then(() => {
      statusRef.set({ state: "online", at: TS });
      seenRef.set(TS);
      seenRef.onDisconnect().set(TS);
    });
  });
}

async function logout() {
  const u = auth.currentUser;
  if (u) {
    try { await ref("status/" + u.uid).set({ state: "offline", at: TS }); } catch (e) {}
  }
  await auth.signOut();
  location.replace("index.html");
}

/* ---------- Blocks ---------- */
async function blockedEitherWay(me, other) {
  const [a, b] = await Promise.all([
    ref(`blocks/${me}/${other}`).once("value"),
    ref(`blocks/${other}/${me}`).once("value")
  ]);
  return { iBlocked: a.exists(), theyBlocked: b.exists() };
}


const API = ""; // same-origin backend; set Render origin if separately hosted
async function api(path, data) {
 const r=await fetch(API+path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+await auth.currentUser.getIdToken()},body:JSON.stringify(data||{})});
 const j=await r.json(); if(!r.ok) throw Error(j.error||'Request failed'); return j;
}
function renderNav(active){const n=document.createElement('nav');n.className='nav';n.innerHTML='<div class="inner">'+[['members','🌍','Discover'],['random','🎥','Random'],['history','🕘','History'],['profile','👤','Profile']].map(([p,i,t])=>`<a href="${p}.html" class="${active===p?'on':''}"><span class="ic">${i}</span>${t}</a>`).join('')+'</div>';document.body.append(n);}
async function activated(){return (await ref('activations/'+auth.currentUser.uid).once('value')).child('active').val()===true;}
async function gate(){if(await activated())return true;location.href='activate.html';return false;}
async function dial(uid){try{if(!await gate())return;const j=await api('/api/call',{uid});location.href='call.html?id='+encodeURIComponent(j.id)+'&role=caller';}catch(e){toast(e.message,true);}}
function listenForCalls(uid){ref('ring/'+uid).on('value',s=>{document.getElementById('incomingCall')?.remove();const v=s.val();if(!v||Date.now()-v.at>60000)return;const el=document.createElement('div');el.id='incomingCall';el.className='card';el.style='position:fixed;inset:20% 8% auto;z-index:999;text-align:center';el.innerHTML=`<h2>Incoming video call</h2><p>${esc(v.callerName)}</p><button class="btn btn-primary" id="accept">Accept</button><button class="btn btn-outline" id="decline">Decline</button>`;document.body.append(el);$('#accept').onclick=async()=>{if(await gate())location.href='call.html?id='+encodeURIComponent(v.callId)+'&role=callee';};$('#decline').onclick=async()=>{await ref('calls/'+v.callId+'/status').set('declined');await ref('ring/'+uid).remove();};});}
