import { design } from "../../../design.js";
import { IdList } from "@base/identity/list";
import { type mut } from "@platform/core";
import { ArrayShape, ListShape, type Shapes } from "../../layout/model/shape.js";
import { type Expression } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";
import { type ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";

export function arrayOf(link: mut<Link>, shape: ArrayShape | ListShape, items: IdList<Expression>): ExpressionId {
    design();
}

export function emptyList(link: mut<Link>, shape: ListShape, size: ExpressionId): ExpressionId {
    design();
}

export function emptyArray(tree: mut<Tree>, shape: ArrayShape): ExpressionId {
    design();
}

export function zeroArray(tree: mut<Tree>, shapes: Shapes, shape: ArrayShape): ExpressionId {
    design();
}
