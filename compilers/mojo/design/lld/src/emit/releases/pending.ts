import { design } from "../../../design.js";
import { type mut, type uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { Method } from "../../tree/item.js";
import type { Link } from "../frame/link.js";

export function pendingFields(link: mut<Link>, type: TypeId): Method {
    design();
}

export function owningRelease(link: mut<Link>, type: TypeId, number: uint32): void {
    design();
}
