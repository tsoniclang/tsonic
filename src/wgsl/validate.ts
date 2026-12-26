import { is, type mut, move, type uint32 } from "../platform/core.js";
import { rowAt, rowCount } from "../platform/list.js";
import { Fragment, print } from "./print.js";
import type { Validator } from "./profile.js";
import { limitation, type Module } from "./selection.js";
import { Restriction } from "./tree.js";

// Validate the exact bytes sent to the provider, including linked native bodies.
export function validate<V extends Validator>(module: Module, validator: mut<V>, remaining: uint32): Fragment | Restriction {
    if (rowCount(module.bindings) > module.types.profile.maximumBindings) return limitation("Too many storage bindings");
    for (let i: uint32 = 0; i < rowCount(module.bindings); i += 1) {
        const item = rowAt(module.bindings, i);
        if (item.minimum > module.types.profile.maximumStorage) return limitation("Storage binding exceeds provider capacity");
        if (item.minimum === 0 || item.minimum % 4 !== 0) return limitation("Unaligned storage binding");
        for (let j: uint32 = 0; j < i; j += 1) {
            const earlier = rowAt(module.bindings, j);
            if (earlier.name === item.name || (earlier.group === item.group && earlier.slot === item.slot)) {
                return limitation("Duplicate storage binding");
            }
        }
    }
    const result = print(module.tree, remaining);
    if (is<Restriction>(result)) return result;
    const error = validator.validate(result.text, module.variant.requirements);
    if (error !== null) {
        let failed = new Restriction(result.locate(error.offset), error.message, "Check WGSL types, limits and uniformity");
        failed.native = result.native(error.offset);
        return failed;
    }
    return move(result);
}
