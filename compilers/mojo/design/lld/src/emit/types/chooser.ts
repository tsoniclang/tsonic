import type { ExpressionId } from "../frame/expression.js";
/** [lld] One function that chooses between the closed bodies of a routine by the type, at compile time. */
import { design } from "../../../design.js";
import { type Layout } from "../../layout/layout.js";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { type mut } from "@platform/core";
import type { Link } from "../frame/link.js";

/** [lld] def hash[K: Movable, …](key: ReadOf[K, …]) -> UInt32: comptime if K == String: return hash_string(rebind[StringSpan[…]](key)) A body with parameters calls it where each type has a body of its own. */
export function writeChooser(link: mut<Link>, layout: Layout, first: InstanceId): void {
    design();
}

/** [lld] find[Self.K, Self.V], with the arguments as the caller writes them. */
export function calledRoutine(link: mut<Link>, target: InstanceId, source: InstanceKey | null): ExpressionId {
    design();
}
