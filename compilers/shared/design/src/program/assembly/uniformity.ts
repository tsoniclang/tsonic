import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut } from "../../platform/core.js";
import type { Visits } from "./storage.js";
export function uniform(visits: Visits, reports: mut<Reports>): boolean {
    design();
}
