// PrinterLog pulls in the native printer module (no web/node impl); stub it so the pure
// label logic is unit-testable off-device.
jest.mock("../PrinterLog", () => ({ PrinterLog: { add: jest.fn(), attachNativeListeners: jest.fn() } }));

import { LabelHelper } from "../LabelHelper";
import { CachedData } from "../CachedData";
import { ServiceTimeInterface, VisitInterface } from "../Interfaces";

// Mirrors the checkout screen's data shape: visits with populated sessions + the
// service-time tree that carries each group's parentPickup flag.
const serviceTimes: ServiceTimeInterface[] = [
  {
    id: "ST1",
    name: "9:00 AM",
    groups: [
      { id: "GNURSERY", name: "Nursery", parentPickup: true, printNametag: true },
      { id: "GADULT", name: "Adult Class", parentPickup: false, printNametag: false }
    ]
  }
];

const childVisit: VisitInterface = { id: "V1", personId: "P1", visitSessions: [{ session: { groupId: "GNURSERY", serviceTimeId: "ST1", displayName: "Nursery" } }] };
const adultVisit: VisitInterface = { id: "V2", personId: "P2", visitSessions: [{ session: { groupId: "GADULT", serviceTimeId: "ST1", displayName: "Adult Class" } }] };
const volunteerInNursery: VisitInterface = {
  id: "V4",
  personId: "P4",
  checkinType: "volunteer",
  visitSessions: [{ session: { groupId: "GNURSERY", serviceTimeId: "ST1", displayName: "Nursery" } }]
};

describe("LabelHelper.selectChildVisits", () => {
  it("keeps only visits whose group has parentPickup", () => {
    const result = LabelHelper.selectChildVisits([childVisit, adultVisit], serviceTimes);
    expect(result.map(v => v.id)).toEqual(["V1"]);
  });

  it("returns empty when no visit lands in a pickup room", () => {
    expect(LabelHelper.selectChildVisits([adultVisit], serviceTimes)).toEqual([]);
  });

  it("tolerates empty/missing inputs", () => {
    expect(LabelHelper.selectChildVisits([], serviceTimes)).toEqual([]);
    expect(LabelHelper.selectChildVisits([{ id: "V3", visitSessions: [] }], serviceTimes)).toEqual([]);
  });

  it("does not treat a volunteer in a pickup room as a child", () => {
    expect(LabelHelper.selectChildVisits([volunteerInNursery], serviceTimes)).toEqual([]);
  });

  it("still keeps an actual child when a volunteer is also in the pickup room", () => {
    expect(LabelHelper.selectChildVisits([childVisit, volunteerInNursery], serviceTimes).map(v => v.id)).toEqual(["V1"]);
  });
});

jest.mock("react-native-fs", () => ({
  readFile: async () => "[Name] [Children] [PickupCode]",
  readFileAssets: async () => "[Name] [Children] [PickupCode]"
}));

it("isolates concurrent reprints without replacing the kiosk household during template reads", async () => {
  const previousTimes = CachedData.serviceTimes;
  const previousMembers = CachedData.householdMembers;
  const previousVisits = CachedData.pendingVisits;
  CachedData.serviceTimes = serviceTimes;
  try {
    const first = LabelHelper.getAllLabelsFor([childVisit], [{ id: "P1", displayName: "Adam" }], "AAAA");
    const second = LabelHelper.getAllLabelsFor([childVisit], [{ id: "P1", displayName: "Beth" }], "BBBB");
    expect(CachedData.householdMembers).toBe(previousMembers);
    expect(CachedData.pendingVisits).toBe(previousVisits);
    const [a, b] = await Promise.all([first, second]);
    expect(a).toHaveLength(2);
    expect(b).toHaveLength(2);
    expect(a.join(" ")).not.toContain("Beth");
    expect(b.join(" ")).not.toContain("Adam");
    expect(a[0]).toContain("Adam");
    expect(b[0]).toContain("Beth");
  } finally {
    CachedData.serviceTimes = previousTimes;
  }
});

it("prints names verbatim on fallback labels and only pickup rooms on the parent slip", async () => {
  const previousTimes = CachedData.serviceTimes;
  CachedData.serviceTimes = serviceTimes;
  try {
    const visit = { ...childVisit, visitSessions: [...childVisit.visitSessions!, ...adultVisit.visitSessions!] };
    const [tag, slip] = await LabelHelper.getAllLabelsFor([visit], [{ id: "P1", displayName: "Lee & Jo <A> [PickupCode] $&" }], "ABCD");
    expect(tag).toContain("Lee &amp; Jo &lt;A&gt; [PickupCode] $&");
    expect(slip).toContain("Lee &amp; Jo &lt;A&gt; [PickupCode] $&");
    expect(slip).toContain("9:00 AM - Nursery");
    expect(slip).not.toContain("Adult Class");
    expect(slip).toContain("ABCD");
  } finally {
    CachedData.serviceTimes = previousTimes;
  }
});

it("does not print an incomplete family when the people lookup omits a child", async () => {
  const previousTimes = CachedData.serviceTimes;
  CachedData.serviceTimes = serviceTimes;
  try {
    const visits = [childVisit, { ...childVisit, id: "V5", personId: "P5" }];
    const people = [{ id: "P1", displayName: "Adam" }];
    expect(await LabelHelper.getAllLabelsFor(visits, people, "ABCD")).toEqual([]);
    expect(await LabelHelper.getAllLabelsFor([childVisit], [], "ABCD")).toEqual([]);
  } finally {
    CachedData.serviceTimes = previousTimes;
  }
});
