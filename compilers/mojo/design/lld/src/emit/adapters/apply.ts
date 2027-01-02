/** [lld] The caller provides the resolved native form. Keep its origin arguments when selecting the whole-object constructor. */
/** [lld] A text span parameter names bytes, so taking its address cannot supply a pointer to String. */
import { design } from "../../../design.js";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { mut, owned, uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import type { RuntimeName } from "../../runtime/catalog.js";
import type { Expression } from "../../tree/expression.js";
import type { Statement } from "../../tree/statement.js";
import type { Type } from "../../tree/type.js";

export function applied(link: mut<Link>, name: RuntimeName, type: Id<Type>, input: ExpressionId): ExpressionId {
    design();
}

export function appliedTo(link: mut<Link>, name: RuntimeName, type: Id<Type>): ExpressionId {
    design();
}

export function applied2(
    link: mut<Link>,
    name: RuntimeName,
    type: Id<Type>,
    first: ExpressionId,
    second: ExpressionId,
): ExpressionId {
    design();
}

/** [lld] Follow all place-preserving projections to one storage root. A value-producing call, including a selected copy, is not a place. */
export function hasStorage(link: Link, input: ExpressionId): boolean {
    design();
}
export function requirePlace(link: Link, input: ExpressionId): void {
    design();
}

export function requireLoanType(link: mut<Link>, actual: TypeId, wanted: TypeId): void {
    design();
}

export function runtimeCall(link: mut<Link>, name: RuntimeName, input: ExpressionId): ExpressionId {
    design();
}

export function runtimeCall2(
    link: mut<Link>,
    name: RuntimeName,
    first: ExpressionId,
    second: ExpressionId,
): ExpressionId {
    design();
}

export function runtimeCall3(
    link: mut<Link>,
    name: RuntimeName,
    first: ExpressionId,
    second: ExpressionId,
    third: ExpressionId,
): ExpressionId {
    design();
}

export function runtimeCalls(link: mut<Link>, name: RuntimeName, inputs: IdList<Expression>): ExpressionId {
    design();
}

export function whichConstructor(link: mut<Link>, number: uint32): ExpressionId {
    design();
}

/** [lld] An object made from all its fields, given as `fieldInput`s. If the class has written constructors, the first input names the constructor that takes every field. */
export function newObject(
    link: mut<Link>,
    type: TypeId,
    form: Id<Type>,
    fields: owned<IdList<Expression>>,
): ExpressionId {
    design();
}

export function caught(link: mut<Link>, body: IdList<Statement>, place: ExpressionId): Statement {
    design();
}

/** [lld] Abort for a damaged installation outside the catchable failure route. */
export function damaged(link: mut<Link>, message: ExpressionId): ExpressionId {
    design();
}
