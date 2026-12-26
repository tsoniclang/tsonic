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

export class Restriction implements ImplicitlyCopyable {
    readonly at: Location | null;
    readonly reason: string;
    readonly remedy: string;
    constructor(at: Location | null, reason: string, remedy: string) {
        this.at = at;
        this.reason = reason;
        this.remedy = remedy;
    }
}

export class Expression implements ImplicitlyCopyable {
    readonly type: string;
    readonly text: string;
    constructor(type: string, text: string) { this.type = type; this.text = text; }
}

export class Statement implements ImplicitlyCopyable {
    readonly at: Location | null;
    readonly prefix: string;
    readonly value: Expression | null;
    readonly suffix: string;
    constructor(at: Location | null, prefix: string, value: Expression | null, suffix: string) {
        this.at = at;
        this.prefix = prefix;
        this.value = value;
        this.suffix = suffix;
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
        this.add(new Statement(at, text, null, ""));
    }
    assign(this: mut<Tree>, at: Location, target: string, value: Expression): void {
        this.add(new Statement(at, concat(target, " = "), value, ";"));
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
