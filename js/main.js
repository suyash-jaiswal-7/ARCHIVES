const container = document.getElementById("writings-container");

if (container && typeof writings !== "undefined") {
  writings.forEach(item => {
    const div = document.createElement("div");
    div.className = "writing-item";

    div.innerHTML = `
      <h2>
  <a href="writing.html?id=${item.id}" class="writing-link">
    ${item.title}
  </a>
</h2>

      <p class="excerpt">${item.excerpt}</p>
      <span class="date">${item.date}</span>
    `;

    container.appendChild(div);
  });
}
// Handle writing click & load single writing
const params = new URLSearchParams(window.location.search);
const writingId = params.get("id");

if (writingId && typeof writings !== "undefined") {
  const selected = writings.find(w => w.id == writingId);

  if (selected) {
    const titleEl = document.getElementById("reading-title");
    const dateEl = document.getElementById("reading-date");
    const contentEl = document.getElementById("reading-content");

    if (titleEl && dateEl && contentEl) {
      titleEl.textContent = selected.title;
      dateEl.textContent = selected.date;
      contentEl.innerHTML = selected.content;
    }
  }
}
