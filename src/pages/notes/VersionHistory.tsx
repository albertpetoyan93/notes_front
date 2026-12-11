import {
  EyeInvisibleOutlined,
  EyeOutlined,
  LeftOutlined,
  RollbackOutlined,
} from "@ant-design/icons";
import { Button, Empty, Modal, Spin, Tag, Tooltip, message } from "antd";
import { useCallback, useEffect, useState } from "react";
import { fetcherGet } from "../../configs/axios";
import { useNoteStore, type Note } from "../../store/noteStore";
import { canOpenVersion, openVersions } from "../../utils/vaultItems";
import dayjsExtra from "../../utils/dayjs";
import { categoryLabel } from "../../utils/noteCategory";
import { isSecretField, maskValue, noteBody, noteFields, type NoteField } from "../../utils/noteFields";
import "./VersionHistory.scss";
import i18n from "../../i18n";
import { changeLabel, fieldLabel } from "../../i18n/fieldLabel";

const t = i18n.getFixedT(null, "items");

interface VersionRow {
  id: number;
  createdAt: string;
  title: string;
  changes: string[];
  current: boolean;
  changedBy: { id: number; name: string } | null;
}

interface VersionDetail extends Omit<VersionRow, "current"> {
  category: string;
  tags: string[];
  content: Note["content"];
}

const when = (value: string) => dayjsExtra(value);

