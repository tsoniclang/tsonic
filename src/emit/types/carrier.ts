// LLD 10. Only the closed type row selects a carrier. A user class name never does.
import type { Id } from "@base/identity/id";
import { Error, is, type mut } from "@platform/core";
import { atomicElement } from "@types/builtins/orders";
import { kindBoolean } from "@types/domains/domains";
import { Block, type Carrier, UnsafeCell } from "@types/rows/carrier";
import { runtimeAddressWord, runtimeInterior, runtimeSlots } from "../../runtime/catalog.js";
import { intrinsicUInt8 } from "../../tree/intrinsic.js";
import type { Type } from "../../tree/type.js";
import type { Link } from "../frame/link.js";
import { atomicAddress, typeOf1, valueType } from "./typing.js";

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
    const address = atomicAddress(link, type);
    if (!atomicElement(kind, address)) throw new Error("Unsupported Mojo atomic element");
    if (address) {
        if (link.gpu.device !== null) throw new Error("A host address word cannot be emitted on a device");
        const word = link.runtime(runtimeAddressWord);
        return typeOf1(link, word, element);
    }
    const atomic = link.library("std.atomic", "Atomic");
    const scalar = kind.same(kindBoolean) ? link.plain(intrinsicUInt8) : element;
    return typeOf1(link, atomic, scalar);
}
