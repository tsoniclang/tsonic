import type { ImplicitlyCopyable } from "../../platform/core.js";
import { type Kind, kindBlock, kindUnsafeCell, kindWord } from "../domains/domains.js";
import type { TypeId } from "./type-rows.js";

// The representation is fixed by the kind. The element remains part of the type.
class CarrierForm implements ImplicitlyCopyable {
    private readonly label: string;
    constructor(label: string) {
        this.label = label;
    }
    same(other: CarrierForm): boolean {
        return this.label === other.label;
    }
}

export type { CarrierForm };

export const carrierBlock = new CarrierForm("Block");
export const carrierUnsafeCell = new CarrierForm("UnsafeCell");
export const carrierWord = new CarrierForm("Word");

export function carrierKind(kind: Kind): CarrierForm | null {
    if (kind.same(kindBlock)) {
        return carrierBlock;
    }
    if (kind.same(kindUnsafeCell)) {
        return carrierUnsafeCell;
    }
    if (kind.same(kindWord)) {
        return carrierWord;
    }
    return null;
}

export class Carrier implements ImplicitlyCopyable {
    readonly kind: CarrierForm;
    readonly element: TypeId;

    constructor(kind: CarrierForm, element: TypeId) {
        this.kind = kind;
        this.element = element;
    }
}
