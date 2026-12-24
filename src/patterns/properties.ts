import type { uint32 } from "../platform/core.js";
import { findUnits, startsAt, unitLength } from "../platform/strings.js";
import { binaryNames, categoryNames, scriptNames } from "./property-names.js";

// Whether the name is one of these, which a space separates.
function among(names: string, name: string): boolean {
    const length = unitLength(name);
    const whole = unitLength(names);
    let start: uint32 = 0;
    while (true) {
        const end = findUnits(names, " ", start) ?? whole;
        if (end - start === length && startsAt(names, start, name)) return true;
        if (end === whole) return false;
        start = end + 1;
    }
}

// `\p{Lu}` and `\p{Alphabetic}`.
export function loneProperty(name: string): boolean { return among(categoryNames, name) || among(binaryNames, name); }

// `\p{Script=Greek}`.
export function propertyValue(name: string, value: string): boolean {
    if (among("General_Category gc", name)) return among(categoryNames, value);
    return among("Script Script_Extensions sc scx", name) && among(scriptNames, value);
}
