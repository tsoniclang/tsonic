import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../../bootstrap/client.mjs";

let client;
before(async () => {
    client = await compileClient("test/signatures/conditions.tsonic.ts");
});

const cases = [
    "reordered alternatives carry the same rights",
    "a wider disjunction accepts every stated case",
    "an uncovered open alternative stays undecided",
    "independent conjuncts can use different stated alternatives",
    "no Cartesian product of unrelated disjunctions",
    "equality projects through a second subject",
    "circular equality supplies no unrelated evidence",
    "a disjoint closed choice is impossible",
    "one matching closed choice is sufficient",
    "a stored union is distinct from a choice of types",
    "field access, record admission and capture agree across a bounded arm and a class",
    "a nullability mismatch prevents all three field projections",
    "a later member can use evidence completed after a circular dependency",
    "work refusal while expanding a premise records the limit and invalidates the question",
    "a written equality supplies Send to the other formal inside the declaration",
    "a sibling gets no reverse premise even for the identical subject",
    "an equation on just one alternative cannot grant Send unconditionally",
];
for (const [index, name] of cases.entries()) {
    test(name, () => {
        if (index >= 14) {
            const condition = index === 16 ? "(U | int32) & Send" : "U & Send";
            const source =
                'import {Send} from "lang:capabilities"; ' +
                "function relay<U, T extends " +
                condition +
                ">(x: U): void {} function outside(): void {}";
            assert.equal(client.exercise(Buffer.from(source), index), true);
            return;
        }
        const text = index < 10 || index >= 12 ? "class Box<X, Y> {}" : "class Row { n: string; } class Box<X, Y> {}";
        assert.equal(client.exercise(Buffer.from(text), index), true);
    });
}

