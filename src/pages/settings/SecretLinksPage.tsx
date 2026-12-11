import { LinkOutlined, LockOutlined, PlusOutlined } from "@ant-design/icons";
import { Button, Empty, Modal, Spin, Tag, Tooltip, message } from "antd";
import { useCallback, useEffect, useState } from "react";
import SendLinkModal from "../../components/secretLink/SendLinkModal";
import { fetcherDelete, fetcherGet } from "../../configs/axios";
import dayjsExtra from "../../utils/dayjs";
import "../company/CompanyPage.scss";
import "./SecurityPage.scss";
import i18n from "../../i18n";

const t = i18n.getFixedT(null, "secrets");

interface LinkRow {
  id: string;
  label: string;
  noteId: number | null;
  createdAt: string;
  expiresAt: string;
  maxViews: number;
  viewCount: number;
  openedAt: string | null;
  passphrase: boolean;
  status: "active" | "used" | "expired" | "revoked";
}

const STATUS: Record<LinkRow["status"], { text: string; color?: string }> = {
  active: { get text() { return t("statusActive"); }, color: "green" },
  used: { get text() { return t("statusOpened"); } },
  expired: { get text() { return t("statusExpired"); } },
  revoked: { get text() { return t("statusCancelled"); } },
};

// The one-time links you made: who still can open them, and a way to cancel.
const SecretLinksPage = () => {
  const [links, setLinks] = useState<LinkRow[] | null>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    try {
      setLinks(await fetcherGet("/api/secrets"));
    } catch (error: any) {
      message.error(error?.message || t("couldNotLoadYourLinks"));
      setLinks([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const revoke = (link: LinkRow) =>
    Modal.confirm({
      title: t("cancelThisLink"),
      content: t("itStopsWorkingAtOnce"),
      okText: t("cancelLink"),
      okButtonProps: { danger: true },
      cancelText: t("keepIt"),
      onOk: async () => {
        try {
          await fetcherDelete(`/api/secrets/${link.id}`);
          message.success(t("linkCancelled"));
          load();
        } catch (error: any) {
          message.error(error?.message || t("couldNotCancelTheLink"));
        }
      },
    });

  return (
    <div className="manage-page security-page">
      <div className="manage-head">
        <div>
          <h1>{t("oneTimeLinks")}</h1>
          <p>
            {t("sendAPasswordOrNote")}
          </p>
        </div>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>
          {t("newLink")}
        </Button>
      </div>

      <section className="security-section">
        <h2>{t("yourLinks")}</h2>
        <p className="security-section-note">
          {t("toSendAnItemOpen")}{" "}<LinkOutlined />{" "}{t("sendAsAOneTime")}
        </p>
        {!links ? (
          <div className="security-loading">
            <Spin />
          </div>
        ) : !links.length ? (
          <div className="manage-card">
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("noLinksYet")} />
          </div>
        ) : (
          <div className="manage-list">
            {links.map((link) => (
              <div key={link.id} className="manage-row">
                <span className="manage-icon">
                  <LinkOutlined />
                </span>
                <div className="manage-main">
                  <strong>
                    {link.label || t("untitledLink")}{" "}
                    <Tag color={STATUS[link.status].color}>{STATUS[link.status].text}</Tag>
                    {link.passphrase && (
                      <Tooltip title={t("needsAPassphrase")}>
                        <LockOutlined className="link-lock" />
                      </Tooltip>
                    )}
                  </strong>
                  <span>
                    {t("openedOf", { used: link.viewCount, count: link.maxViews })}
                    {link.openedAt ? t("last", { value: dayjsExtra(link.openedAt).fromNow() }) : ""}
                    {" · "}
                    {link.status === "active"
                      ? t("expires", { value: dayjsExtra(link.expiresAt).fromNow() })
                      : t("created", { value: dayjsExtra(link.createdAt).format("D MMM YYYY") })}
                  </span>
                </div>
                {link.status === "active" && (
                  <div className="manage-actions">
                    <Button danger onClick={() => revoke(link)}>
                      {t("cancelLink")}
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <SendLinkModal open={creating} onClose={() => setCreating(false)} onCreated={load} />
    </div>
  );
};

export default SecretLinksPage;
