import { type Expression, Invoke, Reference, Literal, TextLiteral, DefaultValue } from "../tree/expression.js";
import type { Routine } from "../tree/routine.js";
import {
    Extend,
    ReleaseValue,
    type Condition,
    If,
    Loop,
    Switch,
    Guard,
    Storage,
    Try,
    Round,
    type Statement,
    Background,
    Park,
    ReceiveItem,
    Line,
    Raise,
    Wait,
    RequestItem,
    Assign,
} from "../tree/statement.js";
import { expression, invocation, operand } from "./code.js";
import { extent, leaveWait, statement } from "./statement.js";
import type { Symbols } from "./types.js";
import { quoted } from "./words.js";

class Context {
    readonly row: borrow<Routine, row>;
    readonly symbols: borrow<Symbols, symbols>;
    readonly waits: boolean;
    constructor(row: Routine, symbols: Symbols) {
        this.row = row;
        this.symbols = symbols;
        this.waits = row.outcome !== null && !row.inlineBody && !row.directIterator;
    }
}

function mapped(item: Statement): boolean {
    if (is<Assign>(item)) {
        const value: borrow<Expression> = item.value;
        if (is<Literal | TextLiteral | DefaultValue>(value)) {
            return false;
        }
        if (is<Reference>(value)) {
            return value.fields.len() !== 0 || value.materialize !== null || value.arm !== null;
        }
        return true;
    }
    if (is<If>(item)) {
        return !is<Condition>(item.test);
    }
    if (is<Loop>(item)) {
        return item.test !== null || item.counter !== null;
    }
    if (is<Switch>(item)) {
        return true;
    }
    return is<ReleaseValue | Extend | Raise | Wait | RequestItem | Background | Park | ReceiveItem>(item);
}

// C# advances the logical line after every physical line, including braces.
// Reuse a file name, never a stale line number at a second call on the same line.
class Mapping {
    callback: boolean;
    site: Line | null;
    path: string;
    next: uint32;
    constructor() {
        this.callback = false;
        this.site = null;
        this.path = "\u0000";
        this.next = 0;
    }

    write(this: mut<Mapping>, lines: mut<string[]>, item: Statement): void {
        const site = this.site;
        if (site !== null && mapped(item)) {
            if (site.hidden) {
                if (!site.path.isEmpty()) {
                    lines.push(`// source ${site.line} ${quoted(site.path)}`);
                }
                if (this.next !== 0 || this.path !== "") {
                    lines.push("#line hidden");
                }
                this.path = "";
            } else if (site.path !== this.path) {
                lines.push(`#line ${site.line} "${site.path}"`);
                this.path = site.path;
            } else if (site.line !== this.next) {
                lines.push(`#line ${site.line}`);
            }
            this.next = site.hidden ? 0 : site.line;
        }
        if (this.next !== 0) {
            this.next += 1;
        }
    }
}

export function control(symbols: Symbols, lines: mut<string[]>, row: Routine, indent: string, steps: boolean): void {
    const cx = new Context(row, symbols);
    let map = new Mapping();
    let number: uint32 = 0;
    for (const index of row.blocks[0].nodes) {
        if (steps) {
            map.next = 0;
            lines.push(`            case ${number}U:`);
        }
        node(cx, lines, map, index, indent);
        if (steps) {
            lines.push("                break;");
        }
        number += 1;
    }
}

function block(cx: Context, lines: mut<string[]>, map: mut<Mapping>, id: uint32, at: string): void {
    const save = map.site;
    map.next = 0;
    for (const index of cx.row.blocks[id].nodes) {
        node(cx, lines, map, index, at);
    }
    map.site = save;
    map.next = 0;
}

