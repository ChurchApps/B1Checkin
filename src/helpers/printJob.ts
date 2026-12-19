import type * as Printer from "printer-helper";

type Driver = Pick<typeof Printer, "addErrorListener" | "addEventLogger" | "printUris">;

// Both native providers emit one successful Print event per bitmap.
export function sendLabels(driver: Driver, uris: string[], done: () => void, fail: (message: string) => void) {
  let finished = false;
  let remaining = uris.length;
  const listeners: { remove(): void }[] = [];
  const stop = () => {
    finished = true;
    clearTimeout(timer);
    listeners.splice(0).forEach(listener => listener.remove());
  };
  const error = (message: string) => {
    if (finished) return;
    stop();
    fail(message);
  };
  const timer = setTimeout(() => error("Printer response timed out"), 45000);
  try {
    listeners.push(driver.addErrorListener(event => error(event.message)));
    listeners.push(driver.addEventLogger(event => {
      if (finished || event.eventType !== "Print" || !event.message.startsWith("Success")) return;
      if (--remaining === 0) {
        stop();
        done();
      }
    }));
    driver.printUris(uris.join(","));
  } catch (e) { error(String(e)); }
  return stop;
}
