import { appendNumber } from "../base/text/digits.js";
import { appendText, createText, finishText } from "../platform/unicode.js";
import type { Origin } from "../core/storage/origin.js";
import type { ImplicitlyCopyable, mut, uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowCount } from "../platform/list.js";

export class Location implements ImplicitlyCopyable {
    readonly instance: uint32;
    readonly operation: uint32;
    readonly origin: Origin;
    constructor(instance: uint32, operation: uint32, origin: Origin) {
        this.instance = instance;
        this.operation = operation;
        this.origin = origin;
    }
}

export class NativeSpan implements ImplicitlyCopyable {
    readonly link: uint32;
    readonly offset: uint32;
    constructor(link: uint32, offset: uint32) { this.link = link; this.offset = offset; }
}

export class Restriction implements ImplicitlyCopyable {
    readonly at: Location | null;
    readonly reason: string;
    readonly remedy: string;
    native: NativeSpan | null;
    constructor(at: Location | null, reason: string, remedy: string) {
        this.at = at;
        this.reason = reason;
        this.remedy = remedy;
        this.native = null;
    }
}

export class Expression implements ImplicitlyCopyable {
    readonly type: string;
    readonly text: string;
    constructor(type: string, text: string) { this.type = type; this.text = text; }
}

export class Local implements ImplicitlyCopyable {
    readonly name: string;
    readonly type: string;
    constructor(name: string, type: string) { this.name = name; this.type = type; }
}

export class Let implements ImplicitlyCopyable {
    readonly name: string;
    readonly value: Expression;
    constructor(name: string, value: Expression) { this.name = name; this.value = value; }
}

export class Store implements ImplicitlyCopyable {
    readonly target: string;
    readonly value: Expression;
    constructor(target: string, value: Expression) { this.target = target; this.value = value; }
}

export class FunctionHead implements ImplicitlyCopyable {
    readonly name: string;
    readonly parameters: string;
    readonly result: string;
    constructor(name: string, parameters: string, result: string) {
        this.name = name;
        this.parameters = parameters;
        this.result = result;
    }
}

export class Invocation implements ImplicitlyCopyable {
    readonly result: string;
    readonly callee: string;
    readonly argumentsText: string;
    constructor(result: string, callee: string, argumentsText: string) {
        this.result = result;
        this.callee = callee;
        this.argumentsText = argumentsText;
    }
}

export class Line implements ImplicitlyCopyable {
    readonly text: string;
    constructor(text: string) { this.text = text; }
}

export class Definition implements ImplicitlyCopyable {
    readonly key: uint32;
    readonly text: string;
    constructor(key: uint32, text: string) { this.key = key; this.text = text; }
}

export type Action = Definition | Local | Let | Store | FunctionHead | Invocation | Line;

export class Statement implements ImplicitlyCopyable {
    readonly at: Location | null;
    readonly action: Action;
    constructor(at: Location | null, action: Action) {
        this.at = at;
        this.action = action;
    }
}

export class Tree {
    rows: List<Statement>;
    failure: Restriction | null;
    readonly limit: uint32;
    constructor(limit: uint32) {
        this.rows = createList<Statement>();
        this.failure = null;
        this.limit = limit;
    }
    add(this: mut<Tree>, row: Statement): void {
        if (this.failure !== null) return;
        if (rowCount(this.rows) >= this.limit) {
            this.failure = new Restriction(row.at, "Shader statement budget exhausted", "Reduce the selected kernel");
            return;
        }
        appendRow(this.rows, row);
    }
    line(this: mut<Tree>, at: Location | null, text: string): void {
        this.add(new Statement(at, new Line(text)));
    }
    assign(this: mut<Tree>, at: Location, target: string, value: Expression): void {
        this.add(new Statement(at, new Store(target, value)));
    }
}

export function concat(left: string, right: string): string {
    let text = createText();
    appendText(text, left);
    appendText(text, right);
    return finishText(text);
}

export function decimal(value: uint32): string {
    let text = createText();
    appendNumber(text, value);
    return finishText(text);
}
