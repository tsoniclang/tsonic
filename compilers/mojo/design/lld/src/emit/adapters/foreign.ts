import { design } from "../../../design.js";
import { IdList } from "@base/identity/list";
import type { ExternalId } from "@core/storage/key";
import { type mut, type uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { type Expression } from "../../tree/expression.js";
import { type Statement } from "../../tree/statement.js";
import { type ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";

export function converted(link: mut<Link>, conversion: uint32, value: ExpressionId, type: TypeId): ExpressionId {
    design();
}

export function nativeCallee(link: mut<Link>, id: ExternalId, object: ExpressionId | null): ExpressionId {
    design();
}

export function foreignCall(
    link: mut<Link>,
    caller: ExpressionId | null,
    id: ExternalId,
    given: IdList<Expression>,
): ExpressionId {
    design();
}

export function caught(link: mut<Link>, body: IdList<Statement>, place: ExpressionId): Statement {
    design();
}
