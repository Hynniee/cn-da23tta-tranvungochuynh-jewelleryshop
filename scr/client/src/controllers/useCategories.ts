import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
} from "react";
import { categories } from "../lib/commerce";
import { request } from "../lib/api";

export type Category = {
  key: string;
  name: string;
  visible: boolean;
  standard: boolean;
};
const defaults = categories.map((key) => ({
  key,
  name: key,
  visible: true,
  standard: true,
}));
export const CategoryContext = createContext<ReturnType<
  typeof useCategoryData
> | null>(null);
export function useCategories() {
  const value = useContext(CategoryContext);
  if (!value) throw new Error("Missing CategoryContext");
  return value;
}
export function useCategoryData() {
  const version = useRef(0);
  const [rows, setRows] = useState<Category[]>(defaults);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const reload = useCallback(async () => {
    const id = ++version.current;
    try {
      const data = await request("/categories");
      if (id !== version.current) return;
      if (!Array.isArray(data))
        throw new Error("Không nhận được danh sách danh mục.");
      setRows(data);
      setError("");
    } catch (e) {
      if (id === version.current)
        setError(e instanceof Error ? e.message : "Không tải được danh mục.");
    } finally {
      if (id === version.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    void reload();
    window.addEventListener("focus", reload);
    return () => window.removeEventListener("focus", reload);
  }, [reload]);
  return {
    rows,
    loading,
    error,
    reload,
    label: (key: string) => rows.find((r) => r.key === key)?.name ?? key,
  };
}
