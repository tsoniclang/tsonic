// Boundaries in UTF-8 units on this compiler host.
import { at8, offset8, type Position } from "common:text";

export function atUnit(text: string, offset: uint32): Position | null {
    return at8(text, offset);
}
export function unitOffset(text: string, at: Position): uint32 {
    return offset8(text, at);
}
