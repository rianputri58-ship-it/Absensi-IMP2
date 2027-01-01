const supabaseClient = supabase.createClient(
  "https://jobkxneryyitoilvkuud.supabase.co",
  "sb_publishable_vIvc9ZbqgeaSnHYBVkBVpA_qAmcCK3R"
);

// PIN Admin (bebas ganti sesukamu)
const PIN_ADMIN = "123456";

// URL dasar bucket Foto-Pengurus di Supabase Storage
const BASE_FOTO_URL = "https://jobkxneryyitoilvkuud.supabase.co/storage/v1/object/public/Foto-Pengurus/";

function getFotoUrl(p) {
  if (!p || !p.foto) return "";
  return `${BASE_FOTO_URL}${p.foto}`;
}

// Efek suara Beep pakai Web Audio API
function playBeep(tipe = "sukses") {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    if (tipe === "sukses") {
      osc.frequency.value = 880;
      gain.gain.value = 0.15;
      osc.start();
      setTimeout(() => { osc.stop(); ctx.close(); }, 150);
    } else {
      osc.frequency.value = 260;
      gain.gain.value = 0.15;
      osc.start();
      setTimeout(() => { osc.stop(); ctx.close(); }, 300);
    }
  } catch (e) {}
}

const menuUtama = document.getElementById("menuUtama");
const pengurusBtn = document.getElementById("pengurusBtn");
const scanBtn = document.getElementById("scanBtn");
const izinBtn = document.getElementById("izinBtn");
const adminBtn = document.getElementById("adminBtn");

const daftarPengurus = document.getElementById("daftarPengurus");
const scanContainer = document.getElementById("scanContainer");
const izinContainer = document.getElementById("izinContainer");
const adminContainer = document.getElementById("adminContainer");

let html5QrCode = null;
let sedangProsesScan = false;
let filterKegiatanAdmin = "semua";
let dataTerakhirUntukExport = [];
let channelRealtime = null;

// ==========================================
// 0. CEK OTOMATIS JIKA DIBUKA DARI GOOGLE LENS / KAMERA HP
// ==========================================
window.addEventListener("DOMContentLoaded", () => {
  const params = new URLSearchParams(window.location.search);
  const idKegUrl = params.get("kegiatan");
  if (idKegUrl) {
    bukaHalamanAbsenLangsung(idKegUrl);
  }
});

async function bukaHalamanAbsenLangsung(idKegiatan) {
  sembunyikanSemua();
  scanContainer.style.display = "block";
  scanContainer.innerHTML = "<p style='text-align:center; padding:15px;'>Memuat halaman absensi kegiatan...</p>";

  const [{ data: kegiatan }, { data: listPengurus }] = await Promise.all([
    supabaseClient.from("kegiatan").select("*").eq("id", idKegiatan).maybeSingle(),
    supabaseClient.from("pengurus").select("*").order("nama", { ascending: true })
  ]);

  if (!kegiatan) {
    scanContainer.innerHTML = `
      <p style="color:#800020; text-align:center;"><strong>Kegiatan tidak ditemukan</strong> atau sudah dihapus.</p>
      <button class="menu-button secondary-button" onclick="window.location.href = window.location.pathname">
        <div class="button-text" style="text-align:center;"><strong>← Ke Menu Utama</strong></div>
      </button>
    `;
    return;
  }

  const optPengurus = (listPengurus || []).map(p => `<option value="${p.id}">${p.nama} (${p.jabatan || "Anggota"})</option>`).join("");

  scanContainer.innerHTML = `
    <div style="background:#f8f5f6; border:2px solid #800020; border-radius:14px; padding:16px; text-align:center;">
      <small style="color:#800020; font-weight:bold; display:block; margin-bottom:4px;">ABSENSI KEHADIRAN</small>
      <h3 style="margin:0 0 4px; color:#242124;">${kegiatan.nama_kegiatan}</h3>
      <small style="color:#666; display:block; margin-bottom:14px;">${kegiatan.tanggal || "-"} ${kegiatan.lokasi ? "• " + kegiatan.lokasi : ""}</small>

      <label style="font-size:12px; font-weight:bold; display:block; text-align:left; margin-bottom:4px; color:#800020;">Pilih Nama Kamu:</label>
      <select id="langsungPengurus" style="width:100%; padding:10px; border-radius:8px; border:1px solid #800020; font-family:inherit; font-weight:bold; margin-bottom:12px;">
        ${optPengurus}
      </select>

      <button class="menu-button primary-button" onclick="simpanAbsenLangsung('${kegiatan.id}', '${kegiatan.nama_kegiatan.replace(/'/g, "\\'")}')">
        <div class="button-text" style="text-align:center;"><strong>✓ Hadir Sekarang</strong></div>
      </button>

      <div id="langsungResult" style="margin-top:12px; font-size:13px;"></div>
    </div>
    <button class="menu-button secondary-button" style="margin-top:10px;" onclick="window.location.href = window.location.pathname">
      <div class="button-text" style="text-align:center;"><strong>← Ke Menu Utama</strong></div>
    </button>
  `;
}

