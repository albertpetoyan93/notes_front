import { DeleteOutlined, UserAddOutlined } from "@ant-design/icons";
import {
  Button,
  Empty,
  Form,
  Input,
  List,
  Modal,
  Select,
  Space,
  Tag,
  Typography,
  message,
} from "antd";
import { useEffect, useRef, useState } from "react";
import { CollectionItem, useNoteStore } from "../../store/noteStore";
import { isPlanLimit, planAllows } from "../../store/billingStore";
import { moveToCompanyText } from "../../utils/ownership";
import i18n from "../../i18n";

const t = i18n.getFixedT(null, "items");

const { Text } = Typography;

/**
 * Ask, then delete a collection. Deleting drops its sharing for good. A company
 * collection is refused while it is the only company collection of an item; the
 * server's reason is shown.
 */
export const confirmDeleteCollection = ({
  collection,
  inCompany,
  onDeleted,
}: {
  collection: { id: number; name: string };
  inCompany: boolean;
  onDeleted: () => void;
}) =>
  Modal.confirm({
    title: t("delete2", { name: collection.name }),
    content: inCompany
      ? t("everyoneLosesAccessThroughThis")
      : t("notesInThisCollectionStay"),
    okText: t("delete"),
    okButtonProps: { danger: true },
    onOk: async () => {
      try {
        await useNoteStore.getState().deleteCollection(collection.id);
      } catch (error: any) {
        message.error(error?.message || t("couldNotDeleteTheCollection"));
        return;
      }
      message.success(t("collectionDeleted"));
      onDeleted();
    },
  });

interface CollectionDialogsProps {
  mode: "create" | "rename" | "add" | "share" | null;
  collection?: CollectionItem | null;
  /** Set when the collection belongs to this company: adding moves the items into it. */
  companyName?: string | null;
  /** Set for a company collection, so a rename finds its (possibly encrypted) name. */
  companyId?: number | null;
  onClose: () => void;
  onChanged: () => void;
}

