---
title: "A calculator with a parser"
description: "Read an arithmetic expression one token at a time. Give multiplication priority over addition and use parentheses to change the order."
spec: ["lld/02-functions.md", "lld/08-failure.md", "lld/18-text-and-maps.md"]
---

## Read a number

The calculator accepts whole numbers, spaces, addition, subtraction, multiplication and parentheses. A parser reads the text and decides which operation to perform. Start with the digits of one number.

```ts {file="number.ts" call='first("150 + 20")' gives="150"}
export function first(input: string): int32 {
    const digits = /^[0-9]+/.find(input);
    if (digits === null) throw new Error("Expected a number");
    const value = int32.parse(digits.text);
    if (value === null) throw new Error("Number too large");
    return value;
}
```

## Keep the next position

A [position](../basics/characters.md) remembers where to read next. `after` advances past a particular string or gives `null` if it is absent. Here the function reads an operator and returns the rest of the expression.

```ts {file="plus.ts" call='afterPlus("+32")' gives='"32"'}
export function afterPlus(input: string): string {
    const next = input.start.after("+");
    if (next === null) throw new Error("Expected +");
    return input.slice(next);
}
```

## Decide which operation comes first

In `2 + 3 * 4`, the second term is the whole product `3 * 4`. An expression adds or subtracts terms. Each term multiplies factors. A factor is a number or another expression in parentheses.

```ts {file="order.ts" call="amount()" gives="14"}
export function amount(): int32 {
    const firstTerm = 2;
    const secondTerm = checked(3 * 4);
    return checked(firstTerm + secondTerm);
}
```

## Write one method for each level

Save the following files under `src` of a [program](../modules/programs.md) with the [globals library](../libraries/globals.md). The parser holds the input and its current position. Each method that consumes text takes [write access](../types/methods.md) to the parser.

```ts {file="calculator.ts" project="calculate"}
class Parser {
    private readonly text: string;
    private at: Position;

    constructor(input: string) {
        this.text = input;
        this.at = input.start;
    }

    private spaces(this: mut<Parser>): void {
        while (true) {
            const next = this.at.after(" ");
            if (next === null) return;
            this.at = next;
        }
    }

    private take(this: mut<Parser>, symbol: string): boolean {
        this.spaces();
        const next = this.at.after(symbol);
        if (next === null) return false;
        this.at = next;
        return true;
    }

    private factor(this: mut<Parser>): int32 {
        if (this.take("(")) {
            const result = this.expression();
            if (!this.take(")")) throw new Error("Expected )");
            return result;
        }
        const start = this.at;
        while (true) {
            const digit = this.at.code;
            if (digit === null || digit < "0".code || digit > "9".code) break;
            const next = this.at.next();
            if (next === null) break;
            this.at = next;
        }
        if (this.at === start) throw new Error("Expected a number");
        const value = int32.parse(this.text.slice(start, this.at));
        if (value === null) throw new Error("Number too large");
        return value;
    }

    private term(this: mut<Parser>): int32 {
        let result = this.factor();
        while (this.take("*")) {
            const right = this.factor();
            result = checked(result * right);
        }
        return result;
    }

    private expression(this: mut<Parser>): int32 {
        let result = this.term();
        while (true) {
            const plus = this.take("+");
            if (!plus && !this.take("-")) return result;
            const right = this.term();
            result = plus ? checked(result + right) : checked(result - right);
        }
    }

    read(this: mut<Parser>): int32 {
        const value = this.expression();
        this.spaces();
        if (this.at !== this.text.end) throw new Error("Extra input");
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

Use `main.ts` as the entry file. Each call starts a fresh parser. A mistake in one expression leaves the next one available to calculate.

```ts {file="main.ts" project="calculate" prints="14\n20\n5\nExpected a number\nExpected )\nExtra input\n"}
import { console } from "js:globals";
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
    show("4 +");
    show("(5 * 2");
    show("12 apples");
}
```

The loop in `expression` subtracts from left to right. The third example takes 4 from 12, then 3 from 8. All arithmetic uses [checked operations](../basics/arithmetic.md), so a result outside the `int32` range raises an error.
