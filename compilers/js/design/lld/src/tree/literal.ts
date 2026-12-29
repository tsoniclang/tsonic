import { design } from "../../design.js";
import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import { primaryStrength, unaryStrength } from "./precedence.js";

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
    readonly negative: boolean;
    readonly magnitude: uint32;

    constructor(negative: boolean, magnitude: uint32) {
        design();
    }
}

export class WideLiteral implements ImplicitlyCopyable {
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

class Keyword implements ImplicitlyCopyable {
    readonly text: string;
    readonly strength: uint32;

    constructor(text: string, strength: uint32) {
        this.text = text;
        this.strength = strength;
    }
}

export type { Keyword };

export const keywordNull = new Keyword("null", primaryStrength);
export const keywordEmpty = new Keyword("void 0", unaryStrength);
export const keywordThis = new Keyword("this", primaryStrength);
