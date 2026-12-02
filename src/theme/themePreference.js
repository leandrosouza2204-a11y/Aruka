import { navigationGroups, navigationItemIsActive } from "../components/professionalNavigation.js";

export const THEME_STORAGE_KEY = "consultoria-theme";
export const THEME_MIGRATION_KEY = "consultoria-theme-version";

export function migrateProfessionalTheme(storage) {
  if (storage.getItem(THEME_MIGRATION_KEY) === "1") {
    return storage.getItem(THEME_STORAGE_KEY);
  }
  storage.setItem(THEME_STORAGE_KEY, "dark");
  storage.setItem(THEME_MIGRATION_KEY, "1");
  return "dark";
}

export function isProfessionalThemeRoute(pathname) {
  return navigationGroups.some(group =>
    group.items.some(item => navigationItemIsActive(pathname, item.to)),
  );
}

export function resolveTheme(preference, pathname) {
  if (preference === "light" || preference === "dark") return preference;

  return isProfessionalThemeRoute(pathname) ? "dark" : "light";
}
