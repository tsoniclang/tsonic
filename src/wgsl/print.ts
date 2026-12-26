import { type Action, concat, Definition, NativeSpan, FunctionHead, Invocation, Let, Local, Store } from "./tree.js";
import { type ImplicitlyCopyable, is, move, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import { scalarAt, unitLength } from "../platform/strings.js";
import { unitWidth, width8 } from "../platform/text.js";
import { appendText, createText, finishText } from "../platform/unicode.js";
import { type Location, Restriction, type Tree } from "./tree.js";

export class Range implements ImplicitlyCopyable {
    readonly start: uint32;
    readonly end: uint32;
    readonly at: Location;
    readonly link: uint32 | null;
    constructor(start: uint32, end: uint32, at: Location, link: uint32 | null) {
        this.start = start;
        this.end = end;
        this.at = at;
        this.link = link;
    }
}

export class Fragment {
    text: string;
    length: uint32;
    ranges: List<Range>;
    constructor() { this.text = ""; this.length = 0; this.ranges = createList<Range>(); }
    same(other: Fragment): boolean {
        if (this.length !== other.length || this.text !== other.text || rowCount(this.ranges) !== rowCount(other.ranges)) return false;
        for (let i: uint32 = 0; i < rowCount(this.ranges); i += 1) {
            const a = rowAt(this.ranges, i);
            const b = rowAt(other.ranges, i);
            if (a.start !== b.start || a.end !== b.end || a.at.instance !== b.at.instance || a.at.operation !== b.at.operation) return false;
            const left = a.link;
            const right = b.link;
            if (left === null ? right !== null : right === null || left !== right) return false;
        }
        return true;
    }
    locate(offset: uint32): Location | null {
        const span = this.range(offset);
        return span === null ? null : span.at;
    }
    native(offset: uint32): NativeSpan | null {
        const span = this.range(offset);
        if (span === null) return null;
        const link = span.link;
        return link === null ? null : new NativeSpan(link, offset - span.start);
    }
    private range(offset: uint32): Range | null {
        let low: uint32 = 0;
        let high = rowCount(this.ranges);
        while (low < high) {
            const middle = low + ((high - low) >> 1);
            const span = rowAt(this.ranges, middle);
            if (offset < span.start) high = middle;
            else if (offset >= span.end) low = middle + 1;
            else return span;
        }
        return null;
    }
}

function render(action: Action): string {
    if (is<Local>(action)) return concat("var ", concat(action.name, concat(": ", concat(action.type, ";"))));
    if (is<Let>(action)) {
        const typed = concat(action.name, concat(": ", action.value.type));
        return concat("let ", concat(typed, concat(" = ", concat(action.value.text, ";"))));
    }
    if (is<Store>(action)) return concat(action.target, concat(" = ", concat(action.value.text, ";")));
    if (is<FunctionHead>(action)) {
        const result = action.result === "" ? "" : concat(" -> ", action.result);
        const signature = concat(action.name, concat("(", concat(action.parameters, ")")));
        return concat("fn ", concat(signature, concat(result, " {")));
    }
    if (is<Invocation>(action)) {
        const prefix = action.result === "" ? "" : concat(action.result, " = ");
        return concat(prefix, concat(action.callee, concat("(", concat(action.argumentsText, ");"))));
    }
    if (is<Definition>(action)) return action.text;
    return action.text;
}

export function print(tree: Tree, budget: uint32): Fragment | Restriction {
    const failed = tree.failure;
    if (failed !== null) return failed;
    let result = new Fragment();
    let text = createText();
    for (let i: uint32 = 0; i < rowCount(tree.rows); i += 1) {
        const row = rowAt(tree.rows, i);
        const line = concat(render(row.action), "\n");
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
        const action = row.action;
        const key = is<Definition>(action) ? action.key : null;
        if (at !== null) appendRow(result.ranges, new Range(start, result.length, at, key));
        appendText(text, line);
    }
    result.text = finishText(text);
    return move(result);
}
