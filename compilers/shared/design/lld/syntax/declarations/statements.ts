/** [lld]
 * Data and work: Statement grammar, loop and protected edges, line breaks and the reader for a complete expression
 * Excludes: reachability
 */

import { design } from "../../design.js";
import { type Reports } from "../../diagnostics/reports.js";
import { type mut, type uint32 } from "../../platform/core.js";
import { type Completions } from "../events/events.js";
import type { Scanner } from "../tokens/scan.js";

export function readBlock(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): boolean {
    design();
}

export function readDirective(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): boolean {
    design();
}

export function readValue(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    reports: mut<Reports>,
    depth: uint32,
): boolean {
    design();
}

export function inputParts(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): boolean {
    design();
}

export function readConstant(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    start: uint32,
    exported: boolean,
    reports: mut<Reports>,
): boolean {
    design();
}
