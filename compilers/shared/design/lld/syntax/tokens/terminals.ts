/** [lld]
 * Data and work: Unique terminal labels for token tests and diagnostics
 * Excludes: decoded text
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable } from "../../platform/core.js";
import type { TokenKind } from "../../platform/vocabulary.js";

class Terminal implements ImplicitlyCopyable {
    private readonly label: TokenKind;

    constructor(label: TokenKind) {
        this.label = label;
    }
    same(other: Terminal): boolean {
        design();
    }
    diagnosticName(): TokenKind {
        design();
    }
}

export type { Terminal };

export function tokenName(terminal: Terminal): TokenKind {
    design();
}

export const tokenAssign = new Terminal("Assign");
export const tokenPlusAssign = new Terminal("PlusAssign");
export const tokenMinusAssign = new Terminal("MinusAssign");
export const tokenStarAssign = new Terminal("StarAssign");
export const tokenSlashAssign = new Terminal("SlashAssign");
export const tokenPercentAssign = new Terminal("PercentAssign");
export const tokenXorAssign = new Terminal("XorAssign");
export const tokenAmpAssign = new Terminal("AmpAssign");
export const tokenPipeAssign = new Terminal("PipeAssign");
export const tokenShiftLeftAssign = new Terminal("ShiftLeftAssign");
export const tokenShiftRightAssign = new Terminal("ShiftRightAssign");
export const tokenShiftRightUnsignedAssign = new Terminal("ShiftRightUnsignedAssign");
export const tokenPowerAssign = new Terminal("PowerAssign");
export const tokenCoalesceAssign = new Terminal("CoalesceAssign");
export const tokenAndAssign = new Terminal("AndAssign");
export const tokenOrAssign = new Terminal("OrAssign");
export const tokenInteger = new Terminal("Integer");
export const tokenFloat = new Terminal("Float");
export const tokenExport = new Terminal("Export");
export const tokenFunction = new Terminal("Function");
export const tokenVoid = new Terminal("Void");
export const tokenBooleanType = new Terminal("BooleanType");
export const tokenWord = new Terminal("Word");
export const tokenLParen = new Terminal("LParen");
export const tokenRParen = new Terminal("RParen");
export const tokenColon = new Terminal("Colon");
export const tokenLBrace = new Terminal("LBrace");
export const tokenRBrace = new Terminal("RBrace");
export const tokenSemicolon = new Terminal("Semicolon");
export const tokenLBracket = new Terminal("LBracket");
export const tokenRBracket = new Terminal("RBracket");
export const tokenAt = new Terminal("At");
export const tokenComma = new Terminal("Comma");
export const tokenDot = new Terminal("Dot");
export const tokenSpread = new Terminal("Spread");
export const tokenLess = new Terminal("Less");
export const tokenGreater = new Terminal("Greater");
export const tokenTilde = new Terminal("Tilde");
export const tokenLessEqual = new Terminal("LessEqual");
export const tokenGreaterEqual = new Terminal("GreaterEqual");
export const tokenShiftLeft = new Terminal("ShiftLeft");
export const tokenShiftRight = new Terminal("ShiftRight");
export const tokenShiftRightUnsigned = new Terminal("ShiftRightUnsigned");
export const tokenPlus = new Terminal("Plus");
export const tokenMinus = new Terminal("Minus");
export const tokenIncrement = new Terminal("Increment");
export const tokenDecrement = new Terminal("Decrement");
export const tokenPower = new Terminal("Power");
export const tokenStar = new Terminal("Star");
export const tokenSlash = new Terminal("Slash");
export const tokenPercent = new Terminal("Percent");
export const tokenXor = new Terminal("Xor");
export const tokenAmp = new Terminal("Amp");
export const tokenPipe = new Terminal("Pipe");
export const tokenAnd = new Terminal("And");
export const tokenOr = new Terminal("Or");
export const tokenCoalesce = new Terminal("Coalesce");
export const tokenQuestion = new Terminal("Question");
export const tokenBang = new Terminal("Bang");
export const tokenEqual = new Terminal("Equal");
export const tokenNotEqual = new Terminal("NotEqual");
export const tokenArrow = new Terminal("Arrow");
export const tokenString = new Terminal("String");
export const tokenTemplate = new Terminal("Template");
export const tokenPattern = new Terminal("Pattern");
export const tokenEnd = new Terminal("End");
export const tokenError = new Terminal("Error");
export const tokenOther = new Terminal("Other");
