// LLD 11 §§1–2. Use only the element of the published closed carrier.
import { type Carrier, Block, UnsafeCell } from "@types/rows/carrier";
import { type Kind, kindBoolean, kindNominal } from "@types/domains/domains";
import { atomicElement } from "@types/builtins/orders";
import type { TypeId } from "@types/rows/type-rows";

export class Element implements ImplicitlyCopyable {
    readonly id: TypeId;
    readonly kind: Kind;
    readonly spelling: string;
    readonly pointer: boolean;

    constructor(id: TypeId, kind: Kind, spelling: string, pointer: boolean) {
        this.id = id;
        this.kind = kind;
        this.spelling = spelling;
        this.pointer = pointer;
    }

    synchronized(): boolean { return this.kind.same(kindBoolean) || this.pointer; }
}

export function carrierType(row: Carrier, element: Element): string {
    if (!row.element.same(element.id) || element.spelling.isEmpty) throw new Error("Missing closed carrier element");
    const suffix = "<" + element.spelling + ">";
    const runtime = "global::Tsonic.Runtime.";
    if (is<Block>(row.kind)) return runtime + "Block" + suffix;
    if (is<UnsafeCell>(row.kind)) return runtime + "Cell" + suffix;
    if (!atomicElement(element.kind, element.pointer) || element.pointer !== element.kind.same(kindNominal))
        throw new Error("Unsupported Word element");
    return runtime + (element.synchronized() ? "LockedWord" : "Word") + suffix;
}
