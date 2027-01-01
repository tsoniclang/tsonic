import { leading, trailing } from "./comments.js";
import type { Notes } from "../tree/item.js";
import { Declare, Evaluate, Assign, ReleaseValue, Yield } from "../tree/statement.js";
import type { Case, Line, Statement, Reader } from "../tree/statement.js";
import {
    Literal,
    Reference,
    TextLiteral,
    Child,
    type Operand,
    type Expression,
    Binary,
    Cast,
    Negated,
    ArmTest,
    Conditional,
    DefaultValue,
} from "../tree/expression.js";
import { quoted } from "./machine/words.js";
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
import { childCode, parameterList } from "./code.js";
import { statement } from "./statement.js";
import { Direct, GatedBody, IteratorBody, type Execution } from "../tree/routine.js";
import type { Routine, Block, Variable } from "../tree/routine.js";
import type { Symbols } from "./types.js";

function operandWorks(row: Routine, value: Operand): boolean {
    if (is<Child>(value)) {
        return works(row, value.index);
    }
    return !is<Literal | Reference | TextLiteral>(value);
}

function works(row: Routine, value: uint32 | null): boolean {
    if (value === null) {
        return false;
    }
    const item: borrow<Expression> = row.expressions[value];
    if (is<Binary>(item)) {
        return (
            item.text ||
            item.pointerIdentity ||
            item.operator === "/" ||
            item.operator === "%" ||
            operandWorks(row, item.left) ||
            operandWorks(row, item.right)
        );
    }
    if (is<Cast>(item)) {
        return item.truncating || item.type.small() || !item.via.isEmpty() || operandWorks(row, item.value);
    }
    if (is<Conditional>(item)) {
        return works(row, item.condition) || works(row, item.yes) || works(row, item.no);
    }
    if (is<ArmTest>(item)) {
        return operandWorks(row, item.source);
    }
    if (is<Negated>(item)) {
        return operandWorks(row, item.value);
    }
    if (is<Child>(item)) {
        return works(row, item.index);
    }
    return !is<Literal | Reference | TextLiteral | DefaultValue>(item);
}

// Whether a debugger or a stack trace can stop at the statement.
function mapped(row: Routine, value: Statement): boolean {
    if (is<Declare>(value)) {
        return works(row, value.initial);
    }
    if (is<Evaluate | Assign>(value)) {
        return works(row, value.value);
    }
    if (is<Return | Yield>(value)) {
        return works(row, value.value);
    }
    if (is<Raise>(value)) {
        return value.failure !== null;
    }
    if (is<If | While>(value)) {
        return works(row, value.condition);
    }
    if (is<For>(value)) {
        const first = value.initial;
        const last = value.advance;
        return (
            (first !== null && mapped(row, row.statements[first])) ||
            works(row, value.condition) ||
            (last !== null && mapped(row, row.statements[last]))
        );
    }
    return is<ForEach | Switch | ReleaseValue>(value);
}

function directive(path: string): boolean {
    for (const character of path) {
        const code = character.code;
        if (code < 32 || code === 34 || code === 0x85 || code === 0x2028 || code === 0x2029) {
            return false;
        }
    }
    return true;
}

// Count physical lines from the last directive, including extra lines for the same source statement.
class Mapping {
    readonly root: string;
    // The source file in force. Null before the first directive, empty while the lines are hidden.
    path: string | null;
    line: uint32;
    at: uint32;
    last: uint32;

    constructor(root: string) {
        this.root = root;
        this.path = null;
        this.line = 0;
        this.at = 0;
        this.last = 0;
    }

    place(this: mut<Mapping>, lines: mut<string[]>, site: Line): void {
        if (this.root.isEmpty()) {
            return;
        }
        const current = this.path;
        const path = site.path.startsWith("/") ? site.path : this.root + site.path;
        if (site.hidden || site.line > 16707565 || !directive(path)) {
            if (current === null || current !== "") {
                lines.push("#line hidden");
                this.path = "";
            }
            if (!site.hidden) {
                lines.push(`// source ${site.line} ${quoted(site.path)}`);
            }
            return;
        }
        if (current !== null && path === current && this.last === site.line) {
            return;
        }
        this.last = site.line;
        if (current === null || path !== current) {
            lines.push(`#line ${site.line} "${path}"`);
            this.path = path;
        } else if (this.line + (lines.len() - this.at) !== site.line) {
            lines.push(`#line ${site.line}`);
        } else {
            return;
        }
        this.line = site.line;
        this.at = lines.len();
    }

