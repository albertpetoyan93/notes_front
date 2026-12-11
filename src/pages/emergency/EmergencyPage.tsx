import { CheckOutlined, ClockCircleOutlined, MedicineBoxOutlined, UserAddOutlined, UserOutlined } from "@ant-design/icons";
import { Alert, Button, Input, Modal, Select, Spin, Tag, message } from "antd";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { fetcherDelete, fetcherGet, fetcherPost, fetcherPut } from "../../configs/axios";
import { fingerprint } from "../../crypto/e2e";
import { pinContactKey, sealEmergencyKeyFor } from "../../crypto/emergency";
import { useAuthStore } from "../../store/authStore";
import { useBillingStore } from "../../store/billingStore";
import { useKeyStore } from "../../store/keyStore";
import dayjsExtra from "../../utils/dayjs";
import { currentEmergencyKey, runEmergencyTasks } from "../../utils/emergencyKey";
import "../company/CompanyPage.scss";
import "../settings/SecurityPage.scss";
import "./EmergencyPage.scss";
import { Trans } from "react-i18next";
import i18n from "../../i18n";
import { days } from "../../i18n/count";

const t = i18n.getFixedT(null, "emergency");

type Status = "invited" | "accepted" | "confirmed" | "requested" | "granted";

interface Contact {
  id: number;
  email: string;
  name: string | null;
  status: Status;
  waitDays: number;
  requestedAt: string | null;
  grantsAt: string | null;
  grantedAt: string | null;
  publicKey: string | null;
  /** Confirmed before the emergency key: confirm again (fingerprint) to move them over. */
  needsReconfirm?: boolean;
}

interface TrustedBy {
  id: number;
  name: string;
  email: string | null;
  status: Status;
  waitDays: number;
  requestedAt: string | null;
  grantsAt: string | null;
  grantedAt: string | null;
}

interface Summary {
  e2e: boolean;
  included: boolean;
  maxContacts: number;
  waitDays: number[];
  contacts: Contact[];
  trustedBy: TrustedBy[];
}

const date = (value: string | null) => (value ? dayjsExtra(value).format("D MMM YYYY, HH:mm") : "");

const CONTACT_STATUS: Record<Status, { text: string; color?: string }> = {
  invited: { get text() {
    return t("invited");
  } },
  accepted: { get text() {
    return t("needsYourConfirmation");
  }, color: "gold" },
  confirmed: { get text() {
    return t("ready");
  }, color: "green" },
  requested: { get text() {
    return t("askedForAccess");
  }, color: "red" },
  granted: { get text() {
    return t("hasAccess");
  }, color: "red" },
};

const TRUST_STATUS: Record<Status, { text: string; color?: string }> = {
  invited: { get text() {
    return t("invitation");
  }, color: "purple" },
  accepted: { get text() {
    return t("waitingForConfirmation");
  } },
  confirmed: { get text() {
    return t("ready");
  }, color: "green" },
  requested: { get text() {
    return t("waiting");
  }, color: "gold" },
  granted: { get text() {
    return t("access");
  }, color: "green" },
};

