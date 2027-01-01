---
title: "A calculator with a parser"
description: "Read an arithmetic expression one token at a time. Evaluate multiplication and division before addition and use parentheses to change the order."
spec: ["LANGUAGE.md", "RESOURCES.md", "VALUES.md"]
---

## Read a number

The calculator accepts whole numbers, spaces, addition, subtraction, multiplication, division and parentheses. A parser reads the text and decides which operation to perform. Start with the digits of one number.

```ts {file="number.ts" call='first("150 + 20")' gives="150"}
export function first(input: string): int32 {
    const digits = /^[0-9]+/.find(input);
    if (digits === null) {
        throw new Error("Expected a number");
    }
    const value = parseInt32(digits.text);
    if (value === null) {
        throw new Error("Number too large");
    }
    return value;
}
```

## Keep the next position

A [position](../basics/characters.md) remembers where to read next. `after` advances past a particular string or gives `null` if it is absent. Here the function reads an operator and returns the rest of the expression.

```ts {file="plus.ts" call='afterPlus("+32")' gives='"32"'}
export function afterPlus(input: string): string {
    const next = input.after(input.start(), "+");
    if (next === null) {
        throw new Error("Expected +");
    }
    return input.slice(next);
}
```

## Decide which operation comes first

In `2 + 3 * 4`, the second term is the whole product `3 * 4`. An expression adds or subtracts terms. Each term combines factors by multiplication or [integer division](../basics/arithmetic.md). Division drops a fractional part towards zero. A factor is a number or another expression in parentheses.

```ts {file="order.ts" call="amount()" gives="14"}
import { add, multiply } from "common:checked";

export function amount(): int32 {
    const firstTerm = 2;
    const secondTerm = multiply(3, 4);
    return add(firstTerm, secondTerm);
}
```

## Write one method for each level

Save the following files under `src` of a [program](../modules/programs.md) with the [globals library](../libraries/globals.md). The parser holds the input and its current position. Each method that consumes text takes [write access](../types/methods.md) to the parser.

```ts {file="calculator.ts" project="calculate"}
import { add, subtract, multiply, divide } from "common:checked";

class Parser {
    private readonly text: string;
    private at: Position;

    constructor(input: string) {
        this.text = input;
        this.at = input.start();
    }

    private message(place: Position, problem: string): string {
        const number =
            this.text.slice(this.text.start(), place).characterCount() + 1;
        return `Character ${number}: ${problem}`;
    }

    private spaces(this: mut<Parser>): void {
        while (true) {
            const next = this.text.after(this.at, " ");
            if (next === null) { return; }
            this.at = next;
        }
    }

    private take(this: mut<Parser>, symbol: string): boolean {
        this.spaces();
        const next = this.text.after(this.at, symbol);
        if (next === null) { return false; }
        this.at = next;
        return true;
    }

    private factor(this: mut<Parser>): int32 {
        if (this.take("(")) {
            const result = this.expression();
            if (!this.take(")")) {
                throw new Error(this.message(this.at, "Expected )"));
            }
            return result;
        }
        const start = this.at;
        while (true) {
            const digit = this.text.code(this.at);
            if (digit === null) { break; }
            if (digit < char("0").code || digit > char("9").code) {
                break;
            }
            const next = this.text.next(this.at);
            if (next === null) { break; }
            this.at = next;
        }
        if (this.at.compare(start) === 0) {
            throw new Error(this.message(start, "Expected a number"));
        }
        const value = parseInt32(this.text.slice(start, this.at));
        if (value === null) {
            throw new Error(this.message(start, "Number too large"));
        }
        return value;
    }

    private term(this: mut<Parser>): int32 {
        let result = this.factor();
        while (true) {
            this.spaces();
            const operator = this.at;
            const times = this.take("*");
            if (!times && !this.take("/")) {
                return result;
            }
            const right = this.factor();
            if (!times && right === 0) {
                throw new Error(
                    this.message(operator, "Division by zero")
                );
            }
            try {
                result = times
                    ? multiply(result, right)
                    : divide(result, right);
            } catch (error) {
                throw new Error(this.message(operator, error.message));
            }
        }
    }

    private expression(this: mut<Parser>): int32 {
        let result = this.term();
        while (true) {
            this.spaces();
            const operator = this.at;
            const plus = this.take("+");
            if (!plus && !this.take("-")) {
                return result;
            }
            const right = this.term();
            try {
                result = plus
                    ? add(result, right)
                    : subtract(result, right);
            } catch (error) {
                throw new Error(this.message(operator, error.message));
            }
        }
    }

    read(this: mut<Parser>): int32 {
        const value = this.expression();
        this.spaces();
        if (this.at.compare(this.text.end()) !== 0) {
            throw new Error(this.message(this.at, "Extra input"));
        }
        return value;
    }
}

export function calculate(input: string): int32 {
    let parser = new Parser(input);
    return parser.read();
}
```

When `factor` sees an opening parenthesis, it calls `expression` again. This [recursion](../functions/recursion.md) consumes the inner expression before checking the closing parenthesis. A missing operand throws before the loop can repeat without advancing. `read` checks the end so that `12 apples` cannot give a result of 12.

## Run valid and invalid expressions

Use `main.ts` as the entry file. Each call starts a fresh parser. A mistake in one expression leaves the next one available to calculate. Positions start at one and count [characters](../basics/characters.md), including spaces. A missing final token points one past the last character. A division by zero points to the slash, even if a calculation produced the zero.

```ts {file="main.ts" project="calculate" prints="14\n20\n5\n3\nCharacter 4: Division by zero\nCharacter 4: Expected a number\nCharacter 7: Expected )\nCharacter 4: Extra input\n"}
import { console } from "js:console";
import { calculate } from "./calculator.ts";

function show(input: string): void {
    try {
        console.log(`${calculate(input)}`);
    } catch (error) {
        console.log(error.message);
    }
}

export function main(): void {
    show("2 + 3 * 4");
    show("(2 + 3) * 4");
    show("12 - 4 - 3");
    show("14 / 4");
    show("12 / (2 - 2)");
    show("4 +");
    show("(5 * 2");
    show("12 apples");
}
```

The loop in `expression` subtracts from left to right. The third example takes 4 from 12, then 3 from 8. All arithmetic uses [checked operations](../basics/arithmetic.md), so a result outside the `int32` range raises an error.
