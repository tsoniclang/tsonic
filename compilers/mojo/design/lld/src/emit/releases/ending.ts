/** [lld] When one planned parameter supplies the only end of the owner, project the associated Error of that parameter in the conformance and the consuming method. */
/** [lld]
 * Owns: Native release declarations for selected types.
 * Excludes: Discovering exit paths or constructing cleanup order.
 */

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

export function stepRelease(number: uint32): string {
    design();
}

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
}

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

export function endField(
    link: mut<Link>,
    endings: mut<Endings>,
    name: string,
    type: TypeId,
    loop: ExpressionId | null,
): void {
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
