import { useState, useEffect, useCallback } from "react";
import { supabase } from "./supabase";
import { CATEGORIES } from "../types";

export const CATEGORIES_SETTINGS_ID = "business_categories";

export function useCategories() {
  const [categories, setCategories] = useState<string[]>([...CATEGORIES]);
  const [loading, setLoading] = useState(true);

  const fetchCategories = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from("settings")
        .select("value")
        .eq("id", CATEGORIES_SETTINGS_ID)
        .maybeSingle();

      if (!error && data?.value?.items && Array.isArray(data.value.items) && data.value.items.length > 0) {
        setCategories(data.value.items);
      } else {
        setCategories([...CATEGORIES]);
      }
    } catch {
      setCategories([...CATEGORIES]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  return { categories, setCategories, loading, refetchCategories: fetchCategories };
}
