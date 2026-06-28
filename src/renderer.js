// ── État global ──
const state = {
  folders: [],       // [{ path, name, images: [...] }]
  photos: [],        // [{id, fullPath, filename, folder, excluded, caption, position, duration, order}]
  selectedId: null,
  audioPath: null,
  audioName: null,
  gridSize: 150,     // px
  dragSrcId: null,
  activeFolder: null,  // filtre d'affichage uniquement (n'affecte pas sélection/ordre)
  renderLimit: 0,       // nombre de cartes actuellement affichées (pagination)
};

const PAGE_SIZE = 60;

// ── Utils ──
function toFileUrl(p) {
  return 'file://' + encodeURI(p.replace(/\\/g, '/'));
}

// ── Éléments DOM ──
const $ = id => document.getElementById(id);
const photoGrid = $('photo-grid');
const emptyState = $('empty-state');
const statsBar = $('stats-bar');
const folderList = $('folder-list');
const gridInfo = $('grid-info');
const folderFilterPill = $('folder-filter-pill');

// ── Helpers ──
let toastTimer;
function showToast(msg, type = '') {
  const t = $('toast');
  t.textContent = msg;
  t.className = 'show ' + type;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = ''; }, 2800);
}

function genId() { return Math.random().toString(36).slice(2, 9); }

function basename(p) { return p.replace(/.*[/\\]/, ''); }

function estimatedDuration() {
  const defDur = parseFloat($('param-default-duration').value);
  const transDur = parseFloat($('param-trans-duration').value);
  const included = state.photos.filter(p => !p.excluded);
  if (!included.length) return '0s';
  const total = included.reduce((acc, p) => acc + (p.duration || defDur), 0)
    + transDur * Math.max(0, included.length - 1);
  return total >= 60 ? `${Math.floor(total/60)}m${Math.round(total%60)}s` : `${Math.round(total)}s`;
}

// ── Rendu grille ──
function buildCard(photo, orderNum) {
  const card = document.createElement('div');
  card.className = 'photo-card' + (photo.excluded ? ' excluded' : '') + (photo.id === state.selectedId ? ' selected' : '');
  card.dataset.id = photo.id;
  card.draggable = !photo.excluded;

  card.innerHTML = `
    <input type="checkbox" class="photo-checkbox" title="Inclure/Exclure" ${!photo.excluded ? 'checked' : ''} />
    <img src="${toFileUrl(photo.fullPath)}" loading="lazy" alt="${photo.filename}" />
    <div class="photo-overlay"></div>
    ${!photo.excluded ? `<div class="photo-order">${orderNum}</div>` : ''}
    <div class="photo-actions">
      ${photo.excluded
        ? `<button class="photo-action-btn btn-include" data-id="${photo.id}" title="Inclure">✓</button>`
        : `<button class="photo-action-btn btn-exclude" data-id="${photo.id}" title="Exclure">✕</button>`
      }
    </div>
    ${photo.caption ? `<div class="photo-caption-badge">${photo.caption}</div>` : ''}
  `;

  // Checkbox rapide
  card.querySelector('.photo-checkbox').addEventListener('click', e => {
    e.stopPropagation();
    toggleExclude(photo.id);
  });

  // Click = sélection
  card.addEventListener('click', e => {
    if (e.target.closest('.photo-action-btn') || e.target.closest('.photo-checkbox')) return;
    selectPhoto(photo.id);
  });

  // Boutons exclure/inclure
  card.querySelector('.photo-action-btn')?.addEventListener('click', e => {
    e.stopPropagation();
    toggleExclude(photo.id);
  });

  // Drag & drop réordonnancement
  card.addEventListener('dragstart', e => {
    state.dragSrcId = photo.id;
    e.dataTransfer.effectAllowed = 'move';
    setTimeout(() => card.style.opacity = '0.4', 0);
  });
  card.addEventListener('dragend', () => { card.style.opacity = ''; renderGrid(false); });
  card.addEventListener('dragover', e => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    card.classList.add('drag-over');
  });
  card.addEventListener('dragleave', () => card.classList.remove('drag-over'));
  card.addEventListener('drop', e => {
    e.preventDefault();
    card.classList.remove('drag-over');
    if (state.dragSrcId && state.dragSrcId !== photo.id) {
      const srcIdx = state.photos.findIndex(p => p.id === state.dragSrcId);
      const dstIdx = state.photos.findIndex(p => p.id === photo.id);
      const [moved] = state.photos.splice(srcIdx, 1);
      state.photos.splice(dstIdx, 0, moved);
      renderGrid(false);
    }
  });

  return card;
}