function node(cx: Context, lines: mut<string[]>, map: mut<Mapping>, index: uint32, at: string): void {
    const row: borrow<Routine> = cx.row;
    const item: borrow<Statement> = row.nodes[index];
    if (is<Line>(item)) {
        map.site = item;
        return;
    }
    if (is<Storage>(item) && item.slots.len() === 0) {
        block(cx, lines, map, item.body, at);
        return;
    }
    if (
        is<Try>(item) &&
        item.operation === null &&
        item.handler === null &&
        item.reset === null &&
        !row.blocks[item.other].work
    ) {
        block(cx, lines, map, item.body, at);
        return;
    }
    if (is<Loop>(item)) {
        loop(cx, lines, map, item, at);
        return;
    }
    if (is<Switch>(item)) {
        cases(cx, lines, map, item, at);
        return;
    }
    if (is<Wait>(item) && row.omitted.contains(item.task)) {
        return;
    }
    const wait = row.readyPairs.get(index);
    if (wait !== null) {
        const end: borrow<Statement> = row.nodes[wait];
        if (!is<Assign>(item) || !is<Invoke>(item.value) || !is<Wait>(end)) {
            throw new Error("Missing direct wait");
        }
        map.write(lines, item);
        const target = end.result;
        const left = target === null ? "" : `${cx.symbols.slots[target]} = `;
        lines.push(at + left + invocation(cx.symbols, item.value, "Ready") + ";");
        return;
    }
    if (
        is<Assign>(item) &&
        !item.returning &&
        item.target !== null &&
        !item.target.constant &&
        row.omitted.contains(item.target.slot)
    ) {
        return;
    }
    // A local handler stops CLR filter search until the replacing finally has run.
    const isolate = is<Try>(item) && item.handler === null && row.blocks[item.other].replacesFailure;
    if (isolate) {
        lines.push(at + "try {");
    }
    const code = statement(cx.symbols, row, item, map.callback);
    if (!code.isEmpty()) {
        map.write(lines, item);
        lines.push(at + code);
    }
    if (is<If>(item)) {
        block(cx, lines, map, item.yes, at + "    ");
        if (item.no !== null) {
            lines.push(at + "} else {");
            block(cx, lines, map, item.no, at + "    ");
        }
        lines.push(at + "}");
    } else if (is<Try | Storage | Guard>(item)) {
        region(cx, lines, map, item, at);
    } else if (is<Wait | Park | RequestItem | Round>(item)) {
        suspension(cx, lines, map, item, at);
    }
    if (isolate) {
        lines.push(at + "} catch { throw; }");
    }
}

function region(cx: Context, lines: mut<string[]>, map: mut<Mapping>, item: Try | Storage | Guard, at: string): void {
    const inner = at + "    ";
    block(cx, lines, map, item.body, inner);
    if (is<Storage>(item)) {
        let end = "} finally {";
        for (const slot of item.slots) {
            end += ` ${cx.symbols.slots[slot]}.End();`;
        }
        lines.push(at + end + " }");
        return;
    }
    if (is<Guard>(item)) {
        const id = item.id;
        const finish = cx.row.finishes.contains(id) ? ` finish${id}: ;` : "";
        const fault = cx.symbols.support("Fault");
        const caught = cx.waits
            ? `global::System.Exception e${id}) when (e${id} is ${fault} or ${cx.symbols.support("Closed")}`
            : `${fault} e${id}`;
        lines.push(at + `} catch (${caught}) { pending${id} = e${id}; }` + finish);
        block(cx, lines, map, item.finalizer, at);
        if (!cx.row.blocks[item.finalizer].terminal) {
            lines.push(at + `if (pending${id} != null) throw pending${id};`);
        }
        return;
    }
    const slot = item.handler;
    const id = item.operation;
    if (slot !== null) {
        const filter = cx.waits ? ` when (closing${slot} == Interrupted)` : "";
        lines.push(
            at +
                `} catch (${cx.symbols.support("Fault")} caught${slot})${filter} { ${cx.symbols.slots[slot]} = ${cx.symbols.support("ErrorValue")}.Hold(caught${slot});`,
        );
    } else if (id !== null) {
        const failed = cx.waits ? `!done${id} && interrupted${id} == Interrupted` : `!done${id}`;
        lines.push(at + `done${id} = true; } finally { if (${failed}) {`);
    } else {
        lines.push(at + "} finally {");
    }
    block(cx, lines, map, item.other, inner);
    lines.push(at + (id !== null ? "} }" : "}"));
}

