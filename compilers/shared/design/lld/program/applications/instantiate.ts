/** [lld]
 * Owns: Reserve the projected calls of a template, and in a second step materialize its closed rows
 * Use the inferred environment of the selected static operation for its instance arguments.
 * Excludes: Typing its syntax
 */

import { design } from "../../design.js";
import { Projected } from "./pending.js";
import { Arena } from "../../base/identity/arena.js";
import { Table } from "../../base/identity/table.js";
import { type EvaluationTarget } from "../../core/operations/call.js";
import { type Constant } from "../../core/storage/constant.js";
import { type InstanceKey } from "../../core/storage/key.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Relocation } from "../../instances/relocate.js";
import { Conversion, type Template } from "../../instances/template.js";
import { Arrows } from "../../lowering/expressions/closures.js";
import { type borrow, type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { Span } from "../../source/span.js";
import type { Demand } from "./demand.js";
import { Externals } from "../rows/externals.js";
import { Deliveries } from "../projection/deliveries.js";

export class Shared {
    applications: Table<InstanceKey, InstanceKey>;
    constants: Arena<Constant>;
    arrows: Arrows;
    conversions: List<Conversion>;
    externals: Externals;
    deliveries: Deliveries;

    constructor() {
        design();
    }
}

export class Expansion {
    constructor(template: Template, shared: Shared, site: Span) {
        design();
    }

    requests(): borrow<List<EvaluationTarget>, this> {
        design();
    }

    reach(
        this: mut<Expansion>,
        headers: mut<Headers>,
        key: InstanceKey,
        demand: mut<Demand>,
        reports: mut<Reports>,
    ): Relocation | null {
        design();
    }

    build(
        this: mut<Expansion>,
        headers: mut<Headers>,
        key: InstanceKey,
        demand: mut<Demand>,
        output: mut<Arena<Constant>>,
        reports: mut<Reports>,
    ): Projected | null {
        design();
    }
}
