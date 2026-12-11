import { message } from "antd";
import { useCallback, useState } from "react";
import {
  cancelClipboardClear,
  clearLabel,
  scheduleClipboardClear,
} from "../utils/clipboardClear";
import i18n from "../i18n";
import { fieldLabel } from "../i18n/fieldLabel";

const t = i18n.getFixedT(null, "items");

// Copy and show/hide state for note fields, keyed by a per-field string.
const useFieldClipboard = () => {
  const [copied, setCopied] = useState<Set<string>>(new Set());
  const [visible, setVisible] = useState<Set<string>>(new Set());

  // Secrets (passwords, codes, card numbers) are cleared from the clipboard
  // after the time set in Security settings.
  const copy = useCallback((text: string, key: string, label?: string, secret = false) => {
    navigator.clipboard.writeText(text).then(
      () => {
        const clearsIn = secret ? scheduleClipboardClear(text) : (cancelClipboardClear(), 0);
        setCopied((prev) => new Set(prev).add(key));
        window.setTimeout(() => {
          setCopied((prev) => {
            const next = new Set(prev);
            next.delete(key);
            return next;
          });
        }, 2000);
        message.success(
          clearsIn
            ? t("copiedClears", { label: label ? fieldLabel(label) : t("textWord"), time: clearLabel(clearsIn) })
            : t("copiedDone", { label: label ? fieldLabel(label) : t("textWord") }),
          clearsIn ? 2.5 : 1.5
        );
      },
      () => message.error(t("failedToCopyToClipboard"))
    );
  }, []);

  const toggleVisible = useCallback((key: string) => {
    setVisible((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  return {
    copy,
    toggleVisible,
    isCopied: (key: string) => copied.has(key),
    isVisible: (key: string) => visible.has(key),
  };
};

export type FieldClipboard = ReturnType<typeof useFieldClipboard>;
export default useFieldClipboard;
