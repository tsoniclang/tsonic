---
title: "Reading expressions"
description: "An `ast` parameter receives the structure of an arrow. Write the arrow at the call or give it a name with `const`. The compiler checks the expression but never executes the arrow."
spec: ["LANGUAGE.md", "GENERICS.md"]
---

## Read the selected field

Write `ast<F>` where an input type goes. The function type `F` tells the compiler which inputs and result to expect. Inside the function, `column` has a `FunctionAst` with input types and a result expression.

```ts {file="column.ts" call='heading()' gives='"price"'}
import { comptime } from "lang:comptime";
import { ast } from "lang:ast";
import { ExpressionAst, FieldRead } from "common:ast";

type Product = { price: int32, stock: int32 };

function name(expression: ExpressionAst): string {
    if (is<FieldRead>(expression)) {
        return expression.name;
    }
    throw new Error("Select a field");
}

function field(column: ast<(row: Product) => int32>): string {
    return comptime(name(column.result));
}

export function heading(): string {
    return field(item => item.price);
}
```

Only the resulting text is needed at run time. The expression argument has no run-time position. Two different call sites can produce different answers for the same function.

## Give the expression a name

Write `ast<F>` as the type of a `const` to use one expression in several places. The constant can stand in a function or at the top of a file, and other files can import it.

```ts {file="named.ts" call='total()' gives='4'}
import { comptime } from "lang:comptime";
import { ast } from "lang:ast";

type User = { age: int32 };

export const adult: ast<(user: User) => boolean> = user => user.age >= 18;

function inputs(test: ast<(user: User) => boolean>): uint32 {
    return comptime(test.inputs.len());
}

export function total(): uint32 {
    const child: ast<(user: User) => boolean> = user => user.age < 18;
    return inputs(adult) + inputs(child) + inputs(u => u.age >= 65)
        + comptime(adult.inputs.len());
}
```

The compiler checks the arrow where the constant is declared, even if nothing uses it. A named arrow and the same arrow written at the call give the same result. The name of an input makes no difference.

Always write the type. Use `const`, because `let` could change. The running program contains no value for the name, so you cannot call it, store it or return it.

```ts {file="stored.ts" refused="CALL01"}
import { ast } from "lang:ast";

const large: ast<(n: int32) => boolean> = n => n > 100;

export function check(): boolean {
    return large(5);
}
```

```errors
return large(5);
       ^ CALL01 expected Callable found FunctionAst This expression cannot be called.
```

## Pass an expression on

A function can give its own `ast` parameter to another function. The second function sees the arrow from the original call.

```ts {file="forward.ts" call='heading()' gives='"by price"'}
import { comptime } from "lang:comptime";
import { ast } from "lang:ast";
import { ExpressionAst, FieldRead } from "common:ast";

type Product = { price: int32, stock: int32 };

function name(expression: ExpressionAst): string {
    if (is<FieldRead>(expression)) { return expression.name; }
    throw new Error("Select a field");
}

function field(column: ast<(row: Product) => int32>): string {
    return comptime(name(column.result));
}

function order(column: ast<(row: Product) => int32>): string {
    return "by " + field(column);
}

export function heading(): string {
    return order(item => item.price);
}
```

## Use an arrow with one expression

The name of an ordinary function supplies a function value instead of an expression the compiler can inspect. An arrow with a block also has the wrong form.

```ts {file="variable.ts" refused="AST03"}
import { ast } from "lang:ast";

function field(column: ast<(row: int32) => int32>): string {
    return "field";
}

export function heading(): string {
    const twice = (n: int32) => n * 2;
    return field(twice);
}
```

```errors
return field(twice);
             ^ AST03 An ast input needs a single-expression arrow, a quoted constant or a quoted parameter. Write an arrow with one expression here, as in u => u.age >= 18.
```

Write the arrow at the call or declare `twice` with an `ast` type. A parameter of this kind belongs on a function or method with a body. It cannot appear on a constructor, an interface method, a function type or another arrow. A function that has one cannot itself become a function value.

## Pass all inputs explicitly

No name from outside the arrow can supply a value. Even a constant declared at the top of the file would be an outside name.

```ts {file="capture.ts" refused="AST04"}
import { ast } from "lang:ast";

const minimum = 5;

function filter(test: ast<(n: int32) => boolean>): string {
    return "filter";
}

export function rule(): string {
    return filter(n => n >= minimum);
}
```

```errors
return filter(n => n >= minimum);
                        ^ AST04 The code for an ast parameter cannot have this. The code of an arrow for an ast parameter knows only the parameters of the arrow. Pass the value as an input of the function.
```

