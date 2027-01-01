import type { ModuleConstantId } from "@core/storage/key";
import type { ExpressionRef } from "@core/bodies/structure";
import type { Reading } from "../frame/source.js";
/** [lld] Publish once in the declaring accessor and return its read reference with the process-long ImmStaticOrigin. A named key combines program key, unique module path and declared binding, with the selected type of a class member. An unnamed escaping literal uses its source module, span and type instead. */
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

export function writeAccessor(link: mut<Link>, binding: Id<Binding>, id: ModuleConstantId, value: ExpressionId): void {
    design();
}

/** [lld] A read and a projection use the same declared accessor. Only a borrowed inline text needs a local String. */
export function declaredPlace(frame: mut<Frame>, id: ModuleConstantId, loan: boolean): ExpressionId {
    design();
}

/** [lld] A text loan without a module id uses its literal escape answer. A nonconfined text uses the real constantplace accessor even when no module declaration marked the text. */
export function constantLoan(
    frame: mut<Frame>,
    reading: Reading,
    id: ConstantId,
    expression: ExpressionRef,
    confined: boolean,
): ExpressionId {
    design();
}

/** [lld] The object of a constant or a check. Give every field through `fieldInput` and call `newObject`, which selects the constructor. */
export function objectValue(link: mut<Link>, type: TypeId, parts: IdList<Expression>): ExpressionId {
    design();
}
