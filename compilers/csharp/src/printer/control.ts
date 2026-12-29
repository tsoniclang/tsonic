import type { Case, Statement } from "../tree/statement.js";
import { While, For, ForEach, Switch, BlockStatement, If, Try, Raise, Return, Break, Continue, Goto } from "../tree/statement.js";
import { childCode } from "./code.js";
import { statement } from "./statement.js";
import type { Routine } from "../tree/routine.js";
import type { Symbols } from "./types.js";

export function control(symbols: Symbols, lines: mut<string[]>, row: Routine, indent: string, block: uint32): void {
    let stack: Piece[] = [];
    pushNodes(stack, row, indent, block);
    render(symbols, lines, row, stack);
}

export function actions(symbols: Symbols, lines: mut<string[]>, row: Routine): void {
    const nodes: borrow<uint32[]> = row.blocks[0].nodes;
    for (let i: uint32 = 0; i < nodes.len(); i += 1) {
        lines.push(`            case ${i}:`);
        let stack: Piece[] = [new Piece("                ", "", nodes[i])];
        render(symbols, lines, row, stack);
        lines.push("                break;");
    }
}

function render(symbols: Symbols, lines: mut<string[]>, row: Routine, stack: mut<Piece[]>): void {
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
        const value: borrow<Statement> = row.statements[id];
        if (is<BlockStatement>(value)) {
            braces(stack, row, prefix, value.block);
            continue;
        }
        if (is<While | For | ForEach>(value)) {
            const label = row.blocks[value.body].exit;
            if (!label.isEmpty()) {
                stack.push(new Piece(prefix, label + ": ;", null));
            }
        }
        lines.push(prefix + statement(symbols, row, value));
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
                braces(stack, row, prefix, last);
                stack.push(new Piece(prefix, "finally", null));
            }
            const caught = value.handler;
            if (caught !== null) {
                const fault = value.fault;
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
            braces(stack, row, prefix, value.body);
        } else if (is<Switch>(value)) {
            cases(stack, symbols, row, prefix, value);
        }
    }
}

class Piece {
    readonly indent: string;
    readonly text: string;
    readonly node: uint32 | null;
    constructor(indent: string, text: string, node: uint32 | null) {
        this.indent = indent;
        this.text = text;
        this.node = node;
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
        stack.push(new Piece(indent, "", nodes[i]));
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
        if (nodes.len() === 0 || !is<Return | Raise | Break | Continue | Goto>(row.statements[nodes[nodes.len() - 1]])) {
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
