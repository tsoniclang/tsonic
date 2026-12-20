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
    switch (scalar) {
        case 0x28: return "LParen";
        case 0x29: return "RParen";
        case 0x7b: return "LBrace";
        case 0x7d: return "RBrace";
        case 0x5b: return "LBracket";
        case 0x5d: return "RBracket";
        case 0x3a: return "Colon";
        case 0x3b: return "Semicolon";
        case 0x40: return "At";
        case 0x2c: return "Comma";
        case 0x2e: return "Dot";
        case 0x3c: return "Less";
        case 0x3e: return "Greater";
        case 0x7e: return "Tilde";
        case 0x2b:
            if (take(source, cursor, 0x2b)) return "Other";
            return take(source, cursor, 0x3d) ? "PlusAssign" : "Plus";
        case 0x2d:
            if (take(source, cursor, 0x2d)) return "Other";
            return take(source, cursor, 0x3d) ? "MinusAssign" : "Minus";
        case 0x2a:
            if (take(source, cursor, 0x2a)) return "Other";
            return take(source, cursor, 0x3d) ? "StarAssign" : "Star";
        case 0x2f: return take(source, cursor, 0x3d) ? "SlashAssign" : "Slash";
        case 0x25: return take(source, cursor, 0x3d) ? "PercentAssign" : "Percent";
        case 0x5e: return take(source, cursor, 0x3d) ? "XorAssign" : "Xor";
        case 0x26:
            if (take(source, cursor, 0x26)) return "And";
            return take(source, cursor, 0x3d) ? "AmpAssign" : "Amp";
        case 0x7c:
            if (take(source, cursor, 0x7c)) return "Or";
            return take(source, cursor, 0x3d) ? "PipeAssign" : "Pipe";
        case 0x3f: return take(source, cursor, 0x3f) ? "Coalesce" : "Question";
        case 0x21:
            if (!take(source, cursor, 0x3d)) return "Bang";
            return take(source, cursor, 0x3d) ? "NotEqual" : "Other";
        case 0x3d:
            if (take(source, cursor, 0x3e)) return "Arrow";
            if (!take(source, cursor, 0x3d)) return "Assign";
            return take(source, cursor, 0x3d) ? "Equal" : "Other";
        default: return "Other";
    }
}
