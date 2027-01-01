import { wrappingMultiply } from "lang:arithmetic";

// A hash of two words.
export function hashPair(left: uint32, right: uint32): uint32 {
    const mixed = wrappingMultiply(left, 0x9e3779b1) ^ wrappingMultiply(right, 0x85ebca77);
    return mixed ^ (mixed >>> 16);
}
