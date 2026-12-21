// =====================================
//  STAR / FAVOURITE
// =====================================
function toggleStar(id) {
  const entry = getEntry(id);
  if (!entry) return;
  entry.starred = !entry.starred;
  saveState();
  refreshPage();
  showToast(entry.starred ? '⭐ Starred!' : 'Star removed');
}

function toggleStarCurrent() {
  if (!currentDetailId) return;
  toggleStar(currentDetailId);
  const entry = getEntry(currentDetailId);
  const starBtn = document.getElementById('detail-star-btn');
  if (starBtn && entry) {
    starBtn.textContent = entry.starred ? '★ Starred' : '☆ Favourite';
    starBtn.style.color = entry.starred ? '#f5c518' : '';
    starBtn.style.borderColor = entry.starred ? '#f5c518' : '';
  }
}

function renderFavouritesList() {
  const container = document.getElementById('favourites-list');
  if (!container) return;
  const favs = state.entries.filter(e => e.starred);
  if (favs.length === 0) {
    container.innerHTML = `<div class="empty-state"><div class="icon">⭐</div><p>Koi favourite entry nahi hai abhi.<br>Entry par ★ click karo favourite karne ke liye.</p></div>`;
    return;
  }
  container.innerHTML = '';
  favs.forEach(entry => container.appendChild(makeEntryCard(entry, false)));
}

