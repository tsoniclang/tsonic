/** [lld]
 * Owns: Marks and rollback of rows, findings and facts for trials and loop rounds
 * Excludes: Ranking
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
