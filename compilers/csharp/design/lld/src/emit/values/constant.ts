import { design } from "../../../design.js";
import type { Shapes } from "../../layout/size.js";
import { type ConstantId } from "@core/storage/constant";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/publication/select";
import { type Refusal } from "@program/targets/refusal";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../../layout/layout.js";
import { Aggregate, type Operand } from "../../tree/expression.js";
import { type Tree } from "../../tree/tree.js";

/** [lld] Reserve demanded cells once in Layout.cells. Keep the module and authored name with its single definition. Anonymous lent values remain support storage. */
export function constants(program: Program, selected: Selection, layout: mut<Layout>, tree: mut<Tree>): Refusal | null {
    design();
}

/** [lld] Extend the same set for additional references, without scanning completed constants. */
export function lentConstants(program: Program, layout: mut<Layout>, tree: mut<Tree>): Refusal | null {
    design();
}

export function zeroArray(shapes: Shapes, id: TypeId): Aggregate | null {
    design();
}

export function constantOperand(shapes: Shapes, id: ConstantId): Operand | null {
    design();
}
