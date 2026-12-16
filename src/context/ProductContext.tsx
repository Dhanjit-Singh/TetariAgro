import {
    createContext,
    useCallback,
    useContext,
    useRef,
    useState,
    type ReactNode,
} from "react";

import { authedFetch } from "@/api/client";

// --------------------------------------------------
// TYPES
// --------------------------------------------------

export interface ProductCategory {
  _id: string;
  name: string;
  slug?: string;
  image?: string;
  isActive?: boolean;
}

export interface Product {
  _id: string;
  id?: string;
  name: string;
  slug?: string;
  description?: string;
  shortDescription?: string;

  category?:
    | string
    | {
        _id: string;
        name?: string;
        slug?: string;
      };

  price: number;
  oldPrice?: number;
  unit?: string;
  stock?: number;
  images?: string[];
  image?: string;
  badge?: string;
  rating?: number;
  reviewCount?: number;
  reviews?: number;
  isActive?: boolean;
  isFeatured?: boolean;
  createdAt?: string;
}

// --------------------------------------------------
// CONTEXT TYPE
// --------------------------------------------------

interface ProductContextType {
  products: Product[];
  categories: ProductCategory[];

  loading: boolean;
  loadingCategories: boolean;

  error: string | null;
  categoryError: string | null;

  hasLoaded: boolean;
  categoriesLoaded: boolean;

  fetchProducts: (forceRefresh?: boolean) => Promise<void>;
  refreshProducts: () => Promise<void>;

  fetchCategories: (forceRefresh?: boolean) => Promise<void>;
  refreshCategories: () => Promise<void>;
}

// --------------------------------------------------
// CONTEXT
// --------------------------------------------------

const ProductContext = createContext<ProductContextType | undefined>(undefined);

// --------------------------------------------------
// RESPONSE HELPERS
// --------------------------------------------------

const getProductsFromResponse = (data: any): Product[] => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.products)) return data.products;
  if (Array.isArray(data?.data?.products)) return data.data.products;
  if (Array.isArray(data?.data)) return data.data;

  return [];
};

const getCategoriesFromResponse = (data: any): ProductCategory[] => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.categories)) return data.categories;
  if (Array.isArray(data?.data?.categories)) return data.data.categories;
  if (Array.isArray(data?.data)) return data.data;

  return [];
};

// --------------------------------------------------
// PROVIDER
// --------------------------------------------------

export function ProductProvider({ children }: { children: ReactNode }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<ProductCategory[]>([]);

  const [loading, setLoading] = useState(false);
  const [loadingCategories, setLoadingCategories] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [categoryError, setCategoryError] = useState<string | null>(null);

  const [hasLoaded, setHasLoaded] = useState(false);
  const [categoriesLoaded, setCategoriesLoaded] = useState(false);

  // Separate request locks and caches
  const productsRequestRef = useRef<Promise<void> | null>(null);
  const categoriesRequestRef = useRef<Promise<void> | null>(null);

  const productsLoadedRef = useRef(false);
  const categoriesLoadedRef = useRef(false);

  // --------------------------------------------------
  // FETCH CATEGORIES
  // --------------------------------------------------

  const fetchCategories = useCallback(async (forceRefresh = false) => {
    // Reuse an existing request if one is already running.
    if (categoriesRequestRef.current) {
      return categoriesRequestRef.current;
    }

    // Use cached categories unless refresh is requested.
    if (categoriesLoadedRef.current && !forceRefresh) {
      return;
    }

    setLoadingCategories(true);
    setCategoryError(null);

    let request!: Promise<void>;
    request = (async () => {
      try {
        const response = await authedFetch("/categories");

        if (!response.ok) {
          throw new Error("Unable to load categories.");
        }

        const data = await response.json();

        const categoryList = getCategoriesFromResponse(data).filter(
          (category) => category.isActive !== false,
        );

        setCategories(categoryList);

        categoriesLoadedRef.current = true;
        setCategoriesLoaded(true);
      } catch (err) {
        console.error("ProductContext category error:", err);

        setCategoryError(
          err instanceof Error
            ? err.message
            : "Something went wrong while loading categories.",
        );
      } finally {
        setLoadingCategories(false);

        if (categoriesRequestRef.current === request) {
          categoriesRequestRef.current = null;
        }
      }
    })();

    categoriesRequestRef.current = request;

    return request;
  }, []);

  // --------------------------------------------------
  // FETCH PRODUCTS
  // --------------------------------------------------

  const fetchProducts = useCallback(async (forceRefresh = false) => {
    // Prevent simultaneous duplicate product requests.
    if (productsRequestRef.current) {
      return productsRequestRef.current;
    }

    // Use cached products unless refresh is requested.
    if (productsLoadedRef.current && !forceRefresh) {
      return;
    }

    setLoading(true);
    setError(null);

    let request!: Promise<void>;
    request = (async () => {
      try {
        // Products are fetched independently of categories.
        const response = await authedFetch("/products?active=true");

        if (!response.ok) {
          throw new Error("Unable to load products.");
        }

        const data = await response.json();

        const productList = getProductsFromResponse(data).filter(
          (product) => product.isActive !== false,
        );

        setProducts(productList);

        productsLoadedRef.current = true;
        setHasLoaded(true);
      } catch (err) {
        console.error("ProductContext product error:", err);

        setError(
          err instanceof Error
            ? err.message
            : "Something went wrong while loading products.",
        );
      } finally {
        setLoading(false);

        if (productsRequestRef.current === request) {
          productsRequestRef.current = null;
        }
      }
    })();

    productsRequestRef.current = request;

    return request;
  }, []);

  // --------------------------------------------------
  // REFRESH
  // --------------------------------------------------

  const refreshProducts = useCallback(async () => {
    await fetchProducts(true);
  }, [fetchProducts]);

  const refreshCategories = useCallback(async () => {
    await fetchCategories(true);
  }, [fetchCategories]);

  // --------------------------------------------------
  // PROVIDER VALUE
  // --------------------------------------------------

  return (
    <ProductContext.Provider
      value={{
        products,
        categories,

        loading,
        loadingCategories,

        error,
        categoryError,

        hasLoaded,
        categoriesLoaded,

        fetchProducts,
        refreshProducts,

        fetchCategories,
        refreshCategories,
      }}
    >
      {children}
    </ProductContext.Provider>
  );
}

// --------------------------------------------------
// CUSTOM HOOK
// --------------------------------------------------

export function useProducts() {
  const context = useContext(ProductContext);

  if (!context) {
    throw new Error("useProducts must be used inside ProductProvider");
  }

  return context;
}
