import { App, Modal, Setting } from "obsidian";

/** Yes or no, in a modal: `action` names the button that says yes. */
export function confirm(app: App, text: string, action: string): Promise<boolean> {
  return new Promise((resolve) => {
    let answered = false;
    const modal = new Modal(app);
    modal.contentEl.createEl("p", { text });
    new Setting(modal.contentEl)
      .addButton((b) => b.setButtonText("Cancel").onClick(() => modal.close()))
      .addButton((b) => b.setButtonText(action).setDestructive().setCta().onClick(() => {
        answered = true;
        modal.close();
      }));
    modal.onClose = () => resolve(answered);
    modal.open();
  });
}
