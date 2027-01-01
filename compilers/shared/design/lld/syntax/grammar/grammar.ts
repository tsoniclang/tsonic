/** [lld]
 * Data and work: Keyword, reserved name, binding and member rules, expected and unsupported diagnostics
 * Excludes: selecting a declaration
 */

import { design } from "../../design.js";
import { type Expectation, type Production } from "../../platform/vocabulary.js";
import { type Terminal } from "../tokens/terminals.js";
import { type Reports } from "../../diagnostics/reports.js";
import type { Span } from "../../source/span.js";
import { type owned, type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import { type Completions } from "../events/events.js";
import type { Scanner } from "../tokens/scan.js";

export function keyword(scanner: Scanner, name: string): boolean {
    design();
}

export function reserved(scanner: Scanner): boolean {
    design();
}

export function word(kind: Terminal): boolean {
    design();
}

class WrittenName implements ImplicitlyCopyable {
    readonly span: Span;
    readonly text: string | null;

    constructor(span: Span, text: owned<string | null>) {
        design();
    }
}

export function readPointedName(
    scanner: mut<Scanner>,
    reports: mut<Reports>,
    production: Production,
): WrittenName | null {
    design();
}

export function memberBinding(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): boolean {
    design();
}

export function selection(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): boolean {
    design();
}

export function unsupported(scanner: Scanner, reports: mut<Reports>, production: Production): boolean {
    design();
}

export function failure(
    scanner: Scanner,
    reports: mut<Reports>,
    expected: Expectation,
    production: Production,
): boolean {
    design();
}

export function binding(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): boolean {
    design();
}
