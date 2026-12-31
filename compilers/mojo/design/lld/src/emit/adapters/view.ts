import { design } from "../../../design.js";
import { type mut } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { type Intrinsic } from "../../tree/intrinsic.js";
import { type ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";

export function plainInvoke(link: mut<Link>, name: Intrinsic, value: ExpressionId): ExpressionId {
    design();
}

export function counted(link: mut<Link>, value: ExpressionId): ExpressionId {
    design();
}

export function viewed(link: mut<Link>, type: TypeId, value: ExpressionId): ExpressionId {
    design();
}