async function simpanAbsenLangsung(idKegiatan, namaKegiatan) {
  const idPengurus = document.getElementById("langsungPengurus")?.value;
  const resultBox = document.getElementById("langsungResult");
  if (!idPengurus) return;

  resultBox.innerHTML = "Menyimpan...";

  const { data: pengurus } = await supabaseClient.from("pengurus").select("*").eq("id", idPengurus).maybeSingle();
  const { data: sudahAbsen } = await supabaseClient
    .from("absensi")
    .select("id")
    .eq("id_pengurus", idPengurus)
    .eq("id_kegiatan", idKegiatan)
    .maybeSingle();

  const foto = getFotoUrl(pengurus);

  if (sudahAbsen) {
    playBeep("error");
    resultBox.innerHTML = `
      <div style="display:flex; flex-direction:column; align-items:center; gap:8px;">
        ${foto ? `<img src="${foto}" alt="${pengurus?.nama || ''}" onerror="this.style.display='none'" style="width:72px; height:72px; border-radius:50%; object-fit:cover; border:3px solid #b45309;">` : ""}
        <span style="color:#b45309;"><strong>Sudah Absen!</strong><br>${pengurus?.nama || "Kamu"} sudah tercatat hadir di <strong>${namaKegiatan}</strong>.</span>
      </div>
    `;
    return;
  }

  const { error } = await supabaseClient.from("absensi").insert([{ id_pengurus: idPengurus, id_kegiatan: idKegiatan }]);

  if (error) {
    playBeep("error");
    resultBox.innerHTML = `<span style="color:#800020;">Gagal simpan: ${error.message}</span>`;
  } else {
    playBeep("sukses");
    resultBox.innerHTML = `
      <div style="display:flex; flex-direction:column; align-items:center; gap:8px;">
        ${foto ? `<img src="${foto}" alt="${pengurus?.nama || ''}" onerror="this.style.display='none'" style="width:72px; height:72px; border-radius:50%; object-fit:cover; border:3px solid #0a7d34;">` : ""}
        <span style="color:#0a7d34;"><strong>Absen Berhasil!</strong><br>${pengurus?.nama || "-"} hadir di <strong>${namaKegiatan}</strong></span>
      </div>
    `;
  }
}

// ==========================================
// 1. MENU DATA PENGURUS
// ==========================================
pengurusBtn.addEventListener("click", async () => {
  sembunyikanSemua();
  daftarPengurus.style.display = "flex";
  daftarPengurus.innerHTML = "<p style='text-align:center; padding:15px;'>Memuat data pengurus...</p>";

  const { data, error } = await supabaseClient
    .from("pengurus")
    .select("*")
    .order("id", { ascending: true });

  if (error) {
    daftarPengurus.innerHTML = `
      <p style="color:#800020; text-align:center;">Gagal memuat data: ${error.message}</p>
      <button class="menu-button secondary-button" onclick="kembaliKeMenu()">
        <div class="button-text"><strong>← Kembali ke Menu</strong></div>
      </button>
    `;
    return;
  }

  let html = `
    <button class="menu-button secondary-button" onclick="kembaliKeMenu()">
      <div class="button-text" style="text-align:center;">
        <strong>← Kembali ke Menu</strong>
        <small>Total: ${data.length} pengurus</small>
      </div>
    </button>
  `;

  data.forEach((p) => {
    const foto = getFotoUrl(p);
    html += `
      <div class="pengurus-item" style="background:#f8f5f6; border:1px solid #eee7e9; display:flex; align-items:center; gap:12px;">
        ${foto ? `<img src="${foto}" alt="${p.nama || '-'}" onerror="this.style.display='none'" style="width:46px; height:46px; border-radius:50%; object-fit:cover; border:2px solid #800020; flex-shrink:0;">` : ""}
        <div>
          <strong style="color:#242124; display:block;">${p.nama || "-"}</strong>
          <small style="color:#777177; opacity:1;">ID: ${p.id} • ${p.jabatan || "Anggota"}</small>
        </div>
      </div>
    `;
  });

  daftarPengurus.innerHTML = html;
});

// ==========================================
// 2. MENU SCAN ABSENSI (DARI DALAM WEB)
// ==========================================
scanBtn.addEventListener("click", async () => {
  sembunyikanSemua();
  scanContainer.style.display = "block";
  scanContainer.innerHTML = "<p style='text-align:center; padding:15px;'>Memuat daftar pengurus & kamera...</p>";

  const { data: listPengurus } = await supabaseClient
    .from("pengurus")
    .select("*")
    .order("nama", { ascending: true });

  const optPengurus = (listPengurus || []).length > 0
    ? listPengurus.map(p => `<option value="${p.id}">${p.nama} (${p.jabatan || "Anggota"})</option>`).join("")
    : `<option value="">-- Data pengurus kosong --</option>`;

  scanContainer.innerHTML = `
    <button class="menu-button secondary-button" onclick="tutupScanner()">
      <div class="button-text" style="text-align:center;">
        <strong>← Kembali ke Menu</strong>
        <small>Matikan kamera</small>
      </div>
    </button>
    <div style="margin-bottom:10px;">
      <label style="font-size:12px; font-weight:bold; display:block; margin-bottom:4px; color:#800020;">1. Pilih Nama Kamu:</label>
      <select id="scanPengurus" style="width:100%; padding:10px; border-radius:8px; border:1px solid #800020; font-family:inherit; font-weight:bold;">
        ${optPengurus}
      </select>
    </div>
    <div id="reader" style="width:100%; border-radius:14px; overflow:hidden; margin:12px 0;"></div>
    <div id="scanResult" style="text-align:center; font-size:13px; padding:10px; border-radius:10px; background:#f8f5f6;">
      2. Arahkan kamera ke <strong>QR Kegiatan</strong> dari Admin.
    </div>
  `;

  html5QrCode = new Html5Qrcode("reader");
  html5QrCode.start(
    { facingMode: "environment" },
    { fps: 15 },
    onScanSuccess
  ).catch((err) => {
    document.getElementById("scanResult").innerHTML = `<span style="color:#800020;">Gagal membuka kamera: ${err}</span>`;
  });
});

