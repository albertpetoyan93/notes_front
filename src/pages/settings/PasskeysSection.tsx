import { KeyOutlined, PlusOutlined } from "@ant-design/icons";
import { Button, Input, Modal, Spin, Tag, message } from "antd";
import { useCallback, useEffect, useState } from "react";
import { fetcherDelete, fetcherGet } from "../../configs/axios";
import axios from "../../configs/axios";
import { useAuthStore } from "../../store/authStore";
import dayjsExtra from "../../utils/dayjs";
import {
  addPasskey,
  enablePasskeyUnlock,
  isCancelled,
  passkeysSupported,
  suggestedPasskeyName,
  type PasskeyRow,
} from "../../utils/passkeys";
import i18n from "../../i18n";

const t = i18n.getFixedT(null, "settings");

const errorText = (err: any, fallback: string) => err?.message || fallback;

// Password first: a session someone else got hold of can't add its own passkey.
const AddPasskeyModal = ({
  open,
  onClose,
}: {
  open: boolean;
  onClose: (added: PasskeyRow | null) => void;
}) => {
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPassword("");
    setName(suggestedPasskeyName());
  }, [open]);

  const submit = async () => {
    if (!password) return;
    setBusy(true);
    try {
      const passkey = await addPasskey(password, name);
      onClose(passkey);
    } catch (err) {
      if (!isCancelled(err)) message.error(errorText(err, t("couldNotAddThePasskey")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      title={t("addAPasskey")}
      okText={t("continue")}
      onCancel={() => onClose(null)}
      onOk={submit}
      okButtonProps={{ loading: busy, disabled: !password }}
      destroyOnClose
    >
      <div className="code-modal passkey-modal">
        <p>
          {t("yourDeviceWillAskFor")}
        </p>
        <label htmlFor="passkey-password">
          {t("yourMasterPassword")}
        </label>
        <Input.Password
          id="passkey-password"
          autoFocus
          value={password}
          autoComplete="current-password"
          onChange={(event) => setPassword(event.target.value)}
          onPressEnter={submit}
        />
        <label htmlFor="passkey-name">{t("nameSoYouRecogniseIt")}</label>
        <Input
          id="passkey-name"
          value={name}
          maxLength={100}
          onChange={(event) => setName(event.target.value)}
          onPressEnter={submit}
        />
      </div>
    </Modal>
  );
};

const PasskeysSection = () => {
  const [passkeys, setPasskeys] = useState<PasskeyRow[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [enabling, setEnabling] = useState(false);
  const supported = passkeysSupported();
  // End-to-end accounts: a passkey can also open the vault, if it supports PRF.
  const e2e = !!useAuthStore((state) => state.me)?.e2eEnabled;

  const turnOnUnlock = async () => {
    setEnabling(true);
    try {
      const updated = await enablePasskeyUnlock();
      setPasskeys((rows) => rows?.map((row) => (row.id === updated.id ? updated : row)) || null);
      message.success(t("nowOpensYourVaultToo", { name: updated.name }));
    } catch (err) {
      if (!isCancelled(err)) message.error(errorText(err, t("couldNotSetUpUnlock")));
    } finally {
      setEnabling(false);
    }
  };

  const load = useCallback(async () => {
    try {
      setPasskeys(await fetcherGet("/api/auth/passkeys"));
    } catch (err) {
      setPasskeys([]);
      message.error(errorText(err, t("couldNotLoadYourPasskeys")));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const rename = (passkey: PasskeyRow) => {
    let next = passkey.name;
    Modal.confirm({
      title: t("renamePasskey"),
      icon: null,
      content: (
        <Input
          defaultValue={passkey.name}
          maxLength={100}
          autoFocus
          aria-label={t("passkeyName")}
          onChange={(event) => {
            next = event.target.value;
          }}
        />
      ),
      okText: t("save"),
      onOk: async () => {
        try {
          const { data } = await axios.patch(`/api/auth/passkeys/${passkey.id}`, { name: next });
          setPasskeys((rows) => rows?.map((row) => (row.id === passkey.id ? data : row)) || null);
        } catch (err) {
          message.error(errorText(err, t("couldNotRenameThePasskey")));
        }
      },
    });
  };

  const remove = (passkey: PasskeyRow) => {
    Modal.confirm({
      title: t("remove", { name: passkey.name }),
      content:
        t("youWontBeAbleTo"),
      okText: t("remove2"),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await fetcherDelete(`/api/auth/passkeys/${passkey.id}`);
          setPasskeys((rows) => rows?.filter((row) => row.id !== passkey.id) || null);
        } catch (err) {
          message.error(errorText(err, t("couldNotRemoveThePasskey")));
        }
      },
    });
  };

  return (
    <section className="security-section">
      <div className="security-section-head">
        <h2>{t("passkeys")}</h2>
        {supported && passkeys && passkeys.length > 0 && (
          <Button icon={<PlusOutlined />} onClick={() => setAdding(true)}>
            {t("addAPasskey")}
          </Button>
        )}
      </div>
      <p className="security-section-note">
        {t("signInWithYourFace")}
      </p>

      {!passkeys ? (
        <div className="security-loading">
          <Spin />
        </div>
      ) : passkeys.length === 0 ? (
        <div className="manage-list">
          <div className="manage-row">
            <span className="manage-icon">
              <KeyOutlined />
            </span>
            <div className="manage-main">
              <strong>{t("noPasskeysYet")}</strong>
              <span>
                {supported
                  ? t("addOneForThisDevice")
                  : t("thisBrowserDoesntSupportPasskeys")}
              </span>
            </div>
            <div className="manage-actions">
              {supported && (
                <Button type="primary" onClick={() => setAdding(true)}>
                  {t("addAPasskey")}
                </Button>
              )}
            </div>
          </div>
        </div>
      ) : (
        <ul className="manage-list">
          {passkeys.map((passkey) => (
            <li key={passkey.id} className="manage-row">
              <span className="manage-icon">
                <KeyOutlined />
              </span>
              <div className="manage-main">
                <strong>
                  {passkey.name}{" "}
                  {passkey.synced ? <Tag color="purple">{t("synced")}</Tag> : <Tag>{t("thisDeviceOnly")}</Tag>}
                  {e2e && passkey.unlocksVault && <Tag color="green">{t("unlocksVault")}</Tag>}
                </strong>
                <span>
                  {t("addedOn", { date: dayjsExtra(passkey.createdAt).format("ll") })}
                  {passkey.lastUsedAt
                    ? t("lastUsed", { value: dayjsExtra(passkey.lastUsedAt).fromNow() })
                    : t("notUsedYet")}
                </span>
              </div>
              <div className="manage-actions">
                {e2e && !passkey.unlocksVault && supported && (
                  <Button size="small" loading={enabling} onClick={turnOnUnlock}>
                    {t("useToUnlock")}
                  </Button>
                )}
                <Button size="small" onClick={() => rename(passkey)}>
                  {t("rename")}
                </Button>
                <Button size="small" danger onClick={() => remove(passkey)}>
                  {t("remove2")}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <AddPasskeyModal
        open={adding}
        onClose={(added) => {
          setAdding(false);
          if (added) {
            setPasskeys((rows) => [...(rows || []), added]);
            message.success(
              e2e
                ? t("passkeyAddedToOpenYour")
                : t("passkeyAddedNextTimeChoose")
            );
          }
        }}
      />
    </section>
  );
};

export default PasskeysSection;