    end(lines: mut<string[]>): void {
        if (this.path !== null) {
            lines.push("#line default");
        }
    }
}

function inputHome(symbols: Symbols, lines: mut<string[]>, input: Variable, indent: string, implicit: boolean): void {
    if (input.backing.isEmpty()) {
        return;
    }
    const type = symbols.spelling(typeName(input.type));
    const value = implicit ? "this" : input.name;
    lines.push(
        `${indent}var ${input.backing} = ${symbols.support("Loan")}.Of(new ${symbols.support("Cell")}<${type}>(${value}));`,
    );
}

export function control(
    symbols: mut<Symbols>,
    lines: mut<string[]>,
    row: Routine,
    indent: string,
    tree: Tree | null,
): void {
    const receiver = row.receiver;
    if (!row.constructs && receiver !== null && (row.inputs.len() === 0 || row.inputs[0] !== receiver)) {
        inputHome(symbols, lines, row.variables[receiver], indent, !row.explicitReceiver);
    }
    for (const id of row.inputs) {
        inputHome(symbols, lines, row.variables[id], indent, false);
    }
    let stack: Piece[] = [];
    pushNodes(stack, row, indent, 0);
    let map = new Mapping(symbols.sourceRoot);
    render(symbols, lines, map, stack, new Origin(row, tree));
    map.end(lines);
}

