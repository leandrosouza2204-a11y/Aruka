import { useLayoutEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { ThemeContext } from "./themeContext";
import { isProfessionalThemeRoute, migrateProfessionalTheme, resolveTheme, THEME_STORAGE_KEY } from "./themePreference.js";

export function ThemeProvider({ children }) {
  const { pathname } = useLocation();
  const [preference, setPreference] = useState(() => {
    try {
      return window.localStorage.getItem(THEME_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [professionalEntered, setProfessionalEntered] = useState(false);
  const enteringProfessional = isProfessionalThemeRoute(pathname) && !professionalEntered;
  let currentPreference = preference;
  if (enteringProfessional) {
    try {
      currentPreference = migrateProfessionalTheme(window.localStorage);
    } catch {
      currentPreference = null;
    }
    setPreference(currentPreference);
    setProfessionalEntered(true);
  }
  const theme = resolveTheme(currentPreference, pathname);

  useLayoutEffect(() => {
    document.body.dataset.theme = theme;
  }, [theme]);

  const value = useMemo(
    () => ({
      theme,
      isDark: theme === "dark",
      toggleTheme: () => {
        const nextTheme = theme === "dark" ? "light" : "dark";
        setPreference(nextTheme);
        try {
          window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
        } catch {
          // The choice still applies to this session when storage is unavailable.
        }
      },
    }),
    [theme],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}
