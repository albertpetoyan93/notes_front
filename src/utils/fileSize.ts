import i18n from "../i18n";
import { formatNumber } from "../i18n/format";

const UNITS = { en: ["B", "KB", "MB", "GB"], fr: ["o", "Ko", "Mo", "Go"] };

/** A byte count as people read it: 12 KB, 3.4 MB, 1 GB; in French 12 Ko, 3,4 Mo, 1 Go. */
export const fileSize = (bytes: number) => {
  const french = i18n.language === "fr";
  const units = french ? UNITS.fr : UNITS.en;
  const show = (value: number, digits: number, unit: string) => {
    const rounded = Number(value.toFixed(digits));
    return `${french ? formatNumber(rounded, { maximumFractionDigits: digits }) : rounded} ${unit}`;
  };
  if (bytes < 1024) return `${bytes} ${units[0]}`;
  if (bytes < 1024 * 1024) return show(bytes / 1024, 0, units[1]);
  if (bytes < 1024 * 1024 * 1024) return show(bytes / 1024 / 1024, 1, units[2]);
  return show(bytes / 1024 / 1024 / 1024, 2, units[3]);
};
