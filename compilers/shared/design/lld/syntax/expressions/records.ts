import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { mut } from "../../platform/core.js";
import { type Completions } from "../events/events.js";
import type { Scanner } from "../tokens/scan.js";
export function fieldName(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    directive: boolean,
    reports: mut<Reports>,
): boolean | null {
    design();
}
