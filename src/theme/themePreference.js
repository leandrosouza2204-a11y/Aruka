import { navigationGroups, navigationItemIsActive } from "../components/professionalNavigation.js";

export const THEME_STORAGE_KEY = "consultoria-theme";

export function resolveTheme(preference, pathname) {
  if (preference === "light" || preference === "dark") return preference;

  const professionalRoute = navigationGroups.some(group =>
    group.items.some(item => navigationItemIsActive(pathname, item.to)),
  );
  return professionalRoute ? "dark" : "light";
}
