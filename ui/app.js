let state = { builds: [], games: [], logs: [], last_launch: null };
let toastTimer = null;

function esc(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add("hidden"), 2600);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch (e) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
  }
}

function closeModals() {
  document.getElementById("modal-game").classList.add("hidden");
  document.getElementById("modal-build").classList.add("hidden");
}

function switchTab(tabName) {
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tabName);
  });
  document.querySelectorAll(".tab").forEach((sec) => {
    sec.classList.toggle("active", sec.id === `tab-${tabName}`);
  });
}

function renderAll() {
  document.getElementById("stat-games").textContent = state.games.length;
  document.getElementById("stat-builds").textContent = state.builds.length;
  renderGames();
  renderBuilds();
  renderLogs();
}

function renderGames() {
  const grid = document.getElementById("games-grid");
  const q = document.getElementById("search-input").value.trim().toLowerCase();
  const filtered = state.games.filter((g) => g.title.toLowerCase().includes(q));

  if (!filtered.length) {
    grid.innerHTML = `
      <div class="empty">
        <strong>Henüz oyun yok</strong>
        Sağ üstten "+ Oyun Ekle" diyerek ilk PS5/PS4 oyununu ekle.
      </div>`;
    return;
  }

  grid.innerHTML = filtered
    .map((g) => {
      const build =
        state.builds.find((b) => b.id === g.build_id) ||
        state.builds.find((b) => b.is_default);
      const buildLabel = build ? build.name : "Build seçilmedi";
      const initials = g.title.slice(0, 2).toUpperCase();
      const coverHtml = g.cover_src
        ? `<img src="${esc(g.cover_src)}" alt="${esc(g.title)}" />`
        : `<div class="cover-placeholder">${esc(initials)}</div>`;

      return `
      <div class="game-card">
        <div class="cover-wrap">
          ${coverHtml}
          <span class="badge ${esc(g.status)}">${esc(g.status)}</span>
        </div>
        <div class="card-body">
          <div class="card-title" title="${esc(g.title)}">${esc(g.title)}</div>
          <div class="card-meta">${esc(buildLabel)}${g.last_played ? " • " + esc(g.last_played) : ""}</div>
          <div class="card-notes">${esc(g.notes || "Not eklenmedi.")}</div>
          <div class="card-actions">
            <button class="btn primary" onclick="launchGame('${esc(g.id)}')">▶ Başlat</button>
            <button class="btn ghost" title="Düzenle" onclick="openGameModal('${esc(g.id)}')">✎</button>
            <button class="btn danger" title="Sil" onclick="removeGame('${esc(g.id)}')">✕</button>
          </div>
        </div>
      </div>`;
    })
    .join("");
}

function renderBuilds() {
  const list = document.getElementById("builds-list");
  if (!state.builds.length) {
    list.innerHTML = `
      <div class="empty">
        <strong>Kayıtlı KytyPS5 build'i yok</strong>
        Resmi sürümü veya özel fork'larını "+ Build Ekle" ile tanımla.
      </div>`;
    return;
  }

  list.innerHTML = state.builds
    .map(
      (b) => `
    <div class="build-item ${b.is_default ? "default" : ""}">
      <div class="build-info">
        <h4>${esc(b.name)} ${b.is_default ? '<span class="pill">VARSAYILAN</span>' : ""}</h4>
        <p>${esc(b.exe_path)}</p>
        <p>Argüman: <code>${esc(b.args || "(yok)")}</code></p>
      </div>
      <div class="actions">
        ${!b.is_default ? `<button class="btn ghost" onclick="setDefaultBuild('${esc(b.id)}')">Varsayılan Yap</button>` : ""}
        <button class="btn ghost" onclick="openBuildModal('${esc(b.id)}')">Düzenle</button>
        <button class="btn danger" onclick="removeBuild('${esc(b.id)}')">Sil</button>
      </div>
    </div>`
    )
    .join("");
}

function renderLogs() {
  const box = document.getElementById("log-output");
  if (!state.logs.length) {
    box.textContent = "Henüz log yok. Bir oyun başlattığında çıktılar burada akacak.";
    return;
  }
  box.textContent = state.logs.join("\n");
  box.scrollTop = box.scrollHeight;
}

