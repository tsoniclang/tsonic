import { concat } from "../platform/format.js";
import { Error, type mut, type uint32 } from "@platform/core";
import { scalarAt, sliceUnits, unitLength } from "@platform/strings";
import { unitWidth } from "@platform/text";
import type { ByteStep, TextValue } from "../tree/expression.js";
import type { Writer } from "./writer.js";
function digit(value: uint32): string {
    const text = sliceUnits("0123456789abcdef", value, value + 1);
    if (text === null) {
        throw new Error("Invalid hexadecimal digit");
    }
    return text;
}

// A Unicode escape also covers quotes, control characters and backslashes.
export function character(scalar: uint32): string {
    let text = "'\\u{";
    let place: uint32 = 1;
    while (place <= scalar / 16) {
        place *= 16;
    }
    while (place !== 0) {
        text = concat(text, digit((scalar / place) % 16));
        place /= 16;
    }
    return concat(text, "}'");
}

function escape(scalar: uint32): string | null {
    if (scalar === 0x22) {
        return '\\"';
    }
    if (scalar === 0x5c) {
        return "\\\\";
    }
    if (scalar >= 0x20 && scalar !== 0x7f) {
        return null;
    }
    if (scalar === 0x09) {
        return "\\t";
    }
    if (scalar === 0x0a) {
        return "\\n";
    }
    return scalar === 0x0d ? "\\r" : "\\x";
}

function copyUnits(out: mut<Writer>, text: string, start: uint32, end: uint32): void {
    if (start === end) {
        return;
    }
    const part = sliceUnits(text, start, end);
    if (part === null) {
        throw new Error("Split a character of the output");
    }
    out.text(part);
}

export function quote(out: mut<Writer>, text: string): void {
    out.text('"');
    const length = unitLength(text);
    let start: uint32 = 0;
    let offset: uint32 = 0;
    while (offset < length) {
        const scalar = scalarAt(text, offset);
        if (scalar === null) {
            throw new Error("Unpaired surrogate in the output");
        }
        const escaped = escape(scalar);
        if (escaped !== null) {
            copyUnits(out, text, start, offset);
            out.text(escaped);
            if (escaped === "\\x") {
                out.text(digit(scalar / 16));
                out.text(digit(scalar % 16));
            }
            start = offset + 1;
        }
        offset += unitWidth(scalar);
    }
    copyUnits(out, text, start, length);
    out.text('"');
}

export function textValue(out: mut<Writer>, row: TextValue): void {
    if (row.ownedText) {
        out.path("tsonic_runtime::Text::literal");
        out.text("(");
    }
    quote(out, row.text);
    if (row.ownedText) {
        out.text(")");
    }
}

export function byteStep(out: mut<Writer>, text: string, row: ByteStep): void {
    out.text("; ");
    out.text(text);
    out.text(row.previous ? "[..byte].chars().next_back()" : "[byte..].chars().next()");
    if (row.code) {
        out.text(".map(u32::from) }");
    } else {
        out.text(row.previous ? ".map(|c| byte - c.len_utf8()) }" : ".map(|c| byte + c.len_utf8()) }");
    }
}

export function narrow(out: mut<Writer>, byte: boolean, site: string, propagate: boolean): void {
    out.text(byte ? " as u32 { n @ 0..=127 => Ok(n as u8), " : " as u32 { n @ 0..=65535 => Ok(n as u16), ");
    out.text("_ => Err(");
    out.path("tsonic_runtime::fault::conversion");
    out.text("(");
    quote(out, site);
    out.text(propagate ? ")) }?" : ")) }");
}