// Every saved state of an item, and a way to put an older one back.
const VersionHistory = ({
  note,
  onRestored,
}: {
  note: Note;
  onRestored: () => void;
}) => {
  const [versions, setVersions] = useState<VersionRow[] | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<VersionDetail | null>(null);
  const [loadingId, setLoadingId] = useState<number | null>(null);
  const [shown, setShown] = useState<Set<number>>(new Set());

  const load = useCallback(async () => {
    try {
      // End-to-end items: the versions arrive sealed and are opened here.
      setVersions(await openVersions(note, await fetcherGet(`/api/notes/${note.id}/versions`)));
      setError("");
    } catch (loadError: any) {
      setError(loadError?.message || t("couldNotLoadTheHistory"));
    }
  }, [note]);

  useEffect(() => {
    load();
  }, [load]);

  const openVersion = async (row: VersionRow) => {
    // A version that couldn't be opened here (or an old readable one) has nothing to show or restore.
    if (!canOpenVersion(row as never)) {
      message.error(t("thisVersionCantBeOpened"));
      return;
    }
    setLoadingId(row.id);
    try {
      // Versions are sealed: opened with the list already.
      setOpen(row as unknown as VersionDetail);
      setShown(new Set());
    } catch (openError: any) {
      message.error(openError?.message || t("couldNotOpenThatVersion"));
    } finally {
      setLoadingId(null);
    }
  };

  const restore = (version: VersionDetail) =>
    Modal.confirm({
      title: t("restoreThisVersion"),
      content: t("goesBackToHowIt", { title: note.title, value: when(version.createdAt).format(
        "D MMM YYYY, HH:mm"
      ) }),
      okText: t("restore"),
      onOk: async () => {
        try {
          // Saved like an edit, sealed here: the server can't read the version.
          await useNoteStore.getState().updateNote(note.id, {
            title: version.title,
            content: version.content,
            tags: version.tags,
            category: version.category as Note["category"],
          });
          message.success(t("versionRestored"));
          setOpen(null);
          await load();
          onRestored();
        } catch (restoreError: any) {
          message.error(restoreError?.message || t("couldNotRestoreThatVersion"));
        }
      },
    });

  if (error) return <p className="version-error">{error}</p>;
  if (!versions) {
    return (
      <div className="version-loading">
        <Spin />
      </div>
    );
  }

  if (open) {
    const current = versions.find((row) => row.current);
    const isCurrent = current?.id === open.id;
    const fields = noteFields({ content: open.content }).filter((field) => field.value.trim());
    const now = noteFields(note);
    const changed = (field: NoteField) =>
      !now.some((item) => item.label === field.label && item.value === field.value);
    const body = noteBody({ content: open.content });

    return (
      <div className="version-detail">
        <Button type="text" icon={<LeftOutlined />} onClick={() => setOpen(null)}>
          {t("allVersions")}
        </Button>
        <div className="version-detail-head">
          <strong>{when(open.createdAt).format("D MMM YYYY, HH:mm")}</strong>
          <span>
            {open.changedBy ? t("savedBy", { name: open.changedBy.name }) : t("beforeHistoryWasKept")}
            {isCurrent ? t("currentVersion") : ""}
          </span>
        </div>

        <dl className="version-fields">
          <div className={open.title !== note.title ? "is-changed" : undefined}>
            <dt>{t("name")}</dt>
            <dd>{open.title}</dd>
          </div>
          {fields.map((field, index) => {
            const secret = isSecretField(field.label);
            const hidden = secret && !shown.has(index);
            return (
              <div key={`${field.label}-${index}`} className={changed(field) ? "is-changed" : undefined}>
                <dt>{fieldLabel(field.label)}</dt>
                <dd className={secret ? "mono" : undefined}>
                  {hidden ? maskValue(field, field.value) : field.value}
                  {secret && (
                    <Tooltip title={hidden ? t("show2") : t("hide2")}>
                      <Button
                        type="text"
                        size="small"
                        className="icon-btn"
                        aria-label={hidden ? t("show", { label: fieldLabel(field.label) }) : t("hide", { label: fieldLabel(field.label) })}
                        icon={hidden ? <EyeOutlined /> : <EyeInvisibleOutlined />}
                        onClick={() =>
                          setShown((set) => {
                            const next = new Set(set);
                            if (next.has(index)) next.delete(index);
                            else next.add(index);
                            return next;
                          })
                        }
                      />
                    </Tooltip>
                  )}
                </dd>
              </div>
            );
          })}
          {body && (
            <div className={body !== noteBody(note) ? "is-changed" : undefined}>
              <dt>{t("notes")}</dt>
              <dd className="version-body">{body}</dd>
            </div>
          )}
          <div>
            <dt>{t("category")}</dt>
            <dd>{categoryLabel(open.category)}</dd>
          </div>
          {(open.tags || []).length > 0 && (
            <div>
              <dt>{t("tags")}</dt>
              <dd>{open.tags.map((tag) => `#${tag}`).join(" ")}</dd>
            </div>
          )}
        </dl>
        <p className="version-legend">
          <span className="version-swatch" />{" "}{t("differentFromTheItemNow")}
        </p>

        {!isCurrent && (
          <Button type="primary" icon={<RollbackOutlined />} onClick={() => restore(open)} block>
            {t("restoreThisVersion2")}
          </Button>
        )}
      </div>
    );
  }

  if (!versions.length) {
    return (
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description={t("noSavedVersionsYetEach")}
      />
    );
  }

  return (
    <div className="version-history">
      <p className="version-intro">
        {t("eachSaveIsKeptHere")}
      </p>
      <ol className="version-list">
        {versions.map((row) => (
          <li key={row.id}>
            <button
              type="button"
              className="version-row"
              onClick={() => openVersion(row)}
              disabled={loadingId !== null}
            >
              <span className="version-dot" aria-hidden="true" />
              <span className="version-main">
                <span className="version-when">
                  <Tooltip title={when(row.createdAt).format("D MMM YYYY, HH:mm")}>
                    <strong>{when(row.createdAt).fromNow()}</strong>
                  </Tooltip>
                  {row.current && <Tag color="purple">{t("current")}</Tag>}
                </span>
                <span className="version-who">
                  {row.changedBy ? row.changedBy.name : t("beforeHistoryWasKept")}
                </span>
                {row.changes.length > 0 && (
                  <span className="version-changes">
                    {row.changes.map((change) => (
                      <span key={change} className="version-change">
                        {changeLabel(change)}
                      </span>
                    ))}
                  </span>
                )}
              </span>
              {loadingId === row.id && <Spin size="small" />}
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
};

export default VersionHistory;
