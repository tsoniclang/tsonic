import { Evaluate, Assign } from "../tree/statement.js";
import type { Case, Statement, Reader } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import { typeName } from "./types.js";
import {
    LocalFunction,
    While,
    For,
    ForEach,
    Switch,
    BlockStatement,
    If,
    Try,
    Raise,
    Return,
    Break,
    Continue,
    Goto,
} from "../tree/statement.js";
import { childCode } from "./code.js";
import { statement } from "./statement.js";
import { GatedBody, IteratorBody, type Execution } from "../tree/routine.js";
import type { Routine, Block } from "../tree/routine.js";
import type { Symbols } from "./types.js";

export function control(
    symbols: mut<Symbols>,
    lines: mut<string[]>,
    row: Routine,
    indent: string,
    tree: Tree | null,
): void {
    for (const id of row.inputs) {
        const input = row.variables[id];
        if (!input.backing.isEmpty()) {
            const type = symbols.spelling(typeName(input.type));
            lines.push(
                `${indent}var ${input.backing} = ${symbols.support("Loan")}.Of(new ${symbols.support("Cell")}<${type}>(${input.name}));`,
            );
        }
    }
    let stack: Piece[] = [];
    pushNodes(stack, row, indent, 0);
    render(symbols, lines, row, stack, tree);
}

export function actions(symbols: mut<Symbols>, lines: mut<string[]>, row: Routine): void {
    const nodes: borrow<uint32[]> = row.blocks[0].nodes;
    for (let i: uint32 = 0; i < nodes.len(); i += 1) {
        lines.push(`            case ${i}:`);
        let stack: Piece[] = [new Piece("                ", "", nodes[i])];
        render(symbols, lines, row, stack, null);
        lines.push("                break;");
    }
}

function fitsLine(line: string): boolean {
    let width: uint32 = 0;
    for (const character of line) {
        if (width === 100 || character.code === 10 || character.code === 13) {
            return false;
        }
        width += 1;
    }
    return true;
}

function render(
    symbols: mut<Symbols>,
    lines: mut<string[]>,
    origin: Routine,
    stack: mut<Piece[]>,
    tree: Tree | null,
): void {
    let current = origin.method;
    while (stack.len() !== 0) {
        const next = stack.pop();
        if (next === null) {
            throw new Error("Missing C# block");
        }
        const id = next.node;
        const prefix = next.indent;
        if (id === null) {
            lines.push(prefix + next.text);
            continue;
        }
        const owner = next.owner ?? origin.method;
        const position = symbols.rows.get(owner);
        const row: borrow<Routine> = tree !== null && position !== null ? tree.methods[position] : origin;
        if (owner !== current) {
            symbols.enter(row);
            current = owner;
        }
        const value: borrow<Statement> = row.statements[id];
        if (is<LocalFunction>(value)) {
            const index = symbols.rows.get(value.method);
            if (tree === null || index === null) {
                throw new Error("Missing lexical C# routine");
            }
            const nested: borrow<Routine> = tree.methods[index];
            symbols.enter(nested);
            current = nested.method;
            lines.push(prefix + localHeader(symbols, nested));
            braces(stack, nested, prefix, 0);
            continue;
        }
        if (is<BlockStatement>(value)) {
            braces(stack, row, prefix, value.block);
            continue;
        }
        if (is<While | For | ForEach>(value)) {
            const label = row.blocks[value.body].label;
            if (!label.isEmpty()) {
                stack.push(new Piece(prefix, label + ": ;", null));
            }
        }
        if (is<Try>(value) && !value.delayed.isEmpty()) {
            delayedHandler(stack, symbols, row, prefix, value);
            continue;
        }
        const compact = is<Try>(value) ? simpleBlock(symbols, row, value.body) : null;
        const inlineBody = compact !== null && fitsLine(prefix + "try " + compact);
        if (compact !== null && inlineBody) {
            lines.push(prefix + "try " + compact);
        } else {
            lines.push(prefix + statement(symbols, row, value));
        }
        if (is<If>(value)) {
            const other = value.no;
            if (other !== null) {
                braces(stack, row, prefix, other);
                stack.push(new Piece(prefix, "else", null));
            }
            braces(stack, row, prefix, value.yes);
        } else if (is<While>(value)) {
            if (value.after) {
                stack.push(new Piece(prefix, `while (${childCode(symbols, row, value.condition)});`, null));
            }
            braces(stack, row, prefix, value.body);
        } else if (is<For | ForEach>(value)) {
            braces(stack, row, prefix, value.body);
        } else if (is<Try>(value)) {
            const last = value.finalizer;
            if (last !== null) {
                const tail = simpleBlock(symbols, row, last);
                if (tail !== null && fitsLine(prefix + "finally " + tail)) {
                    stack.push(new Piece(prefix, "finally " + tail, null));
                } else {
                    braces(stack, row, prefix, last);
                    stack.push(new Piece(prefix, "finally", null));
                }
            }
            catches(stack, symbols, row, prefix, value);
            if (!inlineBody) {
                braces(stack, row, prefix, value.body);
            }
        } else if (is<Switch>(value)) {
            cases(stack, symbols, row, prefix, value);
        }
    }
}

