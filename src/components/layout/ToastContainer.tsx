import React from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { useApp } from "../../context/AppContext";

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useApp();

  if (toasts.length === 0) return null;

  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {toasts.map((toast) => {
        const icon =
          toast.type === "success" ? (
            <CheckCircle2 size={17} color="#10b981" style={{ flexShrink: 0, marginTop: 1 }} />
          ) : toast.type === "error" ? (
            <AlertCircle size={17} color="#f43f5e" style={{ flexShrink: 0, marginTop: 1 }} />
          ) : toast.type === "warning" ? (
            <AlertTriangle size={17} color="#f59e0b" style={{ flexShrink: 0, marginTop: 1 }} />
          ) : (
            <Info size={17} color="var(--accent)" style={{ flexShrink: 0, marginTop: 1 }} />
          );

        return (
          <div key={toast.id} className={`toast-item ${toast.type}`}>
            {icon}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 600 }}>{toast.title}</div>
              {toast.description && (
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--text-secondary)",
                    marginTop: 2,
                    lineHeight: 1.4,
                    wordBreak: "break-word",
                  }}
                >
                  {toast.description}
                </div>
              )}
            </div>
            <button
              type="button"
              className="icon-btn"
              style={{ width: 24, height: 24 }}
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
};