function renderGrid(resetPagination = true) {
  const included = state.photos.filter(p => !p.excluded);
  const excluded = state.photos.filter(p => p.excluded);
  const total = state.photos.length;

  emptyState.style.display = total === 0 ? 'flex' : 'none';
  statsBar.style.display = total === 0 ? 'none' : 'flex';
  photoGrid.style.display = total === 0 ? 'none' : 'grid';

  $('stat-total').textContent = total;
  $('stat-included').textContent = included.length;
  $('stat-excluded').textContent = excluded.length;
  $('stat-duration').textContent = estimatedDuration();

  // Liste ordonnée complète avec numéro d'ordre global (indépendant du filtre d'affichage)
  let orderNum = 0;
  const ordered = state.photos.map(photo => {
    if (!photo.excluded) orderNum++;
    return { photo, orderNum: photo.excluded ? null : orderNum };
  });

  const visible = state.activeFolder
    ? ordered.filter(({ photo }) => photo.folder === state.activeFolder)
    : ordered;

  if (state.activeFolder) {
    folderFilterPill.style.display = 'flex';
    folderFilterPill.className = 'filter-pill';
    folderFilterPill.innerHTML = `📁 ${state.activeFolder} <span class="clear-filter" title="Retirer le filtre">✕</span>`;
    folderFilterPill.querySelector('.clear-filter').addEventListener('click', () => {
      state.activeFolder = null;
      renderFolders();
      renderGrid();
    });
    gridInfo.innerHTML = `<strong>${visible.length}</strong> / ${total} photos (filtré) — <strong style="color:var(--green)">${included.length}</strong> incluses au total`;
  } else {
    folderFilterPill.style.display = 'none';
    gridInfo.innerHTML = `<strong>${total}</strong> photos — <strong style="color:var(--green)">${included.length}</strong> incluses`;
  }

  photoGrid.style.gridTemplateColumns = `repeat(auto-fill, minmax(${state.gridSize}px, 1fr))`;

  if (resetPagination) state.renderLimit = PAGE_SIZE;

  const slice = visible.slice(0, state.renderLimit);

  photoGrid.innerHTML = '';
  const frag = document.createDocumentFragment();
  slice.forEach(({ photo, orderNum }) => frag.appendChild(buildCard(photo, orderNum)));
  photoGrid.appendChild(frag);

  $('btn-export').disabled = included.length === 0;
}

// Pagination au scroll : charge les cartes suivantes uniquement quand on approche du bas
photoGrid.addEventListener('scroll', () => {
  const total = state.activeFolder
    ? state.photos.filter(p => p.folder === state.activeFolder).length
    : state.photos.length;
  if (state.renderLimit >= total) return;
  const nearBottom = photoGrid.scrollTop + photoGrid.clientHeight >= photoGrid.scrollHeight - 400;
  if (nearBottom) {
    state.renderLimit += PAGE_SIZE;
    renderGrid(false);
  }
});

// ── Rendu dossiers ──
function renderFolders() {
  folderList.innerHTML = '';
  if (state.folders.length === 0) {
    folderList.innerHTML = '<div style="padding:20px 16px;text-align:center;color:var(--text-3);font-size:12px;">Aucun dossier ajouté</div>';
    return;
  }
  state.folders.forEach(folder => {
    const count = state.photos.filter(p => p.folder === folder.name && !p.excluded).length;
    const total = state.photos.filter(p => p.folder === folder.name).length;
    const item = document.createElement('div');
    item.className = 'folder-item' + (state.activeFolder === folder.name ? ' active' : '');
    item.title = 'Cliquer pour filtrer l\'affichage sur ce dossier';
    item.innerHTML = `
      <span class="folder-icon">📁</span>
      <span class="folder-name" title="${folder.path}">${folder.name}</span>
      <span class="folder-count">${count}/${total}</span>
      <span class="remove-folder" data-path="${folder.path}" title="Retirer ce dossier">✕</span>
    `;
    item.addEventListener('click', e => {
      if (e.target.closest('.remove-folder')) return;
      state.activeFolder = state.activeFolder === folder.name ? null : folder.name;
      renderFolders();
      renderGrid();
    });
    item.querySelector('.remove-folder').addEventListener('click', e => {
      e.stopPropagation();
      removeFolder(folder.path);
    });
    folderList.appendChild(item);
  });
}

