import { design } from "../../design.js";
import type { ImplicitlyCopyable, uint32 } from "@platform/core";

export class TextLiteral implements ImplicitlyCopyable {
    readonly value: string;

    constructor(value: string) {
        design();
    }
}

export class TruthLiteral implements ImplicitlyCopyable {
    readonly value: boolean;

    constructor(value: boolean) {
        design();
    }
}

export class IntegerLiteral implements ImplicitlyCopyable {
    readonly high: uint32;
    readonly low: uint32;
    readonly signed: boolean;

    constructor(high: uint32, low: uint32, signed: boolean) {
        design();
    }
}

export class FloatLiteral implements ImplicitlyCopyable {
    readonly high: uint32;
    readonly low: uint32;
    readonly single: boolean;

    constructor(high: uint32, low: uint32, single: boolean) {
        design();
    }
}

class AbsentLiteral implements ImplicitlyCopyable {
    readonly text: string;

    constructor(text: string) {
        this.text = text;
    }
}

export type { AbsentLiteral };

export const absent = new AbsentLiteral("None");
