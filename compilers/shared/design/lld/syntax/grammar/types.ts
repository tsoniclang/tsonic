/** [lld]
 * Data and work: Type grammar, constraints, record types, which are also the maps of origins, and static arguments
 * Excludes: deciding whether a type is permitted
 */

import { design } from "../../design.js";
import { Primitive } from "../tokens/leaves.js";
import { type TypeProduction } from "../../platform/vocabulary.js";
import { type Reports } from "../../diagnostics/reports.js";
import { type mut, type uint32 } from "../../platform/core.js";
import { type Completions } from "../events/events.js";
import type { Scanner } from "../tokens/scan.js";

export function builtin(scanner: Scanner): Primitive | null {
    design();
}

export type ReadExpression = (
    scanner: mut<Scanner>,
    events: mut<Completions>,
    reports: mut<Reports>,
    depth: uint32,
) => boolean;

export function readType(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    reports: mut<Reports>,
    production: TypeProduction,
    depth: uint32,
): boolean {
    design();
}

export function readArray(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    reports: mut<Reports>,
    depth: uint32,
    read: ReadExpression,
): boolean {
    design();
}

export function readResult(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    reports: mut<Reports>,
    depth: uint32,
): boolean {
    design();
}

export function readTypeArgument(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    reports: mut<Reports>,
    depth: uint32,
): boolean {
    design();
}

export function readBound(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    reports: mut<Reports>,
    production: TypeProduction,
    depth: uint32,
): boolean {
    design();
}

export function typeParameters(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    defaults: boolean,
    reports: mut<Reports>,
): boolean {
    design();
}
