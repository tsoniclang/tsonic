/** [lld]
 * Data and work: Separate unary, binary, assignment, evaluation and local choices
 * Excludes: precedence or checking
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable } from "../../platform/core.js";
import type { NodeKind } from "../../platform/vocabulary.js";

class AssignmentOperator implements ImplicitlyCopyable {
    readonly label: NodeKind;

    constructor(label: NodeKind) {
        this.label = label;
    }
    same(other: AssignmentOperator): boolean {
        design();
    }
}

export type { AssignmentOperator };

export const simpleAssignment = new AssignmentOperator("Assign");
export const plusAssign = new AssignmentOperator("PlusAssign");
export const minusAssign = new AssignmentOperator("MinusAssign");
export const starAssign = new AssignmentOperator("StarAssign");
export const slashAssign = new AssignmentOperator("SlashAssign");
export const percentAssign = new AssignmentOperator("PercentAssign");
export const xorAssign = new AssignmentOperator("XorAssign");
export const ampAssign = new AssignmentOperator("AmpAssign");
export const pipeAssign = new AssignmentOperator("PipeAssign");
export const shiftLeftAssign = new AssignmentOperator("ShiftLeftAssign");
export const shiftRightAssign = new AssignmentOperator("ShiftRightAssign");
export const shiftRightUnsignedAssign = new AssignmentOperator("ShiftRightUnsignedAssign");
export const powerAssign = new AssignmentOperator("PowerAssign");
export const coalesceAssign = new AssignmentOperator("CoalesceAssign");
export const andAssign = new AssignmentOperator("AndAssign");
export const orAssign = new AssignmentOperator("OrAssign");

class LocalBinding implements ImplicitlyCopyable {
    readonly label: NodeKind;

    constructor(label: NodeKind) {
        this.label = label;
    }
    same(other: LocalBinding): boolean {
        design();
    }
}

export type { LocalBinding };

export const localLet = new LocalBinding("Let");
export const localConst = new LocalBinding("Const");

class EvaluationRole implements ImplicitlyCopyable {
    readonly label: NodeKind;

    constructor(label: NodeKind) {
        this.label = label;
    }
    same(other: EvaluationRole): boolean {
        design();
    }
}

export type { EvaluationRole };

export const evaluateStatement = new EvaluationRole("ExpressionStatement");
export const evaluateThrow = new EvaluationRole("Throw");
export const evaluateYield = new EvaluationRole("Yield");
export const evaluateRelay = new EvaluationRole("Relay");
export const evaluateForUpdate = new EvaluationRole("ForUpdate");

class UnaryOperator implements ImplicitlyCopyable {
    readonly label: NodeKind;

    constructor(label: NodeKind) {
        this.label = label;
    }
    same(other: UnaryOperator): boolean {
        design();
    }
}

export type { UnaryOperator };

export const unaryAwait = new UnaryOperator("Await");
export const unaryGroupedExpression = new UnaryOperator("GroupedExpression");
export const unaryLogicalNot = new UnaryOperator("LogicalNot");
export const unaryComplement = new UnaryOperator("Complement");
export const unaryPlus = new UnaryOperator("UnaryPlus");
export const unaryMinus = new UnaryOperator("UnaryMinus");

class BinaryOperator implements ImplicitlyCopyable {
    readonly label: NodeKind;

    constructor(label: NodeKind) {
        this.label = label;
    }
    same(other: BinaryOperator): boolean {
        design();
    }
}

export type { BinaryOperator };

export const binaryAdd = new BinaryOperator("Add");
export const binarySubtract = new BinaryOperator("Subtract");
export const binaryMultiply = new BinaryOperator("Multiply");
export const binaryDivide = new BinaryOperator("Divide");
export const binaryRemainder = new BinaryOperator("Remainder");
export const binaryPower = new BinaryOperator("Power");
export const binaryBitAnd = new BinaryOperator("BitAnd");
export const binaryBitOr = new BinaryOperator("BitOr");
export const binaryBitXor = new BinaryOperator("BitXor");
export const binaryShiftLeft = new BinaryOperator("ShiftLeft");
export const binaryShiftRight = new BinaryOperator("ShiftRight");
export const binaryShiftRightUnsigned = new BinaryOperator("ShiftRightUnsigned");
export const binaryLess = new BinaryOperator("Less");
export const binaryLessEqual = new BinaryOperator("LessEqual");
export const binaryGreater = new BinaryOperator("Greater");
export const binaryGreaterEqual = new BinaryOperator("GreaterEqual");
export const binaryCoalesce = new BinaryOperator("Coalesce");
export const binaryLogicalAnd = new BinaryOperator("LogicalAnd");
export const binaryLogicalOr = new BinaryOperator("LogicalOr");
export const binaryStrictEqual = new BinaryOperator("StrictEqual");
export const binaryStrictNotEqual = new BinaryOperator("StrictNotEqual");
