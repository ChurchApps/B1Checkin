import React from "react";
import { useTranslation } from "react-i18next";
import { useNavigation } from "expo-router";
import { ApiHelper, CachedData, HouseholdPickupInterface, PickupMatchHelper } from "../helpers";
import { Toast } from "../components/ui";

export function usePickupReview(selectedVisitIds: string[], pickupPeople: HouseholdPickupInterface[]) {
  const navigation = useNavigation();
  const { t } = useTranslation();
  const [blocked, setBlocked] = React.useState<HouseholdPickupInterface | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const lock = React.useRef(false);
  const [pending, setPending] = React.useState<{ name: string; personId?: string; override?: boolean }>();
  const review = (name: string, personId?: string) => {
    if (!name.trim() || noneSelected || lock.current) return;
    const match = pickupPeople.find(p => personId && p.personId === personId && p.status === "notAuthorized")
      || PickupMatchHelper.findNotAuthorized(name, pickupPeople);
    setPending({ name, personId, override: !!match });
    setBlocked(match);
  };
  const noneSelected = !selectedVisitIds.length;
  const checkout = (pickedBy: string, pickedById?: string) => {
    if (lock.current || noneSelected || blocked) return;
    lock.current = true;
    setPending(undefined);
    setSubmitting(true);
    const body = { visitIds: selectedVisitIds, checkedOutBy: pickedBy, checkedOutById: pickedById };
    ApiHelper.post("/visits/checkout", body, "AttendanceApi")
      .then(() => {
        Toast.show(t("checkout.success"), "success");
        CachedData.clearFamily();
        navigation.reset({ index: 0, routes: [{ name: CachedData.home.slice(1) as never }] });
      })
      .catch((error: unknown) => {
        lock.current = false;
        setSubmitting(false);
        // The server's pickup list is newer than the one loaded with this family.
        if (error instanceof Error && error.message.startsWith("HTTP 409") && error.message.includes("notAuthorized")) {
          setPending({ name: pickedBy, personId: pickedById, override: true });
          setBlocked({ name: pickedBy, personId: pickedById, status: "notAuthorized" });
          return;
        }
        Toast.show(t("checkout.checkoutFailed"), "error");
      });
  };

  return { blocked, setBlocked, pending, setPending, review, submitting, checkout };
}
