"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { FaCheck, FaExclamationTriangle } from "react-icons/fa";

type FeedbackDialogProps = {
  title: string;
  message: string;
  tone?: "success" | "warning";
  children?: ReactNode;
  onDismiss?: () => void;
};

export default function FeedbackDialog({
  title, message, tone = "success", children, onDismiss,
}: FeedbackDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const messageId = useId();
  const warning = tone === "warning";
  const Icon = warning ? FaExclamationTriangle : FaCheck;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={messageId}
      onCancel={(event) => {
        event.preventDefault();
        onDismiss?.();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-white p-8 text-center shadow-2xl backdrop:bg-black/50 backdrop:backdrop-blur-sm"
    >
      <div className={`mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full ${warning ? "bg-amber-50 text-amber-700" : "bg-[#E9F5E1] text-[#0A5C0A]"}`}>
        <Icon aria-hidden="true" className="text-4xl" />
      </div>
      <h2 id={titleId} className="mb-3 text-2xl font-bold text-[#0A2540]">{title}</h2>
      <p id={messageId} className="mb-4 text-zinc-600">{message}</p>
      {children}
      {onDismiss && (
        <button type="button" onClick={onDismiss}
          className="rounded-lg bg-[#0A2540] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#153A61] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A2540]">
          OK
        </button>
      )}
    </dialog>
  );
}
