// LLD 10. Only the closed type row selects a carrier. A user class name never does.
import type { Id } from "@base/identity/id";
import type { mut } from "@platform/core";
import { kindBoolean } from "@types/domains/domains";
import { carrierBlock, type Carrier, carrierUnsafeCell } from "@types/rows/carrier";
import { runtimeInterior, runtimeSlots } from "../../runtime/catalog.js";
import { intrinsicUInt8 } from "../../tree/intrinsic.js";
import type { Type } from "../../tree/type.js";
import type { Link } from "../frame/link.js";

export function carrierType(link: mut<Link>, carrier: Carrier, element: Id<Type>): Id<Type> {
    const type = carrier.element;
    if (carrier.kind.same(carrierBlock)) {
        const slots = link.runtime(runtimeSlots);
        return link.typeOf1(slots, element);
    }
    if (carrier.kind.same(carrierUnsafeCell)) {
        const cell = link.runtime(runtimeInterior);
        return link.typeOf1(cell, element);
    }
    const kind = link.program.types.kind(type);
    const atomic = link.library("std.atomic", "Atomic");
    const scalar = kind.same(kindBoolean) ? link.plain(intrinsicUInt8) : element;
    return link.typeOf1(atomic, scalar);
}
