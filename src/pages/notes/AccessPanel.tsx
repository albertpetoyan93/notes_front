import {
  BankOutlined,
  CloseOutlined,
  CrownOutlined,
  EditOutlined,
  EyeOutlined,
  FolderOutlined,
  LinkOutlined,
  SettingOutlined,
  TeamOutlined,
  UserAddOutlined,
} from "@ant-design/icons";
import { Button, Empty, Modal, Spin, Tooltip, message } from "antd";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { fetcherDelete, fetcherGet } from "../../configs/axios";
import dayjsExtra from "../../utils/dayjs";
import { collectionName } from "../../utils/vaultItems";
import i18n from "../../i18n";
import { plural } from "../../i18n/count";

const t = i18n.getFixedT(null, "items");

type Route =
  | { type: "direct"; permission: "view" | "edit"; expiresAt: string | null }
  | {
      type: "collection";
      collectionId: number;
      collectionName: string;
      permission: "view" | "edit";
      expiresAt: string | null;
      collectionOwner?: boolean;
    }
  | {
      type: "company";
      collectionId: number;
      collectionName: string;
      permission: "view" | "edit";
      role: "owner" | "admin" | "member";
      everyone: boolean;
      /** Through one of their groups. */
      group?: boolean;
    };

interface Person {
  userId: number;
  name: string;
  email: string;
  routes: Route[];
}

interface AccessList {
  owner: { userId: number; name: string; email: string } | null;
  people: Person[];
  count: number;
  companyId: number | null;
}

const expiry = (expiresAt: string | null) =>
  expiresAt ? t("untilDate", { date: dayjsExtra(expiresAt).format("D MMM YYYY") }) : "";

const routeText = (route: Route) => {
  switch (route.type) {
    case "direct":
      return t("sharedWithThemDirectly", { value: expiry(route.expiresAt) });
    case "collection":
      return route.collectionOwner
        ? t("addedToTheirCollection", { value: collectionName(route.collectionId, route.collectionName) })
        : t("throughTheSharedCollection", { value: collectionName(route.collectionId, route.collectionName), value2: expiry(route.expiresAt) });
    case "company":
      if (route.role !== "member") {
        return t(route.role === "owner" ? "companyOwnerSeesEvery" : "companyAdminSeesEvery", { value: collectionName(route.collectionId, route.collectionName) });
      }
      return route.everyone
        ? t("sharedWithEveryone", { name: collectionName(route.collectionId, route.collectionName) })
        : route.group
          ? t("sharedWithTheirGroup", { name: collectionName(route.collectionId, route.collectionName) })
          : t("sharedWithThem", { name: collectionName(route.collectionId, route.collectionName) });
  }
};

interface ChipAction {
  label: string;
  danger?: boolean;
  onClick: () => void;
}

const shortDate = (value: string | null) => (value ? dayjsExtra(value).format("D MMM") : null);

// One way a person gets in, as a small chip.
const RouteChip = ({ route }: { route: Route }) => {
  const until = route.type !== "company" ? shortDate(route.expiresAt) : null;
  const icon =
    route.type === "direct" ? (
      <LinkOutlined />
    ) : route.type === "company" ? (
      <BankOutlined />
    ) : (
      <FolderOutlined />
    );
  const label =
    route.type === "direct"
      ? t("direct")
      : route.type === "collection"
        ? route.collectionName
        : route.role !== "member"
          ? route.role === "owner" ? t("companyOwner") : t("companyAdmin")
          : route.everyone
            ? t("collectionEveryone", { name: route.collectionName })
            : route.group
              ? t("collectionGroup", { name: route.collectionName })
              : route.collectionName;

  return (
    <span className={`access-chip is-${route.type}`}>
      <Tooltip title={routeText(route)}>
        <span className="access-chip-text">
          {icon}
          <span className="access-chip-label">{label}</span>
          {until && <span className="access-chip-until">{t("until", { until })}</span>}
        </span>
      </Tooltip>
    </span>
  );
};

