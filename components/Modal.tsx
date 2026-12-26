"use client";

import { useEffect, useRef } from "react";
import { CloseIcon } from "./icons";

/** A native <dialog>: the browser handles focus trapping and Escape. */
export default function Modal({
  title,
  onClose,
  children,
  canClose,
  className = "max-w-lg",
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  canClose?: () => boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  function close() {
    if (!canClose || canClose()) ref.current?.close();
  }

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={(event) => {
        if (canClose && !canClose()) event.preventDefault();
      }}
      onMouseDown={(e) => {
        // A press on the backdrop (the dialog element itself) closes it.
        if (e.target === ref.current) close();
      }}
      className={`m-auto max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] overflow-y-auto rounded-card border border-line bg-bg p-0 text-ink shadow-paper backdrop:bg-ink/35 backdrop:backdrop-blur-[2px] ${className}`}
    >
      <div className="flex items-center justify-between gap-4 px-6 pt-5">
        <h2 className="font-display text-2xl font-semibold tracking-tight">
          {title}
        </h2>
        <button
          type="button"
          onClick={close}
          aria-label="Close"
          className="-mr-2 grid size-9 place-items-center rounded-full text-muted transition-colors hover:bg-line/60 hover:text-ink"
        >
          <CloseIcon />
        </button>
      </div>
      <div className="px-6 pt-4 pb-6">{children}</div>
    </dialog>
  );
}
