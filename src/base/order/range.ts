import type { uint32 } from "../../platform/core.js";

export function fits(start: uint32, width: uint32, length: uint32): boolean {
    return start <= length && width <= length - start;
}
