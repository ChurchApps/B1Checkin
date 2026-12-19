import { VisitInterface, LoginUserChurchInterface, PersonInterface, ServiceTimeInterface, GroupServiceTimeInterface, GroupInterface, LabelTemplateInterface, CheckinType } from "./Interfaces";
import { AppearanceInterface, AvailablePrinter } from "./Interfaces";

export class CachedData {
  static familyVersion = 0;
  static clearFamily() {
    this.familyVersion++;
    this.householdId = "";
    this.householdMembers = [];
    this.pendingVisits = [];
    this.existingVisits = [];
    this.checkinTypes = {};
    this.checkedInById = "";
  }

  static device?: { id: string; name: string };
  static get home() { return this.stationMode === "checkout" ? "/checkout" as const : "/lookup" as const; }
  static camera: "front" | "back" = "front";
  static pendingVisits: VisitInterface[] = [];
  static existingVisits: VisitInterface[] = [];

  static userChurch: LoginUserChurchInterface | null = null;
  static householdId: string = "";
  static householdMembers: PersonInterface[] = [];
  // The adult whose phone or name found this household ("" = none); saved as each visit's checkedInById.
  static checkedInById: string = "";

  static serviceId: string = "";
  static serviceTimes: ServiceTimeInterface[] = [];
  static groupServiceTimes: GroupServiceTimeInterface[] = [];
  static groups: GroupInterface[] = [];

  static churchAppearance: AppearanceInterface | null = null;

  static printer: AvailablePrinter = { model: "none", ipAddress: "", brand: "" };

  static kioskPin: string = "";
  static kioskLocked: boolean = false;

  static labelTemplates: LabelTemplateInterface[] = [];
  static stationMode: "self" | "manned" | "checkout" = "self";
  // Tablet setting: the lookup screen opens on the camera scanner and returns to it after each check-in.
  static startOnScanner: boolean = false;

  // Per-person check-in type chosen at the household screen (personId -> type).
  static checkinTypes: Record<string, CheckinType> = {};
  // Church grade/age cutoff "MM-DD" (from GET /attendance/checkin/settings); null = use today.
  static gradePromotionDate: string | null = null;
  // Church-wide check-in announcement (from GET /attendance/checkin/settings); "" = none.
  static checkinAnnouncement: string = "";
}

