import type { SourceCursor } from "../model/source.js";
import type { TokenKind } from "../model/token.js";
import type { mut, uint32 } from "../platform/core.js";
import type { SourceText } from "../platform/text.js";

function take(source: SourceText, cursor: mut<SourceCursor>, scalar: uint32): boolean {
    if (source.scalarAt(cursor.position()) !== scalar) return false;
    cursor.read();
    return true;
}

export function punctuation(source: SourceText, cursor: mut<SourceCursor>, scalar: uint32): TokenKind {
    if (scalar === 0x28) return "LParen";
    if (scalar === 0x29) return "RParen";
    if (scalar === 0x7b) return "LBrace";
    if (scalar === 0x7d) return "RBrace";
    if (scalar === 0x5b) return "LBracket";
    if (scalar === 0x5d) return "RBracket";
    if (scalar === 0x3a) return "Colon";
    if (scalar === 0x3b) return "Semicolon";
    if (scalar === 0x40) return "At";
    if (scalar === 0x2c) return "Comma";
    if (scalar === 0x2e) return "Dot";
    if (scalar === 0x3c) return "Less";
    if (scalar === 0x3e) return "Greater";
    if (scalar === 0x7e) return "Tilde";
    if (scalar === 0x2b) {
        if (take(source, cursor, 0x2b)) return "Other";
        return take(source, cursor, 0x3d) ? "PlusAssign" : "Plus";
    }
    if (scalar === 0x2d) {
        if (take(source, cursor, 0x2d)) return "Other";
        return take(source, cursor, 0x3d) ? "MinusAssign" : "Minus";
    }
    if (scalar === 0x2a) {
        if (take(source, cursor, 0x2a)) return "Other";
        return take(source, cursor, 0x3d) ? "StarAssign" : "Star";
    }
    if (scalar === 0x2f) return take(source, cursor, 0x3d) ? "SlashAssign" : "Slash";
    if (scalar === 0x25) return take(source, cursor, 0x3d) ? "PercentAssign" : "Percent";
    if (scalar === 0x5e) return take(source, cursor, 0x3d) ? "XorAssign" : "Xor";
    if (scalar === 0x26) {
        if (take(source, cursor, 0x26)) return "And";
        return take(source, cursor, 0x3d) ? "AmpAssign" : "Amp";
    }
    if (scalar === 0x7c) {
        if (take(source, cursor, 0x7c)) return "Or";
        return take(source, cursor, 0x3d) ? "PipeAssign" : "Pipe";
    }
    if (scalar === 0x3f) return take(source, cursor, 0x3f) ? "Coalesce" : "Question";
    if (scalar === 0x21) {
        if (!take(source, cursor, 0x3d)) return "Bang";
        return take(source, cursor, 0x3d) ? "NotEqual" : "Other";
    }
    if (scalar === 0x3d) {
        if (take(source, cursor, 0x3e)) return "Arrow";
        if (!take(source, cursor, 0x3d)) return "Assign";
        return take(source, cursor, 0x3d) ? "Equal" : "Other";
    }
    return "Other";
}