class Piece {
    readonly indent: string;
    readonly text: string;
    readonly node: uint32 | null;
    owner: uint32 | null;
    constructor(indent: string, text: string, node: uint32 | null) {
        this.indent = indent;
        this.text = text;
        this.node = node;
        this.owner = null;
    }
}

function pushNodes(stack: mut<Piece[]>, row: Routine, indent: string, block: uint32): void {
    const nodes: borrow<uint32[]> = row.blocks[block].nodes;
    const label = row.blocks[block].advance;
    const at = row.blocks[block].advanceAt ?? nodes.len();
    let i = nodes.len();
    while (true) {
        if (!label.isEmpty() && i === at) {
            stack.push(new Piece(indent, label + ": ;", null));
        }
        if (i === 0) {
            return;
        }
        i -= 1;
        let item = new Piece(indent, "", nodes[i]);
        item.owner = row.method;
        stack.push(move(item));
    }
}

function braces(stack: mut<Piece[]>, row: Routine, indent: string, block: uint32): void {
    stack.push(new Piece(indent, "}", null));
    pushNodes(stack, row, indent + "    ", block);
    stack.push(new Piece(indent, "{", null));
}

function cases(stack: mut<Piece[]>, symbols: Symbols, row: Routine, prefix: string, value: Switch): void {
    const nested = prefix + "    ";
    stack.push(new Piece(prefix, "}", null));
    let i = value.arms.len();
    while (i !== 0) {
        i -= 1;
        const arm: borrow<Case> = value.arms[i];
        const nodes: borrow<uint32[]> = row.blocks[arm.body].nodes;
        if (
            nodes.len() === 0 ||
            !is<Return | Raise | Break | Continue | Goto>(row.statements[nodes[nodes.len() - 1]])
        ) {
            stack.push(new Piece(nested, "    break;", null));
        }
        pushNodes(stack, row, nested + "    ", arm.body);
        if (arm.otherwise) {
            stack.push(new Piece(nested, "default:", null));
        }
        const guard = arm.guard;
        const test = guard === null ? "" : " when " + childCode(symbols, row, guard);
        let key = arm.values.len();
        while (key !== 0) {
            key -= 1;
            const label = childCode(symbols, row, arm.values[key]);
            stack.push(new Piece(nested, `case ${label}${test}:`, null));
        }
    }
    stack.push(new Piece(prefix, "{", null));
}

function localHeader(symbols: Symbols, row: Routine): string {
    let args: string[] = [];
    for (const index of row.inputs) {
        const slot = row.variables[index];
        const name = symbols.spelling(typeName(slot.type));
        args.push(`${slot.mode}${name} ${slot.name}`);
    }
    const result = symbols.spelling(typeName(row.result));
    return `${result} ${row.authored}(${args.join(", ")})`;
}

function simpleBlock(symbols: Symbols, row: Routine, index: uint32): string | null {
    const block: borrow<Block> = row.blocks[index];
    const nodes: borrow<uint32[]> = block.nodes;
    if (nodes.len() === 0 || nodes.len() > 2 || !block.label.isEmpty() || !block.advance.isEmpty()) {
        return null;
    }
    const first: borrow<Statement> = row.statements[nodes[0]];
    if (!is<Evaluate | Assign | Return | Raise>(first)) {
        return null;
    }
    if (nodes.len() === 2) {
        const last: borrow<Statement> = row.statements[nodes[1]];
        if (!is<Raise>(last) || last.failure !== null || !is<Evaluate | Assign>(first)) {
            return null;
        }
    }
    const text = statement(symbols, row, first);
    return nodes.len() === 1 ? "{ " + text + " }" : "{ " + text + " throw; }";
}

export function unopened(
    symbols: mut<Symbols>,
    lines: mut<string[]>,
    row: Routine,
    block: uint32,
    tree: Tree | null,
): void {
    lines.push("        protected override void CloseUnopened()");
    lines.push("        {");
    let stack: Piece[] = [];
    pushNodes(stack, row, "            ", block);
    render(symbols, lines, row, stack, tree);
    lines.push("        }");
}

function delayedHandler(stack: mut<Piece[]>, symbols: Symbols, row: Routine, prefix: string, guard: Try): void {
    const caught = guard.handler;
    if (caught === null) {
        throw new Error("A delayed handler needs a selected catch");
    }
    const last = guard.finalizer;
    const indent = last === null ? prefix : prefix + "    ";
    if (last !== null) {
        braces(stack, row, prefix, last);
        stack.push(new Piece(prefix, "finally", null));
        stack.push(new Piece(prefix, "}", null));
    }
    const pending = guard.delayed;
    const type = symbols.support("Fault");
    const failure = symbols.cleanupFailure;
    stack.push(new Piece(indent, "}", null));
    pushNodes(stack, row, indent + "    ", caught);
    const fault = guard.fault;
    if (fault !== null) {
        const saved = symbols.slots[fault];
        const error = symbols.support("ErrorValue");
        stack.push(new Piece(indent, `    var ${saved} = ${error}.Hold(${pending});`, null));
    }
    stack.push(new Piece(indent, "{", null));
    stack.push(new Piece(indent, `if (${pending} is not null)`, null));
    if (guard.reader === null) {
        stack.push(new Piece(indent, `catch (${type} ${failure}) { ${pending} = ${failure}; }`, null));
        braces(stack, row, indent, guard.body);
        stack.push(new Piece(indent, "try", null));
    } else {
        caughtReader(stack, symbols, row, indent, guard);
    }
    stack.push(new Piece(indent, `${type} ${pending} = null!;`, null));
    if (last !== null) {
        stack.push(new Piece(prefix, "{", null));
        stack.push(new Piece(prefix, "try", null));
    }
}

