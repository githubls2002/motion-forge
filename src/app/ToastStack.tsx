import { AlertTriangle, Check, Info, X } from "lucide-react";

export type ToastMessage = {
  id: string;
  tone: "success" | "warning" | "info";
  title: string;
  message?: string;
};

export function ToastStack({ toasts }: { toasts: ToastMessage[] }) {
  return (
    <div className="toast-stack" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast toast-${toast.tone}`}>
          <span className="toast-icon">
            {toast.tone === "success" ? (
              <Check size={15} />
            ) : toast.tone === "warning" ? (
              <AlertTriangle size={15} />
            ) : (
              <Info size={15} />
            )}
          </span>
          <span>
            <strong>{toast.title}</strong>
            {toast.message && <small>{toast.message}</small>}
          </span>
          <X size={13} className="toast-close" />
        </div>
      ))}
    </div>
  );
}