export function actions(symbols: mut<Symbols>, lines: mut<string[]>, row: Routine): void {
    const nodes: borrow<uint32[]> = row.blocks[0].nodes;
    let map = new Mapping(symbols.sourceRoot);
    for (let i: uint32 = 0; i < nodes.len(); i += 1) {
        lines.push(`            case ${i}:`);
        let stack: Piece[] = [new Piece("                ", "", nodes[i])];
        render(symbols, lines, map, stack, new Origin(row, null));
        lines.push("                break;");
    }
    map.end(lines);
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

// The method that a render begins with, and the tree that has the methods nested in it.
class Origin {
    readonly row: borrow<Routine, row>;
    readonly tree: borrow<Tree | null, tree>;
    constructor(row: Routine, tree: Tree | null) {
        this.row = row;
        this.tree = tree;
    }
}

function fragment(lines: mut<string[]>, map: mut<Mapping>, next: Piece): void {
    const site = next.site;
    if (site !== null) {
        map.place(lines, site);
    }
    if (next.append) {
        const pieces = next.text.split("\n");
        lines[lines.len() - 1] += pieces[0];
        for (let n: uint32 = 1; n < pieces.len(); n += 1) {
            lines.push(pieces[n]);
        }
    } else {
        lines.push(next.indent + next.text);
    }
}

function render(
    symbols: mut<Symbols>,
    lines: mut<string[]>,
    map: mut<Mapping>,
    stack: mut<Piece[]>,
    from: Origin,
): void {
    const origin: borrow<Routine> = from.row;
    const tree: borrow<Tree | null> = from.tree;
    let current = origin.method;
    while (stack.len() !== 0) {
        const next = stack.pop();
        if (next === null) {
            throw new Error("Missing C# block");
        }
        const id = next.node;
        const prefix = next.indent;
        if (id === null) {
            fragment(lines, map, next);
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
        if (is<Declare>(value) && symbols.aliases.containsKey(value.variable)) {
            continue;
        }
        const notes: borrow<Notes | null> = row.statementNotes.get(id);
        if (notes !== null) {
            leading(lines, notes, prefix, false);
            if (notes.after.len() !== 0) {
                let after = new Piece(prefix, trailing(notes, prefix), null);
                after.append = true;
                stack.push(move(after));
            }
        }
        if (is<LocalFunction>(value)) {
            const index = symbols.rows.get(value.method);
            if (tree === null || index === null) {
                throw new Error("Missing lexical C# routine");
            }
            const nested: borrow<Routine> = tree.methods[index];
            symbols.enter(nested);
            current = nested.method;
            leading(lines, nested.notes, prefix, false);
            lines.push(localHeader(symbols, nested, prefix));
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
        if (compact !== null && inlineBody && is<Try>(value)) {
            map.place(lines, firstSite(row, value.body));
            lines.push(prefix + "try " + compact);
        } else {
            if (!map.root.isEmpty() && mapped(row, value)) {
                map.place(lines, row.sites[id]);
            }
            lines.push(prefix + statement(symbols, row, value, prefix, next.text));
        }
        if (is<If>(value)) {
            const other = value.no;
            if (other !== null) {
                alternative(stack, row, prefix, other);
            }
            braces(stack, row, prefix, value.yes);
        } else if (is<While>(value)) {
            if (value.after) {
                let test = new Piece(prefix, `while (${childCode(symbols, row, value.condition)});`, null);
                test.site = row.sites[id];
                stack.push(move(test));
            }
            braces(stack, row, prefix, value.body);
        } else if (is<For | ForEach>(value)) {
            braces(stack, row, prefix, value.body);
        } else if (is<Try>(value)) {
            const last = value.finalizer;
            if (last !== null) {
                const tail = simpleBlock(symbols, row, last);
                if (tail !== null && fitsLine(prefix + "finally " + tail)) {
                    let short = new Piece(prefix, "finally " + tail, null);
                    short.site = firstSite(row, last);
                    stack.push(move(short));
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

function firstSite(row: Routine, block: uint32): Line {
    return row.sites[row.blocks[block].nodes[0]];
}

class Piece {
    readonly indent: string;
    readonly text: string;
    readonly node: uint32 | null;
    owner: uint32 | null;
    append: boolean;
    // Where the statement within a literal text comes from.
    site: Line | null;
    constructor(indent: string, text: string, node: uint32 | null) {
        this.indent = indent;
        this.text = text;
        this.node = node;
        this.owner = null;
        this.append = false;
        this.site = null;
    }
}

function alternative(stack: mut<Piece[]>, row: Routine, indent: string, block: uint32): void {
    const body: borrow<Block> = row.blocks[block];
    if (body.nodes.len() === 1 && body.label.isEmpty() && body.advance.isEmpty()) {
        const id = body.nodes[0];
        if (is<If>(row.statements[id]) && !row.statementNotes.containsKey(id)) {
            let branch = new Piece(indent, "else ", id);
            branch.owner = row.method;
            stack.push(move(branch));
            return;
        }
    }
    braces(stack, row, indent, block);
    stack.push(new Piece(indent, "else", null));
}

function pushNodes(stack: mut<Piece[]>, row: Routine, indent: string, block: uint32): void {
    const nodes: borrow<uint32[]> = row.blocks[block].nodes;
    const label = row.blocks[block].advance;
    const at = row.blocks[block].advanceAt ?? nodes.len();
    let i = nodes.len();
    if (
        block === 0 &&
        i !== 0 &&
        is<Direct>(row.execution) &&
        row.result.keyword === "void" &&
        !(row.constructs && row.explicitReceiver)
    ) {
        const last = nodes[i - 1];
        const end: borrow<Statement> = row.statements[last];
        if (is<Return>(end) && end.value === null && !row.statementNotes.containsKey(last)) {
            i -= 1;
        }
    }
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
        const notes = row.statementNotes.get(nodes[i]);
        if (i !== 0 && notes !== null && notes.blankBefore) {
            stack.push(new Piece("", "", null));
        }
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

function localHeader(symbols: Symbols, row: Routine, indent: string): string {
    let args: string[] = [];
    for (const index of row.inputs) {
        const slot = row.variables[index];
        const name = symbols.spelling(typeName(slot.type));
        args.push(`${slot.scoped ? "scoped " : ""}${slot.mode}${name} ${slot.name}`);
    }
    const result = symbols.spelling(typeName(row.result));
    const head = `${indent}${result} ${row.authored}`;
    return head + parameterList(head, args, "", indent);
}

function simpleBlock(symbols: Symbols, row: Routine, index: uint32): string | null {
    const block: borrow<Block> = row.blocks[index];
    const nodes: borrow<uint32[]> = block.nodes;
    if (nodes.len() === 0 || nodes.len() > 2 || !block.label.isEmpty() || !block.advance.isEmpty()) {
        return null;
    }
    for (const id of nodes) {
        if (row.statementNotes.containsKey(id)) {
            return null;
        }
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
    const text = statement(symbols, row, first, null, "");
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
    let map = new Mapping(symbols.sourceRoot);
    render(symbols, lines, map, stack, new Origin(row, tree));
    map.end(lines);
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
    if (!row.blocks[guard.body].departs) {
        stack.push(new Piece(nested, `${selector} = 1U;`, null));
    }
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
            let short = new Piece(prefix, header + brief, null);
            short.site = firstSite(row, caught);
            stack.push(move(short));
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
