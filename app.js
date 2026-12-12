(() => {
  const PHOTO_STORAGE_KEY = "sanuWorldCensus.photos.v1";
  const $ = (id) => document.getElementById(id);
  let photoData = "";
  let cachedPhotos = null;
  let recordCache = null;
  let databaseClient = null;
  const form = $("dollForm");

  function getDatabase() {
    const config = window.CENSUS_CONFIG || {};
    if (!config.supabaseUrl || !config.supabaseAnonKey) {
      throw new Error("Add your Supabase project URL and anon key to config.js.");
    }
    if (!window.supabase?.createClient) {
      throw new Error("The Supabase client could not load. Check your internet connection.");
    }
    if (!databaseClient) {
      databaseClient = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey);
    }
    return databaseClient;
  }

  function errorMessage(error) {
    return error instanceof Error ? error.message : String(error?.message || error);
  }

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  }

  function makeId() {
    return "CITIZEN-" + Date.now().toString(36).toUpperCase() + "-" + Math.random().toString(36).slice(2, 8).toUpperCase();
  }

  function publicRecord(record) {
    const {photo, ...textRecord} = record;
    return textRecord;
  }

  function photos() {
    if (cachedPhotos) return cachedPhotos;
    try {
      cachedPhotos = JSON.parse(localStorage.getItem(PHOTO_STORAGE_KEY) || "{}");
      if (!cachedPhotos || typeof cachedPhotos !== "object" || Array.isArray(cachedPhotos)) {
        throw new Error("Saved photo data is not valid.");
      }
    } catch (error) {
      console.error("Could not read locally cached citizen photos.", error);
      cachedPhotos = {};
      showToast("A locally cached photo could not be loaded.");
    }
    return cachedPhotos;
  }

  function localPhoto(id) {
    return photos()[id] || "";
  }

  function saveLocalPhoto(id, photo) {
    if (!photo) return;
    try {
      const savedPhotos = photos();
      savedPhotos[id] = photo;
      localStorage.setItem(PHOTO_STORAGE_KEY, JSON.stringify(savedPhotos));
      cachedPhotos = savedPhotos;
    } catch (error) {
      console.error("Could not save the photo in this browser.", error);
      showToast("Record saved, but its photo could not be saved on this device.");
    }
  }

  function recordFromRow(row) {
    return {
      ...row.profile,
      id: row.id,
      createdAt: row.profile.createdAt || row.created_at,
      photo: localPhoto(row.id)
    };
  }

  async function loadRecords(refresh = false) {
    if (!refresh && recordCache) return recordCache;
    const {data, error} = await getDatabase()
      .from("citizen_records")
      .select("id, profile, created_at")
      .order("created_at", {ascending:false});
    if (error) throw error;
    recordCache = data.map(recordFromRow);
    return recordCache;
  }

  async function loadRecord(id) {
    const {data, error} = await getDatabase()
      .from("citizen_records")
      .select("id, profile, created_at")
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    return data ? recordFromRow(data) : null;
  }

  async function insertRecord(record) {
    const {data, error} = await getDatabase()
      .from("citizen_records")
      .insert({id:record.id, profile:publicRecord(record)})
      .select("id, profile, created_at")
      .single();
    if (error) throw error;
    const saved = recordFromRow(data);
    saved.photo = record.photo || "";
    saveLocalPhoto(saved.id, saved.photo);
    return saved;
  }

  function showToast(message) {
    $("toast").textContent = message;
    $("toast").classList.add("show");
    setTimeout(() => $("toast").classList.remove("show"), 3500);
  }

  function photoMarkup(photo, cls="avatar") {
    return photo ? `<div class="${cls}"><img src="${photo}" alt="Citizen photo"></div>` : `<div class="${cls}">👤</div>`;
  }

  $("photoInput").addEventListener("change", e => {
    const file = e.target.files[0];
    if (!file) { photoData = ""; $("photoPreview").hidden = true; return; }
    if (!file.type.startsWith("image/")) { showToast("Please choose an image file."); e.target.value=""; return; }
    if (file.size > 2 * 1024 * 1024) { showToast("Please choose a photo smaller than 2 MB."); e.target.value=""; return; }
    const reader = new FileReader();
    reader.onload = () => {
      photoData = reader.result;
      $("photoPreview").src = photoData;
      $("photoPreview").hidden = false;
    };
    reader.onerror = () => showToast("The selected photo could not be read.");
    reader.readAsDataURL(file);
  });

  form.addEventListener("submit", async e => {
    e.preventDefault();
    const submitButton = form.querySelector('[type="submit"]');
    submitButton.disabled = true;
    const data = Object.fromEntries(new FormData(form).entries());
    const record = {id:makeId(), createdAt:new Date().toISOString(), ...data, photo:photoData};
    try {
      const saved = await insertRecord(record);
      recordCache = [saved, ...(recordCache || []).filter(item => item.id !== saved.id)];
      form.reset();
      photoData = "";
      $("photoPreview").hidden = true;
      await renderDirectory();
      openRecord(saved);
      location.hash = "directory";
    } catch (error) {
      console.error("Could not save the citizen record.", error);
      showToast(`Record was not saved: ${errorMessage(error)}`);
    } finally {
      submitButton.disabled = false;
    }
  });

  async function renderDirectory(refresh = false) {
    const grid = $("dollGrid");
    const errorPanel = $("directoryError");
    const query = $("searchInput").value.trim().toLowerCase();
    try {
      const all = await loadRecords(refresh);
      const filtered = all.filter(r => `${r.firstName} ${r.lastName} ${r.nickname||""}`.toLowerCase().includes(query));
      $("totalCount").textContent = all.length;
      $("directoryCount").textContent = `${filtered.length} ${filtered.length===1?"record":"records"}`;
      $("emptyState").hidden = filtered.length !== 0;
      errorPanel.hidden = true;
      grid.innerHTML = filtered.map(r => `
        <article class="doll-card">
          ${photoMarkup(r.photo)}
          <div class="doll-info"><strong>${esc(r.firstName)} ${esc(r.lastName)}</strong>
            <small>${esc(r.dollType || "Citizen")} · ${esc(r.id)}</small>
            <div class="card-actions"><button class="mini-button" data-view="${esc(r.id)}">View record</button><button class="mini-button" data-qr="${esc(r.id)}">QR code</button></div>
          </div>
        </article>`).join("");
      grid.querySelectorAll("[data-view],[data-qr]").forEach(button => button.addEventListener("click", async () => {
        const id = button.dataset.view || button.dataset.qr;
        const record = recordCache.find(item => item.id === id);
        if (record) openRecord(record);
      }));
    } catch (error) {
      console.error("Could not load citizen records.", error);
      $("totalCount").textContent = "—";
      $("directoryCount").textContent = "Unavailable";
      $("emptyState").hidden = true;
      grid.innerHTML = "";
      $("directoryErrorMessage").textContent = errorMessage(error);
      errorPanel.hidden = false;
    }
  }

  $("searchInput").addEventListener("input", () => renderDirectory());
  window.addEventListener("focus", () => renderDirectory(true));

  function detail(label, value, wide=false) {
    if (!value) return "";
    return `<div class="detail${wide?" wide":""}"><small>${label}</small><strong>${esc(value)}</strong></div>`;
  }

  function shareUrl(record) {
    const url = new URL(location.href);
    url.hash = `record=${encodeURIComponent(record.id)}`;
    return url.href;
  }

  function openRecord(record) {
    const fullName = `${record.firstName || ""} ${record.lastName || ""}`.trim();
    $("modalContent").innerHTML = `
      <div class="profile-head">${photoMarkup(record.photo, "profile-photo")}
        <div><span class="eyebrow">OFFICIAL CENSUS 2027 RECORD</span><h2 id="modalName">${esc(fullName)}</h2><div class="record-id">${esc(record.id)}</div></div>
      </div>
      <div class="detail-grid">
        ${detail("Nickname",record.nickname)}${detail("Date of birth",record.dob)}
        ${detail("Age group",record.ageGroup)}${detail("Pronouns",record.pronouns)}
        ${detail("Home town",record.hometown)}${detail("Citizen category",record.dollType)}
        ${detail("Favorite color",record.favoriteColor)}${detail("Favorite activity",record.activity)}
        ${detail("About this citizen",record.about,true)}
      </div>
      <div class="qr-area"><div id="qrcode"></div><div class="qr-copy"><strong>Your citizen QR code</strong><p>Scan this code to open this public profile on any device. All profile details are visible to anyone with the link; uploaded photos are stored only in this browser.</p></div></div>
      <div class="modal-actions"><button class="button primary" id="downloadQr">Download QR code</button><button class="button secondary" id="copyLink">Copy profile link</button></div>`;
    $("recordModal").hidden = false;
    $("qrcode").innerHTML = "";
    const url = shareUrl(record);
    if (window.QRCode) new QRCode($("qrcode"), {text:url,width:256,height:256,colorDark:"#17243a",colorLight:"#ffffff",correctLevel:QRCode.CorrectLevel.M});
    else $("qrcode").textContent = "QR library unavailable. Check your internet connection.";
    $("downloadQr").addEventListener("click", () => {
      const canvas = $("qrcode").querySelector("canvas");
      const img = $("qrcode").querySelector("img");
      const data = canvas ? canvas.toDataURL("image/png") : img?.src;
      if (!data) return showToast("QR code is not ready yet.");
      const a = document.createElement("a");
      a.href = data;
      a.download = `${record.id}-QR.png`;
      a.click();
    });
    $("copyLink").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(url);
        showToast("Profile link copied!");
      } catch {
        showToast("Copy is unavailable in this browser.");
      }
    });
  }

  $("closeModal").addEventListener("click", () => $("recordModal").hidden = true);
  $("recordModal").addEventListener("click", e => { if (e.target === $("recordModal")) $("recordModal").hidden = true; });
  document.addEventListener("keydown", e => { if (e.key === "Escape") $("recordModal").hidden = true; });

  async function loadSharedProfile() {
    const match = location.hash.match(/^#record=(.+)$/);
    if (!match) return;
    try {
      const id = decodeURIComponent(match[1]);
      const shared = await loadRecord(id);
      if (!shared) {
        showToast("No citizen record matches this QR link.");
        return;
      }
      openRecord(shared);
    } catch (error) {
      console.error("Could not load the QR-linked citizen record.", error);
      showToast(`Could not load this profile: ${errorMessage(error)}`);
    }
  }

  renderDirectory(true);
  loadSharedProfile();
  window.addEventListener("hashchange", loadSharedProfile);
})();
