import type { SiteDocument } from "@site-builder/schema";
import { useEffect } from "react";
import { FrameView } from "./FrameView";

export const modalDomId = (modalId: string) => `modal-${modalId}`;

/**
 * The page's modals, each a native `<dialog>`: closed until a button with `data-action="modal"`
 * opens it with `showModal()`. The browser traps focus, closes on Escape, and returns focus to the
 * button that opened it. The close button and a click on the backdrop close it too.
 */
export function ModalHost({ doc }: { doc: SiteDocument }) {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const control = target.closest<HTMLElement>("[data-action]");
      if (control?.dataset.action === "modal" && control.dataset.target) {
        const dialog = document.getElementById(modalDomId(control.dataset.target));
        if (dialog instanceof HTMLDialogElement && !dialog.open) dialog.showModal();
      } else if (control?.dataset.action === "close") {
        control.closest("dialog")?.close();
      } else if (target instanceof HTMLDialogElement && target.classList.contains("cv-modal")) {
        // The dialog has no padding and its body fills it, so a click on the dialog itself is on its backdrop.
        target.close();
      }
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  return doc.modals.map((modal) => (
    <dialog
      key={modal.id}
      id={modalDomId(modal.id)}
      className="cv-modal"
      aria-label={modal.name.trim() || "Dialog"}
      style={{ "--mw": modal.frame.w } as React.CSSProperties}
    >
      <div className="cv-modal-bar">
        <button type="button" className="cv-modal-close" data-action="close" aria-label="Close">
          <svg
            aria-hidden="true"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          >
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </div>
      <div className="cv-modal-body">
        <FrameView doc={doc} frame={modal.frame} modal />
      </div>
    </dialog>
  ));
}
