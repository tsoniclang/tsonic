import { width16 } from "@platform/text";

// The line and the column of an offset. Both begin with 0 and count as the frontend does.
export class Place implements ImplicitlyCopyable {
    readonly line: uint32;
    readonly column: uint32;

    constructor(line: uint32, column: uint32) {
        this.line = line;
        this.column = column;
    }
}

export function placeIn(text: string, offset: uint32): Place {
    let line: uint32 = 0;
    let column: uint32 = 0;
    let units: uint32 = 0;
    let last: uint32 = 0;
    for (const character of text) {
        const code = character.code;
        // The two characters of one end of a line are not taken apart.
        const second = last === 13 && code === 10;
        if (last === 10 || (last === 13 && !second) || last === 0x2028 || last === 0x2029) {
            line += 1;
            column = 0;
        }
        if (units >= offset) {
            return new Place(line, column);
        }
        const width = width16(code);
        units += width;
        column += width;
        last = code;
    }
    if (last === 10 || last === 13 || last === 0x2028 || last === 0x2029) {
        return new Place(line + 1, 0);
    }
    return new Place(line, column);
}
