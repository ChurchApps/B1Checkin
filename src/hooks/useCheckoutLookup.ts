import React from "react";
import { useTranslation } from "react-i18next";
import { ApiHelper, ArrayHelper, HouseholdPickupInterface, PersonInterface, VisitInterface } from "../helpers";
import { checkoutPeople } from "../helpers/checkoutPeople";
import { TextInput } from "react-native";

const ALPHABET = "23456789BCDFGHJKLMNPQRSTVWXYZ";

export function useCheckoutLookup(inputRef: React.RefObject<TextInput | null>) {
  const { t } = useTranslation();
  const [code, setCode] = React.useState("");
  const [looking, setLooking] = React.useState(false);
  const [error, setError] = React.useState("");
  const [visits, setVisits] = React.useState<VisitInterface[]>([]);
  const [children, setChildren] = React.useState<PersonInterface[]>([]);
  const [adults, setAdults] = React.useState<PersonInterface[]>([]);
  const [pickupPeople, setPickupPeople] = React.useState<HouseholdPickupInterface[]>([]);
  const [loadingPersonId, setLoadingPersonId] = React.useState<string | null>(null);
  const [selectedPersonIds, setSelectedPersonIds] = React.useState<string[]>([]);

  const request = React.useRef(0);
  const cancelLookup = () => {
    request.current++;
    setLooking(false);
    setLoadingPersonId(null);
    setError("");
  };
  React.useEffect(() => () => { request.current++; }, []);

  const reset = (message: string) => {
    setCode("");
    setError(message);
    setLooking(false);
    inputRef.current?.focus();
  };

  // An unavailable list may contain a pickup restriction. Let lookup fail so
  // staff can retry instead of treating an error as an unrestricted household.
  const loadPickupPeople = async (householdId?: string): Promise<HouseholdPickupInterface[]> => {
    if (!householdId) return [];
    const pickup = await ApiHelper.get("/householdpickup/" + householdId, "MembershipApi");
    if (!Array.isArray(pickup)) throw new Error("Invalid household pickup response");
    return pickup;
  };

  const lookupCode = (value: string) => {
    const token = ++request.current;
    setLooking(true);
    setError("");
    ApiHelper.get("/visits/code/" + value, "AttendanceApi")
      .then(async (found: VisitInterface[]) => {
        if (token !== request.current) return;
        if (!Array.isArray(found) || found.length === 0) {
          reset(t("checkout.codeNotFound"));
          return;
        }
        const ids: string[] = ArrayHelper.getUniqueValues(found, "personId");
        const people: PersonInterface[] = await ApiHelper.get("/people/ids?ids=" + encodeURIComponent(ids.join(",")), "MembershipApi");
        const householdId = people[0]?.householdId;
        const roster = checkoutPeople(found, people, householdId);
        const [members, pickup]: [PersonInterface[], HouseholdPickupInterface[]] = await Promise.all([
          householdId ? ApiHelper.get("/people/household/" + householdId, "MembershipApi") : [],
          loadPickupPeople(householdId)
        ]);
        if (token !== request.current) return;
        setVisits(found);
        setSelectedPersonIds(ids);
        setChildren(roster);
        setAdults(members.filter(m => !ids.includes(m.id || "") && m.householdRole !== "Child"));
        setPickupPeople(pickup);
        setLooking(false);
      })
      .catch(() => token === request.current && reset(t("checkout.lookupError")));
  };

  const lookupPerson = async (person: PersonInterface) => {
    const token = ++request.current;
    setLoadingPersonId(person.id || "");
    setError("");
    try {
      const householdId = person.householdId;
      const members: PersonInterface[] = householdId ? await ApiHelper.get("/people/household/" + householdId, "MembershipApi") : [person];
      const memberIds: string[] = ArrayHelper.getUniqueValues(members, "id");
      const found: VisitInterface[] = await ApiHelper.get("/visits/active?peopleIds=" + encodeURIComponent(memberIds.join(",")), "AttendanceApi");
      if (token !== request.current) return;
      if (!Array.isArray(found) || found.length === 0) {
        setError(t("checkout.noActive"));
        setLoadingPersonId(null);
        return;
      }
      const ids: string[] = ArrayHelper.getUniqueValues(found, "personId");
      const roster = checkoutPeople(found, members, householdId);
      const pickup = await loadPickupPeople(householdId);
      if (token !== request.current) return;
      setVisits(found);
      setSelectedPersonIds(ids);
      setChildren(roster);
      setAdults(members.filter(m => !ids.includes(m.id || "") && m.householdRole !== "Child"));
      setPickupPeople(pickup);
      setLoadingPersonId(null);
    } catch {
      if (token !== request.current) return;
      setLoadingPersonId(null);
      setError(t("checkout.lookupError"));
    }
  };

  const handleCode = (text: string) => {
    const clean = text.toUpperCase().split("").filter(c => ALPHABET.includes(c)).join("").slice(0, 4);
    if (looking) cancelLookup();
    setCode(clean);
    setError("");
    if (clean.length === 4) lookupCode(clean);
  };

  return { code, looking, error, visits, children, adults, pickupPeople, loadingPersonId, selectedPersonIds, setSelectedPersonIds, lookupCode, lookupPerson, handleCode, cancelLookup };
}