Put the threshold among the arrow inputs. An `InputRead` tells you which input by position, starting at zero. A `FieldRead` describes a field with `object` and `name`.

```ts {file="input.ts" call='threshold()' gives='1'}
import { comptime } from "lang:comptime";
import { ast } from "lang:ast";
import { ExpressionAst, InputRead, OperationAst } from "common:ast";

function position(expression: ExpressionAst): uint32 {
    if (is<OperationAst>(expression)) {
        const right: borrow<ExpressionAst> = expression.inputs[1];
        if (is<InputRead>(right)) {
            return right.position;
        }
    }
    throw new Error("Expected a comparison with another input");
}

function filter(test: ast<(n: int32, minimum: int32) => boolean>): uint32 {
    return comptime(position(test.result));
}

export function threshold(): uint32 {
    return filter((n, minimum) => n >= minimum);
}
```

Each node belongs to the tree. Use `borrow<ExpressionAst>` when giving one of the children a local name. The position and name themselves are ordinary values.

## Inspect a written value

A `WrittenValue` carries the text of a literal and the type it received at that position. Strings have no surrounding quotes. A minus on a numeric literal belongs to the value.

```ts {file="limit.ts" call='limit()' gives='"-5"'}
import { comptime } from "lang:comptime";
import { ast } from "lang:ast";
import { ExpressionAst, WrittenValue } from "common:ast";

function literal(expression: ExpressionAst): string {
    if (is<WrittenValue>(expression)) {
        return expression.text;
    }
    throw new Error("Expected a literal");
}

function read(term: ast<() => int32>): string {
    return comptime(literal(term.result));
}

export function limit(): string { return read(() => -5); }
```

## Recognize the operation

An `OperationAst` gives the operation name, its inputs and its type. The input order follows the source expression. Each node carries the type after any narrowing at that point.

```ts {file="rule.ts" call='rule()' gives='"stock greaterOrEqual 5"'}
import { comptime } from "lang:comptime";
import { ast } from "lang:ast";
import {
    ExpressionAst, FieldRead, WrittenValue, OperationAst
} from "common:ast";

type Product = { stock: int32 };

function describe(term: ExpressionAst): string {
    if (is<FieldRead>(term)) { return term.name; }
    if (is<WrittenValue>(term)) {
        return term.text;
    }
    if (is<OperationAst>(term) && term.inputs.len() === 2) {
        const left = describe(term.inputs[0]);
        const right = describe(term.inputs[1]);
        return `${left} ${term.name} ${right}`;
    }
    throw new Error("Expected fields, literals or binary operations");
}

function filter(test: ast<(item: Product) => boolean>): string {
    return comptime(describe(test.result));
}

export function rule(): string {
    return filter(item => item.stock >= 5);
}
```

The comparison names are `equal`, `different`, `less`, `lessOrEqual`, `greater` and `greaterOrEqual`. Boolean operations use `and`, `or` and `not`. Arithmetic uses `add`, `subtract`, `multiply`, `divide`, `remainder`, `negate` and `convert`. The fallback operator gives `coalesce`. Text has `join`, `contains`, `startsWith` and `endsWith`.

An expression can read a public field only when its object is known to be one class or record. A common field of several union members needs a test that narrows the object first. A translator must preserve the selected operation's meaning, including short-circuiting, or reject it. Calls to user functions, overloaded operators, element access, private fields and conditional expressions cannot be represented. Give an explicit error for a kind or operation you cannot handle.

## Select a field by name or by expression

Two [overloads](../functions/overloads.md) let callers choose. An arrow, or a constant with an `ast` type, selects the `ast` parameter. A string selects the ordinary parameter. Other arguments keep their order when the program runs.

```ts {file="columns.ts" call='labels()' gives='"Code, stock"'}
import { comptime } from "lang:comptime";
import { ast } from "lang:ast";
import {
    FunctionAst, ExpressionAst, InputRead, FieldRead
} from "common:ast";

type Product = { stock: int32 };

function label(text: string): string { return text; }

function selected(test: FunctionAst): string {
    const result: borrow<ExpressionAst> = test.result;
    if (is<FieldRead>(result) && is<InputRead>(result.object)) {
        return result.name;
    }
    throw new Error("Select one field of the product");
}

function label(test: ast<(p: Product) => int32>): string {
    return comptime(selected(test));
}

export function labels(): string {
    return label("Code") + ", " + label(p => p.stock);
}
```

The compiler must know any generic arguments from other inputs or from the types written on the arrow. Its body cannot supply those arguments. Two declarations with the same number of parameters cannot differ only in the types of their `ast` inputs.
