import {
    createContext,
    useCallback,
    useContext,
    useState,
    type ReactNode,
} from "react";

import Toast, { type ToastType } from "@/components/Toast";

interface ToastContextType {
  showToast: (message: string, type?: ToastType, duration?: number) => void;
}

interface ToastState {
  visible: boolean;
  message: string;
  type: ToastType;
  duration: number;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState>({
    visible: false,
    message: "",
    type: "success",
    duration: 3000,
  });

  // Display a toast message
  const showToast = useCallback(
    (message: string, type: ToastType = "success", duration: number = 3000) => {
      setToast({
        visible: true,
        message,
        type,
        duration,
      });
    },
    [],
  );

  // Hide the toast
  const hideToast = useCallback(() => {
    setToast((previous) => ({
      ...previous,
      visible: false,
    }));
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}

      <Toast
        visible={toast.visible}
        message={toast.message}
        type={toast.type}
        duration={toast.duration}
        onHide={hideToast}
      />
    </ToastContext.Provider>
  );
}

// Access Toast from any component
export function useToast() {
  const context = useContext(ToastContext);

  if (!context) {
    throw new Error("useToast must be used inside ToastProvider");
  }

  return context;
}
