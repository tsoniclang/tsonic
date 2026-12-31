import { design } from "../../../design.js";
import { type ConstantId } from "@core/storage/constant";
import type { Program } from "@program/rows/program";
import type { Scalar } from "@types/domains/value";
import { type mut } from "@platform/core";
import type { Layout } from "../../layout/layout.js";
import type { Tree } from "../../tree/tree.js";
import { type ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";

export function scalar(tree: mut<Tree>, value: Scalar): ExpressionId {
    design();
}

export function constantValue(link: mut<Link>, program: Program, layout: Layout, id: ConstantId): ExpressionId {
    design();
}

/** [lld] Build the selected constant from its exact bits, closed types and reached callable identity. */
export function newConstant(link: mut<Link>, program: Program, layout: Layout, id: ConstantId): ExpressionId {
    design();
}

/** [lld] A constant that is only read. All uses share one module object if it is built and has no observable end. Otherwise make a new value. */
export function readConstant(link: mut<Link>, program: Program, layout: Layout, id: ConstantId): ExpressionId {
    design();
}

export function writeConstant(link: mut<Link>, program: Program, layout: Layout, id: ConstantId): void {
    design();
}
