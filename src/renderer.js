// ── État global ──
const state = {
  folders: [],       // [{ path, name, images: [...] }]
  photos: [],        // [{id, fullPath, filename, folder, excluded, caption, position, duration, order}]
  selectedId: null,
  audioPath: null,
  audioName: null,
  gridSize: 150,     // px
  dragSrcId: null,
};

// ── Éléments DOM ──
const $ = id => document.getElementById(id);
const photoGrid = $('photo-grid');
const emptyState = $('empty-state');
const statsBar = $('stats-bar');
const folderList = $('folder-list');
const gridInfo = $('grid-info');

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
function renderGrid() {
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
  gridInfo.innerHTML = `<strong>${total}</strong> photos — <strong style="color:var(--green)">${included.length}</strong> incluses`;

  photoGrid.style.gridTemplateColumns = `repeat(auto-fill, minmax(${state.gridSize}px, 1fr))`;

  photoGrid.innerHTML = '';
  let orderNum = 0;
  state.photos.forEach(photo => {
    if (!photo.excluded) orderNum++;
    const card = document.createElement('div');
    card.className = 'photo-card' + (photo.excluded ? ' excluded' : '') + (photo.id === state.selectedId ? ' selected' : '');
    card.dataset.id = photo.id;
    card.draggable = !photo.excluded;

    card.innerHTML = `
      <img src="file://${photo.fullPath}" loading="lazy" alt="${photo.filename}" />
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

    // Click = sélection
    card.addEventListener('click', e => {
      if (e.target.closest('.photo-action-btn')) return;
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
    card.addEventListener('dragend', () => { card.style.opacity = ''; renderGrid(); });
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
        renderGrid();
      }
    });

    photoGrid.appendChild(card);
  });

  $('btn-export').disabled = included.length === 0;
}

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
    item.className = 'folder-item';
    item.innerHTML = `
      <span class="folder-icon">📁</span>
      <span class="folder-name" title="${folder.path}">${folder.name}</span>
      <span class="folder-count">${count}/${total}</span>
      <span class="remove-folder" data-path="${folder.path}" title="Retirer ce dossier">✕</span>
    `;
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
    $('detail-thumb').src = `file://${photo.fullPath}`;
    $('detail-caption').value = photo.caption || '';
    $('detail-position').value = photo.position || 'bottom-left';
    $('detail-duration').value = photo.duration || parseFloat($('param-default-duration').value);
    $('detail-duration-val').textContent = $('detail-duration').value + 's';
  } else {
    detail.classList.remove('visible');
  }
  renderGrid();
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
    renderGrid();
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
  if (state.selectedId && !state.photos.find(p => p.id === state.selectedId)) {
    state.selectedId = null;
    $('selected-detail').classList.remove('visible');
  }
  renderFolders();
  renderGrid();
}

// ── Export config Remotion ──
async function exportConfig() {
  const defDur = parseFloat($('param-default-duration').value);
  const [w, h] = $('param-resolution').value.split('x').map(Number);

  const included = state.photos
    .filter(p => !p.excluded)
    .map((p, idx) => ({
      order: idx + 1,
      path: p.fullPath,
      filename: p.filename,
      duration: p.duration || defDur,
      caption: p.caption || null,
      captionPosition: p.position || 'bottom-left',
    }));

  const config = {
    meta: {
      title: $('param-title').value || 'Slideshow',
      generatedAt: new Date().toISOString(),
      totalPhotos: included.length,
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

// ── Listeners ──
$('add-folder-btn').addEventListener('click', addFolders);
$('btn-export').addEventListener('click', exportConfig);

$('btn-select-all').addEventListener('click', () => {
  state.photos.forEach(p => p.excluded = false);
  renderGrid(); renderFolders();
});
$('btn-exclude-all').addEventListener('click', () => {
  state.photos.forEach(p => p.excluded = true);
  state.selectedId = null;
  $('selected-detail').classList.remove('visible');
  renderGrid(); renderFolders();
});

// Zoom grille
$('btn-zoom-in').addEventListener('click', () => {
  state.gridSize = Math.min(260, state.gridSize + 30);
  renderGrid();
});
$('btn-zoom-out').addEventListener('click', () => {
  state.gridSize = Math.max(90, state.gridSize - 30);
  renderGrid();
});

// Mise à jour paramètres globaux → re-render stats
['param-default-duration', 'param-trans-duration'].forEach(id => {
  const el = $(id);
  const valEl = $(id + '-val');
  el.addEventListener('input', () => {
    valEl.textContent = el.value + 's';
    renderGrid();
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
  if (photo) { photo.caption = e.target.value; renderGrid(); }
});
$('detail-position').addEventListener('change', e => {
  const photo = state.photos.find(p => p.id === state.selectedId);
  if (photo) photo.position = e.target.value;
});
$('detail-duration').addEventListener('input', e => {
  $('detail-duration-val').textContent = e.target.value + 's';
  const photo = state.photos.find(p => p.id === state.selectedId);
  if (photo) { photo.duration = parseFloat(e.target.value); renderGrid(); }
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