// ── Sélection photo ──
function selectPhoto(id) {
  state.selectedId = id;
  const photo = state.photos.find(p => p.id === id);
  const detail = $('selected-detail');

  if (photo) {
    detail.classList.add('visible');
    $('detail-thumb').src = toFileUrl(photo.fullPath);
    $('detail-caption').value = photo.caption || '';
    $('detail-position').value = photo.position || 'bottom-left';
    $('detail-duration').value = photo.duration || parseFloat($('param-default-duration').value);
    $('detail-duration-val').textContent = $('detail-duration').value + 's';
  } else {
    detail.classList.remove('visible');
  }
  renderGrid(false);
}

// ── Toggle exclusion ──
function toggleExclude(id) {
  const photo = state.photos.find(p => p.id === id);
  if (photo) {
    photo.excluded = !photo.excluded;
    if (photo.excluded && state.selectedId === id) {
      state.selectedId = null;
      $('selected-detail').classList.remove('visible');
    }
    renderGrid(false);
    renderFolders();
  }
}

// ── Ajouter dossiers ──
async function addFolders() {
  const paths = await window.electronAPI.selectFolders();
  for (const folderPath of paths) {
    if (state.folders.find(f => f.path === folderPath)) continue;
    const images = await window.electronAPI.readFolderImages(folderPath);
    const name = basename(folderPath);
    state.folders.push({ path: folderPath, name });
    images.forEach(img => {
      state.photos.push({
        id: genId(),
        fullPath: img.fullPath,
        filename: img.filename,
        folder: name,
        excluded: false,
        caption: '',
        position: 'bottom-left',
        duration: null,
      });
    });
  }
  renderFolders();
  renderGrid();
  if (paths.length) showToast(`${paths.length} dossier(s) ajouté(s)`);
}

// ── Retirer dossier ──
function removeFolder(folderPath) {
  const name = basename(folderPath);
  state.folders = state.folders.filter(f => f.path !== folderPath);
  state.photos = state.photos.filter(p => p.folder !== name);
  if (state.activeFolder === name) state.activeFolder = null;
  if (state.selectedId && !state.photos.find(p => p.id === state.selectedId)) {
    state.selectedId = null;
    $('selected-detail').classList.remove('visible');
  }
  renderFolders();
  renderGrid();
}

// ── Chemin des médias sur la VM Remotion ──
// Si l'outil et Remotion ne tournent pas sur la même machine, les chemins absolus locaux
// ne sont pas valides côté VM. On recalcule alors le chemin par rapport à une racine
// configurable (chemin réel ou variable d'environnement) + dossier/fichier.
function resolveMediaPath(folder, filename) {
  const root = $('param-media-root').value.trim();
  if (!root) return null;
  const sep = root.includes('\\') ? '\\' : '/';
  const cleanRoot = root.replace(/[\\/]+$/, '');
  return `${cleanRoot}${sep}${folder}${sep}${filename}`;
}

