/**
 * A styled stand-in for window.confirm: `if (!(await ask({ title, body, ok, danger }))) return;`
 * Native <dialog>, so focus trap, Escape and the backdrop come free. Text goes in with textContent,
 * so file names from other people can't inject markup.
 */
export const ask = ({ title, body, ok = "OK", cancel = "Cancel", danger = false }) =>
  new Promise((resolve) => {
    const dialog = document.createElement("dialog");
    dialog.className =
      "confirm-dialog m-auto w-[calc(100%-2rem)] max-w-sm rounded-3xl border border-edge bg-surface p-6 text-ink shadow-xl backdrop:bg-black/60 backdrop:backdrop-blur-sm";
    dialog.innerHTML = `
      <p class="title-3"></p>
      <p class="body-6 mt-2 text-ink-muted"></p>
      <form method="dialog" class="mt-6 flex justify-end gap-2">
        <button value="cancel" class="btn btn-secondary button-sm px-4"></button>
        <button value="ok" class="btn button-sm px-4 text-white ${danger ? "bg-red-600 hover:bg-red-700" : "btn-primary"}"></button>
      </form>`;
    const [heading, text] = dialog.querySelectorAll("p");
    const [no, yes] = dialog.querySelectorAll("button");
    heading.textContent = title;
    text.textContent = body;
    no.textContent = cancel;
    yes.textContent = ok;
    // A click on the dimmed backdrop counts as Cancel.
    dialog.addEventListener("click", (event) => event.target === dialog && dialog.close("cancel"));
    dialog.addEventListener("close", () => {
      resolve(dialog.returnValue === "ok");
      dialog.remove();
    });
    document.body.append(dialog);
    dialog.showModal();
    (danger ? no : yes).focus();
  });