async function onScanSuccess(decodedText) {
  if (sedangProsesScan) return;
  sedangProsesScan = true;

  const resultBox = document.getElementById("scanResult");
  const teksQR = decodedText.trim();
  const idPengurus = document.getElementById("scanPengurus")?.value || null;

  if (!idPengurus) {
    playBeep("error");
    resultBox.innerHTML = `<span style="color:#800020;">Pilih nama kamu terlebih dahulu!</span>`;
    setTimeout(() => { sedangProsesScan = false; }, 2000);
    return;
  }

  // Bisa baca format URL (?kegiatan=5) maupun format lama (KEGIATAN:5)
  let idKegiatan = null;
  if (teksQR.includes("?kegiatan=")) {
    try {
      idKegiatan = new URL(teksQR).searchParams.get("kegiatan");
    } catch (e) {}
  } else if (teksQR.startsWith("KEGIATAN:")) {
    idKegiatan = teksQR.replace("KEGIATAN:", "").trim();
  }

  if (!idKegiatan) {
    playBeep("error");
    resultBox.innerHTML = `<span style="color:#800020;"><strong>QR Tidak Valid!</strong> Pastikan kamu memindai QR Kegiatan resmi dari Admin.</span>`;
    setTimeout(() => { sedangProsesScan = false; }, 2500);
    return;
  }

  resultBox.innerHTML = `Memeriksa data absensi...`;

  const [{ data: pengurus }, { data: kegiatan }] = await Promise.all([
    supabaseClient.from("pengurus").select("*").eq("id", idPengurus).maybeSingle(),
    supabaseClient.from("kegiatan").select("*").eq("id", idKegiatan).maybeSingle()
  ]);

  if (!kegiatan) {
    playBeep("error");
    resultBox.innerHTML = `<span style="color:#800020;"><strong>Gagal!</strong> Kegiatan tidak ditemukan atau sudah dihapus.</span>`;
    setTimeout(() => { sedangProsesScan = false; }, 2500);
    return;
  }

  const { data: sudahAbsen } = await supabaseClient
    .from("absensi")
    .select("id")
    .eq("id_pengurus", idPengurus)
    .eq("id_kegiatan", idKegiatan)
    .maybeSingle();

  const foto = getFotoUrl(pengurus);

  if (sudahAbsen) {
    playBeep("error");
    resultBox.innerHTML = `
      <div style="display:flex; flex-direction:column; align-items:center; gap:8px;">
        ${foto ? `<img src="${foto}" alt="${pengurus?.nama || ''}" onerror="this.style.display='none'" style="width:72px; height:72px; border-radius:50%; object-fit:cover; border:3px solid #b45309;">` : ""}
        <span style="color:#b45309;">
          <strong>Sudah Absen!</strong><br>
          ${pengurus?.nama || "Kamu"} sudah tercatat hadir di <strong>${kegiatan.nama_kegiatan}</strong>.
        </span>
      </div>
    `;
    setTimeout(() => { sedangProsesScan = false; }, 2500);
    return;
  }

  const { error: errAbsen } = await supabaseClient
    .from("absensi")
    .insert([{ id_pengurus: idPengurus, id_kegiatan: idKegiatan }]);

  if (errAbsen) {
    playBeep("error");
    resultBox.innerHTML = `<span style="color:#800020;">Gagal simpan absen: ${errAbsen.message}</span>`;
  } else {
    playBeep("sukses");
    resultBox.innerHTML = `
      <div style="display:flex; flex-direction:column; align-items:center; gap:8px;">
        ${foto ? `<img src="${foto}" alt="${pengurus?.nama || ''}" onerror="this.style.display='none'" style="width:72px; height:72px; border-radius:50%; object-fit:cover; border:3px solid #0a7d34;">` : ""}
        <span style="color:#0a7d34;">
          <strong>Absen Berhasil!</strong><br>
          ${pengurus?.nama || "-"} hadir di <strong>${kegiatan.nama_kegiatan}</strong>
        </span>
      </div>
    `;
  }

  setTimeout(() => { sedangProsesScan = false; }, 3000);
}

