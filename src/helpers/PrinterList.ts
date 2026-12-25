import * as PrinterHelper from "printer-helper";
import { AvailablePrinter } from "./Interfaces";

export const NO_PRINTER: AvailablePrinter = { model: "none", ipAddress: "", brand: "" };

const brother = (model: string): AvailablePrinter => ({ brand: "Brother", model: "Brother " + model, ipAddress: "" });
// The native "Other" driver reads the printer language and resolution from the model name.
const other = (model: string): AvailablePrinter => ({ brand: "Other", model, ipAddress: "" });

// Network-capable models the native providers know, named the way the scan reports them, for entering a printer by IP.
export const MANUAL_MODELS: AvailablePrinter[] = [
  ...["QL-1110NWB", "QL-1115NWB", "QL-820NWB", "QL-810W", "QL-720NW", "QL-710W", "QL-580N"].map(brother),
  { brand: "Zebra", model: "Zebra Printer", ipAddress: "" },
  ...["ZPL 203 dpi", "ZPL 300 dpi", "TSPL 203 dpi", "TSPL 300 dpi", "ESC/POS 80 mm"].map(other)
];

export const TEST_LABEL = "<h1>B1 Check-in · Test label</h1><p>Check alignment and legibility. TEST 2345</p>";

export const isNoPrinter = (printer?: AvailablePrinter | null) => !printer?.ipAddress || printer.model === "none";

// The scan reports Brother models with the brand already in the name ("Brother QL-820NWB").
export const printerName = ({ brand, model }: AvailablePrinter) => (brand === "Other" || model.startsWith(brand) ? model : `${brand} ${model}`).trim();

// Native scans answer "brand~model~ip,brand~model~ip".
export async function scanPrinters(): Promise<AvailablePrinter[]> {
  const found = await PrinterHelper.scan();
  return found.split(",").filter(Boolean).map(item => {
    const [brand, model, ipAddress] = item.split("~");
    return { brand, model, ipAddress };
  });
}
