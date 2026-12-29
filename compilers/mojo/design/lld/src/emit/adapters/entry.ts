import { design } from "../../../design.js";
import type { ExternalId } from "@core/storage/key";
import { type mut, type uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { type ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";

export function receiverEntry(
    link: mut<Link>,
    id: ExternalId,
    type: TypeId,
    value: ExpressionId,
    input: uint32,
): ExpressionId {
    design();
}
