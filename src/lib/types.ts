// Shared types for Host Desk. Everything stored in Forge KVS uses these shapes.

export interface Unit {
  id: string; // stable id, for example "MOH-R2"
  name: string; // what hosts and guests call it, for example "Room 2"
  propertyId: string;
  sleeps: number;
  aliases?: string[]; // extra names people use, lower case
  notes?: string; // unit quirks, short
}

export interface Property {
  id: string; // for example "moh-homestay"
  name: string; // "Mohali Homestay"
  city: string; // "Mohali"
  area: string; // "Phase 7"
  kind: string; // "Homestay", "Studios", "Suites", "Cottages"
  checkInTime: string; // "13:00"
  checkOutTime: string; // "11:00"
  units: Unit[];
  manualPageId?: string; // Confluence page id once created
  manualPageUrl?: string;
}

export interface Booking {
  id: string; // "BK-1042"
  unitId: string;
  propertyId: string;
  guest: string; // fictional label only, never a real guest
  guests: number;
  channel: 'Airbnb' | 'Booking.com' | 'Direct' | 'MakeMyTrip';
  checkIn: string; // YYYY-MM-DD
  checkOut: string; // YYYY-MM-DD
  movedFrom?: string;
}

export interface Settings {
  projectKey?: string;
  issueTypeName?: string; // resolved from the project, usually "Task"
  spaceKey?: string;
  spaceId?: string;
  cleaningTeamId?: string; // Atlassian team id (from the team's URL)
  repairsTeamId?: string;
  cleaners: string[]; // fallback account ids picked in Setup
  fixers: string[];
  timezone: string; // IANA, default Asia/Kolkata
  morningRoutine?: boolean; // scheduled morning routine toggle (default true)
  morningHour?: number; // local hour 0-23 to run routine (default 7)
  autoPlanCleanings?: boolean; // auto-plan today's cleanings in morning routine (default true)
  escalateAfterHours?: number; // urgent issue with no progress this long gets escalated (default 2)
}

export interface RoutineRecord {
  at: string;
  briefUrl?: string;
  briefPageId?: string;
  planned?: number;
  highRisk?: number;
}

export interface TurnoverRecord {
  unitId: string;
  date: string;
  issueKey: string;
  assigneeId?: string;
}

export interface ReadyRecord {
  at: string;
  by?: string;
  issueKey?: string;
}

export interface TurnoverKeyRecord {
  date: string;
  unitId: string;
}

export interface TeamCacheRecord {
  members: string[];
  at: string;
  teamId: string;
}

export interface ManualGap {
  id: string;
  question: string;
  propertyId?: string;
  unit?: string;
  firstAt: string;
  lastAt: string;
  count: number;
  status: 'open' | 'answered' | 'asked';
  taskKey?: string;
}

export interface ActionResult {
  ok: boolean;
  message: string; // plain words for the agent or MCP client
  [key: string]: unknown;
}