function caughtReader(stack: mut<Piece[]>, symbols: Symbols, row: Routine, prefix: string, guard: Try): void {
    const reader: borrow<Reader | null> = guard.reader;
    if (reader === null) {
        throw new Error("Missing protected iterator");
    }
    const form: borrow<Execution> = row.execution;
    const asynchronous = is<IteratorBody | GatedBody>(form) && form.asyncRequest;
    const kind = asynchronous
        ? "async global::System.Collections.Generic.IAsyncEnumerator"
        : "global::System.Collections.Generic.IEnumerator";
    const waiting = asynchronous ? "await " : "";
    const advance = asynchronous ? "MoveNextAsync" : "MoveNext";
    const item = symbols.spelling(row.result.item);
    const cursor = reader.cursor;
    const more = reader.more;
    const selector = symbols.slots[reader.selector];
    const pending = guard.delayed;
    const fault = symbols.support("Fault");
    const failure = symbols.cleanupFailure;
    const nested = prefix + "    ";
    stack.push(new Piece(prefix, "}", null));
    pushNodes(stack, row, nested, reader.continuation);
    stack.push(new Piece(nested, `if (${selector} == 0U) yield break;`, null));
    stack.push(new Piece(prefix, "{", null));
    stack.push(new Piece(prefix, `if (${pending} is null)`, null));
    stack.push(new Piece(prefix, "}", null));
    stack.push(new Piece(nested, "}", null));
    stack.push(new Piece(nested, `    yield return ${cursor}.Current;`, null));
    stack.push(new Piece(nested, `    if (!${more}) break;`, null));
    stack.push(new Piece(nested, `    catch (${fault} ${failure}) { ${pending} = ${failure}; break; }`, null));
    stack.push(new Piece(nested, `    try { ${more} = ${waiting}${cursor}.${advance}(); }`, null));
    stack.push(new Piece(nested, `    bool ${more};`, null));
    stack.push(new Piece(nested, "{", null));
    stack.push(new Piece(nested, "while (true)", null));
    stack.push(new Piece(prefix, "{", null));
    stack.push(new Piece(prefix, `${waiting}using (var ${cursor} = ${reader.method}())`, null));
    stack.push(new Piece(prefix, "}", null));
    stack.push(new Piece(nested, `${selector} = 1U;`, null));
    pushNodes(stack, row, nested, guard.body);
    stack.push(new Piece(prefix, "{", null));
    stack.push(new Piece(prefix, `${kind}<${item}> ${reader.method}()`, null));
    stack.push(new Piece(prefix, `uint ${selector} = 0U;`, null));
}

function catches(stack: mut<Piece[]>, symbols: Symbols, row: Routine, prefix: string, guard: Try): void {
    const closing = guard.closing;
    if (closing !== null) {
        const closer = symbols.support("Closed");
        const fault = symbols.support("Fault");
        const name = symbols.cleanupFailure;
        const inside = prefix + "    ";
        stack.push(new Piece(prefix, "}", null));
        stack.push(new Piece(inside, "throw;", null));
        stack.push(new Piece(inside, `catch (${fault} ${name}) { throw new ${closer}(${name}); }`, null));
        braces(stack, row, inside, closing);
        stack.push(new Piece(inside, "try", null));
        stack.push(new Piece(prefix, "{", null));
        stack.push(new Piece(prefix, `catch (${closer})`, null));
    }
    const caught = guard.handler;
    if (caught !== null) {
        const fault = guard.fault;
        const brief = fault === null ? simpleBlock(symbols, row, caught) : null;
        const header = `catch (${symbols.support("Fault")}) `;
        if (brief !== null && fitsLine(prefix + header + brief)) {
            stack.push(new Piece(prefix, header + brief, null));
        } else {
            stack.push(new Piece(prefix, "}", null));
            pushNodes(stack, row, prefix + "    ", caught);
            if (fault !== null) {
                const local = symbols.slots[fault];
                const type = symbols.support("ErrorValue");
                stack.push(new Piece(prefix, `    var ${local} = ${type}.Hold(${symbols.cleanupFailure});`, null));
            }
            stack.push(new Piece(prefix, "{", null));
            const name = fault === null ? "" : " " + symbols.cleanupFailure;
            stack.push(new Piece(prefix, `catch (${symbols.support("Fault")}${name})`, null));
        }
    }
}
