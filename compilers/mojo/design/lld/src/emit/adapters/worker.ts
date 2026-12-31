import { design } from "../../../design.js";
import { Id } from "@base/identity/id";
import type { ExternalId, InstanceId } from "@core/storage/key";
import type { mut, uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import type { Type } from "../../tree/type.js";

/** [lld] Cache transfers by external, input and direct or selected entry. The selected entry consumes the original callable inside run. Leave refusal cleanup on the transfer and return the same outcome as direct invocation. */
export function boundedWorker(
    link: mut<Link>,
    id: ExternalId,
    operation: TypeId,
    value: ExpressionId,
    input: uint32,
    scopedWorker: InstanceId | null,
): ExpressionId {
    design();
}

export function workType(link: mut<Link>, work: ExpressionId): Id<Type> {
    design();
}

/** [lld] The call on a thread of its own, without the executor of a caller. */
export const launchName = "launch";
