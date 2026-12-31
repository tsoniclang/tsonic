import { numberedName } from "@base/text/digits";
import { Error, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";

export const methodsName = "methods";
export const valueName = "value";
export const releaseName = "release";
export const stepName = "step";

// Dispatch still selects a position. A declared name must not become the release hook,
// a promise callback or an object literal's prototype setter.
export function memberName(program: Program, type: TypeId, position: uint32): string {
    const layout = program.interfaceLayout(type);
    if (layout === null) {
        throw new Error("Missing method table contract");
    }
    const name = program.requirement(program.requirementAt(type, position)).name;
    let occupied = name === releaseName || name === stepName || name === "then" || name === "__proto__";
    let number: uint32 = 2;
    for (let i: uint32 = 0; i < position; i += 1) {
        if (program.requirement(program.requirementAt(type, i)).name === name) {
            if (occupied) {
                number += 1;
            }
            occupied = true;
        }
    }
    if (!occupied) {
        return name;
    }
    // Skip all authored spellings, including a later overload named e.g. draw_2.
    let remaining = number - 1;
    let suffix: uint32 = 2;
    while (true) {
        const candidate = numberedName(name, suffix);
        let taken = false;
        for (let i: uint32 = 0; i < layout.requirements.count; i += 1) {
            if (program.requirement(program.requirementAt(type, i)).name === candidate) {
                taken = true;
                break;
            }
        }
        if (!taken) {
            remaining -= 1;
            if (remaining === 0) {
                return candidate;
            }
        }
        suffix += 1;
    }
}