const declarations = [
    [
        "a written equality accepts the same primitive",
        "type Only<T extends int32> = T; type R = Only<int32>;",
        "accepted",
    ],
    [
        "a written equality checks the supplied argument",
        "type Only<T extends int32> = T; type R = Only<boolean>;",
        "BOUND01",
    ],
    [
        "a stored union does not satisfy a choice of primitives",
        "type Only<T extends int32 | boolean> = T; type R = Only<int32 | boolean>;",
        "BOUND01",
    ],
    [
        "an alternative can satisfy a choice of primitives",
        "type Only<T extends int32 | boolean> = T; type R = Only<boolean>;",
        "accepted",
    ],
    ["a default supplies the omitted argument", "type Only<T extends int32 = int32> = T; type R = Only;", "accepted"],
    ["a default must also satisfy its bound", "type Only<T extends int32 = boolean> = T;", "BOUND01"],
    [
        "an equation follows the enclosing tuple",
        "type Same<U, T extends U> = T; type R = Same<boolean, int32>;",
        "BOUND01",
    ],
    [
        "an ordinary constructor accepts an arbitrary argument",
        "class Box<T> {} type Apply<F extends typefn<1>> = F<int32>; type R = Apply<Box>;",
        "accepted",
    ],
    [
        "a constructor cannot narrow its promised domain",
        "class Box<T extends int32> {} type Apply<F extends typefn<1>> = F<int32>; type R = Apply<Box>;",
        "KIND02",
    ],
    [
        "a same-domain constructor is admissible",
        "class Box<T extends int32> {} type Apply<F extends typefn<[int32]>> = F<int32>; type R = Apply<Box>;",
        "accepted",
    ],
    [
        "applying a constructor checks the promised argument",
        "type Apply<F extends typefn<[int32]>> = F<boolean>;",
        "BOUND01",
    ],
    [
        "constructor promises hold for the full input domain",
        "type Constant<T> = int32; type Apply<F extends typefn<1, int32>> = F<boolean>; type R = Apply<Constant>;",
        "accepted",
    ],
    [
        "a sampled fit does not prove a constructor result",
        "type Id<T> = T; type Apply<F extends typefn<1, int32>> = F<int32>; type R = Apply<Id>;",
        "KIND02",
    ],
    [
        "a field requirement admits a matching record",
        "type Has<T extends { n: int32 }> = T; type Use = Has<{ n: int32 }>;",
        "accepted",
    ],
    [
        "a field requirement refuses the wrong record",
        "type Has<T extends { n: int32 }> = T; type Use = Has<{ n: boolean }>;",
        "BOUND01",
    ],
    [
        "a condition parameter accepts a direct capability",
        'import { condition } from "lang:comptime"; import { Copy } from "lang:capabilities"; type Use<P extends condition, T extends P> = T; type A = Use<Copy, int32>;',
        "accepted",
    ],
    [
        "a condition argument is not an ordinary input",
        'import { condition } from "lang:comptime"; type Use<P extends condition, T extends P> = T; type A = Use<int32, boolean>;',
        "BOUND01",
    ],
    [
        "a predicate alias supplies a condition",
        'import { Copy } from "lang:capabilities"; type NumberCopy = Copy & (int32 | boolean); type Has<T extends NumberCopy> = T; type R = Has<boolean>;',
        "accepted",
    ],
    [
        "a predicate alias preserves its conjuncts",
        'import { Copy } from "lang:capabilities"; type NumberCopy = Copy & (int32 | boolean); type Has<T extends NumberCopy> = T; type R = Has<float64>;',
        "BOUND01",
    ],
    [
        "a predicate alias cannot be used as storage",
        'import { Copy } from "lang:capabilities"; type NumberCopy = Copy & int32; class Storage { field: NumberCopy; }',
        "KIND01",
    ],
    [
        "an argument of a type inside a condition keeps its stored union",
        "class Box<T> {} type Only<T extends Box<int32 | boolean>> = T; type A = Only<Box<int32 | boolean>>;",
        "accepted",
    ],
    [
        "an interface is a claim when written directly",
        "interface Tag { tag(): int32; } class Item {} type Has<T extends Tag> = T; type A = Has<Item>;",
        "BOUND01",
    ],
    [
        "a class supplies its written interface claim",
        "interface Tag { tag(): int32; } class Item implements Tag { tag(): int32 { return 1; } } type Has<T extends Tag> = T; type A = Has<Item>;",
        "accepted",
    ],
];
for (const [name, text, expected] of declarations) {
    test(name, () => {
        const imports = text.includes("typefn") ? 'import { typefn } from "lang:comptime"; ' : "";
        assert.equal(client.checkHeader(Buffer.from(imports + text)), expected);
    });
}

const arithmetic = 'import { Add } from "lang:capabilities"; import { operators } from "lang:arithmetic"; ';
const adder = "class V { static [operators.add](a: V, b: V): V { return a; } } ";
const right = "class R { static [operators.add](a: L, b: R): L { return a; } } ";
for (const [name, source, expected] of [
    [
        "scalar addition supplies both interface defaults",
        "type Sum<T extends Add> = T; type A = Sum<int32>;",
        "accepted",
    ],
    [
        "an ordinary class has no default addition",
        "class V {} type Sum<T extends Add> = T; type A = Sum<V>;",
        "BOUND01",
    ],
    [
        "an explicit operator supplies the slot without a claim",
        adder + "type Sum<T extends Add> = T; type A = Sum<V>;",
        "accepted",
    ],
    [
        "a slot supplier must have the promised output",
        adder + "type Sum<T extends Add<V, int32>> = T; type A = Sum<V>;",
        "BOUND01",
    ],
    [
        "a right operand can be the only supplier",
        "class L {} " + right + "type Sum<T extends Add<R>> = T; type A = Sum<L>;",
        "accepted",
    ],
    [
        "result type does not break an operand tie",
        "class L { static [operators.add](a: L, b: R): R { return b; } } " +
            right +
            "type Sum<T extends Add<R>> = T; type A = Sum<L>;",
        "BOUND01",
    ],
    [
        "user slot requirements use the same mechanism",
        "interface Plus<out O> { [operators.add](a: this, b: this): O; } " +
            adder +
            "type Sum<T extends Plus<V>> = T; type A = Sum<V>;",
        "accepted",
    ],
    [
        "binary defaults give a loanless result in the caller",
        "function sum<T extends Add>(a: T, b: T): T { return a + b; }",
        "accepted",
    ],
]) {
    test(name, () => {
        assert.equal(client.checkHeader(Buffer.from(arithmetic + source)), expected);
    });
}

