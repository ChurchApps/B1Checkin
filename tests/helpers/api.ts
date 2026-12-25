import { APIRequestContext, expect } from "@playwright/test";

const BASE = (process.env.API_BASE || "http://127.0.0.1:8084");
const auth = (jwt: string) => ({ Authorization: "Bearer " + jwt });

export interface Jwts { membership: string; attendance: string; }

export async function apiLogin(request: APIRequestContext): Promise<Jwts> {
  const res = await request.post(BASE + "/membership/users/login", { data: { email: "demo@b1.church", password: "password" } });
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  const church = body.userChurches.find((c: any) => c.church.id === DEMO.churchId);
  const jwt = (k: string) => church.apis.find((a: any) => a.keyName === k).jwt;
  return { membership: jwt("MembershipApi"), attendance: jwt("AttendanceApi") };
}

export async function createPerson(request: APIRequestContext, jwt: string, opts: { first: string; last: string; householdId: string; birthDate?: string }): Promise<string> {
  const person: any = { householdId: opts.householdId, name: { display: opts.first + " " + opts.last, first: opts.first, last: opts.last }, contactInfo: {} };
  if (opts.birthDate) person.birthDate = opts.birthDate;
  const res = await request.post(BASE + "/membership/people", { headers: auth(jwt), data: [person] });
  expect(res.ok()).toBeTruthy();
  const data = await res.json();
  return data[0].id;
}

export async function deletePerson(request: APIRequestContext, jwt: string, id: string) {
  await request.delete(BASE + "/membership/people/" + id, { headers: auth(jwt) }).catch(() => {});
}

export async function directCheckin(request: APIRequestContext, jwt: string, opts: { serviceId: string; personId: string; serviceTimeId: string; groupId: string; checkinType?: string }): Promise<{ securityCode: string }> {
  const visit: any = { personId: opts.personId, serviceId: opts.serviceId, visitSessions: [{ session: { serviceTimeId: opts.serviceTimeId, groupId: opts.groupId } }] };
  if (opts.checkinType) visit.checkinType = opts.checkinType;
  // acknowledgeWarnings bypasses the soft warning but capacity is a hard gate.
  const url = BASE + "/attendance/visits/checkin?serviceId=" + opts.serviceId + "&peopleIds=" + opts.personId + "&acknowledgeWarnings=true";
  const res = await request.post(url, { headers: auth(jwt), data: [visit] });
  expect(res.ok()).toBeTruthy();
  return res.json();
}

// GET /visits returns visitDate as a bare UTC day, which reads as yesterday on a US evening. checkinTime is the real moment.
export const isRecent = (visit: { checkinTime?: string }) => Date.now() - Date.parse(visit.checkinTime || "") < 24 * 60 * 60 * 1000;

// Uses /visits?personId (not /visits/checkin) to avoid date-copy id mangling.
export async function deleteVisitsForPeople(request: APIRequestContext, jwt: string, serviceId: string, personIds: string[]) {
  for (const personId of personIds) {
    const visits = await (await request.get(BASE + "/attendance/visits?personId=" + personId, { headers: auth(jwt) })).json();
    for (const v of Array.isArray(visits) ? visits : []) {
      if (v.id && v.serviceId === serviceId && isRecent(v)) {
        await request.delete(BASE + "/attendance/visits/" + v.id, { headers: auth(jwt) }).catch(() => {});
      }
    }
  }
}

export const DEMO = {
  churchId: "CHU00000001",
  householdId: "HOU00000001",
  serviceId: "SER00000001",
  serviceTimeId: "SST00000001",
  nursery: "GRP00000007",
  elementaryK2: "GRP00000009",
  preschool: "GRP00000008",
  // John, Mary, James, Sarah and Michael
  smiths: ["PER00000001", "PER00000002", "PER00000003", "PER00000004", "PER00000005"],
  davisKids: ["PER00000029", "PER00000030"],
  michael: "PER00000005"
};
