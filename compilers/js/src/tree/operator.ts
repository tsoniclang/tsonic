import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import {
    andStrength,
    bitAndStrength,
    bitOrStrength,
    bitXorStrength,
    coalesceStrength,
    equalityStrength,
    orStrength,
    powerStrength,
    productStrength,
    relationStrength,
    shiftStrength,
    sumStrength,
} from "./precedence.js";

class BinaryOperator implements ImplicitlyCopyable {
    readonly text: string;
    readonly strength: uint32;

    constructor(text: string, strength: uint32) {
        this.text = text;
        this.strength = strength;
    }

    same(other: BinaryOperator): boolean {
        return this.text === other.text;
    }
}

class UnaryOperator implements ImplicitlyCopyable {
    readonly text: string;

    constructor(text: string) {
        this.text = text;
    }
    same(other: UnaryOperator): boolean {
        return this.text === other.text;
    }
}

export type { BinaryOperator, UnaryOperator };

export const operatorAdd = new BinaryOperator("+", sumStrength);
export const operatorSubtract = new BinaryOperator("-", sumStrength);
export const operatorMultiply = new BinaryOperator("*", productStrength);
export const operatorDivide = new BinaryOperator("/", productStrength);
export const operatorRemainder = new BinaryOperator("%", productStrength);
export const operatorPower = new BinaryOperator("**", powerStrength);
export const operatorBitAnd = new BinaryOperator("&", bitAndStrength);
export const operatorBitOr = new BinaryOperator("|", bitOrStrength);
export const operatorBitXor = new BinaryOperator("^", bitXorStrength);
export const operatorShiftLeft = new BinaryOperator("<<", shiftStrength);
export const operatorShiftRight = new BinaryOperator(">>", shiftStrength);
export const operatorShiftUnsigned = new BinaryOperator(">>>", shiftStrength);
export const operatorEqual = new BinaryOperator("===", equalityStrength);
export const operatorNotEqual = new BinaryOperator("!==", equalityStrength);
export const operatorLess = new BinaryOperator("<", relationStrength);
export const operatorLessEqual = new BinaryOperator("<=", relationStrength);
export const operatorGreater = new BinaryOperator(">", relationStrength);
export const operatorGreaterEqual = new BinaryOperator(">=", relationStrength);
export const operatorInstance = new BinaryOperator("instanceof", relationStrength);
export const operatorAnd = new BinaryOperator("&&", andStrength);
export const operatorOr = new BinaryOperator("||", orStrength);
export const operatorCoalesce = new BinaryOperator("??", coalesceStrength);

export const operatorNegate = new UnaryOperator("-");
export const operatorNot = new UnaryOperator("!");
export const operatorComplement = new UnaryOperator("~");
export const operatorTypeof = new UnaryOperator("typeof ");

export const operatorAwait = new UnaryOperator("await ");