test("the same binary method satisfies an explicit claim", () => {
    const text =
        arithmetic +
        adder.replace("class V", "class V implements Add") +
        "type Sum<T extends Add> = T; type A = Sum<V>;";
    assert.equal(client.checkHeader(Buffer.from(text)), "accepted");
});

const access = 'import { operators } from "lang:arithmetic"; import { borrow, mut } from "lang:ownership"; ';
const pointer =
    "interface Pointer<T> { [operators.deref](): borrow<T, this>; [operators.derefMut](this: mut<this>): mut<T, this>; } ";
const read = "[operators.deref](this: Held): borrow<int32, this> { return this.n; } ";
const write = "[operators.derefMut](this: mut<Held>): mut<int32, this> { return this.n; } ";
for (const [name, methods, item, expected] of [
    ["the read and exclusive access pair supplies both slots", read + write, "int32", "accepted"],
    ["a read alone does not supply an exclusive access slot", read, "int32", "BOUND01"],
    ["the projected returned element must agree", read + write, "boolean", "BOUND01"],
    ["the exclusive slot requires its read partner", write, "int32", "OP02"],
]) {
    test(name, () => {
        const text =
            access +
            pointer +
            "class Held { n: int32; constructor(n: int32) { this.n = n; } " +
            methods +
            "} type View<V extends Pointer<" +
            item +
            ">> = V; type R = View<Held>;";
        assert.equal(client.checkHeader(Buffer.from(text)), expected);
    });
}

for (const [name, promise, demand, expected] of [
    ["project a promise through the implementing class", " extends T", " extends int32", "accepted"],
    ["projected premises exclude an unrelated demand", " extends T", " extends boolean", "IMPL02"],
    ["an implementation cannot assume its own bound", "", " extends int32", "IMPL02"],
    ["an implementation may accept a wider domain", " extends T", " extends boolean | int32", "accepted"],
    ["a narrower method drops an allowed input", " extends int32 | boolean", " extends int32", "IMPL02"],
    ["a projected premise can be unused", " extends T", "", "accepted"],
]) {
    test(name, () => {
        const text =
            "interface Source<T> { f<U" +
            promise +
            ">(x: U): void; } " +
            "class C implements Source<int32> { f<V" +
            demand +
            ">(x: V): void {} }";
        assert.equal(client.checkHeader(Buffer.from(text)), expected);
    });
}
for (const [name, promise, demand, expected] of [
    ["a method can use reverse equality between arbitrary parameters", "A, B extends A", "X extends Y, Y", "accepted"],
    ["the candidate's own reverse equality is unavailable", "A, B", "X extends Y, Y", "IMPL02"],
]) {
    test(name, () => {
        const text =
            "interface Source { f<" +
            promise +
            ">(a: A, b: B): void; } " +
            "class C implements Source { f<" +
            demand +
            ">(a: X, b: Y): void {} }";
        assert.equal(client.checkHeader(Buffer.from(text)), expected);
    });
}

for (const [name, left, right, expected] of [
    ["accept reordered conditions across files", "T extends int32 | boolean", "V extends boolean | int32", true],
    ["a target accepts a wider set", "T extends int32", "V extends int32 | boolean", true],
    ["a target cannot exclude a promised scalar", "T extends int32 | boolean", "V extends int32", false],
    ["a target cannot use its own evidence", "T", "V extends int32", false],
    ["a target may drop a bound", "T extends int32", "V", true],
    ["compare open equality by binder position", "T, U extends T", "V, W extends V", true],
    ["compare reverse equations under common binders", "T, U extends T", "V extends W, W", true],
]) {
    test(name, () => {
        const source =
            "function commonSide<" + left + ">(x: T): void {} " + "function targetSide<" + right + ">(x: V): void {}";
        assert.equal(client.compareDeclarations(Buffer.from(source)), expected);
    });
}

