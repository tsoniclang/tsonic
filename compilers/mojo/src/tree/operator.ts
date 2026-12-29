import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import {
    andStrength,
    bitAndStrength,
    bitOrStrength,
    bitXorStrength,
    notStrength,
    orStrength,
    powerStrength,
    productStrength,
    relationStrength,
    shiftStrength,
    sumStrength,
    unaryStrength,
} from "./precedence.js";

class BinaryOperator implements ImplicitlyCopyable {
    readonly text: string;
    readonly strength: uint32;
    // Whether `x = x + y` can be written `x += y`.
    readonly updates: boolean;

    constructor(text: string, strength: uint32, updates: boolean) {
        this.text = text;
        this.strength = strength;
        this.updates = updates;
    }

    same(other: BinaryOperator): boolean {
        return this.text === other.text;
    }
}

class UnaryOperator implements ImplicitlyCopyable {
    readonly text: string;
    readonly strength: uint32;

    constructor(text: string, strength: uint32) {
        this.text = text;
        this.strength = strength;
    }

    same(other: UnaryOperator): boolean {
        return this.text === other.text;
    }
}

export type { BinaryOperator, UnaryOperator };

export const operatorAdd = new BinaryOperator("+", sumStrength, true);
export const operatorSubtract = new BinaryOperator("-", sumStrength, true);
export const operatorMultiply = new BinaryOperator("*", productStrength, true);
export const operatorDivide = new BinaryOperator("/", productStrength, true);
export const operatorFloorDivide = new BinaryOperator("//", productStrength, true);
export const operatorModulo = new BinaryOperator("%", productStrength, true);
export const operatorPower = new BinaryOperator("**", powerStrength, true);
export const operatorBitAnd = new BinaryOperator("&", bitAndStrength, true);
export const operatorBitOr = new BinaryOperator("|", bitOrStrength, true);
export const operatorBitXor = new BinaryOperator("^", bitXorStrength, true);
export const operatorShiftLeft = new BinaryOperator("<<", shiftStrength, true);
export const operatorShiftRight = new BinaryOperator(">>", shiftStrength, true);
export const operatorEqual = new BinaryOperator("==", relationStrength, false);
export const operatorNotEqual = new BinaryOperator("!=", relationStrength, false);
export const operatorIs = new BinaryOperator("is", relationStrength, false);
export const operatorIsNot = new BinaryOperator("is not", relationStrength, false);
export const operatorLess = new BinaryOperator("<", relationStrength, false);
export const operatorLessEqual = new BinaryOperator("<=", relationStrength, false);
export const operatorGreater = new BinaryOperator(">", relationStrength, false);
export const operatorGreaterEqual = new BinaryOperator(">=", relationStrength, false);
export const operatorAnd = new BinaryOperator("and", andStrength, false);
export const operatorOr = new BinaryOperator("or", orStrength, false);

export const operatorNegate = new UnaryOperator("-", unaryStrength);
export const operatorComplement = new UnaryOperator("~", unaryStrength);
export const operatorNot = new UnaryOperator("not ", notStrength);
