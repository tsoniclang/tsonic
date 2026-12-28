// Boundaries in UTF-16 units on this compiler host.
export function atUnit(text: string, offset: uint32): Position | null { return text.at16(offset); }
export function unitOffset(text: string, at: Position): uint32 { return text.offset16(at); }
