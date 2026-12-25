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