// ==========================================
// 3. MENU AJUKAN IZIN (PENGURUS)
// ==========================================
if (izinBtn) {
  izinBtn.addEventListener("click", async () => {
    sembunyikanSemua();
    izinContainer.style.display = "block";
    izinContainer.innerHTML = "<p style='text-align:center; padding:15px;'>Memuat form izin...</p>";

    const [{ data: listPengurus }, { data: listKegiatan }] = await Promise.all([
      supabaseClient.from("pengurus").select("*").order("nama", { ascending: true }),
      supabaseClient.from("kegiatan").select("*").order("tanggal", { ascending: false })
    ]);

    const optPengurus = (listPengurus || []).map(p => `<option value="${p.id}">${p.nama}</option>`).join("");
    const optKegiatan = (listKegiatan || []).length > 0
      ? listKegiatan.map(k => `<option value="${k.id}">${k.nama_kegiatan} (${k.tanggal || "-"})</option>`).join("")
      : `<option value="">Belum ada kegiatan</option>`;

    izinContainer.innerHTML = `
      <button class="menu-button secondary-button" onclick="kembaliKeMenu()">
        <div class="button-text" style="text-align:center;"><strong>← Kembali ke Menu</strong></div>
      </button>
      <div style="background:#f8f5f6; border:1px solid #eee7e9; border-radius:14px; padding:16px; display:flex; flex-direction:column; gap:10px;">
        <h3 style="margin:0 0 4px; color:#800020; font-size:16px;">Form Pengajuan Izin</h3>
        <label style="font-size:12px; font-weight:bold;">Nama Pengurus</label>
        <select id="izinPengurus" style="padding:10px; border-radius:8px; border:1px solid #ccc;">${optPengurus}</select>

        <label style="font-size:12px; font-weight:bold;">Kegiatan</label>
        <select id="izinKegiatan" style="padding:10px; border-radius:8px; border:1px solid #ccc;">${optKegiatan}</select>

        <label style="font-size:12px; font-weight:bold;">Jenis Izin</label>
        <select id="izinJenis" onchange="ubahLabelAlasan()" style="padding:10px; border-radius:8px; border:1px solid #ccc;">
          <option value="Sakit">Sakit</option>
          <option value="Acara">Acara</option>
        </select>

        <label id="labelAlasan" style="font-size:12px; font-weight:bold;">Keterangan (Sakit apa?)</label>
        <textarea id="izinAlasan" rows="3" placeholder="Contoh: Demam / flu / dirawat..." style="padding:10px; border-radius:8px; border:1px solid #ccc; font-family:inherit;"></textarea>

        <button class="menu-button primary-button" style="margin-top:6px;" onclick="kirimIzin()">
          <div class="button-text" style="text-align:center;"><strong>Kirim Pengajuan Izin</strong></div>
        </button>
        <div id="izinStatus" style="text-align:center; font-size:13px;"></div>
      </div>
    `;
  });
}

function ubahLabelAlasan() {
  const jenis = document.getElementById("izinJenis").value;
  const label = document.getElementById("labelAlasan");
  const textarea = document.getElementById("izinAlasan");

  if (jenis === "Sakit") {
    label.textContent = "Keterangan (Sakit apa?)";
    textarea.placeholder = "Contoh: Demam / flu / dirawat...";
  } else {
    label.textContent = "Keterangan (Acara apa / ke mana?)";
    textarea.placeholder = "Contoh: Acara keluarga di luar kota / kuliah praktikum...";
  }
}

async function kirimIzin() {
  const id_pengurus = document.getElementById("izinPengurus").value;
  const id_kegiatan = document.getElementById("izinKegiatan").value || null;
  const jenis = document.getElementById("izinJenis").value;
  const alasan = document.getElementById("izinAlasan").value.trim();
  const statusEl = document.getElementById("izinStatus");

  if (!alasan) {
    statusEl.innerHTML = `<span style="color:#800020;">Keterangan wajib diisi.</span>`;
    return;
  }

  statusEl.innerHTML = "Mengirim...";
  const { error } = await supabaseClient.from("pengajuan_izin").insert([{
    id_pengurus,
    id_kegiatan,
    jenis,
    alasan,
    status: "Pending"
  }]);

  if (error) {
    statusEl.innerHTML = `<span style="color:#800020;">Gagal: ${error.message}</span>`;
  } else {
    statusEl.innerHTML = `<span style="color:#0a7d34;"><strong>Berhasil!</strong> Pengajuan izin sudah masuk.</span>`;
    document.getElementById("izinAlasan").value = "";
  }
}

// ==========================================
// 4. MENU ADMINISTRATOR (QR LINK GOOGLE LENS + DOWNLOAD/CETAK + REALTIME)
// ==========================================
adminBtn.addEventListener("click", () => {
  const inputPin = prompt("Masukkan PIN Administrator:");
  if (inputPin === null) return;
  if (inputPin !== PIN_ADMIN) {
    alert("PIN salah! Akses ditolak.");
    return;
  }
  tampilkanRekapAdmin();
  aktifkanRealtimeAdmin();
});

