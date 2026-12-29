/** [lld]
 * Data and work: Project paths through actuals, fields and union arms
 * Excludes: flow checks
 */

import { design } from "../../design.js";
import { type StepList } from "../domains/steps.js";
import { type TypeId, ParameterList } from "../rows/type-rows.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Span } from "../../source/span.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Types } from "../formation/formation.js";
import { LoanPath, ResultBinding, type ResultBindingId, type OriginExtent } from "../rows/origins.js";

export function expandOrigins(
    types: Types,
    root: TypeId,
    open: boolean,
    reports: mut<Reports>,
    site: Span,
): List<LoanPath> | null {
    design();
}

export class InputPlace implements ImplicitlyCopyable {
    readonly receiver: DeclarationId | null;
    readonly input: TypeId | null;
    readonly result: TypeId | null;

    constructor(receiver: DeclarationId | null, input: TypeId | null, result: TypeId | null) {
        design();
    }
}

export function inputDepth(types: Types, place: InputPlace, fields: StepList, shape: OriginExtent): uint32 | null {
    design();
}

export function selectsLoan(path: LoanPath, binding: ResultBinding, row: uint32): boolean {
    design();
}

export class ResultProjection implements ImplicitlyCopyable {
    readonly signature: TypeId;
    readonly result: TypeId;

    constructor(signature: TypeId, result: TypeId) {
        design();
    }
}

export function projectedBinding(
    types: mut<Types>,
    output: ResultProjection,
    parameters: ParameterList,
    reports: mut<Reports>,
    site: Span,
): ResultBindingId | null {
    design();
}

export function finishedSignature(
    types: mut<Types>,
    type: TypeId,
    result: TypeId,
    site: Span,
    reports: mut<Reports>,
): TypeId | null {
    design();
}
