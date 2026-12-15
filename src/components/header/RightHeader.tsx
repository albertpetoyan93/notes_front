import {
  BellOutlined,
  CreditCardOutlined,
  DashboardOutlined,
  DownloadOutlined,
  LinkOutlined,
  LockOutlined,
  LogoutOutlined,
  MedicineBoxOutlined,
  MoonOutlined,
  SafetyOutlined,
  SunOutlined,
} from "@ant-design/icons";
import { Badge, Button, Dropdown, Empty, Modal, Tooltip } from "antd";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import LanguageSwitch from "../LanguageSwitch";
import CompanyRequests from "../company/CompanyRequests";
import axios from "../../configs/axios";
import { useTheme } from "../../contexts/ThemeContext";
import useAuth from "../../hooks/useAuth";
import useInstallApp from "../../hooks/useInstallApp";
import { useAuthStore } from "../../store/authStore";
import { useCompanyStore } from "../../store/companyStore";
import { lockVault } from "../../utils/autoLock";
import { Trans } from "react-i18next";
import i18n from "../../i18n";
import { formatDateTime } from "../../i18n/format";

const t = i18n.getFixedT(null, "shell");

interface AppNotification {
  id: number;
  message: string;
  noteId?: number | null;
  readAt?: string | null;
  createdAt: string;
}

// Theme switch, notifications and the account menu, at the end of the top bar.
const RightHeader = () => {
  const { mode, handleThemeChange } = useTheme();
  const { logOut } = useAuth();
  const installApp = useInstallApp();

  const install = () => {
    if (!installApp.appleSteps) {
      installApp.install();
      return;
    }
    Modal.info({
      title: t("add2keevoToYourHome"),
      icon: <DownloadOutlined />,
      content: (
        <ol className="install-steps">
          <li>
            <Trans t={t} i18nKey="inSafariTapShareThe" components={{ strong: <strong /> }} />
          </li>
          <li>
            <Trans t={t} i18nKey="chooseAddToHomeScreen" components={{ strong: <strong /> }} />
          </li>
          <li>
            <Trans t={t} i18nKey="tapAdd2keevoOpensFull" components={{ strong: <strong /> }} />
          </li>
        </ol>
      ),
      okText: t("gotIt"),
    });
  };
  const navigate = useNavigate();
  const { me } = useAuthStore();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const companies = useCompanyStore((state) => state.companies);
  const inviteCount = companies.filter((company) => company.memberStatus === "invited").length;
  const nextTheme = mode === "light" ? "dark" : "light";

  const loadNotifications = useCallback(async () => {
    try {
      const response = await axios.get("/api/notifications");
      setItems(response.data.items || []);
      setUnread(response.data.unread || 0);
    } catch {
      setItems([]);
      setUnread(0);
    }
  }, []);

  useEffect(() => {
    loadNotifications();
    const timer = window.setInterval(loadNotifications, 30000);
    return () => window.clearInterval(timer);
  }, [loadNotifications]);

  const markRead = async (id: number) => {
    await axios.post(`/api/notifications/${id}/read`);
    await loadNotifications();
  };

  const markAllRead = async () => {
    await axios.post("/api/notifications/read-all");
    await loadNotifications();
  };

  const name = me?.fullName || me?.username || "";

  return (
    <div className="header-account">
      <LanguageSwitch className="header-language" />
      <Tooltip title={t(nextTheme === "dark" ? "switchToDark" : "switchToLight")}>
        <Button
          type="text"
          className="icon-btn"
          aria-label={t(nextTheme === "dark" ? "switchToDark" : "switchToLight")}
          icon={mode === "light" ? <MoonOutlined /> : <SunOutlined />}
          onClick={() => handleThemeChange(nextTheme)}
        />
      </Tooltip>
      <Dropdown
        trigger={["click"]}
        placement="bottomRight"
        overlayClassName="notifications-dropdown"
        onOpenChange={(open) => {
          if (open) loadNotifications();
        }}
        dropdownRender={() => (
          <div className="notifications-panel">
            <CompanyRequests compact />
            <div className="notifications-head">
              <strong>{t("notifications")}</strong>
              {unread > 0 && (
                <Button type="link" size="small" onClick={markAllRead}>
                  {t("markAllRead")}
                </Button>
              )}
            </div>
            {items.length === 0 ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("noNotifications")} />
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={item.readAt ? "notification" : "notification is-unread"}
                  onClick={() => markRead(item.id)}
                >
                  <span>{item.message}</span>
                  <time>{formatDateTime(item.createdAt)}</time>
                </button>
              ))
            )}
          </div>
        )}
      >
        <Badge count={unread + inviteCount} size="small" offset={[-4, 4]}>
          <Button type="text" className="icon-btn" aria-label={t("notifications")} icon={<BellOutlined />} />
        </Badge>
      </Dropdown>
      <Dropdown
        trigger={["click"]}
        placement="bottomRight"
        dropdownRender={(menu) => (
          <div className="avatar-menu">
            <div className="avatar-menu-id">
              <div className="avatar-menu-name">{name}</div>
              {me?.email && <div className="avatar-menu-meta">{me.email}</div>}
            </div>
            {menu}
          </div>
        )}
        menu={{
          items: [
            {
              label: t("security"),
              key: "security",
              icon: <SafetyOutlined />,
              onClick: () => navigate("/settings/security"),
            },
            {
              label: t("billing"),
              key: "billing",
              icon: <CreditCardOutlined />,
              onClick: () => navigate("/settings/billing"),
            },
            {
              label: t("oneTimeLinks"),
              key: "links",
              icon: <LinkOutlined />,
              onClick: () => navigate("/links"),
            },
            {
              label: t("emergencyAccess"),
              key: "emergency",
              icon: <MedicineBoxOutlined />,
              onClick: () => navigate("/emergency"),
            },
            // 2keevo's own admins (ADMIN_EMAILS on the server).
            ...(me?.isAdmin
              ? [
                  {
                    label: t("admin"),
                    key: "admin",
                    icon: <DashboardOutlined />,
                    onClick: () => navigate("/admin"),
                  },
                ]
              : []),
            ...(installApp.available
              ? [
                  {
                    label: t("installApp"),
                    key: "install",
                    icon: <DownloadOutlined />,
                    onClick: install,
                  },
                ]
              : []),
            {
              label: t("lockNow"),
              key: "lock",
              icon: <LockOutlined />,
              onClick: () => lockVault(),
            },
            { type: "divider" },
            {
              label: t("logOut"),
              key: "logout",
              danger: true,
              icon: <LogoutOutlined />,
              onClick: () => logOut(),
            },
          ],
        }}
      >
        <button type="button" className="avatar-btn" aria-label={t("accountLabel", { name: name || t("you") })}>
          {(name || "U").trim().charAt(0).toUpperCase()}
        </button>
      </Dropdown>
    </div>
  );
};

export default RightHeader;
