// LLD 10. Only the closed type row selects a carrier. A user class name never does.
import type { Id } from "@base/identity/id";
import { Error, is, type mut } from "@platform/core";
import { atomicElement } from "@types/builtins/orders";
import { kindBoolean } from "@types/domains/domains";
import { Block, type Carrier, UnsafeCell } from "@types/rows/carrier";
import { runtimeInterior, runtimeSlots } from "../../runtime/catalog.js";
import { intrinsicUInt8 } from "../../tree/intrinsic.js";
import type { Type } from "../../tree/type.js";
import type { Link } from "../frame/link.js";
import { typeOf1, valueType } from "./typing.js";

export function carrierType(link: mut<Link>, carrier: Carrier): Id<Type> {
    const type = carrier.element;
    const element = valueType(link, type);
    if (is<Block>(carrier.kind)) {
        const slots = link.runtime(runtimeSlots);
        return typeOf1(link, slots, element);
    }
    if (is<UnsafeCell>(carrier.kind)) {
        const cell = link.runtime(runtimeInterior);
        return typeOf1(link, cell, element);
    }
    const kind = link.program.types.kind(type);
    if (!atomicElement(kind, false)) {
        throw new Error("Unsupported Mojo atomic element");
    }
    const atomic = link.library("std.atomic", "Atomic");
    const scalar = kind.same(kindBoolean) ? link.plain(intrinsicUInt8) : element;
    return typeOf1(link, atomic, scalar);
}
