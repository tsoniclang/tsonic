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

/** [lld] Bind the validated external and apply the driver and executor requirements from selection.facts. */
export function writeLibrary(link: mut<Link>, types: Closed, id: ExternalId): void {
    design();
}
