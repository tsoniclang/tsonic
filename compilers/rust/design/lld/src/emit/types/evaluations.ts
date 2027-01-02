/** [lld] Lower a computed operand to one typed associated constant on the unit receiver.
 * Build the context product from the written requirements. Use right nested
 * pairs for independent components. A plain component is unit. An executor
 * component is a loan. Form a member projection on its declared predicate.
 * A disposal requirement whose range contains a task generates a Rust
 * predicate on the published operand. The unit receiver implements it
 * once per type and effect. Its associated Context is the executor for
 * transfer or a driver-dependent end and unit otherwise. Use one
 * projected context per independent requirement of a mixed routine.
 * A fixed driver supplies every component through the runtime Context trait.
 * One native associated constant gives a closed Tsonic type its program identity.
 * Supply the published term once even across several uses and closure paths.
 * A forwarded identity constrains the substituted argument. An arrow reads its
 * enclosing routine's bound. No closed type number enters an open expression.
 * A worklist for a recursive record has a concrete release implementation. Require
 * the joined operation on the entire projected record wherever the same End is carried.
 * A recursive supplier gives it a name even when a different supplier can fail.
 * At a symbolic input, qualify a computed value by its declared arguments. Dispatch a static parameter, open number or ordinary value to its own representation.
 * Constrain each routine by the evaluation tuples that shared carried to its definition,
 * using their projected terms, including closed positions. Give a repeated tuple one bound.
 * Only an expression at the original site reads the associated value.
 * Name its trait by the published expression. Its arguments are exactly the free binders
 * in shared order, including const arguments with their native domains. The same applied
 * trait qualifies the expression and constrains its generic definition. For each distinct
 * reached argument tuple write one closed answer, including the empty tuple. Exclusions
 * supply no value. Never substitute a particular application into the generic body.
 */
import { design } from "../../../design.js";
import { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import type { InstanceId } from "@core/storage/key";
import type { mut, uint32 } from "@platform/core";
import type { Expression } from "../../tree/expression.js";
import type { Supplier } from "@program/targets/needs/answers";
import type { List } from "@platform/list";
import type { Tree } from "../../tree/tree.js";
import type { Type } from "../../tree/type.js";
import type { Source } from "../frame/source.js";
import type { Forms } from "./typing.js";
import type { ConstantId } from "@core/storage/constant";
import type { SymbolicLiteral } from "@program/targets/control/events";

/** [lld] Pass each associated context by value for a conditional driver in the written requirement order. Use the ordinary executor type if none vary. */
export function contexts(tree: mut<Tree>, forms: Forms, id: InstanceId, named: boolean): Type | null {
    design();
}

/** [lld] Supply the callee's associated contexts in requirement order.
 * The function's suppliers follow the receiver's in the published list.
 * Distinguish two substitutions of the same operation by caller requirement identity.
 * An ordinary fixed argument of a mixed caller uses unit. */
export function contextArgument(
    tree: mut<Tree>,
    page: Source,
    target: InstanceId,
    driver: boolean,
    supplies: List<Supplier> | null,
): Id<Expression> | null {
    design();
}

/** [lld] Make a single consuming operation, preserving the saved end's control flow. */
export function memberContext(tree: mut<Tree>, page: Source, index: uint32): Id<Expression> {
    design();
}

/** [lld] Invoke the disposal with the exact requirement's context. */
export function disposeValue(tree: mut<Tree>, page: Source, index: uint32, value: Id<Expression>): Id<Expression> {
    design();
}

export function evaluationTraits(tree: mut<Tree>, forms: Forms): boolean {
    design();
}

export function evaluationBounds(tree: mut<Tree>, page: Source, id: InstanceId, rows: mut<IdList<Type>>): void {
    design();
}

export function constantInput(tree: mut<Tree>, page: Source, id: ConstantId | SymbolicLiteral): Id<Expression> | null {
    design();
}
