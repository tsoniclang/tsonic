import { Map } from "common:collections";
import {
    code as textCode,
    next as textNext,
    after,
    Position,
    end,
    isEmpty,
    parseFloat64,
    slice,
    start,
} from "common:text";
// A parser with a tree of a union type: positions in a text, recursion that gives values back, and a `switch` over the members.
import { console } from "js:console";

class Value {
    readonly n: float64;
    constructor(n: float64) {
        this.n = n;
    }
}
class Name {
    readonly text: string;
    constructor(text: string) {
        this.text = text;
    }
}
class Binary {
    readonly sign: string;
    readonly sides: Expression[];
    constructor(sign: string, left: owned<Expression>, right: owned<Expression>) {
        this.sign = sign;
        this.sides = [move(left), move(right)];
    }
}
type Expression = Value | Name | Binary;

class Parser {
    private readonly text: string;
    private at: Position;
    constructor(text: string) {
        this.text = text;
        this.at = text.start();
    }

    private skip(this: mut<Parser>): void {
        while (true) {
            const next = this.text.after(this.at, " ");
            if (next === null) return;
            this.at = next;
        }
    }

    private accept(this: mut<Parser>, sign: string): boolean {
        this.skip();
        const next = this.text.after(this.at, sign);
        if (next === null) return false;
        this.at = next;
        return true;
    }

    private word(this: mut<Parser>, fits: (c: uint32) => boolean): string {
        this.skip();
        const start = this.at;
        while (true) {
            const code = this.text.textCode(this.at);
            if (code === null || !fits(code)) break;
            this.at = this.text.textNext(this.at) ?? this.text.end();
        }
        return this.text.slice(start, this.at);
    }

    private factor(this: mut<Parser>): Expression {
        if (this.accept("(")) {
            const inside = this.sum();
            if (!this.accept(")")) throw new Error("Missing )");
            return move(inside);
        }
        const digits = this.word(c => (c >= char("0").code && c <= char("9").code) || c === char(".").code);
        if (!digits.isEmpty()) return new Value(parseFloat64(digits) ?? 0.0);
        const name = this.word(c => c >= char("a").code && c <= char("z").code);
        if (name.isEmpty()) throw new Error(`Unexpected "${this.text.slice(this.at)}"`);
        return new Name(name);
    }

    private product(this: mut<Parser>): Expression {
        let left = this.factor();
        while (true) {
            if (this.accept("*")) left = new Binary("*", move(left), this.factor());
            else if (this.accept("/")) left = new Binary("/", move(left), this.factor());
            else return move(left);
        }
    }

    private sum(this: mut<Parser>): Expression {
        let left = this.product();
        while (true) {
            if (this.accept("+")) left = new Binary("+", move(left), this.product());
            else if (this.accept("-")) left = new Binary("-", move(left), this.product());
            else return move(left);
        }
    }

    parse(this: mut<Parser>): Expression {
        const result = this.sum();
        this.skip();
        if (this.text.textCode(this.at) !== null) throw new Error(`Unexpected "${this.text.slice(this.at)}"`);
        return move(result);
    }
}

function evaluate(expression: Expression, names: Map<string, float64>): float64 {
    if (is<Value>(expression)) return expression.n;
    if (is<Name>(expression)) {
        const value = names.get(expression.text);
        if (value === null) throw new Error(`Unknown name ${expression.text}`);
        return value;
    }
    const left = evaluate(expression.sides[0], names);
    const right = evaluate(expression.sides[1], names);
    if (expression.sign === "+") return left + right;
    if (expression.sign === "-") return left - right;
    if (expression.sign === "*") return left * right;
    return left / right;
}

function show(expression: Expression): string {
    switch (expression) {
        case is<Value>:
            return `${expression.n}`;
        case is<Name>:
            return expression.text;
        case is<Binary>:
            return `(${show(expression.sides[0])} ${expression.sign} ${show(expression.sides[1])})`;
    }
}

export function main(): void {
    let names = new Map<string, float64>();
    names.set("x", 4.0);
    for (const text of ["1 + 2 * 3", "(1 + 2) * x", "10 / 4 - 1 - 1", "2 * (3", "7 & 1", "y"]) {
        try {
            let parser = new Parser(text);
            const tree = parser.parse();
            console.log(`${show(tree)} = ${evaluate(tree, names)}`);
        } catch (error) {
            console.log(`${text}: ${error.message}`);
        }
    }
}