// ── Export config Remotion ──
async function exportConfig() {
  const defDur = parseFloat($('param-default-duration').value);
  const [w, h] = $('param-resolution').value.split('x').map(Number);
  const mediaRoot = $('param-media-root').value.trim();

  const included = state.photos
    .filter(p => !p.excluded)
    .map((p, idx) => ({
      order: idx + 1,
      path: resolveMediaPath(p.folder, p.filename) || p.fullPath,
      localPath: p.fullPath,
      filename: p.filename,
      folder: p.folder,
      duration: p.duration || defDur,
      caption: p.caption || null,
      captionPosition: p.position || 'bottom-left',
    }));

  const config = {
    meta: {
      title: $('param-title').value || 'Slideshow',
      generatedAt: new Date().toISOString(),
      totalPhotos: included.length,
      mediaRoot: mediaRoot || null,
    },
    output: {
      width: w,
      height: h,
      fps: parseInt($('param-fps').value),
    },
    animation: {
      defaultPhotoDuration: defDur,
      transitionType: $('param-transition').value,
      transitionDuration: parseFloat($('param-trans-duration').value),
      kenBurns: {
        enabled: $('param-kenburns').checked,
        intensity: parseFloat($('param-kb-intensity').value),
        direction: $('param-kb-direction').value,
      },
    },
    audio: state.audioPath ? {
      path: state.audioPath,
      volume: parseInt($('param-volume').value) / 100,
      fadeOut: $('param-fadeout').checked,
    } : null,
    slides: included,
  };

  const result = await window.electronAPI.exportConfig(config);
  if (result.success) {
    showToast(`✓ Config exportée → ${result.path}`, 'success');
  } else {
    showToast('Erreur lors de l\'export', 'error');
  }
}

// ── Sauvegarder / ouvrir un projet (sélection, ordre, légendes, paramètres) ──
const PROJECT_VERSION = 1;

async function saveProject() {
  if (state.photos.length === 0) {
    showToast('Aucune photo à sauvegarder', 'error');
    return;
  }
  const projectData = {
    version: PROJECT_VERSION,
    savedAt: new Date().toISOString(),
    folders: state.folders,
    photos: state.photos.map(p => ({
      fullPath: p.fullPath,
      filename: p.filename,
      folder: p.folder,
      excluded: p.excluded,
      caption: p.caption,
      position: p.position,
      duration: p.duration,
    })),
    audio: state.audioPath ? { path: state.audioPath, name: state.audioName } : null,
    params: {
      title: $('param-title').value,
      defaultDuration: $('param-default-duration').value,
      transition: $('param-transition').value,
      transDuration: $('param-trans-duration').value,
      kenburns: $('param-kenburns').checked,
      kbIntensity: $('param-kb-intensity').value,
      kbDirection: $('param-kb-direction').value,
      volume: $('param-volume').value,
      fadeout: $('param-fadeout').checked,
      resolution: $('param-resolution').value,
      fps: $('param-fps').value,
      mediaRoot: $('param-media-root').value,
    },
  };

  const result = await window.electronAPI.saveProject(projectData);
  if (result.success) {
    showToast(`✓ Projet sauvegardé → ${result.path}`, 'success');
  } else if (result.error) {
    showToast('Erreur lors de la sauvegarde', 'error');
  }
}

async function loadProject() {
  const result = await window.electronAPI.loadProject();
  if (!result.success) {
    if (result.error) showToast('Erreur lors de l\'ouverture du projet', 'error');
    return;
  }
  const data = result.data;
  if (!data || !Array.isArray(data.photos)) {
    showToast('Fichier de projet invalide', 'error');
    return;
  }

  state.folders = data.folders || [];
  state.photos = data.photos.map(p => ({
    id: genId(),
    fullPath: p.fullPath,
    filename: p.filename,
    folder: p.folder,
    excluded: !!p.excluded,
    caption: p.caption || '',
    position: p.position || 'bottom-left',
    duration: p.duration || null,
  }));
  state.audioPath = data.audio ? data.audio.path : null;
  state.audioName = data.audio ? data.audio.name : null;
  state.activeFolder = null;
  state.selectedId = null;
  $('selected-detail').classList.remove('visible');

  if (data.params) {
    const pr = data.params;
    if (pr.title !== undefined) $('param-title').value = pr.title;
    if (pr.defaultDuration !== undefined) { $('param-default-duration').value = pr.defaultDuration; $('param-default-duration-val').textContent = pr.defaultDuration + 's'; }
    if (pr.transition !== undefined) $('param-transition').value = pr.transition;
    if (pr.transDuration !== undefined) { $('param-trans-duration').value = pr.transDuration; $('param-trans-duration-val').textContent = pr.transDuration + 's'; }
    if (pr.kenburns !== undefined) $('param-kenburns').checked = pr.kenburns;
    if (pr.kbIntensity !== undefined) { $('param-kb-intensity').value = pr.kbIntensity; $('param-kb-intensity-val').textContent = parseFloat(pr.kbIntensity).toFixed(2) + '×'; }
    if (pr.kbDirection !== undefined) $('param-kb-direction').value = pr.kbDirection;
    if (pr.volume !== undefined) { $('param-volume').value = pr.volume; $('param-volume-val').textContent = pr.volume + '%'; }
    if (pr.fadeout !== undefined) $('param-fadeout').checked = pr.fadeout;
    if (pr.resolution !== undefined) $('param-resolution').value = pr.resolution;
    if (pr.fps !== undefined) $('param-fps').value = pr.fps;
    if (pr.mediaRoot !== undefined) $('param-media-root').value = pr.mediaRoot;
  }

  $('audio-name').textContent = state.audioName || 'Cliquer pour sélectionner…';
  $('audio-remove').style.display = state.audioPath ? 'block' : 'none';

  renderFolders();
  renderGrid();
  showToast(`✓ Projet chargé (${result.path})`, 'success');
}

