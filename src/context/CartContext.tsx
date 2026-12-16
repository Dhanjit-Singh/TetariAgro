// src/context/CartContext.tsx
import { authedFetch } from "@/api/client";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

export interface CartItem {
  _id?: string;
  productId: string;
  name: string;
  price: number;
  image?: string;
  quantity: number;
}

interface CartContextType {
  items: CartItem[];
  count: number;
  subtotal: number;
  loading: boolean;
  error: string | null;
  refreshCart: () => Promise<void>;
  addToCart: (productId: string, quantity?: number) => Promise<void>;
  updateQty: (item: CartItem, quantity: number) => Promise<void>;
  removeItem: (item: CartItem) => Promise<void>;
  clearCart: () => void;
}

const CartContext = createContext<CartContextType | null>(null);

/** Normalize whatever the server returns into a flat CartItem. */
function normalizeCartItem(raw: any): CartItem {
  const p = raw?.product ?? raw ?? {};
  const rawPrice = typeof p.price === "number" ? p.price : Number(p.price ?? 0);
  const price = Number.isFinite(rawPrice) ? rawPrice : 0;
  const quantity = Number(raw?.quantity ?? 1) || 1;

  return {
    _id: raw?._id ?? undefined,
    productId: String(
      (typeof p._id === "string" && p._id) || raw?.productId || p.id || "",
    ),
    name: p.name ?? p.title ?? "Product",
    price,
    image: p.image ?? (Array.isArray(p.images) ? p.images[0] : undefined),
    quantity,
  };
}

function normalizeCartResponse(data: any): CartItem[] {
  const rawList: any[] = Array.isArray(data)
    ? data
    : (data?.items ?? data?.cart?.items ?? data?.data ?? []);
  return rawList.map(normalizeCartItem);
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { ready, isAuthenticated } = useAuth();
  const { showToast } = useToast();

  const [items, setItems] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const requestIdRef = useRef(0);

  // ---------- Fetch cart ----------
  const refreshCart = useCallback(async () => {
    const rid = ++requestIdRef.current;

    if (!isAuthenticated) {
      setItems([]);
      setError("");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError("");
      const res = await authedFetch("/cart");
      if (rid !== requestIdRef.current) return;

      if (!res.ok) {
        throw new Error(
          res.status === 401 ? "Please log in again" : "Unable to load cart",
        );
      }

      const data = await res.json().catch(() => ({}));
      if (rid !== requestIdRef.current) return;

      setItems(normalizeCartResponse(data));
    } catch (err) {
      if (rid !== requestIdRef.current) return;
      setError(err instanceof Error ? err.message : "Cart error");
    } finally {
      if (rid === requestIdRef.current) setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!ready) return;
    refreshCart();
  }, [ready, refreshCart]);

  // ---------- Add to cart ----------
  const addToCart = useCallback(
    async (productId: string, quantity = 1) => {
      // ✅ wait for bootstrap — prevents "Authentication required"
      if (!ready) throw new Error("Still loading, please try again");
      if (!isAuthenticated) throw new Error("Please log in to add to cart");

      try {
        const res = await authedFetch("/cart", {
          method: "POST",
          body: JSON.stringify({ productId, quantity }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            data.message ||
              (res.status === 401
                ? "Please log in again"
                : "Unable to add product to cart"),
          );
        }
        await refreshCart();
        showToast("Product added to cart successfully!", "success");
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Add failed";
        setError(msg);
        showToast(msg, "error");
        throw new Error(msg);
      }
    },
    [ready, isAuthenticated, refreshCart, showToast],
  );

  // ---------- Remove ----------
  const removeItem = useCallback(async (item: CartItem) => {
    if (!item.productId) {
      throw new Error("Product ID is missing. Cannot remove this product.");
    }

    try {
      const res = await authedFetch(`/cart/${item.productId}`, {
        method: "DELETE",
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.message || "Unable to remove item from cart");
      }

      // Remove the correct product from local cart state
      setItems((prev) => prev.filter((i) => i.productId !== item.productId));

      setError(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Remove failed";

      setError(message);
      throw new Error(message);
    }
  }, []);

  // ---------- Update qty ----------
  const updateQty = useCallback(
    async (item: CartItem, quantity: number) => {
      if (!item.productId) {
        throw new Error("Product ID is missing. Cannot update quantity.");
      }

      if (quantity < 1) {
        await removeItem(item);
        return;
      }

      try {
        const res = await authedFetch(`/cart/${item.productId}`, {
          method: "PUT",
          body: JSON.stringify({ quantity }),
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          throw new Error(data.message || "Unable to update product quantity");
        }

        // Update the correct product using productId
        setItems((prev) =>
          prev.map((i) =>
            i.productId === item.productId ? { ...i, quantity } : i,
          ),
        );

        setError(null);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Update failed";

        setError(message);
        throw new Error(message);
      }
    },
    [removeItem],
  );

  const clearCart = useCallback(() => {
    setItems([]);
    setError("");
  }, []);

  const count = items.reduce((s, i) => s + i.quantity, 0);
  const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        count,
        subtotal,
        loading,
        error,
        refreshCart,
        addToCart,
        updateQty,
        removeItem,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export const useCart = () => {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
};
