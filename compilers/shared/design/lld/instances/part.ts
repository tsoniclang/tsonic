/** [lld]
 * Preserve whole positions for both a closed projection and a replay of type tests.
 * Owns: The bodies of a group that an instance has, and what they refer to: types, selected targets, constants, arrows
 * Collect direct and external applications in encounter order. Both share the same projection and fit rules.
 * At an application choice, carry the original decision and the operation boundary
 * in the retained body. Count expanded operations in the destination. Never infer
 * a branch choice from a second instance or from the size of the result.
 * Excludes: Which blocks run
 * Index the unresolved requirement once per call occurrence. Remove parallel operator slots. The
 * closed part refers only to selected members, built-ins, constants and concrete types.
 * Carry the direct operand positions and their closed live types from each retained call to its
 * own DeclaredUse. Preserve separate occurrences of a shared open target until application projection.
 * An ordinary use needs no additional entry.
 * Identify an observed occurrence by its retained body and operation. A function value or an ordinary call needs no such identity.
 */

import type { PairIndex } from "../base/identity/pair-index.js";
import type { OperationId } from "../core/operations/operation.js";
import { design } from "../design.js";
import type { BodyStamps } from "../core/bodies/structure.js";
import type { Arena } from "../base/identity/arena.js";
import { IdList } from "../base/identity/list.js";
import { Uint32Vector } from "../base/identity/uint32-vector.js";
import type { Body, Branch, TemplatePositions } from "../core/bodies/body.js";
import { EvaluationTarget, RequirementTarget } from "../core/operations/call.js";
import { type Constant } from "../core/storage/constant.js";
import { type ClosureKey, type DeliveryKey, type ExternalId, type InstanceId } from "../core/storage/key.js";
import type { Origin } from "../core/storage/origin.js";
import type { Run, DirectRows } from "../core/storage/run.js";
import { Ways } from "../core/bodies/ways.js";
import type { Reports } from "../diagnostics/reports.js";
import { type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { type List } from "../platform/list.js";
import type { TypeId, TypeRow } from "../types/rows/type-rows.js";
import type { Kept } from "./retention/kept.js";
import type { Question } from "./question.js";
import { Uses } from "./retention/uses.js";

export class CallSite implements ImplicitlyCopyable {
    readonly body: uint32;
    readonly operation: OperationId;
    constructor(body: uint32, operation: OperationId) {
        design();
    }
}

export class DeclaredUse implements ImplicitlyCopyable {
    readonly target: InstanceId | ExternalId;
    readonly origin: Origin | null;

    readonly observed: CallSite | null;
    constructor(target: InstanceId | ExternalId, origin: Origin | null, observed: CallSite | null) {
        design();
    }
}

export class RequirementUse implements ImplicitlyCopyable {
    readonly target: RequirementTarget;
    readonly origin: Origin | null;

    constructor(target: RequirementTarget, origin: Origin | null) {
        design();
    }
}

export class CopyUse implements ImplicitlyCopyable {
    readonly converting: boolean;
    readonly type: TypeId;
    readonly list: boolean;
    readonly origin: Origin;

    constructor(type: TypeId, list: boolean, converting: boolean, origin: Origin) {
        design();
    }
}

export class References {
    types: IdList<TypeRow>;
    asked: IdList<TypeRow>;
    calls: List<DeclaredUse>;
    copies: List<CopyUse>;
    deliveries: IdList<DeliveryKey>;
    evaluations: List<EvaluationTarget>;
    requirements: List<RequirementUse>;
    constants: IdList<Constant>;

    constructor() {
        design();
    }

    /**
     * [lld] Include retained expression types, arm views, test types, deliveries and function values through the
     * existing reference sets. Literal and arrow marks come from Uses. Keep question-only types separate from layout
     * demands. A call and its linked operation are one demand with the original diagnostic site.
     */
    collect(this: mut<References>, body: Body, position: uint32): void {
        design();
    }

    named(
        this: mut<References>,
        constants: Arena<Constant>,
        run: Run<Constant, DirectRows>,
        marks: Uint32Vector,
    ): void {
        design();
    }
}

export interface Codes {
    count(): uint32;
    body(position: uint32): borrow<Body, this>;
    ways(position: uint32): borrow<Ways, this>;
}

export class Code {
    /** [lld] Only the closed selection maps back to Template.whole. The initial trim defines that numbering.
     * Capture the closed plan before writing with the same Occurrences. Even identity has a plan. */
    readonly positions: TemplatePositions | null;
    readonly choices: List<Branch>;
    readonly body: Body;
    readonly ways: Ways;

    constructor(
        body: owned<Body>,
        ways: owned<Ways>,
        choices: owned<List<Branch>>,
        positions: owned<TemplatePositions | null>,
    ) {
        design();
    }
}

export class Part implements Codes {
    readonly closures: IdList<ClosureKey>;
    readonly references: References;

    constructor(codes: owned<List<Code>>, closures: owned<IdList<ClosureKey>>, references: owned<References>) {
        design();
    }

    count(): uint32 {
        design();
    }
    body(position: uint32): borrow<Body, this> {
        design();
    }
    /** [lld] Lend one body and its corresponding paths together to substitute. Never pair two closure indices. */
    code(position: uint32): borrow<Code, this> {
        design();
    }
    ways(position: uint32): borrow<Ways, this> {
        design();
    }
}

class Trimmed {
    readonly kept: Kept;
    readonly uses: Uses;

    constructor(kept: owned<Kept>, uses: owned<Uses>) {
        design();
    }
}

export class Selection {
    changed: boolean;

    constructor(bodies: owned<List<Trimmed | null>>, changed: boolean, closed: boolean) {
        design();
    }

    /**
     * [lld] Trim each reached body with its own Retained and numbering before collecting references. Preserve the
     * relative order of reached closures and the template constant range. A vanished use cannot demand a witness.
     * For each boolean required by a retained decision, reuse the first matching literal in this
     * range across all reached bodies. Mark it for relocation and never extend the arena here.
     */
    part<C extends Codes>(
        codes: C,
        closures: IdList<ClosureKey>,
        constants: Arena<Constant>,
        range: Run<Constant, DirectRows>,
        stamps: mut<BodyStamps>,
    ): Part {
        design();
    }
}

/** [lld] Find reached uses before restoring decided choices. An erased test operand cannot keep
 * its producer alive. Restore only the decisions whose original Test survives selection.
 */
export function select<Q extends Question, C extends Codes>(
    question: mut<Q>,
    codes: C,
    closures: IdList<ClosureKey>,
    constants: Arena<Constant>,
    reports: mut<Reports>,
    decisions: PairIndex | null,
): Selection | null {
    design();
}
