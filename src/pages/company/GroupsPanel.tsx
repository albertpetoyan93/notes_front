import { ApartmentOutlined, CheckOutlined, CloseOutlined, MoreOutlined, PlusOutlined, UserAddOutlined } from "@ant-design/icons";
import { Button, Dropdown, Empty, Input, Modal, Select, Spin, Tag, Tooltip, message } from "antd";
import { useCallback, useEffect, useState } from "react";
import axios from "../../configs/axios";
import { runKeyTasks } from "../../utils/vaultItems";
import type { CompanyCollection } from "./CompanyPage";
import i18n from "../../i18n";
import { plural } from "../../i18n/count";

const t = i18n.getFixedT(null, "company");

interface Person {
  userId: number;
  email: string;
  name: string;
}

interface ManagedGroup {
  id: number;
  name: string;
  members: Person[];
  collections: { collectionId: number; permission: "view" | "edit" }[];
  requests: (Person & { id: number; note: string | null; createdAt: string })[];
}

interface DirectoryGroup {
  id: number;
  name: string;
  members: number;
  isMember: boolean;
  requested: boolean;
}

type Groups = { manager: true; groups: ManagedGroup[] } | { manager: false; groups: DirectoryGroup[] };

interface MemberRow {
  userId?: number | null;
  email: string;
  status: string;
}

/**
 * Company groups. Owners and admins make groups, add members and share collections with
 * them; members see the groups and ask to join one. Access changes need the collection
 * key handed over or replaced, which this browser does right after (runKeyTasks).
 */
