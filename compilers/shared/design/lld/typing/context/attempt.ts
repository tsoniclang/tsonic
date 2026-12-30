/** [lld] Rewind pending calculation requests alongside annotations and claims in every trial and loop round. */
/** [lld]
 * Owns: Marks and rollback of rows, findings and facts for trials and loop rounds
 * Excludes: Ranking
 * Save the assumption scope, pending proof and evaluation cursors with the existing trial marks. A
 * rejected candidate cannot publish a dependency, a diagnostic, a supplier or a flow observation.
 * Share only canonical terms across attempts.
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { mut } from "../../platform/core.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "./context.js";

export class Attempt {
    constructor(context: mut<Context>, rows: TypedRows, reports: mut<Reports>) {
        design();
    }

    discard(context: mut<Context>, rows: mut<TypedRows>, reports: mut<Reports>): boolean {
        design();
    }

    report(context: mut<Context>, rows: mut<TypedRows>, reports: mut<Reports>): void {
        design();
    }
}

export class Probe {
    constructor(context: mut<Context>, rows: TypedRows, reports: mut<Reports>) {
        design();
    }

    discard(context: mut<Context>, rows: mut<TypedRows>, reports: mut<Reports>): boolean {
        design();
    }
}

export class Round {
    constructor(context: Context, rows: TypedRows) {
        design();
    }

    rewind(context: mut<Context>, rows: mut<TypedRows>): void {
        design();
    }
}