// Everyone who can open an item, how they got access, and a way to take it away.
const AccessPanel = ({
  noteId,
  isOwner,
  onAddPeople,
  onChanged,
}: {
  noteId: number;
  isOwner: boolean;
  onAddPeople: () => void;
  onChanged: () => void;
}) => {
  const navigate = useNavigate();
  const [access, setAccess] = useState<AccessList | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setAccess(await fetcherGet(`/api/notes/${noteId}/access`));
      setError("");
    } catch (err: any) {
      setError(err?.message || t("couldNotLoadWhoHas"));
    }
  }, [noteId]);

  useEffect(() => {
    load();
  }, [load]);

  const revokeDirect = (person: Person) =>
    Modal.confirm({
      title: t("stopSharingWith", { name: person.name }),
      content: t("theyLoseThisItemAt"),
      okText: t("revoke"),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await fetcherDelete(`/api/notes/${noteId}/share/${person.userId}`);
          message.success(t("accessRevoked"));
          await load();
          onChanged();
        } catch (err: any) {
          message.error(err?.message || t("couldNotRevokeAccess"));
        }
      },
    });

  const revokeCollection = (person: Person, route: Extract<Route, { type: "collection" }>) =>
    Modal.confirm({
      title: t("removeFrom", { name: person.name, collectionName: route.collectionName }),
      content: t("theyLoseEveryItemIn", { collectionName: route.collectionName }),
      okText: t("removeFromCollection"),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await fetcherDelete(`/api/collections/${route.collectionId}/share/${person.userId}`);
          message.success(t("accessRevoked"));
          await load();
          onChanged();
        } catch (err: any) {
          message.error(err?.message || t("onlyTheCollectionsOwnerCan"));
        }
      },
    });

  const routeAction = (person: Person, route: Route): ChipAction | null => {
    if (route.type === "direct" && isOwner) {
      return {
        label: t("stopSharingWith2", { name: person.name }),
        danger: true,
        onClick: () => revokeDirect(person),
      };
    }
    if (route.type === "collection" && !route.collectionOwner && isOwner) {
      return {
        label: t("removeFrom2", { name: person.name, collectionName: route.collectionName }),
        danger: true,
        onClick: () => revokeCollection(person, route),
      };
    }
    if (route.type === "company" && access?.companyId) {
      return {
        label: t("manageInCompanySettings"),
        onClick: () => navigate(`/company/${access.companyId}?tab=collections`),
      };
    }
    return null;
  };

  if (error) return <p className="access-error">{error}</p>;
  if (!access) {
    return (
      <div className="access-loading">
        <Spin />
      </div>
    );
  }

  const ownerPerson = access.owner;

  return (
    <div className="access-panel">
      <div className="access-summary">
        <span className="access-summary-text">
          <TeamOutlined />
          {access.count === 0
            ? t("onlyTheOwner")
            : t("besidesOwner", { people: plural(access.count, "person") })}
        </span>
        {isOwner && !access.companyId && (
          <Button size="small" type="primary" icon={<UserAddOutlined />} onClick={onAddPeople}>
            {t("add")}
          </Button>
        )}
      </div>

      <ul className="access-list">
        {ownerPerson && (
          <li className="access-person">
            <span className="access-avatar is-owner">
              <CrownOutlined />
            </span>
            <div className="access-main">
              <div className="access-name">
                <strong>{ownerPerson.name}</strong>
                <span className="access-pill is-owner">{t("owner")}</span>
              </div>
              <span className="access-email">{ownerPerson.email}</span>
            </div>
          </li>
        )}
        {access.people.map((person) => {
          const canEdit = person.routes.some((route) => route.permission === "edit");
          const actions = person.routes
            .map((route) => routeAction(person, route))
            .filter((action): action is ChipAction => !!action)
            // Company routes all lead to the same settings page; show it once.
            .filter(
              (action, index, list) =>
                list.findIndex((item) => item.label === action.label) === index
            );
          return (
            <li key={person.userId} className="access-person">
              <span className="access-avatar">{person.name.charAt(0).toUpperCase()}</span>
              <div className="access-main">
                <div className="access-name">
                  <strong>{person.name}</strong>
                  <span className={`access-pill${canEdit ? " is-edit" : ""}`}>
                    {canEdit ? <EditOutlined /> : <EyeOutlined />}
                    {canEdit ? t("canEdit") : t("canView")}
                  </span>
                </div>
                <span className="access-email">{person.email}</span>
                <div className="access-routes">
                  {person.routes.map((route, index) => (
                    <RouteChip key={index} route={route} />
                  ))}
                </div>
              </div>
              {actions.length > 0 && (
                <div className="access-actions">
                  {actions.map((action) => (
                    <Tooltip key={action.label} title={action.label}>
                      <button
                        type="button"
                        className={`access-row-action${action.danger ? " is-danger" : ""}`}
                        aria-label={action.label}
                        onClick={action.onClick}
                      >
                        {action.danger ? <CloseOutlined /> : <SettingOutlined />}
                      </button>
                    </Tooltip>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {access.people.length === 0 && (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("notSharedWithAnyone")} />
      )}
    </div>
  );
};

export default AccessPanel;
