import { sendLabels } from "../printJob";

function start() {
  let emit: (event: any) => void;
  let error: (event: any) => void;
  const remove = jest.fn();
  const driver = {
    addErrorListener: (fn: any) => { error = fn; return { remove }; },
    addEventLogger: (fn: any) => { emit = fn; return { remove }; },
    printUris: jest.fn()
  };
  const done = jest.fn(), fail = jest.fn();
  const stop = sendLabels(driver, ["one", "two"], done, fail);
  return {
    done,
    fail,
    stop,
    remove,
    error: () => error({ message: "Offline" }),
    success: () => emit({ eventType: "Print", message: "Success - Print Image" })
  };
}

test("driver must acknowledge every label before completing", () => {
  const job = start();
  job.success();
  expect(job.done).not.toHaveBeenCalled();
  job.success();
  job.success();
  expect(job.done).toHaveBeenCalledTimes(1);
  expect(job.remove).toHaveBeenCalledTimes(2);
});

test("driver failure cannot subsequently produce a success", () => {
  const job = start();
  job.error();
  job.success();
  job.success();
  expect(job.fail).toHaveBeenCalledWith("Offline");
  expect(job.done).not.toHaveBeenCalled();
});

test("timeout releases listeners, and cancellation suppresses errors", () => {
  jest.useFakeTimers();
  const job = start(), cancelled = start();
  cancelled.stop();
  jest.advanceTimersByTime(45000);
  expect(job.fail).toHaveBeenCalledTimes(1);
  expect(cancelled.fail).not.toHaveBeenCalled();
  jest.useRealTimers();
});