const CollectionDialogs = ({
  mode,
  collection,
  companyName,
  companyId,
  onClose,
  onChanged,
}: CollectionDialogsProps) => {
  const {
    createCollection,
    renameCollection,
    availableCollectionNotes,
    addNotesToCollection,
    searchUsers,
    shareCollection,
    getCollectionShares,
    revokeCollectionShare,
  } = useNoteStore();
  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);
  const [noteOptions, setNoteOptions] = useState<{ value: number; label: string }[]>([]);
  const [shares, setShares] = useState<any[]>([]);
  const [userOptions, setUserOptions] = useState<
    { value: string; label: string; name: string; email: string }[]
  >([]);
  const searchTimer = useRef<number>();

  useEffect(() => {
    if (mode === "rename" && collection) {
      form.setFieldsValue({ name: collection.name });
    }
    if (mode === "create") {
      form.resetFields();
    }
    if (mode === "add" && collection) {
      form.resetFields();
      availableCollectionNotes(collection.id)
        .then((notes) =>
          setNoteOptions(notes.map((note) => ({ value: note.id, label: note.title })))
        )
        .catch(() => setNoteOptions([]));
    }
    if (mode === "share" && collection) {
      form.setFieldsValue({ permission: "view", identifiers: [], expiresIn: "never" });
      getCollectionShares(collection.id)
        .then(setShares)
        .catch(() => setShares([]));
    }
  }, [mode, collection?.id]);

  const handleUserSearch = (value: string) => {
    window.clearTimeout(searchTimer.current);
    const query = value.trim();
    if (query.length < 2) {
      setUserOptions([]);
      return;
    }
    searchTimer.current = window.setTimeout(async () => {
      try {
        const users = await searchUsers(query);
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

  const handleName = async () => {
    const values = await form.validateFields();
    setSubmitting(true);
    try {
      if (mode === "create") {
        await createCollection(values.name);
        message.success(t("collectionCreated"));
      } else if (collection) {
        await renameCollection(collection.id, values.name, companyId);
        message.success(t("collectionRenamed"));
      }
      onChanged();
      onClose();
    } catch (error: any) {
      if (isPlanLimit(error)) return;
      message.error(error?.message || t("couldNotSaveCollection"));
    } finally {
      setSubmitting(false);
    }
  };

  // Your items added to a company collection become the company's: asked once for all of them.
  const confirmMove = (name: string) =>
    new Promise<boolean>((resolve) =>
      Modal.confirm({
        title: moveToCompanyText(name),
        okText: t("move"),
        onOk: () => resolve(true),
        onCancel: () => resolve(false),
      })
    );

  const handleAdd = async () => {
    if (!collection) return;
    const values = await form.validateFields();
    if (companyName && !(await confirmMove(companyName))) return;
    setSubmitting(true);
    try {
      const result = await addNotesToCollection(collection.id, values.noteIds);
      message.success(
        result.added === 1 ? t("noteAdded") : t("addedNotes", { added: result.added })
      );
      onChanged();
      onClose();
    } catch (error: any) {
      message.error(error?.message || t("couldNotAddNotes"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleShare = async () => {
    if (!collection) return;
    const values = await form.validateFields();
    setSubmitting(true);
    try {
      const result = await shareCollection(
        collection.id,
        values.identifiers,
        values.permission,
        values.expiresIn
      );
      if (result.shared?.length) {
        message.success(t("collectionShared"));
        onChanged();
        onClose();
        return;
      }
      if (result.failed?.length) {
        message.error(result.failed.map((item: any) => item.message).join("\n"));
      }
    } catch (error: any) {
      if (isPlanLimit(error)) return;
      const failed = error?.failed as { message: string }[] | undefined;
      message.error(
        failed?.map((item) => item.message).join("\n") ||
          error?.message ||
          t("couldNotShareCollection")
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevoke = async (userId: number) => {
    if (!collection) return;
    await revokeCollectionShare(collection.id, userId);
    message.success(t("accessRevoked"));
    setShares(await getCollectionShares(collection.id));
  };

  return (
    <>
      <Modal
        title={mode === "rename" ? t("renameCollection") : t("newCollection")}
        open={mode === "create" || mode === "rename"}
        onCancel={onClose}
        onOk={handleName}
        confirmLoading={submitting}
        destroyOnClose
      >
        <Form form={form} layout="vertical">
          <Form.Item
            name="name"
            label={t("name")}
            rules={[{ required: true, message: t("enterAName") }]}
          >
            <Input placeholder={t("collectionName")} maxLength={100} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={t("addNotesTo", { value: collection?.name || "" })}
        open={mode === "add"}
        onCancel={onClose}
        onOk={handleAdd}
        confirmLoading={submitting}
        destroyOnClose
      >
        <Form form={form} layout="vertical">
          <Form.Item
            name="noteIds"
            label={t("notesYouOwn")}
            rules={[{ required: true, message: t("chooseAtLeastOneNote") }]}
          >
            <Select
              mode="multiple"
              options={noteOptions}
              placeholder={t("chooseExistingNotes")}
              optionFilterProp="label"
            />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={t("share", { value: collection?.name || "" })}
        open={mode === "share"}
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
            rules={[{ required: true, type: "array", min: 1, message: t("addAUser") }]}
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
                  <span style={{ fontSize: 12, opacity: 0.7 }}>{option.data.email}</span>
                </div>
              )}
              placeholder={t("theirFullEmailOrUsername")}
              suffixIcon={<UserAddOutlined />}
              popupMatchSelectWidth={false}
              dropdownStyle={{ minWidth: 320 }}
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
          <Button type="primary" htmlType="submit" loading={submitting} block>
            {t("share2")}
          </Button>
        </Form>
        <Text strong style={{ display: "block", margin: "16px 0 8px" }}>
          {t("peopleWithAccess", { total: shares.length })}
        </Text>
        <List
          dataSource={shares}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("notSharedYet")} /> }}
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
                title={share.sharedWith?.fullName || share.sharedWith?.username}
                description={
                  <Space>
                    <Text type="secondary">{share.sharedWith?.email}</Text>
                    <Tag>{share.permission}</Tag>
                  </Space>
                }
              />
            </List.Item>
          )}
        />
      </Modal>
    </>
  );
};

export default CollectionDialogs;
