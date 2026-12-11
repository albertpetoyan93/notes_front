import { ConfigProvider, theme as antdTheme } from "antd";
import enUS from "antd/locale/en_US";
import frFR from "antd/locale/fr_FR";
import { Fragment, useEffect } from "react";
import { BrowserRouter } from "react-router-dom";
import { ThemeProvider, useTheme } from "./contexts/ThemeContext";
import {
  ThemeVariantProvider,
  useThemeVariant,
} from "./contexts/ThemeVariantContext";
import { getThemeConfig } from "./configs/theme";
import AppStatus from "./components/pwa/AppStatus";
import AppRoutes from "./routes";
import { useLanguage } from "./i18n/apply";

function AppContent() {
  const { mode } = useTheme();
  const { variant } = useThemeVariant();
  const language = useLanguage();

  const themeConfig = getThemeConfig(variant);
  const theme = mode === "dark" ? themeConfig.dark : themeConfig.light;

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme", mode);
    Object.keys(theme.token).forEach((key) => {
      root.style.setProperty(`--${key}`, (theme.token as any)[key]);
    });
  }, [theme, mode]);

  return (
    <ConfigProvider
      locale={language === "fr" ? frFR : enUS}
      theme={{
        ...theme,
        algorithm:
          mode === "dark" ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
      }}
    >
      <BrowserRouter basename={import.meta.env.VITE_APP_BASE_NAME}>
        {/* Redrawn when the language changes, so text built outside React follows too. The
            router itself stays, so a navigation already under way still arrives. */}
        <Fragment key={language}>
          <AppRoutes />
        </Fragment>
      </BrowserRouter>
      <AppStatus />
    </ConfigProvider>
  );
}

function App() {
  return (
    <ThemeProvider>
      <ThemeVariantProvider>
        <AppContent />
      </ThemeVariantProvider>
    </ThemeProvider>
  );
}

export default App;
