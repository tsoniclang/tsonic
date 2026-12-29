import { design } from "../../../design.js";
import type { Shapes } from "../../layout/size.js";
import { type ConstantId } from "@core/storage/constant";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/selection/selection";
import { type Refusal } from "@program/targets/refusal";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../../layout/layout.js";
import { Aggregate, type Operand } from "../../tree/expression.js";
import { type Tree } from "../../tree/tree.js";

export function constants(program: Program, selected: Selection, layout: mut<Layout>, tree: mut<Tree>): Refusal | null {
    design();
}

export function lentConstants(program: Program, layout: mut<Layout>, tree: mut<Tree>): Refusal | null {
    design();
}

export function zeroArray(shapes: Shapes, id: TypeId): Aggregate | null {
    design();
}

export function constantOperand(shapes: Shapes, id: ConstantId): Operand | null {
    design();
}
