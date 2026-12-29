import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { mut, uint32 } from "../../platform/core.js";
import type { Completions } from "../events/events.js";
import type { Scanner } from "../tokens/scan.js";
export function beginsCase(scanner: Scanner): boolean {
    design();
}
export function beginsTest(scanner: Scanner): boolean {
    design();
}
export function readTest(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    reports: mut<Reports>,
    depth: uint32,
): boolean {
    design();
}
