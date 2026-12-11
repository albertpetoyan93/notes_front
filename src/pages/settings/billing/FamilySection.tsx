import { Button, Input, Modal, Tag, message } from "antd";
import { useState } from "react";
import { useBillingStore, type FamilyInfo, type FamilyMemberRow } from "../../../store/billingStore";
import { useVaultStore } from "../../../store/vaultStore";
import { date, useBusy } from "./format";
import i18n from "../../../i18n";

const t = i18n.getFixedT(null, "billing");

/** The family this person runs: members, invitations and the family collection. */
const FamilySection = ({ family }: { family: FamilyInfo }) => {
  const { familyInvite, familyRemove, familyCollection } = useBillingStore();
  const refreshVault = useVaultStore((state) => state.refresh);
  const { busy, run } = useBusy();
  const [email, setEmail] = useState("");
  const organizer = family.organizer;
  if (!organizer) return null;

  const invite = () =>
    run(
      "invite",
      async () => {
        const result = await familyInvite(email.trim());
        setEmail("");
        if (!result.emailSent) message.info(t("inviteSavedTheyllSeeIt"));
      },
      t("invitationSent")
    );

  const remove = (member: FamilyMemberRow) =>
    Modal.confirm({
      title: member.status === "invited" ? t("cancelThisInvitation") : t("remove", { email: member.email }),
      content: member.status === "invited" ? undefined : t("theirVaultStaysTheirsThey"),
      okText: member.status === "invited" ? t("cancelInvitation") : t("remove2"),
      okButtonProps: { danger: true },
      onOk: () => run(`remove-${member.id}`, () => familyRemove(member.id)),
    });

  const status = (member: FamilyMemberRow) =>
    member.status === "invited"
      ? t("invitationExpires", { value: date(member.expiresAt) })
      : member.needsCollection
        ? t("joinedWaiting")
        : t("joinedHasAll");

  return (
    <section className="billing-section" aria-labelledby="billing-family">
      <div className="billing-section-head">
        <h2 id="billing-family" className="billing-label">
          {t("family")}
        </h2>
        <span className="billing-hint">
          {t("ofInvitedEachPersonKeeps", { total: organizer.members.length, maxMembers: organizer.maxMembers })}
        </span>
      </div>
      <div className="billing-card billing-people">
        {organizer.members.map((member) => (
          <div key={member.id} className="billing-person">
            <span className="billing-avatar" aria-hidden>
              {member.email.charAt(0).toUpperCase()}
            </span>
            <div className="billing-person-text">
              <strong>{member.email}</strong>
              <span>{status(member)}</span>
            </div>
            {member.status === "invited" && <Tag>{t("invited")}</Tag>}
            {member.status === "active" && member.needsCollection && <Tag color="purple">{t("needsCollection")}</Tag>}
            <Button danger type="text" loading={busy === `remove-${member.id}`} onClick={() => remove(member)}>
              {member.status === "invited" ? t("cancelInvite") : t("remove2")}
            </Button>
          </div>
        ))}
        <div className="billing-person">
          <div className="billing-person-text">
            <strong>{t("familyCollection")}</strong>
            <span>
              {organizer.collection
                ? t("isSharedWithEveryoneIn", { name: organizer.collection.name })
                : t("oneCollectionEveryoneInThe")}
            </span>
          </div>
          {!organizer.collection && (
            <Button
              disabled={!organizer.live}
              loading={busy === "collection"}
              onClick={() =>
                run(
                  "collection",
                  async () => {
                    await familyCollection({ name: t("family") });
                    refreshVault();
                  },
                  t("familyCollectionCreated")
                )
              }
            >
              {t("createFamilyCollection")}
            </Button>
          )}
        </div>
        {organizer.live && organizer.members.length < organizer.maxMembers && (
          <div className="billing-card-foot">
            <Input
              type="email"
              aria-label={t("inviteByEmail")}
              placeholder={t("inviteByEmail")}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              onPressEnter={() => email.trim() && invite()}
            />
            <Button disabled={!email.trim()} loading={busy === "invite"} onClick={invite}>
              {t("invite")}
            </Button>
          </div>
        )}
      </div>
    </section>
  );
};

export default FamilySection;
