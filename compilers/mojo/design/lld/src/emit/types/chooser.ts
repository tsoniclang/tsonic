/** [lld] One function that chooses between the closed bodies of a routine by the type, at compile time. */
import { design } from "../../../design.js";
import { type Layout } from "../../layout/layout.js";
import type { InstanceId } from "@core/storage/key";
import { type mut } from "@platform/core";
import type { Link } from "../frame/link.js";

/** [lld] def hash[K: Movable, …](key: ReadOf[K, …]) -> UInt32: comptime if K == String: return hash_string(rebind[StringSpan[…]](key)) A body with parameters calls it where each type has a body of its own. */
export function writeChooser(link: mut<Link>, layout: Layout, first: InstanceId): void {
    design();
}
