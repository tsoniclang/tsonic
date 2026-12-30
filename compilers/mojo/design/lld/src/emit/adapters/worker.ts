import { design } from "../../../design.js";
import { Id } from "@base/identity/id";
import type { ExternalId } from "@core/storage/key";
import { type mut, type uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { type Type } from "../../tree/type.js";
import { type ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";

export function boundedWorker(
    link: mut<Link>,
    id: ExternalId,
    operation: TypeId,
    value: ExpressionId,
    input: uint32,
): ExpressionId {
    design();
}

export function workType(link: mut<Link>, work: ExpressionId): Id<Type> {
    design();
}