for (const [name, left, right, expected] of [
    ["the target must retain defaults", "T = int32", "V = boolean", false],
    ["the target keeps an identical default", "T = int32", "V = int32", true],
    ["a static input differs from a type", "T extends comptime<uint32>", "V", false],
    ["the domain of a static parameter matters", "N extends comptime<uint32>", "M extends comptime<boolean>", false],
    [
        "compare a static value by domain and payload",
        "N extends comptime<uint32> = 2",
        "M extends comptime<uint32> = 3",
        false,
    ],
]) {
    test(name, () => {
        const source =
            'import { comptime } from "lang:comptime"; ' +
            "class commonSide<" +
            left +
            "> {} class targetSide<" +
            right +
            "> {}";
        assert.equal(client.compareDeclarations(Buffer.from(source)), expected);
    });
}

const choice = "type Pick<X> = X extends int32 ? string : X extends boolean ? char : X;";
const wrap = "class Box<T> {} ";
const deep = wrap + "type Deep<X> = X extends Box<infer V> ? Deep<V> : X; ";
const repeated = "class Pair<A, B> {} type Both<X> = X extends Pair<infer A, infer A> ? A : boolean; ";
const loop = "type Loop<X> = X extends int32 ? Loop<X> : X; ";
for (const [name, text, expected = "equal"] of [
    ["select the first matching alias row", choice + "type Result = Pick<int32>; type Expected = string;"],
    ["advance only on impossibility", choice + "type Result = Pick<boolean>; type Expected = char;"],
    ["reach the final fallback", choice + "type Result = Pick<uint8>; type Expected = uint8;"],
    [
        "hold an open row before a later definite match",
        "type Result<T> = T extends int32 ? string : T extends T ? boolean : char;",
        "open",
    ],
    [
        "select a captured argument",
        wrap +
            "type Read<X> = X extends Box<infer V> ? V : boolean; type Result = Read<Box<char>>; type Expected = char;",
    ],
    [
        "reduce a recursive alias on smaller arguments",
        deep + "type Result = Deep<Box<Box<uint32>>>; type Expected = uint32;",
    ],
    ["a repeated capture agrees", repeated + "type Result = Both<Pair<int32, int32>>; type Expected = int32;"],
    [
        "incompatible repeated captures select the fallback",
        repeated + "type Result = Both<Pair<int32, uint16>>; type Expected = boolean;",
    ],
    ["do not enter an unchosen recursion", loop + "type Result = Loop<boolean>; type Expected = boolean;"],
    ["report selected recursion at the demand", loop + "type Result = Loop<int32>;", "BIND03"],
    [
        "normalize a choice inside a field type",
        wrap + choice + "type Result = Box<Pick<int32>>; type Expected = Box<string>;",
    ],
    [
        "separate a nested choice from its enclosing declaration",
        wrap +
            "type Get<T> = T extends Box<infer U> ? U extends int32 ? string : U : T; type Result = Get<Box<int32>>; type Expected = string;",
    ],
]) {
    test(name, () => {
        assert.equal(client.checkReduction(Buffer.from(text)), expected);
    });
}

