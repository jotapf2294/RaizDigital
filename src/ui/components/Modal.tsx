import { useEffect, useId, useRef, type ReactNode } from 'react';

export function Modal({ open, title, onClose, children, footer }: { open: boolean; title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => onClose();
    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, [onClose]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClick={event => {
        if (event.target === dialogRef.current) onClose();
      }}
      className="m-auto w-[min(720px,calc(100vw-24px))] rounded-2xl border border-white/10 bg-rd-panel p-0 text-rd-text shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <h2 id={titleId} className="text-lg font-bold">{title}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar"
          className="grid h-11 w-11 place-items-center rounded-lg text-xl text-rd-muted transition hover:bg-white/5 hover:text-rd-text"
        >
          ×
        </button>
      </div>
      <div className="max-h-[72vh] overflow-y-auto p-5">{children}</div>
      {footer ? <div className="border-t border-white/10 px-5 py-4">{footer}</div> : null}
    </dialog>
  );
}
