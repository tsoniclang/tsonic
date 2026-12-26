import { concat } from "./tree.js";
import { type ImplicitlyCopyable, move, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import { scalarAt, unitLength } from "../platform/strings.js";
import { unitWidth, width8 } from "../platform/text.js";
import { appendText, createText, finishText } from "../platform/unicode.js";
import { type Location, Restriction, type Tree } from "./tree.js";

export class Range implements ImplicitlyCopyable {
    readonly start: uint32;
    readonly end: uint32;
    readonly at: Location;
    constructor(start: uint32, end: uint32, at: Location) { this.start = start; this.end = end; this.at = at; }
}

export class Fragment {
    text: string;
    length: uint32;
    ranges: List<Range>;
    constructor() { this.text = ""; this.length = 0; this.ranges = createList<Range>(); }
    locate(offset: uint32): Location | null {
        let low: uint32 = 0;
        let high = rowCount(this.ranges);
        while (low < high) {
            const middle = low + ((high - low) >> 1);
            const span = rowAt(this.ranges, middle);
            if (offset < span.start) high = middle;
            else if (offset >= span.end) low = middle + 1;
            else return span.at;
        }
        return null;
    }
}

export function print(tree: Tree, budget: uint32): Fragment | Restriction {
    const failed = tree.failure;
    if (failed !== null) return failed;
    let result = new Fragment();
    let text = createText();
    for (let i: uint32 = 0; i < rowCount(tree.rows); i += 1) {
        const row = rowAt(tree.rows, i);
        const value = row.value;
        const line = concat(concat(concat(row.prefix, (value === null ? "" : value.text)), row.suffix), "\n");
        const start = result.length;
        let pos: uint32 = 0;
        while (pos < unitLength(line)) {
            const scalar = scalarAt(line, pos);
            if (scalar === null || width8(scalar) > budget - result.length) {
                return new Restriction(row.at, "Shader text exceeds the UTF-8 budget", "Check native text and module size");
            }
            pos += unitWidth(scalar);
            result.length += width8(scalar);
        }
        const at = row.at;
        if (at !== null) appendRow(result.ranges, new Range(start, result.length, at));
        appendText(text, line);
    }
    result.text = finishText(text);
    return move(result);
}
