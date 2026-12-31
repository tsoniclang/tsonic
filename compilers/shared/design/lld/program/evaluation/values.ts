/** [lld]
 * Responsibility: Write materialized values and publish the result rows without private operands
 * Materialize a checked named scalar with its semantic TypeId and
 * its exact base payload. Preserve that identity in fields and union
 * arms. Reading the constant later performs no predicate call.
 */

import { design } from "../../design.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { ChangedElement, type Constant, type ConstantId } from "../../core/storage/constant.js";
import type { Cleanup, Field } from "../../core/storage/layout.js";
import type { Run, ProgramPool } from "../../core/storage/run.js";
import type { ConstantRows } from "../../evaluate/state/source.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, type mut, type uint32 } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { PrivateGroup } from "./private.js";
import type { ProgramRows } from "../rows/program.js";

export class Writer implements ConstantRows {
    constructor(rows: mut<ProgramRows>, types: Types) {
        design();
    }

    types(): borrow<Types> {
        design();
    }
    fieldsOf(type: TypeId): Run<Field, ProgramPool> | null {
        design();
    }
    shared(type: TypeId): boolean {
        design();
    }
    cleanup(type: TypeId): Cleanup | null {
        design();
    }
    field(run: Run<Field, ProgramPool>, position: uint32): Field {
        design();
    }

    addConstant(this: mut<Writer>, row: Constant): ConstantId {
        design();
    }
    addChange(this: mut<Writer>, row: ChangedElement): Id<ChangedElement> {
        design();
    }
    components(this: mut<Writer>, ids: IdList<Constant>): Run<Constant, ProgramPool> {
        design();
    }
    changes(this: mut<Writer>, ids: IdList<ChangedElement>): Run<ChangedElement, ProgramPool> {
        design();
    }
}

export class Values {
    ready: PairIndex;

    constructor(first: uint32) {
        design();
    }

    value(position: uint32): ConstantId {
        design();
    }

    close(this: mut<Values>, end: uint32): void {
        design();
    }

    hide(this: mut<Values>, first: uint32, end: uint32): void {
        design();
    }

    relocate(id: ConstantId): ConstantId {
        design();
    }

    publish(
        this: mut<Values>,
        bindings: Bindings,
        headers: Headers,
        requests: PrivateGroup,
        source: ProgramRows,
        target: mut<ProgramRows>,
    ): void {
        design();
    }
}