function suspension(
    cx: Context,
    lines: mut<string[]>,
    map: mut<Mapping>,
    item: Wait | Park | RequestItem | Round,
    at: string,
): void {
    if (is<Round>(item)) {
        map.callback = item.walk;
        block(cx, lines, map, item.body, item.walk ? at + "    " : at);
        if (item.walk) {
            lines.push(at + "return true; }");
        }
        map.callback = false;
        return;
    }
    if (is<Park>(item) && cx.row.directIterator) {
        return;
    }
    const closed = is<Wait>(item) ? item.closed : is<Park>(item) ? item.closed : item.closed;
    if (closed === null) {
        return;
    }
    if (!is<Park>(item)) {
        lines.push(at + leaveWait);
    }
    block(cx, lines, map, closed, at + "    ");
    if (is<Park>(item) && cx.row.iterator) {
        lines.push(at + (item.item === null ? "yield break; }" : "} }"));
    } else {
        lines.push(at + "} } }");
    }
}

function loop(cx: Context, lines: mut<string[]>, map: mut<Mapping>, item: Loop, at: string): void {
    const mark = item.mark;
    const labels: borrow<Set<string>> = cx.row.crossings;
    const label = `L${mark}_`;
    const restore = `Interrupted = closingLoop${mark};`;
    const condition: borrow<Expression | null> = item.test;
    const test = condition === null ? "true" : expression(cx.symbols, condition, "");
    if (cx.waits) {
        lines.push(at + `bool closingLoop${mark} = Interrupted;`);
    }
    if (labels.contains(label + "test")) {
        lines.push(at + label + "test: ;");
    }
    const inner = at + "    ";
    const counter = item.counter;
    if (cx.waits || labels.contains(label + "test")) {
        map.next = 0;
    }
    if (!item.after) {
        map.write(lines, item);
    }
    if (counter !== null) {
        const slot = counter.source;
        const limit = extent(cx.symbols, slot);
        lines.push(at + `for (uint scan${slot} = 0, extent${slot} = ${limit}; scan${slot} < extent${slot};) {`);
        lines.push(inner + `${cx.symbols.slots[counter.result]} = scan${slot}++;`);
    } else {
        lines.push(at + (item.after ? "do {" : `while (${test}) {`));
    }
    block(cx, lines, map, item.body, inner);
    if (labels.contains(label + "step")) {
        lines.push(inner + label + "step: ;");
    }
    if (cx.waits) {
        lines.push(inner + restore);
    }
    block(cx, lines, map, item.step, inner);
    if (item.after) {
        map.write(lines, item);
    }
    lines.push(at + (item.after ? `} while (${test});` : "}"));
    if (labels.contains(label + "done")) {
        lines.push(at + label + "done: ;");
    }
    if (cx.waits) {
        lines.push(at + restore);
    }
    map.next = 0;
}

function cases(cx: Context, lines: mut<string[]>, map: mut<Mapping>, item: Switch, at: string): void {
    const subject = operand(cx.symbols, item.subject) + (item.tag ? ".Tag" : "");
    map.write(lines, item);
    lines.push(at + `switch (${subject}) {`);
    for (const arm of item.arms) {
        const key = operand(cx.symbols, arm.key);
        // CLR integer structs do not have C# constant patterns.
        const pattern = arm.key.type.wideInteger()
            ? `var ${cx.symbols.patternLocal} when ${cx.symbols.patternLocal} == ${key}`
            : key;
        lines.push(at + `    case ${pattern}: {`);
        block(cx, lines, map, arm.body, at + "        ");
        if (!cx.row.blocks[arm.body].terminal) {
            lines.push(at + "        break;");
        }
        lines.push(at + "    }");
    }
    if (cx.row.blocks[item.otherwise].work) {
        lines.push(at + "    default: {");
        block(cx, lines, map, item.otherwise, at + "        ");
        if (!cx.row.blocks[item.otherwise].terminal) {
            lines.push(at + "        break;");
        }
        lines.push(at + "    }");
    }
    lines.push(at + "}");
}
