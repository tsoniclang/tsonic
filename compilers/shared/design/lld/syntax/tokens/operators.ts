/** [lld]
 * Data and work: Numeric operations and the overloadable subset. The integer-only set is the shifts, bitwise AND, OR,
 *   XOR and complement
 * Excludes: resolving overloads
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable, uint32 } from "../../platform/core.js";
import type { NumericOperator as OperatorName } from "../../platform/vocabulary.js";

class NumericOperator implements ImplicitlyCopyable {
    readonly label: OperatorName;

    constructor(label: OperatorName) {
        this.label = label;
    }
    same(other: NumericOperator): boolean {
        design();
    }
}

export type { NumericOperator };

export const opAdd = new NumericOperator("Add");
export const opSubtract = new NumericOperator("Subtract");
export const opMultiply = new NumericOperator("Multiply");
export const opDivide = new NumericOperator("Divide");
export const opRemainder = new NumericOperator("Remainder");
export const opPower = new NumericOperator("Power");
export const opBitAnd = new NumericOperator("BitAnd");
export const opBitOr = new NumericOperator("BitOr");
export const opBitXor = new NumericOperator("BitXor");
export const opShiftLeft = new NumericOperator("ShiftLeft");
export const opShiftRight = new NumericOperator("ShiftRight");
export const opShiftRightUnsigned = new NumericOperator("ShiftRightUnsigned");
export const opLess = new NumericOperator("Less");
export const opLessEqual = new NumericOperator("LessEqual");
export const opGreater = new NumericOperator("Greater");
export const opGreaterEqual = new NumericOperator("GreaterEqual");
export const opPositive = new NumericOperator("Positive");
export const opNegate = new NumericOperator("Negate");
export const opComplement = new NumericOperator("Complement");

class SlotOperator implements ImplicitlyCopyable {
    readonly operation: NumericOperator | null;
    readonly position: uint32;
    readonly name: string;

    constructor(operation: NumericOperator | null, position: uint32, name: string) {
        this.operation = operation;
        this.position = position;
        this.name = name;
    }
}

export type { SlotOperator };

export const slotClone = new SlotOperator(null, 5, "operators.clone");
export const slotIndex = new SlotOperator(null, 6, "operators.index");
export const slotIndexMut = new SlotOperator(null, 7, "operators.indexMut");
export const slotDeref = new SlotOperator(null, 8, "operators.deref");
export const slotDerefMut = new SlotOperator(null, 9, "operators.derefMut");
export const slotIterate = new SlotOperator(null, 10, "operators.iterate");
export const slotNext = new SlotOperator(null, 11, "operators.next");

export function operatorSlot(operator: NumericOperator | null): SlotOperator | null {
    design();
}

export function operatorKey(name: string): SlotOperator | null {
    design();
}

export function comparison(operator: NumericOperator): boolean {
    design();
}

export function bits(operator: NumericOperator): boolean {
    design();
}

export function shift(operator: NumericOperator): boolean {
    design();
}

export function integerOnly(operator: NumericOperator): boolean {
    design();
}
