(() => {
  const PHOTO_STORAGE_KEY = "sanuWorldCensus.photos.v1";
  const PHOTO_BUCKET = "sanu-world-census-2027-photos";
  const PHOTO_EXTENSIONS = {"image/jpeg":"jpg", "image/png":"png", "image/gif":"gif", "image/webp":"webp"};
  const $ = (id) => document.getElementById(id);
  let photoData = "";
  let cachedPhotos = null;
  let recordCache = null;
  let databaseClient = null;
  let editingRecord = null;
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

  function isValidPhotoPath(path, id) {
    return typeof path === "string"
      && path.startsWith(`${id}/`)
      && /^CITIZEN-[A-Z0-9-]+\/[a-z0-9-]+\.(?:jpg|png|gif|webp)$/.test(path);
  }

  function publicPhotoUrl(path) {
    return getDatabase().storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
  }

  async function uploadPhoto(id, dataUrl) {
    const response = await fetch(dataUrl);
    if (!response.ok) throw new Error("The selected photo could not be prepared for upload.");
    const blob = await response.blob();
    const extension = PHOTO_EXTENSIONS[blob.type];
    if (!extension) throw new Error("Please choose a JPEG, PNG, GIF, or WebP photo.");

    const path = `${id}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${extension}`;
    const storage = getDatabase().storage.from(PHOTO_BUCKET);
    const {error} = await storage.upload(path, blob, {
      cacheControl: "3600",
      contentType: blob.type,
      upsert: false
    });
    if (error) throw error;
    return {path, url:storage.getPublicUrl(path).data.publicUrl};
  }

  async function removeStoredPhoto(path) {
    const {error} = await getDatabase().storage.from(PHOTO_BUCKET).remove([path]);
    if (error) throw error;
  }

  function recordFromRow(row) {
    const profile = {...row.profile};
    const photoPath = isValidPhotoPath(profile.photoPath, row.id) ? profile.photoPath : "";
    if (photoPath) profile.photoPath = photoPath;
    else delete profile.photoPath;
    return {
      ...profile,
      id: row.id,
      createdAt: row.profile.createdAt || row.created_at,
      photo: photoPath ? publicPhotoUrl(photoPath) : localPhoto(row.id)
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
    const uploadedPhoto = record.photo?.startsWith("data:image/")
      ? await uploadPhoto(record.id, record.photo)
      : null;
    const recordToSave = uploadedPhoto ? {...record, photoPath:uploadedPhoto.path} : record;
    let data;
    try {
      const result = await getDatabase()
        .from("citizen_records")
        .insert({id:record.id, profile:publicRecord(recordToSave)})
        .select("id, profile, created_at")
        .single();
      if (result.error) throw result.error;
      data = result.data;
    } catch (error) {
      if (uploadedPhoto) {
        try {
          await removeStoredPhoto(uploadedPhoto.path);
        } catch (cleanupError) {
          console.error("Could not remove the uploaded photo after record creation failed.", cleanupError);
        }
      }
      throw error;
    }
    const saved = recordFromRow(data);
    if (uploadedPhoto) saved.photo = uploadedPhoto.url;
    return saved;
  }

  async function updateRecord(record) {
    const uploadedPhoto = record.photo?.startsWith("data:image/")
      ? await uploadPhoto(record.id, record.photo)
      : null;
    const recordToSave = uploadedPhoto ? {...record, photoPath:uploadedPhoto.path} : record;
    let data;
    try {
      const result = await getDatabase()
        .from("citizen_records")
        .update({profile:publicRecord(recordToSave)})
        .eq("id", record.id)
        .select("id, profile, created_at")
        .single();
      if (result.error) throw result.error;
      data = result.data;
    } catch (error) {
      if (uploadedPhoto) {
        try {
          await removeStoredPhoto(uploadedPhoto.path);
        } catch (cleanupError) {
          console.error("Could not remove the uploaded photo after record update failed.", cleanupError);
        }
      }
      throw error;
    }
    const saved = recordFromRow(data);
    if (uploadedPhoto) {
      saved.photo = uploadedPhoto.url;
      if (isValidPhotoPath(record.photoPath, record.id)) {
        try {
          await removeStoredPhoto(record.photoPath);
        } catch (error) {
          console.error("The previous citizen photo could not be removed.", error);
          showToast("Record updated, but the previous photo could not be removed from storage.");
        }
      }
    }
    return saved;
  }

  function showToast(message) {
    $("toast").textContent = message;
    $("toast").classList.add("show");
    setTimeout(() => $("toast").classList.remove("show"), 3500);
  }

  function photoMarkup(photo, cls="avatar") {
    return photo ? `<div class="${cls}"><img src="${esc(photo)}" alt="Citizen photo"></div>` : `<div class="${cls}">👤</div>`;
  }

  $("photoInput").addEventListener("change", e => {
    const file = e.target.files[0];
    if (!file) {
      photoData = editingRecord?.photo || "";
      $("photoPreview").hidden = !photoData;
      if (photoData) $("photoPreview").src = photoData;
      return;
    }
    if (!PHOTO_EXTENSIONS[file.type]) { showToast("Please choose a JPEG, PNG, GIF, or WebP photo."); e.target.value=""; return; }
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

  function resetEditor() {
    form.reset();
    editingRecord = null;
    photoData = "";
    $("photoPreview").hidden = true;
    $("registerEyebrow").textContent = "NEW CENSUS ENTRY";
    $("formTitle").textContent = "Register a fictional citizen";
    $("formDescription").textContent = "Use fictional details only. Fill in the information below to create a census record.";
    $("submitRecord").textContent = "Create census record ✨";
    $("cancelEdit").hidden = true;
  }

  function startEditingRecord(record) {
    editingRecord = record;
    for (const [name, value] of Object.entries(record)) {
      const field = form.elements.namedItem(name);
      if (field && "value" in field) field.value = value || "";
    }
    photoData = record.photo || "";
    $("photoPreview").hidden = !photoData;
    if (photoData) $("photoPreview").src = photoData;
    $("registerEyebrow").textContent = "UPDATE CENSUS ENTRY";
    $("formTitle").textContent = "Edit fictional citizen";
    $("formDescription").textContent = "Update this record. Its citizen ID and QR code will stay the same.";
    $("submitRecord").textContent = "Save changes ✨";
    $("cancelEdit").hidden = false;
    $("recordModal").hidden = true;
    location.hash = "register";
    $("register").scrollIntoView({behavior:"smooth"});
  }

  $("cancelEdit").addEventListener("click", resetEditor);

  form.addEventListener("submit", async e => {
    e.preventDefault();
    const submitButton = form.querySelector('[type="submit"]');
    submitButton.disabled = true;
    const data = Object.fromEntries(new FormData(form).entries());
    try {
      const record = editingRecord
        ? {...editingRecord, ...data, photo:photoData}
        : {id:makeId(), createdAt:new Date().toISOString(), ...data, photo:photoData};
      const saved = editingRecord
        ? await updateRecord(record)
        : await insertRecord(record);
      recordCache = [saved, ...(recordCache || []).filter(item => item.id !== saved.id)];
      resetEditor();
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
    if (!recordCache) {
      $("totalCount").textContent = "…";
      $("directoryCount").textContent = "Loading records…";
      $("emptyState").hidden = true;
    }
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
            <div class="card-actions"><button class="mini-button" data-view="${esc(r.id)}">View record</button><button class="mini-button" data-qr="${esc(r.id)}">QR code</button><button class="mini-button" data-download-id="${esc(r.id)}">Download ID</button></div>
          </div>
        </article>`).join("");
      grid.querySelectorAll("[data-view],[data-qr],[data-download-id]").forEach(button => button.addEventListener("click", async () => {
        const id = button.dataset.view || button.dataset.qr || button.dataset.downloadId;
        const record = recordCache.find(item => item.id === id);
        if (!record) return;
        if (button.dataset.downloadId) {
          await downloadIdCard(record);
          return;
        }
        openRecord(record);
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

  function formatIdDate(value) {
    if (!value) return "Not provided";
    const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value);
    return Number.isNaN(date.getTime())
      ? value
      : new Intl.DateTimeFormat(undefined, {year:"numeric", month:"short", day:"numeric"}).format(date);
  }

  function loadImage(source) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("An image could not be loaded for the ID card."));
      if (/^https?:\/\//i.test(source)) image.crossOrigin = "anonymous";
      image.src = source;
    });
  }

  function roundedPath(context, x, y, width, height, radius) {
    context.beginPath();
    context.moveTo(x + radius, y);
    context.arcTo(x + width, y, x + width, y + height, radius);
    context.arcTo(x + width, y + height, x, y + height, radius);
    context.arcTo(x, y + height, x, y, radius);
    context.arcTo(x, y, x + width, y, radius);
    context.closePath();
  }

  function drawIdCard(record, photoImage, qrImage) {
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 760;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Your browser cannot create an ID card image.");

    roundedPath(context, 0, 0, canvas.width, canvas.height, 32);
    context.fillStyle = "#ffffff";
    context.fill();
    context.save();
    roundedPath(context, 0, 0, canvas.width, canvas.height, 32);
    context.clip();
    const rainbow = context.createLinearGradient(0, 0, canvas.width, 0);
    rainbow.addColorStop(0, "#ef638b");
    rainbow.addColorStop(0.2, "#ffb64f");
    rainbow.addColorStop(0.4, "#f0d64c");
    rainbow.addColorStop(0.6, "#60c786");
    rainbow.addColorStop(0.8, "#55aee7");
    rainbow.addColorStop(1, "#8b68d3");
    context.fillStyle = rainbow;
    context.fillRect(0, 0, canvas.width, 18);
    context.restore();

    context.fillStyle = "#503a68";
    context.font = "700 38px Arial, sans-serif";
    context.fillText("SANU WORLD", 64, 86);
    context.fillStyle = "#8b68d3";
    context.font = "700 17px Arial, sans-serif";
    context.fillText("CITIZEN IDENTIFICATION CARD", 64, 118);

    const photoX = 64;
    const photoY = 158;
    const photoWidth = 280;
    const photoHeight = 390;
    roundedPath(context, photoX, photoY, photoWidth, photoHeight, 18);
    context.fillStyle = "#f4e9ff";
    context.fill();
    if (photoImage) {
      context.save();
      roundedPath(context, photoX, photoY, photoWidth, photoHeight, 18);
      context.clip();
      const scale = Math.max(photoWidth / photoImage.width, photoHeight / photoImage.height);
      const imageWidth = photoImage.width * scale;
      const imageHeight = photoImage.height * scale;
      context.drawImage(
        photoImage,
        photoX + (photoWidth - imageWidth) / 2,
        photoY + (photoHeight - imageHeight) / 2,
        imageWidth,
        imageHeight
      );
      context.restore();
    } else {
      context.fillStyle = "#7652c9";
      context.font = "700 20px Arial, sans-serif";
      context.textAlign = "center";
      context.fillText("PHOTO NOT PROVIDED", photoX + photoWidth / 2, photoY + photoHeight / 2);
      context.textAlign = "start";
    }

    const textX = 390;
    context.fillStyle = "#806d91";
    context.font = "700 15px Arial, sans-serif";
    context.fillText("FIRST AND LAST NAME", textX, 215);
    context.fillStyle = "#39264f";
    context.font = "700 38px Arial, sans-serif";
    context.fillText(`${record.firstName || ""} ${record.lastName || ""}`.trim(), textX, 264, 430);

    context.fillStyle = "#806d91";
    context.font = "700 15px Arial, sans-serif";
    context.fillText("DATE OF BIRTH", textX, 350);
    context.fillStyle = "#39264f";
    context.font = "600 26px Arial, sans-serif";
    context.fillText(formatIdDate(record.dob), textX, 390, 430);

    context.fillStyle = "#806d91";
    context.font = "700 15px Arial, sans-serif";
    context.fillText("REGISTERED", textX, 466);
    context.fillStyle = "#39264f";
    context.font = "600 26px Arial, sans-serif";
    context.fillText(formatIdDate(record.createdAt), textX, 506, 430);

    const qrSize = 250;
    const qrX = 874;
    const qrY = 204;
    context.fillStyle = "#f4e9ff";
    roundedPath(context, qrX - 18, qrY - 18, qrSize + 36, qrSize + 70, 18);
    context.fill();
    context.drawImage(qrImage, qrX, qrY, qrSize, qrSize);
    context.fillStyle = "#624c7d";
    context.font = "700 15px Arial, sans-serif";
    context.textAlign = "center";
    context.fillText("SCAN FOR FULL PROFILE", qrX + qrSize / 2, qrY + qrSize + 34);
    context.textAlign = "start";

    return canvas;
  }

  async function downloadIdCard(record) {
    try {
      if (!window.QRCode) throw new Error("The QR-code library could not load.");
      const qrHost = document.createElement("div");
      new QRCode(qrHost, {
        text: shareUrl(record),
        width: 256,
        height: 256,
        colorDark: "#17243a",
        colorLight: "#ffffff",
        correctLevel: QRCode.CorrectLevel.M
      });
      const qrCanvas = qrHost.querySelector("canvas");
      const qrSource = qrCanvas?.toDataURL("image/png") || qrHost.querySelector("img")?.src;
      if (!qrSource) throw new Error("The QR code is not ready yet.");
      const [qrImage, photoImage] = await Promise.all([
        loadImage(qrSource),
        record.photo ? loadImage(record.photo) : Promise.resolve(null)
      ]);
      const card = drawIdCard(record, photoImage, qrImage);
      const link = document.createElement("a");
      link.href = card.toDataURL("image/png");
      link.download = `${record.id}-ID.png`;
      document.body.append(link);
      link.click();
      link.remove();
      showToast("Citizen ID card downloaded.");
    } catch (error) {
      console.error("Could not create the citizen ID card.", error);
      showToast(`Could not download ID card: ${errorMessage(error)}`);
    }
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
        ${detail("Any pets?",record.pets)}
        ${detail("About this citizen",record.about,true)}
      </div>
      <div class="qr-area"><div id="qrcode"></div><div class="qr-copy"><strong>Your citizen QR code</strong><p>Scan this code to open this public profile on any device. Anyone can view and edit its details; uploaded photos are public too.</p></div></div>
      <div class="modal-actions"><button class="button primary" id="downloadId">Download ID</button><button class="button secondary" id="editRecord">Edit record</button><button class="button secondary" id="downloadQr">Download QR code</button><button class="button secondary" id="copyLink">Copy profile link</button></div>`;
    $("recordModal").hidden = false;
    $("qrcode").innerHTML = "";
    const url = shareUrl(record);
    if (window.QRCode) new QRCode($("qrcode"), {text:url,width:256,height:256,colorDark:"#17243a",colorLight:"#ffffff",correctLevel:QRCode.CorrectLevel.M});
    else $("qrcode").textContent = "QR library unavailable. Check your internet connection.";
    $("downloadId").addEventListener("click", () => downloadIdCard(record));
    $("editRecord").addEventListener("click", () => startEditingRecord(record));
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
