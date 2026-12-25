import * as PrinterHelper from "printer-helper";
import { isNoPrinter, MANUAL_MODELS, NO_PRINTER, printerName, scanPrinters } from "../PrinterList";

jest.mock("printer-helper", () => ({ scan: jest.fn() }));

test("a scan answer becomes printers, and an empty one becomes none", async () => {
  (PrinterHelper.scan as jest.Mock).mockResolvedValueOnce("Brother~Brother QL-820NWB~192.168.1.20,Zebra~ZD421~192.168.1.21").mockResolvedValueOnce("");
  expect(await scanPrinters()).toEqual([
    { brand: "Brother", model: "Brother QL-820NWB", ipAddress: "192.168.1.20" },
    { brand: "Zebra", model: "ZD421", ipAddress: "192.168.1.21" }
  ]);
  expect(await scanPrinters()).toEqual([]);
});

test("names never repeat the brand or show the internal one", () => {
  expect(printerName({ brand: "Zebra", model: "ZD421", ipAddress: "" })).toBe("Zebra ZD421");
  expect(MANUAL_MODELS.map(printerName)).toEqual(MANUAL_MODELS.map(m => m.model));
});

// OtherProvider.kt and OtherProvider.swift read exactly these names.
test("the models handed to the native driver stay as it expects them", () => {
  expect(MANUAL_MODELS.filter(m => m.brand === "Other").map(m => m.model)).toEqual(["ZPL 203 dpi", "ZPL 300 dpi", "TSPL 203 dpi", "TSPL 300 dpi", "ESC/POS 80 mm"]);
});

test("only a printer with an address counts", () => {
  expect([NO_PRINTER, null, MANUAL_MODELS[0]].map(isNoPrinter)).toEqual([true, true, true]);
  expect(isNoPrinter({ ...MANUAL_MODELS[0], ipAddress: "192.168.1.20" })).toBe(false);
});
