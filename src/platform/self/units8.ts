// Boundaries in UTF-8 units on this compiler host.
export function atUnit(text: string, offset: uint32): Position | null { return text.at8(offset); }
export function unitOffset(text: string, at: Position): uint32 { return text.offset8(at); }
