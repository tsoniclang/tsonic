// LLD 11 §§1–2. Use only the element of the published closed carrier.
import { Id } from "@base/identity/id";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Program } from "@program/rows/program";
import { rolePointer } from "@source/facts";
import { type Carrier, carrierBlock, carrierUnsafeCell, carrierWord } from "@types/rows/carrier";
import { floating, type Kind, kindChar, numeric } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { scalarName } from "./class.js";
import { title } from "./platform.js";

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

// Whether the program has an atomic word of a pointer.
export function pointerWords(program: Program): boolean {
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const row = program.types.carrier(new Id<TypeRow>(i));
        if (row !== null && row.kind.same(carrierWord) && !program.types.open(row.element)) {
            const layout = program.classLayout(row.element);
            if (layout !== null && rolePointer.same(layout.form.runtime)) {
                return true;
            }
        }
    }
    return false;
}

// The operations of a word in a body for several types: PlainWord<int, AddInt>.
export function wordPolicy(kind: Kind, spelling: string): string {
    const name = scalarName(kind);
    if (name === null) {
        const at = spelling.startsWith("RawAddress<") ? spelling.find("<") : null;
        if (at === null) {
            throw new Error("An atomic word of a type without an atomic operation");
        }
        return "PointerWord" + spelling.slice(at, spelling.end());
    }
    const domain = kind.same(kindChar) ? null : numeric(kind);
    const add = domain === null || floating(domain) ? `NoAdd<${name}>` : "Add" + title(name, true);
    return `PlainWord<${name}, ${add}>`;
}

export function carrierType(row: Carrier, element: Element): string {
    if (!row.element.same(element.id) || element.spelling.isEmpty()) {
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
    if (element.managedOrigin) {
        throw new Error("A pointer with managed provenance has no atomic representation");
    }
    return runtime + "Word" + suffix;
}