// ── Listeners ──
$('add-folder-btn').addEventListener('click', addFolders);
$('btn-save-project').addEventListener('click', saveProject);
$('btn-load-project').addEventListener('click', loadProject);
$('btn-export').addEventListener('click', exportConfig);

$('btn-select-all').addEventListener('click', () => {
  state.photos.forEach(p => p.excluded = false);
  renderGrid(false); renderFolders();
});
$('btn-exclude-all').addEventListener('click', () => {
  state.photos.forEach(p => p.excluded = true);
  state.selectedId = null;
  $('selected-detail').classList.remove('visible');
  renderGrid(false); renderFolders();
});

// Zoom grille
$('btn-zoom-in').addEventListener('click', () => {
  state.gridSize = Math.min(260, state.gridSize + 30);
  renderGrid(false);
});
$('btn-zoom-out').addEventListener('click', () => {
  state.gridSize = Math.max(90, state.gridSize - 30);
  renderGrid(false);
});

// Mise à jour paramètres globaux → re-render stats
['param-default-duration', 'param-trans-duration'].forEach(id => {
  const el = $(id);
  const valEl = $(id + '-val');
  el.addEventListener('input', () => {
    valEl.textContent = el.value + 's';
    renderGrid(false);
  });
});

$('param-kb-intensity').addEventListener('input', e => {
  $('param-kb-intensity-val').textContent = parseFloat(e.target.value).toFixed(2) + '×';
});
$('param-volume').addEventListener('input', e => {
  $('param-volume-val').textContent = e.target.value + '%';
});

// Détail photo sélectionnée
$('detail-caption').addEventListener('input', e => {
  const photo = state.photos.find(p => p.id === state.selectedId);
  if (photo) { photo.caption = e.target.value; renderGrid(false); }
});
$('detail-position').addEventListener('change', e => {
  const photo = state.photos.find(p => p.id === state.selectedId);
  if (photo) photo.position = e.target.value;
});
$('detail-duration').addEventListener('input', e => {
  $('detail-duration-val').textContent = e.target.value + 's';
  const photo = state.photos.find(p => p.id === state.selectedId);
  if (photo) { photo.duration = parseFloat(e.target.value); renderGrid(false); }
});

// Audio
$('audio-zone').addEventListener('click', async () => {
  const path = await window.electronAPI.selectAudio();
  if (path) {
    state.audioPath = path;
    state.audioName = basename(path);
    $('audio-name').textContent = state.audioName;
    $('audio-remove').style.display = 'block';
  }
});
$('audio-remove').addEventListener('click', e => {
  e.stopPropagation();
  state.audioPath = null;
  state.audioName = null;
  $('audio-name').textContent = 'Cliquer pour sélectionner…';
  $('audio-remove').style.display = 'none';
});

// Init
renderFolders();
renderGrid();
