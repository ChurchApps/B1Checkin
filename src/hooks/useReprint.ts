import React from "react";
import { useTranslation } from "react-i18next";
import { LabelHelper, PersonInterface, PrinterLog, VisitInterface } from "../helpers";
import { reprintGroups } from "../helpers/checkoutPeople";
import { Toast } from "../components/ui";

export function useReprint(visits: VisitInterface[], children: PersonInterface[]) {
  const { t } = useTranslation();
  const [reprintLabels, setReprintLabels] = React.useState<string[]>([]);
  const [reprinting, setReprinting] = React.useState(false);
  const printGroups = reprintGroups(visits);
  const reprint = async () => {
    if (reprinting || !printGroups.size) return;
    setReprinting(true);
    try {
      PrinterLog.add("--- Reprint from checkout ---");
      const labels: string[] = [];
      for (const [savedCode, group] of printGroups) {
        const batch = await LabelHelper.getAllLabelsFor(group, children, savedCode);
        labels.push(...batch);
      }
      if (labels.length === 0) { Toast.show(t("checkout.nothingToPrint"), "info"); setReprinting(false); return; }
      setReprintLabels(labels);
    } catch {
      setReprinting(false);
      Toast.show(t("checkout.reprintFailed"), "error");
    }
  };

  return { printGroups, reprint, reprinting, reprintLabels, setReprintLabels, setReprinting };
}
