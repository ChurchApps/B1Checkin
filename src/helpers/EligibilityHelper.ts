import { GroupInterface, PersonInterface } from "./Interfaces";

// Mirrors the Api GradeMapping GRADES ordering; hoist to @churchapps/helpers on next publish.
const GRADES = [
  "PreK", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "Graduated"
];

export type Eligibility = "eligible" | "ineligible" | "unknown";

export class EligibilityHelper {

  // Most recent occurrence of an "MM-DD" cutoff on or before `today`; invalid/unset => today.
  static resolveAsOfDate(gradePromotionDate: string | null | undefined, today: Date = new Date()): Date {
    if (!gradePromotionDate) return today;
    const parts = gradePromotionDate.split("-");
    if (parts.length !== 2) return today;
    const month = parseInt(parts[0], 10);
    const day = parseInt(parts[1], 10);
    if (isNaN(month) || isNaN(day)) return today;
    let candidate = new Date(today.getFullYear(), month - 1, day);
    if (candidate.getTime() > today.getTime()) candidate = new Date(today.getFullYear() - 1, month - 1, day);
    return candidate;
  }

  static ageInMonths(birthDate: Date, asOfDate: Date): number {
    let months = (asOfDate.getFullYear() - birthDate.getFullYear()) * 12 + (asOfDate.getMonth() - birthDate.getMonth());
    if (asOfDate.getDate() < birthDate.getDate()) months -= 1;
    return months;
  }

  // A typed birth date: "YYYY-MM-DD", a real day, not in the future.
  static isBirthDate(text: string, today: Date = new Date()): boolean {
    return /^\d{4}-\d{2}-\d{2}$/.test(text) && this.parseBirthDate(text).getTime() <= today.getTime();
  }

  // A birth date is a calendar day. ISO date-only values and midnight UTC
  // from JSON must not become the previous day on kiosks west of UTC.
  static parseBirthDate(value: Date | string): Date {
    if (value instanceof Date) return value;
    const match = /^(\d{4})-(\d{2})-(\d{2})(?:T|$)/.exec(value);
    if (!match) return new Date(value);
    if (value.length > 10 && Number.isNaN(Date.parse(value))) return new Date(NaN);
    const [, year, month, day] = match.map(Number);
    const date = new Date(year, month - 1, day);
    return date.getMonth() === month - 1 && date.getDate() === day ? date : new Date(NaN);
  }

  private static evalAge(person: { birthDate?: Date | string }, group: { minAgeMonths?: number; maxAgeMonths?: number }, asOfDate: Date): Eligibility {
    if (!person.birthDate) return "unknown";
    const birth = this.parseBirthDate(person.birthDate);
    if (isNaN(birth.getTime())) return "unknown";
    const months = this.ageInMonths(birth, asOfDate);
    if (group.minAgeMonths != null && months < group.minAgeMonths) return "ineligible";
    if (group.maxAgeMonths != null && months > group.maxAgeMonths) return "ineligible";
    return "eligible";
  }

  private static evalGrade(person: { grade?: string }, group: { minGrade?: string; maxGrade?: string }): Eligibility {
    const gi = person.grade ? GRADES.indexOf(person.grade) : -1;
    if (gi === -1) return "unknown";
    const minI = group.minGrade ? GRADES.indexOf(group.minGrade) : -1;
    const maxI = group.maxGrade ? GRADES.indexOf(group.maxGrade) : -1;
    if (minI !== -1 && gi < minI) return "ineligible";
    if (maxI !== -1 && gi > maxI) return "ineligible";
    return "eligible";
  }

  // Never hides a room: missing data resolves to "unknown", rooms with no ranges are "unknown".
  static isEligible(
    person: Pick<PersonInterface, "birthDate" | "grade">,
    group: Pick<GroupInterface, "minAgeMonths" | "maxAgeMonths" | "minGrade" | "maxGrade">,
    asOfDate: Date
  ): Eligibility {
    const results: Eligibility[] = [];
    if (group.minAgeMonths != null || group.maxAgeMonths != null) results.push(this.evalAge(person, group, asOfDate));
    if (group.minGrade != null || group.maxGrade != null) results.push(this.evalGrade(person, group));
    if (results.length === 0) return "unknown";
    if (results.includes("ineligible")) return "ineligible";
    if (results.includes("eligible")) return "eligible";
    return "unknown";
  }
}
