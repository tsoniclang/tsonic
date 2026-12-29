import { design } from "../../design.js";
import type { ReadExpression } from "../grammar/types.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { mut, uint32 } from "../../platform/core.js";
import { type Completions } from "../events/events.js";
import type { Scanner } from "../tokens/scan.js";
export function readParts(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    reports: mut<Reports>,
    depth: uint32,
    read: ReadExpression,
): boolean {
    design();
}
export function readPlaces(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    reports: mut<Reports>,
    depth: uint32,
    read: ReadExpression,
): boolean {
    design();
}
