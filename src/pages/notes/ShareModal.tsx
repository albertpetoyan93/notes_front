import { DeleteOutlined, UserAddOutlined } from "@ant-design/icons";
import {
  Button,
  Empty,
  Form,
  List,
  Modal,
  Select,
  Space,
  Tag,
  Typography,
  message,
} from "antd";
import { useEffect, useRef, useState } from "react";
import { NoteShare, useNoteStore } from "../../store/noteStore";
import { isPlanLimit, planAllows } from "../../store/billingStore";
import i18n from "../../i18n";
import { formatDate } from "../../i18n/format";

const t = i18n.getFixedT(null, "items");

const { Text } = Typography;

function expiryLabel(expiresAt?: string | null) {
  if (!expiresAt) return t("noExpiry");
  const date = new Date(expiresAt);
  if (date.getTime() <= Date.now()) return t("expired");
  return t("expires", { value: formatDate(date) });
}

function expiryColor(expiresAt?: string | null) {
  if (!expiresAt) return "default";
  return new Date(expiresAt).getTime() <= Date.now() ? "red" : "gold";
}

interface ShareModalProps {
  visible: boolean;
  note: any;
  onClose: () => void;
}

const ShareModal = ({ visible, note, onClose }: ShareModalProps) => {
  const { shareNote, getNoteShares, revokeShare, searchUsers } = useNoteStore();
  const [form] = Form.useForm();
  const [shares, setShares] = useState<NoteShare[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [userOptions, setUserOptions] = useState<
    { value: string; label: string; name: string; email: string }[]
  >([]);
  const searchTimer = useRef<number>();

  const handleUserSearch = (value: string) => {
    window.clearTimeout(searchTimer.current);
    const query = value.trim();
    if (query.length < 2) {
      setUserOptions([]);
      return;
    }

    searchTimer.current = window.setTimeout(async () => {
      try {
        const users = await searchUsers(query, note?.collection?.companyId || undefined);
        setUserOptions(
          users.map((user) => ({
            value: user.email,
            label: user.email,
            name: user.fullName || user.username,
            email: user.email,
          }))
        );
      } catch {
        setUserOptions([]);
      }
    }, 300);
  };

  const loadShares = async () => {
    if (!note?.id) return;
    setLoading(true);
    try {
      const data = await getNoteShares(note.id);
      setShares(data);
    } catch (error: any) {
      message.error(error?.response?.data?.message || t("failedToLoadShares"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (visible && note?.id) {
      loadShares();
      form.resetFields();
    }
  }, [visible, note?.id]);

  const handleShare = async () => {
    try {
      const values = await form.validateFields();
      setSubmitting(true);
      const result = await shareNote(
        note.id,
        values.identifiers,
        values.permission,
        values.expiresIn
      );

      if (result.shared?.length) {
        message.success(
          result.shared.length === 1
            ? t("noteSharedSuccessfully")
            : t("sharedWithUsers", { total: result.shared.length })
        );
      }

      if (result.failed?.length) {
        message.warning({
          className: "share-message-left",
          content: (
            <div className="share-error-list">
              {result.failed.map((f) => (
                <div key={f.identifier}>{f.message}</div>
              ))}
            </div>
          ),
        });
      }

      if (result.shared?.length) {
        onClose();
        return;
      }

      form.resetFields(["identifiers"]);
      await loadShares();
    } catch (error: any) {
      if (error?.errorFields) return;

      // axios interceptor rejects with response.data directly
      const apiError = error?.response?.data || error;
      const failed = apiError?.failed as
        | { identifier: string; message: string }[]
        | undefined;

      if (isPlanLimit(apiError)) return;
      if (failed?.length) {
        message.error({
          className: "share-message-left",
          content: (
            <div className="share-error-list">
              {failed.map((f) => (
                <div key={f.identifier}>{f.message}</div>
              ))}
            </div>
          ),
        });
      } else {
        message.error(apiError?.message || t("failedToShareNote"));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevoke = async (userId: number) => {
    try {
      await revokeShare(note.id, userId);
      message.success(t("accessRevoked"));
      await loadShares();
    } catch (error: any) {
      message.error(error?.response?.data?.message || t("failedToRevokeShare"));
    }
  };

  return (
    <Modal
      title={t("share", { value: note?.title || t("noteWord") })}
      open={visible}
      onCancel={onClose}
      footer={null}
      destroyOnClose
    >
      <Form
        form={form}
        layout="vertical"
        initialValues={{ permission: "view", identifiers: [], expiresIn: "never" }}
        onFinish={handleShare}
      >
        <Form.Item
          name="identifiers"
          label={t("usersEmailOrUsername")}
          rules={[
            {
              required: true,
              type: "array",
              min: 1,
              message: t("addAtLeastOneEmail"),
            },
          ]}
          extra={
            note?.collection?.companyId
              ? t("onlyPeopleInThisCompany")
              : t("typeTheirFullEmailOr")
          }
        >
          <Select
            mode="multiple"
            showSearch
            filterOption={false}
            onSearch={handleUserSearch}
            options={userOptions}
            optionRender={(option) => (
              <div style={{ display: "flex", flexDirection: "column" }}>
                <span>{option.data.name}</span>
                <span style={{ fontSize: 12, opacity: 0.7 }}>
                  {option.data.email}
                </span>
              </div>
            )}
            popupMatchSelectWidth={false}
            dropdownStyle={{ minWidth: 320 }}
            placeholder={t("searchByEmailOrUsername")}
            suffixIcon={<UserAddOutlined />}
            notFoundContent={null}
          />
        </Form.Item>
        <Form.Item name="permission" label={t("permission")}>
          <Select
            options={[
              { value: "view", label: t("viewOnly") },
              { value: "edit", label: t("canEdit") },
            ]}
          />
        </Form.Item>
        <Form.Item name="expiresIn" label={t("accessExpires")}>
          <Select
            options={[
              { value: "never", label: t("never") },
              ...["1", "7", "30"].map((days) => ({
                value: days,
                label: `${t("inDays", { count: Number(days) })}${planAllows("shareExpiry") ? "" : t("premiumOnly")}`,
                disabled: !planAllows("shareExpiry"),
              })),
            ]}
          />
        </Form.Item>
        <Form.Item>
          <Button type="primary" htmlType="submit" loading={submitting} block>
            {t("share2")}
          </Button>
        </Form.Item>
      </Form>

      <Text strong style={{ display: "block", marginBottom: 8 }}>
        {t("peopleWithAccess", { total: shares.length })}
      </Text>
      <List
        loading={loading}
        locale={{
          emptyText: (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={t("notSharedWithAnyoneYet")}
            />
          ),
        }}
        dataSource={shares}
        renderItem={(share) => (
          <List.Item
            actions={[
              <Button
                key="revoke"
                type="text"
                danger
                icon={<DeleteOutlined />}
                onClick={() => handleRevoke(share.sharedWithUserId)}
              >
                {t("revoke")}
              </Button>,
            ]}
          >
            <List.Item.Meta
              title={
                share.sharedWith?.fullName ||
                share.sharedWith?.username ||
                t("user", { sharedWithUserId: share.sharedWithUserId })
              }
              description={
                <Space wrap>
                  <Text type="secondary">{share.sharedWith?.email}</Text>
                  <Tag color={share.permission === "edit" ? "blue" : "default"}>
                    {share.permission}
                  </Tag>
                  <Tag color={expiryColor(share.expiresAt)}>
                    {expiryLabel(share.expiresAt)}
                  </Tag>
                </Space>
              }
            />
          </List.Item>
        )}
      />
    </Modal>
  );
};

export default ShareModal;
