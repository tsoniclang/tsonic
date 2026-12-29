import { aliases, starts15, parts15, locations } from "./data";
import { includes, words } from "../text/tables";

// All property spellings in the same Unicode edition used by the machine.
// Read once with scalar iteration, also when checking a literal.
function propertyNames(): string[] {
    let names: string[] = [];
    let name = "";
    for (const c of aliases) {
        if (c.code === 32) {
            names.push(name);
            name = "";
        } else {
            name += `${c}`;
        }
    }
    names.push(name);
    return move(names);
}

export const properties = propertyNames();
export const offsets = words(locations);

function location(key: string): uint32 | null {
    for (let i: uint32 = 0; i < properties.len(); i += 1) {
        if (properties[i] === key) {
            return offsets[i];
        }
    }
    return null;
}

export function required(key: string): uint32 {
    const result = location(key);
    if (result === null) {
        throw new Error("Missing Unicode identifier property");
    }
    return result;
}

// Name syntax stays at 15.1 even when matching tables advance.
const starts = words(starts15);
const parts = words(parts15);

export function loneProperty(name: string): boolean {
    return location(name) !== null;
}

export function propertyValue(name: string, value: string): boolean {
    return location(name + "=" + value) !== null;
}

export function decimal(scalar: uint32 | null): boolean {
    return scalar !== null && scalar >= 0x30 && scalar <= 0x39;
}

function asciiStart(scalar: uint32): boolean {
    return (
        (scalar >= 0x41 && scalar <= 0x5a) || (scalar >= 0x61 && scalar <= 0x7a) || scalar === 0x5f || scalar === 0x24
    );
}

export function identifierStart(scalar: uint32): boolean {
    if (scalar < 0x80) {
        return asciiStart(scalar);
    }
    return includes(starts, 0, scalar);
}

export function identifierPart(scalar: uint32): boolean {
    if (scalar < 0x80) {
        return asciiStart(scalar) || decimal(scalar);
    }
    return includes(parts, 0, scalar);
}
