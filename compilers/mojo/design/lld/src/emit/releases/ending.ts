/** [lld] Use the declared step parameter for the corresponding end. Generic hooks receive their closed step argument. */
/** [lld] When one planned parameter supplies the only end of the owner, project the associated Error of that parameter in the conformance and the consuming method. */
/** [lld]
 * Owns: Native release declarations for selected types.
 * Write Planned only for the standalone method in the selected family plan. Keep conditional native ends for applications whose fields need no plan.
 * Excludes: Discovering exit paths or constructing cleanup order.
 */

import type { Method } from "../../tree/item.js";
import type { Routine } from "../../tree/routine.js";
import type { TypeParameter } from "../../tree/type.js";
import { design } from "../../../design.js";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { InstanceId } from "@core/storage/key";
import type { mut, uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { Binding } from "../../tree/binding.js";
import { StructForm } from "../../tree/item.js";
import type { CopyForm } from "../../tree/item.js";
import type { Statement } from "../../tree/statement.js";

export function planned(link: Link, type: TypeId): boolean {
    design();
}

export function released(link: mut<Link>, type: TypeId, value: ExpressionId, loop: ExpressionId | null): ExpressionId {
    design();
}

export function releaseProducer(
    link: mut<Link>,
    type: TypeId,
    value: ExpressionId,
    loop: ExpressionId | null,
): ExpressionId {
    design();
}

export function containerRelease(link: mut<Link>, type: TypeId, inside: TypeId, value: ExpressionId): ExpressionId {
    design();
}

export function ending(link: mut<Link>, type: TypeId, value: ExpressionId, loop: ExpressionId | null): Statement {
    design();
}

export class Endings {
    constructor() {
        design();
    }

    add(this: mut<Endings>, link: mut<Link>, statement: Statement, throws: boolean): void {
        design();
    }
    /** [lld] A step that raises `Failure`, also where the function raises the type that its caller names. */
    native(this: mut<Endings>, link: mut<Link>, statement: Statement, throws: boolean): void {
        design();
    }

    include(this: mut<Endings>, statement: Id<Statement>, throws: boolean): void {
        design();
    }

    count(): uint32 {
        design();
    }

    finish(link: mut<Link>): IdList<Statement> {
        design();
    }

    failed(link: mut<Link>, failure: Id<Binding>): IdList<Statement> {
        design();
    }

    routed(link: mut<Link>, passing: IdList<Statement>): IdList<Statement> {
        design();
    }

    /** [lld] Use the parameter end for a field written with a storage parameter or an owned open argument. Only a selected typed end uses its own step. */
    endField(
        this: mut<Endings>,
        link: mut<Link>,
        name: string,
        parameter: boolean,
        type: TypeId,
        loop: ExpressionId | null,
    ): void {
        design();
    }
}

/** [lld] Transfer the field at its actual origins. The release entry infers them directly. */
export function fieldEnding(link: mut<Link>, type: TypeId, place: ExpressionId, loop: ExpressionId | null): Statement {
    design();
}

/** [lld] Give the only field of a consumed object a name before the call. Mojo ends the parts of a `deinit` object at their last use, so a finally block cannot read them any more. A plain value is copied into the name, any other one is moved. */
export function takenField(
    link: mut<Link>,
    type: TypeId,
    place: ExpressionId,
    statements: mut<IdList<Statement>>,
): ExpressionId {
    design();
}

/** [lld] Invoke the selected hook as a method on its receiver, passing the executor only when required by the signature. Use a free symbol for hooks with a standalone ABI. */
export function hooked(
    link: mut<Link>,
    hook: InstanceId,
    value: ExpressionId,
    loop: ExpressionId | null,
): ExpressionId {
    design();
}

export function structForm(link: mut<Link>, type: TypeId, copies: CopyForm): StructForm {
    design();
}

export const closeFrames = "closeframes";

export const closeInline = "closeinline";

/** [lld] def release[E: Raised = Never](deinit self) raises E The body comes between the two calls: its ends name `E`. */
export function openEnd(link: mut<Link>): TypeParameter {
    design();
}

export function closeEnd(link: mut<Link>, error: TypeParameter, routine: Routine): Method {
    design();
}

/** [lld] try: step except failure: raise raised[E](failure^) */
export function passed(link: mut<Link>, statements: IdList<Statement>): Statement {
    design();
}

/** [lld] Whether the value has an end that only its type argument knows: end[E](value^) */
export function opens(link: Link, source: TypeId | null): boolean {
    design();
}

/** [lld] The bound can supply an end only when no typed step or executor is required. */
export function boundEnd(link: Link, source: TypeId | null, type: TypeId): boolean {
    design();
}

export function openRelease(link: mut<Link>, type: TypeId, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] The same for a value with the type of its declaration. */
export function declaredEnding(
    link: mut<Link>,
    source: TypeId | null,
    type: TypeId,
    value: ExpressionId,
    loop: ExpressionId | null,
): Statement {
    design();
}
