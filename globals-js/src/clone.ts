import { Copyable } from "lang:capabilities";

// Owns structuredClone for values whose type allows a language copy.

export function structuredClone<T extends Copyable>(value: T): T {
    return copy(value);
}