/** The owner checks the contact's key fingerprint, then their browser seals the emergency key to it. */
const ConfirmModal = ({ contact, onClose, onDone }: { contact: Contact | null; onClose: () => void; onDone: () => void }) => {
  const keys = useKeyStore((state) => state.keys);
  const [print, setPrint] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setPrint("");
    if (contact?.publicKey) fingerprint(contact.publicKey).then(setPrint).catch(() => setPrint(""));
  }, [contact?.publicKey]);

  const confirm = async () => {
    if (!contact?.publicKey) return;
    if (!keys) {
      message.error(t("yourVaultIsLockedUnlock"));
      return;
    }
    setBusy(true);
    try {
      // The emergency key opens only personal items: made (or brought up to date) first.
      await runEmergencyTasks();
      const current = await currentEmergencyKey();
      if (!current) throw new Error(t("couldNotPrepareEmergencyAccess"));
      const me = useAuthStore.getState().me;
      if (!me?.id) throw new Error(t("signInAgainAndTry"));
      const sealedEmergencyKey = await sealEmergencyKeyFor(contact.publicKey, contact.id, current.version, current.key);
      // The key just checked by fingerprint: new emergency keys are only ever sealed to it.
      const pinnedKey = await pinContactKey(keys.userKey, me.id, contact.id, contact.publicKey);
      await fetcherPost(`/api/emergency/${contact.id}/confirm`, { sealedEmergencyKey, keyVersion: current.version, pinnedKey });
      message.success(t("isNowYourEmergencyContact", { value: contact.name || contact.email }));
      onDone();
    } catch (error: any) {
      message.error(error?.message || t("couldNotConfirmTheContact"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={!!contact}
      title={t("confirmYourEmergencyContact")}
      okText={t("confirm")}
      onOk={confirm}
      confirmLoading={busy}
      onCancel={onClose}
      okButtonProps={{ disabled: !print }}
    >
      {contact && (
        <div className="emergency-confirm">
          <p>
            {contact.needsReconfirm
              ? t("emergencyAccessNowUsesA", { value: contact.name || contact.email })
              : t("acceptedTheyllGetAKey", { value: contact.name || contact.email })}{" "}<Trans t={t} i18nKey="beforeGivingItToThem" components={{ strong: <strong /> }} />
          </p>
          <div className="emergency-print">
            <span>{t("theirFingerprint")}</span>
            <strong className="mono">{print || "…"}</strong>
          </div>
          <p className="security-section-note">
            {t("ifItDoesntMatchCancel")}
          </p>
        </div>
      )}
    </Modal>
  );
};

// Emergency access: trusted contacts who can ask for read-only access to your vault, and the people who trust you.
const EmergencyPage = () => {
  const navigate = useNavigate();
  const openUpgrade = useBillingStore((state) => state.openUpgrade);
  const [data, setData] = useState<Summary | null>(null);
  const [email, setEmail] = useState("");
  const [waitDays, setWaitDays] = useState(7);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<Contact | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await fetcherGet("/api/emergency"));
    } catch (error: any) {
      message.error(error?.message || t("couldNotLoadEmergencyAccess"));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (key: string, action: () => Promise<unknown>, done?: string) => {
    setBusy(key);
    try {
      await action();
      if (done) message.success(done);
      await load();
      return true;
    } catch (error: any) {
      // Plan limits open the upgrade prompt on their own.
      if (error?.code !== "plan_limit") message.error(error?.message || t("somethingWentWrong"));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const invite = async () => {
    if (!data?.included) {
      openUpgrade({
        message: t("emergencyAccessIsPartOf"),
        feature: "emergencyAccess",
        plan: "premium",
      });
      return;
    }
    const ok = await act(
      "invite",
      () => fetcherPost("/api/emergency", { email: email.trim(), waitDays }),
      t("invitationSentTheyNeedTo")
    );
    if (ok) setEmail("");
  };

  const refuse = (contact: Contact) =>
    Modal.confirm({
      title: contact.status === "granted" ? t("endTheirAccess") : t("refuseTheRequest"),
      content:
        contact.status === "granted"
          ? t("theyCantOpenYourVault")
          : t("theyWontGetAccessThey"),
      okText: contact.status === "granted" ? t("endAccess") : t("refuse"),
      okButtonProps: { danger: true },
      onOk: () => act(`refuse-${contact.id}`, () => fetcherPost(`/api/emergency/${contact.id}/refuse`, {}), t("doneTheyWereTold")),
    });

  const approve = (contact: Contact) =>
    Modal.confirm({
      title: t("giveAccessNow"),
      content: t("canReadYourPersonalVault", { value: contact.name || contact.email }),
      okText: t("giveAccess"),
      onOk: () => act(`approve-${contact.id}`, () => fetcherPost(`/api/emergency/${contact.id}/approve`, {}), t("accessGiven")),
    });

  const remove = (contact: Contact) =>
    Modal.confirm({
      title: t("remove", { value: contact.name || contact.email }),
      content: t("theirCopyOfYourKey"),
      okText: t("remove2"),
      okButtonProps: { danger: true },
      onOk: () => act(`remove-${contact.id}`, () => fetcherDelete(`/api/emergency/${contact.id}`), t("contactRemoved")),
    });

  const request = (row: TrustedBy) =>
    Modal.confirm({
      title: t("askForAccessToS", { name: row.name }),
      content: t("isToldByEmailIf", { name: row.name, value: days(row.waitDays) }),
      okText: t("askForAccess"),
      onOk: () => act(`request-${row.id}`, () => fetcherPost(`/api/emergency/${row.id}/request`, {}), t("requestSent")),
    });

  const leave = (row: TrustedBy) =>
    Modal.confirm({
      title: row.status === "invited" ? t("declineTheInvitation") : t("stopBeingSEmergencyContact", { name: row.name }),
      okText: row.status === "invited" ? t("decline") : t("stop"),
      okButtonProps: { danger: true },
      onOk: () => act(`leave-${row.id}`, () => fetcherPost(`/api/emergency/${row.id}/leave`, {})),
    });

  if (!data) {
    return (
      <div className="manage-page security-page">
        <div className="security-loading">
          <Spin />
        </div>
      </div>
    );
  }

  const waitOptions = data.waitDays.map((value) => ({ value, label: days(value) }));

  const contactLine = (contact: Contact) => {
    switch (contact.status) {
      case "invited":
        return t("waitingForThemToAccept");
      case "accepted":
        return contact.publicKey ? t("acceptedCheckFingerprint") : t("acceptedWaitingForEncryption");
      case "confirmed":
        return t("canAskForAccessYou", { value: days(contact.waitDays) });
      case "requested":
        return t("askedOnGetsAccessOn", { value: date(contact.requestedAt), value2: date(contact.grantsAt) });
      case "granted":
        return t("canReadYourPersonalVault2", { value: date(contact.grantedAt) });
    }
  };

  const trustLine = (row: TrustedBy) => {
    switch (row.status) {
      case "invited":
        return t("wantsYouAsTheirEmergency", { value: days(row.waitDays) });
      case "accepted":
        return t("waitingForToConfirmYou", { name: row.name });
      case "confirmed":
        return t("youCanAskForAccess", { name: row.name, value: days(row.waitDays) });
      case "requested":
        return t("youAskedOnAccessOn", { value: date(row.requestedAt), value2: date(row.grantsAt), name: row.name });
      case "granted":
        return t("youCanReadSPersonal", { name: row.name });
    }
  };

  return (
    <div className="manage-page security-page emergency-page">
      <div className="manage-head">
        <div>
          <h1>{t("emergencyAccess")}</h1>
          <p>
            {t("letSomeoneYouTrustReach")}
          </p>
        </div>
      </div>

      {!data.e2e && (
        <Alert
          className="emergency-alert"
          type="warning"
          showIcon
          message={t("turnOnEndToEnd")}
          description={
            <>
              <Trans t={t} i18nKey="emergencyAccessHandsAContact" components={{ link: <Link to="/settings/security" /> }} />
            </>
          }
        />
      )}

      <section className="security-section">
        <h2>{t("yourTrustedContacts")}</h2>
        <p className="security-section-note">
          {t("upToPeopleWithA", { maxContacts: data.maxContacts })}
        </p>

        {data.contacts.length > 0 && (
          <ul className="manage-list emergency-list">
            {data.contacts.map((contact) => (
              <li key={contact.id} className="manage-row">
                <span className="manage-icon is-person">
                  <UserOutlined />
                </span>
                <div className="manage-main">
                  <strong>
                    {contact.name || contact.email}{" "}
                    <Tag color={CONTACT_STATUS[contact.status].color}>{CONTACT_STATUS[contact.status].text}</Tag>
                    {contact.needsReconfirm && <Tag color="gold">{t("confirmAgain")}</Tag>}
                  </strong>
                  {contact.name && <span>{contact.email}</span>}
                  <span>{contactLine(contact)}</span>
                </div>
                <div className="manage-actions">
                  {(contact.status === "accepted" || contact.needsReconfirm) && contact.publicKey && (
                    <Button type="primary" icon={<CheckOutlined />} onClick={() => setConfirming(contact)}>
                      {contact.needsReconfirm ? t("confirmAgain") : t("confirm")}
                    </Button>
                  )}
                  {(contact.status === "confirmed" || contact.status === "invited" || contact.status === "accepted") && (
                    <Select
                      aria-label={t("waitingTime")}
                      value={contact.waitDays}
                      options={waitOptions}
                      disabled={busy === `wait-${contact.id}`}
                      onChange={(value) =>
                        act(`wait-${contact.id}`, () => fetcherPut(`/api/emergency/${contact.id}`, { waitDays: value }), t("waitingTimeChanged"))
                      }
                      popupMatchSelectWidth={false}
                    />
                  )}
                  {contact.status === "requested" && (
                    <>
                      <Button danger type="primary" loading={busy === `refuse-${contact.id}`} onClick={() => refuse(contact)}>
                        {t("refuse")}
                      </Button>
                      <Button loading={busy === `approve-${contact.id}`} onClick={() => approve(contact)}>
                        {t("giveAccessNow2")}
                      </Button>
                    </>
                  )}
                  {contact.status === "granted" && (
                    <Button danger loading={busy === `refuse-${contact.id}`} onClick={() => refuse(contact)}>
                      {t("endAccess")}
                    </Button>
                  )}
                  <Button type="text" danger loading={busy === `remove-${contact.id}`} onClick={() => remove(contact)}>
                    {t("remove2")}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {data.contacts.length < data.maxContacts && (
          <div className="emergency-add">
            <Input
              type="email"
              placeholder={t("theirEmail")}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              onPressEnter={invite}
              disabled={!data.e2e}
            />
            <Select
              aria-label={t("waitingTime")}
              value={waitDays}
              onChange={setWaitDays}
              options={waitOptions.map((option) => ({ ...option, label: t("wait", { label: option.label }) }))}
              disabled={!data.e2e}
              popupMatchSelectWidth={false}
            />
            <Button
              type="primary"
              icon={<UserAddOutlined />}
              loading={busy === "invite"}
              disabled={!data.e2e || (data.included && !email.trim())}
              onClick={invite}
            >
              {t("addContact")}
            </Button>
          </div>
        )}
        {!data.included && (
          <p className="security-section-note emergency-plan-note">
            {t("partOfPremiumAndFamily")}{" "}
            <Button type="link" size="small" className="emergency-inline-link" onClick={() => navigate("/settings/billing")}>
              {t("seePlans")}
            </Button>
          </p>
        )}
      </section>

      <section className="security-section">
        <h2>{t("peopleWhoTrustYou")}</h2>
        {data.trustedBy.length === 0 ? (
          <p className="security-section-note">{t("nobodyHasNamedYouAs")}</p>
        ) : (
          <ul className="manage-list emergency-list">
            {data.trustedBy.map((row) => (
              <li key={row.id} className="manage-row">
                <span className="manage-icon is-person">
                  {row.status === "requested" ? <ClockCircleOutlined /> : <MedicineBoxOutlined />}
                </span>
                <div className="manage-main">
                  <strong>
                    {row.name} <Tag color={TRUST_STATUS[row.status].color}>{TRUST_STATUS[row.status].text}</Tag>
                  </strong>
                  {row.email && row.email !== row.name && <span>{row.email}</span>}
                  <span>{trustLine(row)}</span>
                </div>
                <div className="manage-actions">
                  {row.status === "invited" && (
                    <Button
                      type="primary"
                      loading={busy === `accept-${row.id}`}
                      disabled={!data.e2e}
                      onClick={() =>
                        act(`accept-${row.id}`, () => fetcherPost(`/api/emergency/${row.id}/accept`, {}), t("acceptedConfirmsNext", { name: row.name }))
                      }
                    >
                      {t("accept")}
                    </Button>
                  )}
                  {row.status === "confirmed" && (
                    <Button loading={busy === `request-${row.id}`} onClick={() => request(row)}>
                      {t("askForAccess")}
                    </Button>
                  )}
                  {row.status === "granted" && (
                    <Button type="primary" onClick={() => navigate(`/emergency/${row.id}`)}>
                      {t("openVault")}
                    </Button>
                  )}
                  <Button type="text" danger loading={busy === `leave-${row.id}`} onClick={() => leave(row)}>
                    {row.status === "invited" ? t("decline") : t("leave")}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmModal
        contact={confirming}
        onClose={() => setConfirming(null)}
        onDone={() => {
          setConfirming(null);
          load();
        }}
      />
    </div>
  );
};

export default EmergencyPage;
