import type { ImplicitlyCopyable } from "../../platform/core.js";
import { type Kind, kindBlock, kindUnsafeCell, kindWord } from "../domains/domains.js";
import type { TypeId } from "./type-rows.js";

// The representation is fixed by the kind. The element remains part of the type.
export class Block implements ImplicitlyCopyable {}
export class UnsafeCell implements ImplicitlyCopyable {}
export class Word implements ImplicitlyCopyable {}
export type CarrierKind = Block | UnsafeCell | Word;

export function carrierKind(kind: Kind): CarrierKind | null {
    if (kind.same(kindBlock)) {
        return new Block();
    }
    if (kind.same(kindUnsafeCell)) {
        return new UnsafeCell();
    }
    if (kind.same(kindWord)) {
        return new Word();
    }
    return null;
}

export class Carrier implements ImplicitlyCopyable {
    readonly kind: CarrierKind;
    readonly element: TypeId;

    constructor(kind: CarrierKind, element: TypeId) {
        this.kind = kind;
        this.element = element;
    }
}
