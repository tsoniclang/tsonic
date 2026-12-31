/** [lld] A kept constant uses the same constant_N suffix at each read, where N is the shared constant number. The joined-program test instantiates the same keys. */
import { design } from "../../../design.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type ConstantId } from "@core/storage/constant";
import { type mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import type { Binding } from "../../tree/binding.js";
import { type Expression } from "../../tree/expression.js";
import { type ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Link } from "../frame/link.js";

export function constantOperand(link: mut<Link>, program: Program, id: ConstantId): ExpressionId {
    design();
}

export function constantValue(link: mut<Link>, program: Program, id: ConstantId): ExpressionId {
    design();
}

export function kept(frame: mut<Frame>, maker: Id<Binding>, id: ConstantId, type: TypeId): ExpressionId {
    design();
}

export function writeMaker(link: mut<Link>, binding: Id<Binding>, type: TypeId, value: ExpressionId): void {
    design();
}

export function textPlace(frame: mut<Frame>, id: ConstantId, type: TypeId, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] A text loan without a module id uses its literal escape answer. A nonconfined text uses the real constantplace accessor even when no module declaration marked the text. */
export function constantLoan(
    frame: mut<Frame>,
    program: Program,
    id: ConstantId,
    type: TypeId,
    confined: boolean,
): ExpressionId {
    design();
}

export function inMemory(link: mut<Link>, name: Id<Binding>): ExpressionId {
    design();
}

/** [lld] The object of a constant or a check. Give every field through `fieldInput` and call `newObject`, which selects the constructor. */
export function objectValue(link: mut<Link>, type: TypeId, parts: IdList<Expression>): ExpressionId {
    design();
}
