import AsyncStorage from "@react-native-async-storage/async-storage";
import { ApiHelper } from "./ApiHelper";
import { LabelTemplateInterface } from "./Interfaces";

export async function loadLabelTemplates(churchId?: string): Promise<LabelTemplateInterface[]> {
  const key = churchId ? "@LabelTemplates:" + churchId : null;
  try {
    const templates = await ApiHelper.get("/labeltemplates", "AttendanceApi");
    if (!Array.isArray(templates)) return [];
    // A failed cache write must not replace fresh templates with stale ones.
    if (key) await AsyncStorage.setItem(key, JSON.stringify(templates)).catch(() => {});
    return templates;
  } catch {
    if (!key) return [];
    try {
      const value = await AsyncStorage.getItem(key);
      const cached = value && JSON.parse(value);
      return Array.isArray(cached) ? cached : [];
    } catch {
      return [];
    }
  }
}
