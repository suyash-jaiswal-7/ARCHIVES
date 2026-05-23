const form = document.getElementById("guestbookForm");
const notesContainer = document.getElementById("notesContainer");

let notes = JSON.parse(localStorage.getItem("notes")) || [];

renderNotes();

form.addEventListener("submit", (event) => {
    event.preventDefault();

    const name = document.getElementById("name").value.trim();
    const message = document.getElementById("message").value.trim();

    if (!name || !message) return;

    const note = {
        name,
        message,
        date: new Date().toLocaleDateString()
    };

    notes.unshift(note);

    localStorage.setItem("notes", JSON.stringify(notes));

    renderNotes();

    form.reset();
});

function renderNotes() {
    notesContainer.innerHTML = "";

    notes.forEach(note => {
        const div = document.createElement("div");

        div.className = "note";

        div.innerHTML = `
            <h3>${note.name}</h3>
            <p>${note.message}</p>
            <span>${note.date}</span>
        `;

        notesContainer.appendChild(div);
    });
}

const copyBtn = document.getElementById("copyEmailBtn");

if (copyBtn) {
    copyBtn.addEventListener("click", () => {

        navigator.clipboard.writeText(
            "work.suyashjaiswal@gmail.com"
        );

        copyBtn.textContent = "Copied!";

        setTimeout(() => {
            copyBtn.textContent = "Copy";
        }, 2000);

    });
}