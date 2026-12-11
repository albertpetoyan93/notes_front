import { Input, Modal, Segmented, message } from "antd";
import { useState } from "react";
import { useBillingStore, type BillingCompany, type DiscountRequestInput } from "../../../store/billingStore";
import i18n from "../../../i18n";

const t = i18n.getFixedT(null, "billing");

/** The owner asks for 50% off Team; 2keevo reviews it. */
const DiscountModal = ({
  company,
  onClose,
}: {
  company: BillingCompany | null;
  onClose: () => void;
}) => {
  const requestDiscount = useBillingStore((state) => state.requestDiscount);
  const [form, setForm] = useState<DiscountRequestInput>({
    kind: "nonprofit",
    organization: "",
    website: "",
    note: "",
  });
  const [saving, setSaving] = useState(false);

  const send = async () => {
    if (!company) return;
    if (!form.organization.trim()) {
      message.warning(t("enterTheOrganizationsName"));
      return;
    }
    setSaving(true);
    try {
      await requestDiscount(company.id, form);
      message.success(t("requestSentWellEmailYou"));
      setForm({ kind: "nonprofit", organization: "", website: "", note: "" });
      onClose();
    } catch (error: any) {
      message.error(error?.message || t("couldNotSendTheRequest"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={t("50OffTeamForNonprofits")}
      open={!!company}
      okText={t("sendRequest")}
      confirmLoading={saving}
      onOk={send}
      onCancel={onClose}
      destroyOnClose
    >
      <div className="billing-discount-form">
        <p className="billing-hint">
          {t("tellUsAbout")}{" "}{company?.name || t("theOrganization")}{t("onceApprovedTeamCostsHalf")}
        </p>
        <Segmented
          value={form.kind}
          onChange={(value) =>
            setForm({ ...form, kind: value as DiscountRequestInput["kind"] })
          }
          options={[
            { label: t("nonprofit"), value: "nonprofit" },
            { label: t("school"), value: "school" },
          ]}
        />
        <Input
          maxLength={200}
          placeholder={t("registeredNameOfTheOrganization")}
          value={form.organization}
          onChange={(event) =>
            setForm({ ...form, organization: event.target.value })
          }
        />
        <Input
          maxLength={255}
          placeholder={t("websiteLikeHttpsExampleOrg")}
          value={form.website}
          onChange={(event) =>
            setForm({ ...form, website: event.target.value })
          }
        />
        <Input.TextArea
          maxLength={2000}
          rows={3}
          placeholder={t("anythingThatHelpsUsCheck")}
          value={form.note}
          onChange={(event) => setForm({ ...form, note: event.target.value })}
        />
      </div>
    </Modal>
  );
};

export default DiscountModal;
