import { design } from "../../../design.js";
import { type RuntimeRole } from "@source/facts";
import { IdList } from "@base/identity/list";
import type { ExternalId } from "@core/storage/key";
import { type mut } from "@platform/core";
import { type Expression } from "../../tree/expression.js";
import { type ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";

export function damaged(link: mut<Link>, message: ExpressionId): ExpressionId {
    design();
}

export function runtimeExpression(
    link: mut<Link>,
    id: ExternalId,
    role: RuntimeRole,
    given: IdList<Expression>,
    loop: ExpressionId | null,
): ExpressionId {
    design();
}