function aktifkanRealtimeAdmin() {
  if (channelRealtime) return;
  channelRealtime = supabaseClient
    .channel("admin-realtime")
    .on("postgres_changes", { event: "*", schema: "public", table: "absensi" }, () => {
      if (adminContainer.style.display === "block") tampilkanRekapAdmin();
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "pengajuan_izin" }, () => {
      if (adminContainer.style.display === "block") tampilkanRekapAdmin();
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "kegiatan" }, () => {
      if (adminContainer.style.display === "block") tampilkanRekapAdmin();
    })
    .subscribe();
}

function gantiFilterKegiatan(val) {
  filterKegiatanAdmin = val;
  tampilkanRekapAdmin();
}

function tampilkanQRKegiatan(id, nama) {
  const baseUrl = window.location.origin + window.location.pathname;
  const linkAbsen = `${baseUrl}?kegiatan=${id}`;
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=600x600&data=${encodeURIComponent(linkAbsen)}`;
  const box = document.getElementById("kotakQRKegiatan");
  if (!box) return;
  box.style.display = "block";
  box.innerHTML = `
    <div style="background:#fff; border:2px solid #800020; border-radius:12px; padding:16px; text-align:center; margin-bottom:12px;">
      <strong style="color:#800020; display:block; font-size:15px; margin-bottom:4px;">QR Absensi: ${nama}</strong>
      <small style="color:#555; display:block; margin-bottom:12px;">Bisa langsung di-scan pakai <strong>Google Lens / Kamera HP</strong>!</small>
      <img src="${qrUrl}" alt="QR Kegiatan" style="width:220px; height:220px; border-radius:8px; border:1px solid #ddd; margin:0 auto; display:block;">
      <div style="display:flex; gap:6px; justify-content:center; flex-wrap:wrap; margin-top:12px;">
        <button onclick="downloadQR('${qrUrl}', '${nama.replace(/'/g, "\\'")}')" style="padding:8px 14px; background:#0a7d34; color:#fff; border:none; border-radius:8px; font-weight:bold; cursor:pointer;">⬇ Download Gambar</button>
        <button onclick="cetakQR('${qrUrl}', '${nama.replace(/'/g, "\\'")}')" style="padding:8px 14px; background:#800020; color:#fff; border:none; border-radius:8px; font-weight:bold; cursor:pointer;">🖨 Cetak QR</button>
        <button onclick="document.getElementById('kotakQRKegiatan').style.display='none'" style="padding:8px 14px; background:#eee; border:none; border-radius:8px; font-weight:bold; cursor:pointer;">Tutup</button>
      </div>
    </div>
  `;
}

async function downloadQR(qrUrl, nama) {
  try {
    const res = await fetch(qrUrl);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `QR-Absensi-${nama.replace(/[^a-zA-Z0-9]/g, "-")}.png`;
    a.click();
    URL.revokeObjectURL(url);
  } catch (e) {
    window.open(qrUrl, "_blank");
  }
}

function cetakQR(qrUrl, nama) {
  const jendela = window.open("", "_blank");
  if (!jendela) {
    alert("Popup diblokir browser. Gunakan tombol Download Gambar saja.");
    return;
  }
  jendela.document.write(`
    <html>
      <head>
        <title>QR Absensi - ${nama}</title>
        <style>
          body { font-family: Arial, sans-serif; text-align: center; padding: 30px; }
          img { width: 300px; height: 300px; margin: 20px auto; display: block; border: 2px solid #800020; padding: 12px; border-radius: 12px; }
          h1 { color: #800020; margin-bottom: 6px; }
          p { color: #555; font-size: 16px; }
          button { padding: 12px 24px; background: #800020; color: #fff; border: none; border-radius: 8px; font-size: 16px; font-weight: bold; cursor: pointer; margin-top: 16px; }
          @media print { button { display: none; } }
        </style>
      </head>
      <body>
        <h1>ABSENSI KEGIATAN IMP</h1>
        <p><strong>${nama}</strong></p>
        <img src="${qrUrl}" alt="QR Code">
        <p>Scan QR di atas pakai Kamera HP atau Google Lens, lalu pilih nama kamu.</p>
        <button onclick="window.print()">🖨 Cetak / Simpan PDF</button>
      </body>
    </html>
  `);
  jendela.document.close();
}

function downloadCSV() {
  if (dataTerakhirUntukExport.length === 0) {
    alert("Belum ada data untuk diekspor.");
    return;
  }
  const header = "ID,Nama,Jabatan,Kegiatan,Status,Keterangan,Waktu\n";
  const rows = dataTerakhirUntukExport.map(r =>
    `"${r.id}","${r.nama}","${r.jabatan}","${r.kegiatan}","${r.status}","${r.keterangan}","${r.waktu}"`
  ).join("\n");

  const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `rekap-absensi-imp-${new Date().toISOString().slice(0,10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

async function tampilkanRekapAdmin() {
  sembunyikanSemua();
  adminContainer.style.display = "block";
  if (!adminContainer.innerHTML) {
    adminContainer.innerHTML = "<p style='text-align:center; padding:15px;'>Memuat panel admin...</p>";
  }

  const [
    { data: listAbsensi },
    { data: listPengurus },
    { data: listIzin },
    { data: listKegiatan }
  ] = await Promise.all([
    supabaseClient.from("absensi").select("*").order("id", { ascending: false }),
    supabaseClient.from("pengurus").select("*").order("nama", { ascending: true }),
    supabaseClient.from("pengajuan_izin").select("*").order("id", { ascending: false }),
    supabaseClient.from("kegiatan").select("*").order("tanggal", { ascending: false })
  ]);

  const mapPengurus = {};
  (listPengurus || []).forEach(p => { mapPengurus[p.id] = p; });
  const mapKegiatan = {};
  (listKegiatan || []).forEach(k => { mapKegiatan[k.id] = k; });

  const absensiTampil = filterKegiatanAdmin === "semua"
    ? (listAbsensi || [])
    : (listAbsensi || []).filter(a => String(a.id_kegiatan) === String(filterKegiatanAdmin));

  const izinTampil = filterKegiatanAdmin === "semua"
    ? (listIzin || [])
    : (listIzin || []).filter(i => String(i.id_kegiatan) === String(filterKegiatanAdmin));

  const idHadirSet = new Set(absensiTampil.map(a => String(a.id_pengurus)));
  const idIzinSet = new Set(izinTampil.map(i => String(i.id_pengurus)));
  const belumAbsenList = filterKegiatanAdmin === "semua"
    ? []
    : (listPengurus || []).filter(p => !idHadirSet.has(String(p.id)) && !idIzinSet.has(String(p.id)));

  const namaKegAktif = filterKegiatanAdmin === "semua" ? "Semua Kegiatan" : (mapKegiatan[filterKegiatanAdmin]?.nama_kegiatan || "-");
  dataTerakhirUntukExport = [];
  absensiTampil.forEach(a => {
    const p = mapPengurus[a.id_pengurus];
    dataTerakhirUntukExport.push({
      id: a.id_pengurus,
      nama: p ? p.nama : "-",
      jabatan: p ? (p.jabatan || "Anggota") : "-",
      kegiatan: mapKegiatan[a.id_kegiatan]?.nama_kegiatan || "-",
      status: "Hadir",
      keterangan: "-",
      waktu: a.created_at ? new Date(a.created_at).toLocaleString("id-ID") : "-"
    });
  });
  izinTampil.forEach(i => {
    const p = mapPengurus[i.id_pengurus];
    dataTerakhirUntukExport.push({
      id: i.id_pengurus,
      nama: p ? p.nama : "-",
      jabatan: p ? (p.jabatan || "Anggota") : "-",
      kegiatan: mapKegiatan[i.id_kegiatan]?.nama_kegiatan || "-",
      status: `${i.jenis || "Izin"} (${i.status || "Pending"})`,
      keterangan: (i.alasan || "-").replace(/"/g, "'"),
      waktu: "-"
    });
  });
  belumAbsenList.forEach(p => {
    dataTerakhirUntukExport.push({
      id: p.id,
      nama: p.nama || "-",
      jabatan: p.jabatan || "Anggota",
      kegiatan: namaKegAktif,
      status: "Belum Absen",
      keterangan: "-",
      waktu: "-"
    });
  });

  const optFilterKegiatan = `
    <option value="semua" ${filterKegiatanAdmin === "semua" ? "selected" : ""}>Semua Kegiatan</option>
    ${(listKegiatan || []).map(k => `
      <option value="${k.id}" ${String(filterKegiatanAdmin) === String(k.id) ? "selected" : ""}>
        ${k.nama_kegiatan} (${k.tanggal || "-"})
      </option>
    `).join("")}
  `;

  let html = `
    <div style="display:flex; gap:8px; margin-bottom:12px;">
      <button class="menu-button secondary-button" style="margin-bottom:0;" onclick="kembaliKeMenu()">
        <div class="button-text" style="text-align:center;"><strong>← Menu</strong></div>
      </button>
      <button class="menu-button primary-button" style="margin-bottom:0;" onclick="tampilkanRekapAdmin()">
        <div class="button-text" style="text-align:center;"><strong>↻ Refresh</strong></div>
      </button>
    </div>

    <div style="text-align:center; font-size:11px; color:#0a7d34; margin-bottom:10px; font-weight:bold;">
      ● Mode Realtime Aktif (Otomatis Update)
    </div>

    <!-- TAMBAH KEGIATAN -->
    <div style="background:#f8f5f6; border:1px solid #eee7e9; border-radius:12px; padding:12px; margin-bottom:12px;">
      <strong style="color:#800020; display:block; margin-bottom:8px;">+ Tambah Kegiatan Baru</strong>
      <input id="kegNama" type="text" placeholder="Nama kegiatan (misal: Rapat Rutin)" style="width:100%; box-sizing:border-box; padding:8px; margin-bottom:6px; border-radius:8px; border:1px solid #ccc;">
      <input id="kegTanggal" type="date" style="width:100%; box-sizing:border-box; padding:8px; margin-bottom:6px; border-radius:8px; border:1px solid #ccc;">
      <input id="kegLokasi" type="text" placeholder="Lokasi" style="width:100%; box-sizing:border-box; padding:8px; margin-bottom:6px; border-radius:8px; border:1px solid #ccc;">
      <button onclick="tambahKegiatan()" style="width:100%; padding:8px; background:#800020; color:#fff; border:none; border-radius:8px; font-weight:bold; cursor:pointer;">Simpan Kegiatan</button>
    </div>

    <!-- FILTER REKAP, TAMPILKAN QR & EXPORT CSV -->
    <div style="background:#fff; border:2px solid #800020; border-radius:12px; padding:12px; margin-bottom:12px;">
      <strong style="color:#800020; display:block; margin-bottom:6px; font-size:13px;">Pilih Rekap Kegiatan:</strong>
      <select onchange="gantiFilterKegiatan(this.value)" style="width:100%; padding:10px; border-radius:8px; border:1px solid #800020; font-family:inherit; font-weight:bold; margin-bottom:8px;">
        ${optFilterKegiatan}
      </select>
      ${filterKegiatanAdmin !== "semua" ? `
        <button onclick="tampilkanQRKegiatan('${filterKegiatanAdmin}', '${namaKegAktif.replace(/'/g, "\\'")}')" style="width:100%; padding:10px; margin-bottom:6px; background:#800020; color:#fff; border:none; border-radius:8px; font-weight:bold; font-size:13px; cursor:pointer;">
          📱 Tampilkan / Cetak QR Kegiatan
        </button>
      ` : ""}
      <div style="display:flex; gap:6px;">
        <button onclick="downloadCSV()" style="flex:1; padding:8px; background:#0a7d34; color:#fff; border:none; border-radius:8px; font-weight:bold; font-size:12px; cursor:pointer;">⬇ Download Excel (CSV)</button>
        ${filterKegiatanAdmin !== "semua" ? `<button onclick="hapusKegiatan(${filterKegiatanAdmin})" style="padding:8px 12px; background:#b91c1c; color:#fff; border:none; border-radius:8px; font-weight:bold; font-size:12px; cursor:pointer;">Hapus</button>` : ""}
      </div>
    </div>

    <!-- TEMPAT MUNCULNYA QR KEGIATAN -->
    <div id="kotakQRKegiatan" style="display:none;"></div>

    <!-- RINGKASAN ANGKA -->
    <div style="display:flex; gap:6px; margin-bottom:12px; text-align:center; font-size:12px;">
      <div style="flex:1; background:#e6f4ea; color:#0a7d34; padding:8px; border-radius:8px;">
        <strong style="display:block; font-size:16px;">${absensiTampil.length}</strong>Hadir
      </div>
      <div style="flex:1; background:#fef3c7; color:#b45309; padding:8px; border-radius:8px;">
        <strong style="display:block; font-size:16px;">${izinTampil.length}</strong>Izin
      </div>
      ${filterKegiatanAdmin !== "semua" ? `
        <div style="flex:1; background:#fee2e2; color:#b91c1c; padding:8px; border-radius:8px;">
          <strong style="display:block; font-size:16px;">${belumAbsenList.length}</strong>Belum
        </div>
      ` : ""}
    </div>

    <!-- DAFTAR IZIN MASUK -->
    <div style="background:#f8f5f6; border:1px solid #eee7e9; border-radius:12px; padding:12px; margin-bottom:12px;">
      <strong style="color:#800020; display:block; margin-bottom:8px;">Pengajuan Izin (${izinTampil.length})</strong>
      <div style="display:flex; flex-direction:column; gap:8px; max-height:180px; overflow-y:auto;">
        ${izinTampil.length === 0 ? `<small style="color:#777;">Belum ada pengajuan izin.</small>` :
          izinTampil.map(i => {
            const p = mapPengurus[i.id_pengurus];
            const k = mapKegiatan[i.id_kegiatan];
            const warnaStatus = i.status === "Disetujui" ? "#0a7d34" : (i.status === "Ditolak" ? "#b91c1c" : "#b45309");
            return `
              <div style="background:#fff; border:1px solid #eee; border-radius:8px; padding:8px; font-size:12px;">
                <strong>${p ? p.nama : 'ID ' + i.id_pengurus}</strong> • ${i.jenis || 'Izin'}
                <div style="color:#555;">${k ? k.nama_kegiatan + ' — ' : ''}${i.alasan || '-'}</div>
                <div style="display:flex; justify-content:space-between; align-items:center; margin-top:6px;">
                  <strong style="color:${warnaStatus};">${i.status || 'Pending'}</strong>
                  <div style="display:flex; gap:4px;">
                    <button onclick="ubahStatusIzin(${i.id}, 'Disetujui')" style="padding:4px 8px; background:#0a7d34; color:#fff; border:none; border-radius:6px; cursor:pointer;">Setujui</button>
                    <button onclick="ubahStatusIzin(${i.id}, 'Ditolak')" style="padding:4px 8px; background:#b91c1c; color:#fff; border:none; border-radius:6px; cursor:pointer;">Tolak</button>
                  </div>
                </div>
              </div>
            `;
          }).join("")
        }
      </div>
    </div>

    <!-- DAFTAR HADIR -->
    <div style="background:#f8f5f6; border:1px solid #eee7e9; border-radius:12px; padding:12px; margin-bottom:12px;">
      <strong style="color:#0a7d34; display:block; margin-bottom:8px;">Daftar Hadir (${absensiTampil.length})</strong>
      <div style="display:flex; flex-direction:column; gap:8px; max-height:220px; overflow-y:auto;">
        ${absensiTampil.length === 0 ? `<small style="color:#777;">Belum ada data absensi.</small>` :
          absensiTampil.map(a => {
            const p = mapPengurus[a.id_pengurus];
            const k = mapKegiatan[a.id_kegiatan];
            const nama = p ? p.nama : `ID: ${a.id_pengurus}`;
            const jabatan = p ? (p.jabatan || "Anggota") : "-";
            const namaKeg = k ? k.nama_kegiatan : "";
            const waktu = a.created_at ? new Date(a.created_at).toLocaleString("id-ID") : "";
            const foto = getFotoUrl(p);
            return `
              <div class="pengurus-item" style="background:#fff; border:1px solid #eee; padding:8px; display:flex; align-items:center; gap:10px; justify-content:space-between;">
                <div style="display:flex; align-items:center; gap:10px;">
                  ${foto ? `<img src="${foto}" alt="${nama}" onerror="this.style.display='none'" style="width:36px; height:36px; border-radius:50%; object-fit:cover; border:2px solid #0a7d34; flex-shrink:0;">` : ""}
                  <div>
                    <strong style="color:#242124; font-size:13px; display:block;">${nama}</strong>
                    <small style="color:#777177; opacity:1; font-size:11px;">${jabatan}${namaKeg ? " • " + namaKeg : ""}${waktu ? " • " + waktu : ""}</small>
                  </div>
                </div>
                <button onclick="hapusAbsen(${a.id})" style="background:none; border:none; color:#b91c1c; font-weight:bold; cursor:pointer; font-size:14px;" title="Hapus absen">×</button>
              </div>
            `;
          }).join("")
        }
      </div>
    </div>

    ${filterKegiatanAdmin !== "semua" ? `
      <!-- DAFTAR BELUM ABSEN -->
      <div style="background:#f8f5f6; border:1px solid #eee7e9; border-radius:12px; padding:12px;">
        <strong style="color:#b91c1c; display:block; margin-bottom:8px;">Belum Absen / Alpa (${belumAbsenList.length})</strong>
        <div style="display:flex; flex-direction:column; gap:6px; max-height:180px; overflow-y:auto;">
          ${belumAbsenList.length === 0 ? `<small style="color:#0a7d34;">Semua pengurus sudah tercatat!</small>` :
            belumAbsenList.map(p => `
              <div style="background:#fff; border:1px solid #eee; border-radius:8px; padding:8px; font-size:12px;">
                <strong>${p.nama || "-"}</strong> <small style="color:#777;">• ${p.jabatan || "Anggota"}</small>
              </div>
            `).join("")
          }
        </div>
      </div>
    ` : ""}
  `;

  adminContainer.innerHTML = html;
}

async function tambahKegiatan() {
  const nama_kegiatan = document.getElementById("kegNama").value.trim();
  const tanggal = document.getElementById("kegTanggal").value || null;
  const lokasi = document.getElementById("kegLokasi").value.trim();

  if (!nama_kegiatan) {
    alert("Nama kegiatan wajib diisi!");
    return;
  }

  const { data, error } = await supabaseClient
    .from("kegiatan")
    .insert([{ nama_kegiatan, tanggal, lokasi }])
    .select()
    .single();

  if (error) {
    alert("Gagal menambah kegiatan: " + error.message);
  } else {
    alert("Kegiatan berhasil ditambahkan!");
    if (data && data.id) filterKegiatanAdmin = String(data.id);
    tampilkanRekapAdmin();
  }
}

async function hapusKegiatan(id) {
  if (!confirm("Yakin hapus kegiatan ini? Data absen & izin yang terkait ikut terhapus.")) return;
  const { error } = await supabaseClient.from("kegiatan").delete().eq("id", id);
  if (error) {
    alert("Gagal menghapus kegiatan: " + error.message);
  } else {
    filterKegiatanAdmin = "semua";
    tampilkanRekapAdmin();
  }
}

async function hapusAbsen(id) {
  if (!confirm("Hapus data absen ini?")) return;
  const { error } = await supabaseClient.from("absensi").delete().eq("id", id);
  if (error) {
    alert("Gagal menghapus absen: " + error.message);
  } else {
    tampilkanRekapAdmin();
  }
}

async function ubahStatusIzin(id, status) {
  const { error } = await supabaseClient.from("pengajuan_izin").update({ status }).eq("id", id);
  if (error) {
    alert("Gagal memperbarui status: " + error.message);
  } else {
    tampilkanRekapAdmin();
  }
}

// ==========================================
// 5. NAVIGASI BANTU
// ==========================================
function sembunyikanSemua() {
  menuUtama.style.display = "none";
  daftarPengurus.style.display = "none";
  scanContainer.style.display = "none";
  if (izinContainer) izinContainer.style.display = "none";
  adminContainer.style.display = "none";
}

function tutupScanner() {
  if (html5QrCode) {
    html5QrCode.stop().then(() => {
      html5QrCode.clear();
      html5QrCode = null;
    }).catch(() => {});
  }
  kembaliKeMenu();
}

function kembaliKeMenu() {
  sembunyikanSemua();
  menuUtama.style.display = "block";
}