function openGameModal(gameId = null) {
  const select = document.getElementById("g-build");
  select.innerHTML =
    `<option value="">Varsayılan Build</option>` +
    state.builds.map((b) => `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join("");

  const game = gameId ? state.games.find((g) => g.id === gameId) : null;
  document.getElementById("modal-game-title").textContent = game ? "Oyunu Düzenle" : "Oyun Ekle";
  document.getElementById("g-id").value = game ? game.id : "";
  document.getElementById("g-title").value = game ? game.title : "";
  document.getElementById("g-path").value = game ? game.game_path : "";
  document.getElementById("g-cover").value = game ? game.cover : "";
  document.getElementById("g-build").value = game ? game.build_id : "";
  document.getElementById("g-status").value = game ? game.status : "Untested";
  document.getElementById("g-notes").value = game ? game.notes : "";
  document.getElementById("modal-game").classList.remove("hidden");
}

function openBuildModal(buildId = null) {
  const build = buildId ? state.builds.find((b) => b.id === buildId) : null;
  document.getElementById("modal-build-title").textContent = build ? "Build Düzenle" : "Build Ekle";
  document.getElementById("b-id").value = build ? build.id : "";
  document.getElementById("b-name").value = build ? build.name : "";
  document.getElementById("b-exe").value = build ? build.exe_path : "";
  document.getElementById("b-args").value = build ? build.args : '"{game}"';
  document.getElementById("modal-build").classList.remove("hidden");
}

async function launchGame(id) {
  const res = await window.pywebview.api.launch_game(id);
  if (!res.ok) {
    showToast(res.error);
    return;
  }
  state = res.state;
  renderAll();
  showToast("Oyun başlatıldı, loglar kaydediliyor.");
}

async function removeGame(id) {
  const res = await window.pywebview.api.delete_game(id);
  if (res.ok) {
    state = res.state;
    renderAll();
    showToast("Oyun silindi.");
  }
}

async function setDefaultBuild(id) {
  const res = await window.pywebview.api.set_default_build(id);
  if (res.ok) {
    state = res.state;
    renderAll();
    showToast("Varsayılan build güncellendi.");
  }
}

async function removeBuild(id) {
  const res = await window.pywebview.api.delete_build(id);
  if (res.ok) {
    state = res.state;
    renderAll();
    showToast("Build silindi.");
  }
}

async function initApp() {
  state = await window.pywebview.api.get_state();
  renderAll();

  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  document.getElementById("search-input").addEventListener("input", renderGames);
  document.getElementById("btn-add-game").addEventListener("click", () => openGameModal());
  document.getElementById("btn-add-build").addEventListener("click", () => openBuildModal());

  document.getElementById("btn-pick-gfile").addEventListener("click", async () => {
    const p = await window.pywebview.api.pick_game_file();
    if (p) document.getElementById("g-path").value = p;
  });

  document.getElementById("btn-pick-gfolder").addEventListener("click", async () => {
    const p = await window.pywebview.api.pick_game_folder();
    if (p) document.getElementById("g-path").value = p;
  });

  document.getElementById("btn-pick-cover").addEventListener("click", async () => {
    const p = await window.pywebview.api.pick_image();
    if (p) document.getElementById("g-cover").value = p;
  });

  document.getElementById("btn-pick-exe").addEventListener("click", async () => {
    const p = await window.pywebview.api.pick_exe();
    if (p) document.getElementById("b-exe").value = p;
  });

  document.getElementById("btn-save-game").addEventListener("click", async () => {
    const res = await window.pywebview.api.save_game({
      id: document.getElementById("g-id").value,
      title: document.getElementById("g-title").value,
      game_path: document.getElementById("g-path").value,
      cover: document.getElementById("g-cover").value,
      build_id: document.getElementById("g-build").value,
      status: document.getElementById("g-status").value,
      notes: document.getElementById("g-notes").value,
    });
    if (!res.ok) return showToast(res.error);
    state = res.state;
    closeModals();
    renderAll();
    showToast("Oyun kaydedildi.");
  });

  document.getElementById("btn-save-build").addEventListener("click", async () => {
    const res = await window.pywebview.api.save_build({
      id: document.getElementById("b-id").value,
      name: document.getElementById("b-name").value,
      exe_path: document.getElementById("b-exe").value,
      args: document.getElementById("b-args").value,
    });
    if (!res.ok) return showToast(res.error);
    state = res.state;
    closeModals();
    renderAll();
    showToast("Build kaydedildi.");
  });

  document.getElementById("btn-clear-logs").addEventListener("click", async () => {
    await window.pywebview.api.clear_logs();
    state.logs = [];
    renderLogs();
    showToast("Loglar temizlendi.");
  });

  document.getElementById("btn-copy-issue").addEventListener("click", async () => {
    const info = state.last_launch || { game: "N/A", build: "N/A", status: "Untested" };
    const tail = state.logs.slice(-80).join("\n") || "Log yok";
    const md = [
      `### Game`,
      `${info.game}`,
      ``,
      `### KytyPS5 Build`,
      `${info.build}`,
      ``,
      `### Status`,
      `${info.status}`,
      ``,
      `### Log`,
      "```text",
      tail,
      "```",
    ].join("\n");
    await copyText(md);
    showToast("GitHub Issue şablonu panoya kopyalandı.");
  });

  setInterval(async () => {
    const res = await window.pywebview.api.get_logs();
    if (res.logs.length !== state.logs.length) {
      state.logs = res.logs;
      state.last_launch = res.last_launch;
      renderLogs();
    }
  }, 1500);
}

window.addEventListener("pywebviewready", initApp);
