/** [lld]
 * Data and work: Callable headers, bodies, decorators and class members
 * Excludes: validating conformance
 * Keep the computed key and distinguish an initial this: void marker from the actual inputs. Diagnose
 * a misplaced marker. The slot key is resolved after imports.
 */

import { design } from "../../design.js";
import { RoutineRole } from "../tokens/declaration-roles.js";
import { Prefix, decorator } from "../events/declaration-data.js";
import { FunctionModifier } from "../tokens/modifier.js";
import { type Reports } from "../../diagnostics/reports.js";
import type { Span } from "../../source/span.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type Completions } from "../events/events.js";
import type { Scanner } from "../tokens/scan.js";

export class Opening implements ImplicitlyCopyable {
    readonly start: uint32;
    readonly first: uint32;
    readonly prefix: Prefix;
    readonly exported: boolean;
    readonly suspension: FunctionModifier | null;

    constructor(start: uint32, first: uint32, prefix: Prefix, exported: boolean, suspension: FunctionModifier | null) {
        design();
    }
}

export class Members {
    constructor(scanner: mut<Scanner>, external: boolean, headers: boolean) {
        design();
    }

    callable(
        this: mut<Members>,
        form: RoutineRole,
        mark: Opening,
        name: Span,
        events: mut<Completions>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    decorator(this: mut<Members>, events: mut<Completions>, reports: mut<Reports>): Span | null {
        design();
    }

    // In a displaced implementation, check the syntax of private methods and constructors.
    // Retain the existence of a private constructor, without its inputs. Keep hooks that
    // affect callers. No import is needed for a discarded member or input.
    member(this: mut<Members>, events: mut<Completions>, reports: mut<Reports>): boolean {
        design();
    }

    requirement(this: mut<Members>, events: mut<Completions>, reports: mut<Reports>): boolean {
        design();
    }
}
