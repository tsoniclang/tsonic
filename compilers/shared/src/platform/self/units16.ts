// Boundaries in UTF-16 units on this compiler host.
import { at16, offset16, type Position } from "common:text";

export function atUnit(text: string, offset: uint32): Position | null {
    return at16(text, offset);
}
export function unitOffset(text: string, at: Position): uint32 {
    return offset16(text, at);
}
