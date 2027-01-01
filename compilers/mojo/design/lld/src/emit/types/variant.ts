/** [lld] Branch on the tag selected for the containing union. A release and a copy must compare the same tag as construction. */
/** [lld] The statement builder owns the statement it appends. Transfer that statement to the tree. */
import { design } from "../../../design.js";
import { Id } from "@base/identity/id";
import { type mut, type uint32 } from "@platform/core";
import { type TypeId } from "@types/rows/type-rows";
import type { Block } from "../../tree/block.js";
import { If } from "../../tree/statement.js";
import { Type } from "../../tree/type.js";
import { type ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";

export function armBranch(link: mut<Link>, code: uint32, tag: ExpressionId, yes: Block, tail: If | null): If {
    design();
}

export function writeUnion(link: mut<Link>, type: TypeId): void {
    design();
}

export function writeScalarArm(link: mut<Link>, type: TypeId): void {
    design();
}

export function deviceUnion(link: mut<Link>, type: TypeId): Id<Type> {
    design();
}
