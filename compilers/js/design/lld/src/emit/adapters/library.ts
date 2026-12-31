import { design } from "../../../design.js";
import type { ExternalId } from "@core/storage/key";
import type { TypeId } from "@types/rows/type-rows";
import { type mut } from "@platform/core";
import type { Closed } from "../frame/closed.js";
import type { Link } from "../frame/link.js";

export function writeObject(link: mut<Link>, types: Closed, type: TypeId): void {
    design();
}

export function writeRecord(link: mut<Link>, types: Closed, type: TypeId, taking: boolean): void {
    design();
}

/** [lld] Bind the checked external. Use its parameterName at the receiver-inclusive signature position. Preserve authored spelling ahead of generated receiver, key, result and executor bindings. A hidden argument never shifts a later parameter's position. Append its selected executor to adapter parameters. Pass it to the host only for the declared effect. For a formal with its own executor provider leave the callback in that provider's context. For task.suspend insert the optional question and selected installer before the caller executor. */
export function writeLibrary(link: mut<Link>, types: Closed, id: ExternalId): void {
    design();
}
