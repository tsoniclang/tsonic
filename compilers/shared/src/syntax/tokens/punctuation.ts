import {
    type Terminal,
    tokenAmp,
    tokenAmpAssign,
    tokenAnd,
    tokenArrow,
    tokenAssign,
    tokenAt,
    tokenBang,
    tokenCoalesce,
    tokenColon,
    tokenComma,
    tokenDot,
    tokenEqual,
    tokenGreater,
    tokenLBrace,
    tokenLBracket,
    tokenLParen,
    tokenLess,
    tokenMinus,
    tokenMinusAssign,
    tokenNotEqual,
    tokenOr,
    tokenOther,
    tokenPercent,
    tokenPercentAssign,
    tokenPipe,
    tokenPipeAssign,
    tokenPlus,
    tokenPlusAssign,
    tokenQuestion,
    tokenRBrace,
    tokenRBracket,
    tokenRParen,
    tokenSemicolon,
    tokenSlash,
    tokenSlashAssign,
    tokenSpread,
    tokenStar,
    tokenStarAssign,
    tokenTilde,
    tokenXor,
    tokenXorAssign,
    tokenGreaterEqual,
    tokenLessEqual,
    tokenShiftLeft,
    tokenShiftLeftAssign,
    tokenShiftRight,
    tokenShiftRightAssign,
    tokenShiftRightUnsigned,
    tokenShiftRightUnsignedAssign,
    tokenPower,
    tokenPowerAssign,
    tokenIncrement,
    tokenDecrement,
    tokenCoalesceAssign,
    tokenAndAssign,
    tokenOrAssign,
} from "./terminals.js";
import type { SourceCursor } from "../../source/cursor.js";
import type { mut, uint32 } from "../../platform/core.js";
import type { SourceText } from "../../platform/text.js";

function take(source: SourceText, cursor: mut<SourceCursor>, scalar: uint32): boolean {
    if (!source.hasScalar(cursor.position(), scalar)) {
        return false;
    }
    cursor.read();
    return true;
}

// Only an infix use combines an angle with the following punctuation.
export function lessOperator(source: SourceText, cursor: mut<SourceCursor>): Terminal {
    if (take(source, cursor, 0x3d)) {
        return tokenLessEqual;
    }
    if (!take(source, cursor, 0x3c)) {
        return tokenLess;
    }
    return take(source, cursor, 0x3d) ? tokenShiftLeftAssign : tokenShiftLeft;
}

export function greaterOperator(source: SourceText, cursor: mut<SourceCursor>): Terminal {
    if (take(source, cursor, 0x3d)) {
        return tokenGreaterEqual;
    }
    if (!take(source, cursor, 0x3e)) {
        return tokenGreater;
    }
    if (take(source, cursor, 0x3d)) {
        return tokenShiftRightAssign;
    }
    if (!take(source, cursor, 0x3e)) {
        return tokenShiftRight;
    }
    return take(source, cursor, 0x3d) ? tokenShiftRightUnsignedAssign : tokenShiftRightUnsigned;
}

export function punctuation(source: SourceText, cursor: mut<SourceCursor>, scalar: uint32): Terminal {
    if (scalar === 0x28) {
        return tokenLParen;
    }
    if (scalar === 0x29) {
        return tokenRParen;
    }
    if (scalar === 0x7b) {
        return tokenLBrace;
    }
    if (scalar === 0x7d) {
        return tokenRBrace;
    }
    if (scalar === 0x5b) {
        return tokenLBracket;
    }
    if (scalar === 0x5d) {
        return tokenRBracket;
    }
    if (scalar === 0x3a) {
        return tokenColon;
    }
    if (scalar === 0x3b) {
        return tokenSemicolon;
    }
    if (scalar === 0x40) {
        return tokenAt;
    }
    if (scalar === 0x2c) {
        return tokenComma;
    }
    if (scalar === 0x2e) {
        if (!source.hasScalar(cursor.position() + 1, 0x2e) || !take(source, cursor, 0x2e)) {
            return tokenDot;
        }
        cursor.read();
        return tokenSpread;
    }
    if (scalar === 0x3c) {
        return tokenLess;
    }
    if (scalar === 0x3e) {
        return tokenGreater;
    }
    if (scalar === 0x7e) {
        return tokenTilde;
    }
    if (scalar === 0x2b) {
        if (take(source, cursor, 0x2b)) {
            return tokenIncrement;
        }
        return take(source, cursor, 0x3d) ? tokenPlusAssign : tokenPlus;
    }
    if (scalar === 0x2d) {
        if (take(source, cursor, 0x2d)) {
            return tokenDecrement;
        }
        return take(source, cursor, 0x3d) ? tokenMinusAssign : tokenMinus;
    }
    if (scalar === 0x2a) {
        if (take(source, cursor, 0x2a)) {
            return take(source, cursor, 0x3d) ? tokenPowerAssign : tokenPower;
        }
        return take(source, cursor, 0x3d) ? tokenStarAssign : tokenStar;
    }
    if (scalar === 0x2f) {
        return take(source, cursor, 0x3d) ? tokenSlashAssign : tokenSlash;
    }
    if (scalar === 0x25) {
        return take(source, cursor, 0x3d) ? tokenPercentAssign : tokenPercent;
    }
    if (scalar === 0x5e) {
        return take(source, cursor, 0x3d) ? tokenXorAssign : tokenXor;
    }
    if (scalar === 0x26) {
        if (take(source, cursor, 0x26)) {
            return take(source, cursor, 0x3d) ? tokenAndAssign : tokenAnd;
        }
        return take(source, cursor, 0x3d) ? tokenAmpAssign : tokenAmp;
    }
    if (scalar === 0x7c) {
        if (take(source, cursor, 0x7c)) {
            return take(source, cursor, 0x3d) ? tokenOrAssign : tokenOr;
        }
        return take(source, cursor, 0x3d) ? tokenPipeAssign : tokenPipe;
    }
    if (scalar === 0x3f) {
        if (!take(source, cursor, 0x3f)) {
            return tokenQuestion;
        }
        return take(source, cursor, 0x3d) ? tokenCoalesceAssign : tokenCoalesce;
    }
    if (scalar === 0x21) {
        if (!take(source, cursor, 0x3d)) {
            return tokenBang;
        }
        return take(source, cursor, 0x3d) ? tokenNotEqual : tokenOther;
    }
    if (scalar === 0x3d) {
        if (take(source, cursor, 0x3e)) {
            return tokenArrow;
        }
        if (!take(source, cursor, 0x3d)) {
            return tokenAssign;
        }
        return take(source, cursor, 0x3d) ? tokenEqual : tokenOther;
    }
    return tokenOther;
}
