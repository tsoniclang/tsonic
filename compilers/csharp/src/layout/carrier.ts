// LLD 11 §§1–2. Use only the element of the published closed carrier.
import type { ImplicitlyCopyable } from "@platform/core";
import { type Carrier, carrierBlock, carrierUnsafeCell } from "@types/rows/carrier";
import { type Kind, kindBoolean, kindNominal } from "@types/domains/domains";
import { atomicElement } from "@types/builtins/orders";
import type { TypeId } from "@types/rows/type-rows";

export class Element implements ImplicitlyCopyable {
    readonly id: TypeId;
    readonly kind: Kind;
    readonly spelling: string;
    readonly pointer: boolean;
    readonly managedOrigin: boolean;

    constructor(id: TypeId, kind: Kind, spelling: string, pointer: boolean, managedOrigin: boolean) {
        this.id = id;
        this.kind = kind;
        this.spelling = spelling;
        this.pointer = pointer;
        this.managedOrigin = managedOrigin;
    }
}

export function carrierType(row: Carrier, element: Element): string {
    if (!row.element.same(element.id) || element.spelling.isEmpty) {
        throw new Error("Missing closed carrier element");
    }
    const suffix = "<" + element.spelling + ">";
    const runtime = "global::Tsonic.Runtime.";
    if (carrierBlock.same(row.kind)) {
        return runtime + "Block" + suffix;
    }
    if (carrierUnsafeCell.same(row.kind)) {
        return runtime + "Interior" + suffix;
    }
    if (!atomicElement(element.kind, element.pointer) || element.pointer !== element.kind.same(kindNominal)) {
        throw new Error("Unsupported Word element");
    }
    if (element.kind.same(kindBoolean)) {
        return runtime + "Word<byte>";
    }
    if (element.managedOrigin) {
        throw new Error("A pointer with managed provenance has no atomic representation");
    }
    if (element.pointer) {
        return runtime + "Word<nint>";
    }
    return runtime + "Word" + suffix;
}
