import { design } from "../../../design.js";
import { IdList } from "@base/identity/list";
import type { ExternalId } from "@core/storage/key";
import { type mut } from "@platform/core";
import { type Expression } from "../../tree/expression.js";
import { type ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";

export function archiveCall(link: mut<Link>, id: ExternalId, symbol: string, given: IdList<Expression>): ExpressionId {
    design();
}