const GroupsPanel = ({
  companyId,
  companyName,
  members,
  collections,
  onChanged,
}: {
  companyId: number;
  companyName: string;
  members: MemberRow[];
  collections: CompanyCollection[];
  onChanged: () => Promise<void> | void;
}) => {
  const [data, setData] = useState<Groups | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [adding, setAdding] = useState<Record<number, number[]>>({});
  const [sharing, setSharing] = useState<Record<number, { collectionId?: number; permission: "view" | "edit" }>>({});
  const [asking, setAsking] = useState<DirectoryGroup | null>(null);
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    try {
      setData((await axios.get(`/api/companies/${companyId}/groups`)).data);
    } catch (error: any) {
      message.error(error?.message || t("couldNotLoadGroups"));
    }
  }, [companyId]);

  useEffect(() => {
    load();
  }, [load]);

  /** Run a change; access changes then hand over or replace keys in this browser. */
  const act = async (key: string, action: () => Promise<unknown>, done: string, keys = false) => {
    setBusy(key);
    try {
      await action();
      if (keys) await runKeyTasks().catch(() => undefined);
      message.success(done);
      await load();
      await onChanged();
      return true;
    } catch (error: any) {
      message.error(error?.message || t("somethingWentWrong"));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const collectionLabel = (id: number) => collections.find((item) => item.id === id)?.name || "A collection";

  const create = async () => {
    const ok = await act("create", () => axios.post(`/api/companies/${companyId}/groups`, { name }), t("groupCreated"));
    if (ok) {
      setName("");
      setCreating(false);
    }
  };

  const rename = (group: ManagedGroup) => {
    let next = group.name;
    Modal.confirm({
      title: t("renameGroup"),
      icon: null,
      content: <Input defaultValue={group.name} maxLength={80} onChange={(event) => (next = event.target.value)} />,
      okText: t("save"),
      onOk: () => act(`rename-${group.id}`, () => axios.put(`/api/companies/${companyId}/groups/${group.id}`, { name: next }), t("groupRenamed")),
    });
  };

  const remove = (group: ManagedGroup) =>
    Modal.confirm({
      title: t("delete2", { name: group.name }),
      content: t("itsMembersLoseTheCollections"),
      okText: t("delete"),
      okButtonProps: { danger: true },
      onOk: () => act(`delete-${group.id}`, () => axios.delete(`/api/companies/${companyId}/groups/${group.id}`), t("groupDeleted"), true),
    });

  if (!data) {
    return (
      <div className="manage-empty">
        <Spin />
      </div>
    );
  }

  if (!data.manager) {
    return (
      <>
        <div className="manage-head">
          <div>
            <h1 className="display-font">{t("groups")}</h1>
            <p>
              {t("groupsInShareCollectionsWith", { companyName })}
            </p>
          </div>
        </div>
        {data.groups.length === 0 ? (
          <div className="manage-empty">{t("noGroupsYet")}</div>
        ) : (
          <ul className="manage-list">
            {data.groups.map((group) => (
              <li key={group.id} className="manage-row">
                <span className="manage-icon">
                  <ApartmentOutlined />
                </span>
                <div className="manage-main">
                  <strong>
                    {group.name} {group.isMember && <Tag color="green">{t("youreInIt")}</Tag>}
                  </strong>
                  <span>{plural(group.members, "member")}</span>
                </div>
                <div className="manage-actions">
                  {!group.isMember &&
                    (group.requested ? (
                      <>
                        <Tag>{t("askedToJoin")}</Tag>
                        <Button
                          size="small"
                          loading={busy === `cancel-${group.id}`}
                          onClick={() =>
                            act(`cancel-${group.id}`, () => axios.delete(`/api/companies/${companyId}/groups/${group.id}/request`), t("requestCancelled"))
                          }
                        >
                          {t("cancel")}
                        </Button>
                      </>
                    ) : (
                      <Button
                        size="small"
                        onClick={() => {
                          setNote("");
                          setAsking(group);
                        }}
                      >
                        {t("askToJoin")}
                      </Button>
                    ))}
                </div>
              </li>
            ))}
          </ul>
        )}
        <Modal
          title={asking ? t("askToJoin2", { name: asking.name }) : t("askToJoin")}
          open={!!asking}
          okText={t("sendRequest")}
          confirmLoading={!!asking && busy === `ask-${asking.id}`}
          onCancel={() => setAsking(null)}
          onOk={async () => {
            if (!asking) return;
            const ok = await act(
              `ask-${asking.id}`,
              () => axios.post(`/api/companies/${companyId}/groups/${asking.id}/request`, { note }),
              t("requestSentTheCompanysOwners")
            );
            if (ok) setAsking(null);
          }}
          destroyOnClose
        >
          <Input.TextArea
            autoFocus
            maxLength={500}
            rows={3}
            placeholder={t("whyYouNeedItOptional")}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </Modal>
      </>
    );
  }

  const active = members.filter((member) => member.status === "active" && member.userId);
  const openRequests = data.groups.reduce((sum, group) => sum + group.requests.length, 0);

  return (
    <>
      <div className="manage-head">
        <div>
          <h1 className="display-font">{t("groups")}</h1>
          <p>
            {t("shareCollectionsWithAGroup")}
            {openRequests ? t("requestsWaiting", { what: plural(openRequests, "request") }) : ""}
          </p>
        </div>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>
          {t("newGroup")}
        </Button>
      </div>

      {data.groups.length === 0 ? (
        <div className="manage-card">
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("noGroupsYetMakeOne2")} />
        </div>
      ) : (
        <div className="groups-list">
          {data.groups.map((group) => {
            const inGroup = new Set(group.members.map((person) => person.userId));
            const candidates = active.filter((member) => !inGroup.has(member.userId as number));
            const shared = new Set(group.collections.map((item) => item.collectionId));
            const shareable = collections.filter((item) => !shared.has(item.id));
            const share = sharing[group.id] || { permission: "view" as const };
            return (
              <section key={group.id} className="manage-card group-card">
                <div className="group-card-head">
                  <span className="manage-icon">
                    <ApartmentOutlined />
                  </span>
                  <div className="manage-main">
                    <strong>{group.name}</strong>
                    <span>
                      {plural(group.members.length, "member")} · {plural(group.collections.length, "collection")}
                    </span>
                  </div>
                  <Dropdown
                    trigger={["click"]}
                    menu={{
                      items: [
                        { key: "rename", label: t("rename"), onClick: () => rename(group) },
                        { key: "delete", label: t("delete"), danger: true, onClick: () => remove(group) },
                      ],
                    }}
                  >
                    <Button type="text" className="icon-btn" icon={<MoreOutlined />} aria-label={t("options2", { name: group.name })} />
                  </Dropdown>
                </div>

                {group.requests.length > 0 && (
                  <div className="group-block">
                    <h3>{t("askingToJoin")}</h3>
                    {group.requests.map((request) => (
                      <div key={request.id} className="group-line">
                        <div className="group-line-text">
                          <span>{request.name || request.email}</span>
                          {request.note && <small>{request.note}</small>}
                        </div>
                        <Button
                          size="small"
                          icon={<CloseOutlined />}
                          loading={busy === `decline-${request.id}`}
                          onClick={() =>
                            act(`decline-${request.id}`, () => axios.post(`/api/companies/${companyId}/group-requests/${request.id}/decline`, {}), t("declined"))
                          }
                        >
                          {t("decline")}
                        </Button>
                        <Button
                          size="small"
                          type="primary"
                          icon={<CheckOutlined />}
                          loading={busy === `approve-${request.id}`}
                          onClick={() =>
                            act(
                              `approve-${request.id}`,
                              () => axios.post(`/api/companies/${companyId}/group-requests/${request.id}/approve`, {}),
                              `${request.name || request.email} joined ${group.name}`,
                              true
                            )
                          }
                        >
                          {t("approve")}
                        </Button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="group-block">
                  <h3>{t("members")}</h3>
                  {group.members.length === 0 && <p className="group-empty">{t("nobodyYet")}</p>}
                  {group.members.map((person) => (
                    <div key={person.userId} className="group-line">
                      <div className="group-line-text">
                        <span>{person.name || person.email}</span>
                        {person.name && <small>{person.email}</small>}
                      </div>
                      <Tooltip title={t("takeOutOfTheGroup")}>
                        <Button
                          size="small"
                          type="text"
                          danger
                          loading={busy === `out-${group.id}-${person.userId}`}
                          onClick={() =>
                            act(
                              `out-${group.id}-${person.userId}`,
                              () => axios.delete(`/api/companies/${companyId}/groups/${group.id}/members/${person.userId}`),
                              t("takenOutOfTheGroup"),
                              true
                            )
                          }
                        >
                          {t("remove2")}
                        </Button>
                      </Tooltip>
                    </div>
                  ))}
                  {candidates.length > 0 && (
                    <div className="group-add">
                      <Select
                        mode="multiple"
                        placeholder={t("addMembers")}
                        value={adding[group.id] || []}
                        onChange={(value) => setAdding((current) => ({ ...current, [group.id]: value }))}
                        options={candidates.map((member) => ({ value: member.userId as number, label: member.email }))}
                        optionFilterProp="label"
                      />
                      <Button
                        icon={<UserAddOutlined />}
                        disabled={!(adding[group.id] || []).length}
                        loading={busy === `add-${group.id}`}
                        onClick={async () => {
                          const ok = await act(
                            `add-${group.id}`,
                            () => axios.post(`/api/companies/${companyId}/groups/${group.id}/members`, { userIds: adding[group.id] }),
                            t("addedToTheGroup"),
                            true
                          );
                          if (ok) setAdding((current) => ({ ...current, [group.id]: [] }));
                        }}
                      >
                        {t("add")}
                      </Button>
                    </div>
                  )}
                </div>

                <div className="group-block">
                  <h3>{t("collections")}</h3>
                  {group.collections.length === 0 && <p className="group-empty">{t("noneSharedWithThisGroup")}</p>}
                  {group.collections.map((item) => (
                    <div key={item.collectionId} className="group-line">
                      <div className="group-line-text">
                        <span>{collectionLabel(item.collectionId)}</span>
                      </div>
                      <Select
                        size="small"
                        aria-label={t("permission")}
                        value={item.permission}
                        disabled={busy === `perm-${group.id}-${item.collectionId}`}
                        onChange={(permission) =>
                          act(
                            `perm-${group.id}-${item.collectionId}`,
                            () =>
                              axios.post(`/api/companies/${companyId}/collections/${item.collectionId}/groups`, {
                                groupId: group.id,
                                permission,
                              }),
                            t("permissionChanged")
                          )
                        }
                        options={[
                          { value: "view", label: t("canView2") },
                          { value: "edit", label: t("canEdit2") },
                        ]}
                        popupMatchSelectWidth={false}
                      />
                      <Button
                        size="small"
                        type="text"
                        danger
                        loading={busy === `unshare-${group.id}-${item.collectionId}`}
                        onClick={() =>
                          act(
                            `unshare-${group.id}-${item.collectionId}`,
                            () => axios.delete(`/api/companies/${companyId}/collections/${item.collectionId}/groups/${group.id}`),
                            t("collectionRemovedFromTheGroup"),
                            true
                          )
                        }
                      >
                        {t("remove2")}
                      </Button>
                    </div>
                  ))}
                  {shareable.length > 0 && (
                    <div className="group-add">
                      <Select
                        placeholder={t("shareACollection")}
                        value={share.collectionId}
                        onChange={(collectionId) =>
                          setSharing((current) => ({ ...current, [group.id]: { ...share, collectionId } }))
                        }
                        options={shareable.map((item) => ({ value: item.id, label: item.name }))}
                        optionFilterProp="label"
                        showSearch
                      />
                      <Select
                        aria-label={t("permission")}
                        value={share.permission}
                        onChange={(permission) => setSharing((current) => ({ ...current, [group.id]: { ...share, permission } }))}
                        options={[
                          { value: "view", label: t("canView2") },
                          { value: "edit", label: t("canEdit2") },
                        ]}
                        popupMatchSelectWidth={false}
                      />
                      <Button
                        disabled={!share.collectionId}
                        loading={busy === `share-${group.id}`}
                        onClick={async () => {
                          const ok = await act(
                            `share-${group.id}`,
                            () =>
                              axios.post(`/api/companies/${companyId}/collections/${share.collectionId}/groups`, {
                                groupId: group.id,
                                permission: share.permission,
                              }),
                            t("sharedWithTheGroup"),
                            true
                          );
                          if (ok) setSharing((current) => ({ ...current, [group.id]: { permission: "view" } }));
                        }}
                      >
                        {t("share")}
                      </Button>
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      <Modal
        title={t("newGroup")}
        open={creating}
        okText={t("create")}
        confirmLoading={busy === "create"}
        onOk={create}
        onCancel={() => {
          setName("");
          setCreating(false);
        }}
        destroyOnClose
      >
        <Input
          autoFocus
          maxLength={80}
          placeholder={t("groupNameSuchAsEngineering")}
          value={name}
          onChange={(event) => setName(event.target.value)}
          onPressEnter={create}
        />
        <p className="group-modal-note">{t("groupNamesAreVisibleTo", { companyName })}</p>
      </Modal>
    </>
  );
};

export default GroupsPanel;
