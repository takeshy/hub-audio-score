import * as React from "react";
import { createPortal } from "react-dom";
import type { Translations } from "../i18n";

export function Dialog({ i, title, close, children, wide }: {
  i: Translations;
  title: string;
  close(): void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  const ref = React.useRef<HTMLDialogElement>(null);
  React.useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return createPortal(
    <dialog className={"audio-score-modal" + (wide ? " is-wide" : "")} ref={ref}
      aria-label={title} onCancel={close} onClick={event => {
        event.stopPropagation();
        if (event.target === ref.current) close();
      }}>
      <div className="audio-score-modal-content">
        <div className="audio-score-modal-title">
          {title}
          <button className="audio-score-btn" aria-label={i.close} onClick={close}>×</button>
        </div>
        {children}
      </div>
    </dialog>, document.body);
}