const fast = 'import { Add } from "lang:capabilities"; class Fast<T extends Add> {} ';
for (const [name, alias, expected] of [
    ["a true branch can use the selected interface", "type Route<T> = T extends Add ? Fast<T> : T;", "accepted"],
    ["a false arm never inherits the true interface", "type Route<T> = T extends Add ? T : Fast<T>;", "BOUND01"],
    [
        "a nested false arm inherits its outer branch",
        "type Route<T> = T extends Add ? T extends char ? T : Fast<T> : T;",
        "accepted",
    ],
    [
        "a later test does not acquire the preceding premise",
        "type Route<T, U> = T extends Add ? T : U extends Add ? Fast<T> : U;",
        "BOUND01",
    ],
    [
        "a branch does not change a sibling declaration",
        "type Route<T> = T extends Add ? Fast<T> : T; type Other<T> = Fast<T>;",
        "BOUND01",
    ],
    [
        "a reduced argument supplies evidence at a demand",
        choice + "type Text<X extends string> = X; type Good = Text<Pick<int32>>;",
        "accepted",
    ],
    [
        "the fallback must also satisfy the use",
        choice + "type Text<X extends string> = X; type Bad = Text<Pick<boolean>>;",
        "BOUND01",
    ],
]) {
    test(name, () => assert.equal(client.checkHeader(Buffer.from(fast + alias)), expected));
}
const constrained =
    'import { Add } from "lang:capabilities"; class Box<T> {} type Take<X> = X extends Box<infer Item extends Add> ? Item : int16; ';
for (const [name, source] of [
    [
        "a capture satisfying the restriction selects the true arm",
        constrained + "type Result = Take<Box<int32>>; type Expected = int32;",
    ],
    [
        "a capture failing the restriction leaves the fallback",
        constrained + "type Result = Take<Box<boolean>>; type Expected = int16;",
    ],
    [
        "the selected arithmetic test uses the subject for defaults",
        fast + "type Check<X> = X extends Add ? boolean : string; type Result = Check<int32>; type Expected = boolean;",
    ],
    [
        "a disjoint residual is reconstructed as a stored union",
        'import { NonNull } from "lang:capabilities"; class Cell<X> {} type Inner<X> = Cell<X> extends Cell<(infer T extends NonNull) | null> ? T : X; type Result = Inner<int32 | char | null>; type Expected = int32 | char;',
    ],
]) {
    test(name, () => assert.equal(client.checkReduction(Buffer.from(source)), "equal"));
}

for (const [name, text, expected] of [
    [
        "an unused opaque constructor pattern cannot determine a capture",
        'import { typefn } from "lang:comptime"; type Peel<F extends typefn<1>, X> = X extends F<infer T> ? T : never;',
        "KIND01",
    ],
    [
        "a second injective position determines the same capture",
        'import { typefn } from "lang:comptime"; class Both<A,B> {} type Peel<F extends typefn<1>, X> = X extends Both<F<infer T>, infer T> ? T : never;',
        "accepted",
    ],
    [
        "a fixed alternative cannot omit a capture",
        'import { NonNull } from "lang:capabilities"; type Amb<X> = X extends (infer T extends NonNull) | null ? T : X;',
        "KIND01",
    ],
    [
        "an unconstrained residual might overlap a fixed arm",
        "class Cell<X> {} type Amb<X> = Cell<X> extends Cell<infer T | null> ? T : X;",
        "KIND01",
    ],
    [
        "competing residuals have no unique binding",
        "class Cell<X> {} type Amb<X> = Cell<X> extends Cell<infer T | infer U> ? T : X;",
        "KIND01",
    ],
    [
        "a constrained residual excludes the fixed arm",
        'import { NonNull } from "lang:capabilities"; class Cell<X> {} type Amb<X> = Cell<X> extends Cell<(infer T extends NonNull) | null> ? T : X;',
        "accepted",
    ],
    ["a field supplies a capture", "type Field<X> = X extends { n: infer T } ? T : boolean;", "accepted"],
    [
        "a determined output supplies a capture",
        "interface Source<out T> { get(): T; } type Read<X> = X extends Source<infer T> ? T : boolean;",
        "accepted",
    ],
    [
        "an ordinary claim argument does not determine a capture",
        "interface Source<T> { get(): T; } type Read<X> = X extends Source<infer T> ? T : boolean;",
        "KIND01",
    ],
]) {
    test(name, () => assert.equal(client.checkHeader(Buffer.from(text)), expected));
}
