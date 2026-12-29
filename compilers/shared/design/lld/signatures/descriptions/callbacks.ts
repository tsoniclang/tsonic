/** [lld]
 * Owns: which functions a library gets through an input or its result, and whether the statement about their calls
 *   permits it
 * Excludes: the calls inside of the program
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { CallRule } from "../../source/external.js";
import type { Span } from "../../source/span.js";
import type { ResultMode } from "../../types/rows/origins.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Headers } from "../contracts/completed.js";
import { type Place } from "../types/publication.js";

class Way implements ImplicitlyCopyable {
    readonly given: boolean;
    readonly changed: boolean;

    constructor(given: boolean, changed: boolean) {
        design();
    }

    code(): uint32 {
        design();
    }
    inside(): Way {
        design();
    }
}

export class Callbacks {
    found: boolean;
    open: boolean;

    constructor() {
        design();
    }

    learn(this: mut<Callbacks>, way: Way): void {
        design();
    }
    lend(this: mut<Callbacks>): void {
        design();
    }
    hide(this: mut<Callbacks>): void {
        design();
    }

    refusal(rule: CallRule): string | null {
        design();
    }
}

export class Value implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly access: ResultMode;
    readonly site: Span;

    constructor(type: TypeId, access: ResultMode, site: Span) {
        design();
    }
}

export function carriesWork(
    bindings: Bindings,
    headers: Headers,
    result: TypeId,
    site: Span,
    reports: mut<Reports>,
): boolean {
    design();
}

export function refusedInput(
    bindings: Bindings,
    headers: Headers,
    value: Value,
    rule: CallRule,
    reports: mut<Reports>,
): string | null {
    design();
}

export function refusedRest(
    bindings: Bindings,
    headers: Headers,
    part: Place,
    site: Span,
    reports: mut<Reports>,
): string | null {
    design();
}

export function checkCallbacks(bindings: Bindings, headers: mut<Headers>, reports: mut<Reports>): boolean {
    design();
}
