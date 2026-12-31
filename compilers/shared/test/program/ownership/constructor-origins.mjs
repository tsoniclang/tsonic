import assert from "node:assert/strict";
import { test } from "node:test";

const fields = `
    class View {
        x: borrow<int32, source>;
        constructor(source: int32) { this.x = source; }
    }
    type Store<T> = View;
    type Whole<T> = T;
    type Maybe<T> = T | null;
    class Box<F extends typefn<1>> {
        readonly item: origins<F<int32>, value>;
        constructor(value: owned<F<int32>>) { this.item = move(value); }
    }
`;

function suppliedOrigins(check, accepted) {
    test("a field can have no loans for one supplied constructor and a nested loan for another", () => {
        accepted(
            check({
                "entry.ts":
                    fields +
                    `
            function complete(given: Box<Maybe>): Box<Whole> {
                return new Box<Whole>(given.item ?? 35);
            }
            export function run(): int32 {
                let n = 7;
                const ref = new Box<Store>(new View(n));
                const a = new Box<Maybe>(null);
                const b = complete(a);
                return ref.item.x + b.item;
            }
        `,
            }),
        );
    });

    test("a loan introduced by the supplied constructor follows the field through the projection", () => {
        const text =
            fields +
            `
            function pass(given: owned<Box<Store>>): origins<Box<Store>, given> { return move(given); }
            export function run(): int32 {
                let n = 7;
                const ref = pass(new Box<Store>(new View(n)));
                n = 8;
                return ref.item.x;
            }
        `;
        const result = check({ "entry.ts": text });
        assert.equal(result.assembly, null);
        assert.deepEqual(
            result.diagnostics.map(d => [d.code, text.slice(d.site.start, d.site.end)]),
            [["LOAN02", "ref.item.x"]],
        );
    });
}

export function checkConstructorOrigins(check, accepted) {
    suppliedOrigins(check, accepted);
    function source(text, code, site) {
        const result = check({ "entry.ts": text });
        if (!code) {
            return accepted(result);
        }
        assert.equal(result.assembly, null, text);
        assert.deepEqual(
            result.diagnostics.map(d => d.code),
            [code],
            text,
        );
        if (site) {
            const place = result.diagnostics[0].site;
            assert.equal(text.slice(place.start, place.end), site, text);
        }
    }

    test("empty origins accept a closed result and reject any return with a loan", () => {
        source(`export function log(a: string, b: string): origins<() => string, never> {
            return () => "ready";
        }`);
        source(`export function log(a: owned<string>): origins<() => string, never> {
            return move(() => a);
        }`);
        source(
            `export function log(a: string, choose: boolean): origins<() => string, never> {
            if (choose) return () => "ready";
            return () => a;
        }`,
            "ORIGIN02",
            "() => a",
        );
    });

    test("empty origins check a field at construction and at every later write", () => {
        const text = `class Reader {
            state: origins<() => string, never>;
            constructor(path: string, mode: string) { this.state = () => "ready"; }
        }
        export function change(a: string, r: mut<Reader>): void { r.state = () => "ok"; }`;
        source(text);
        source(text.replace('() => "ready"', "() => path"), "ORIGIN02", "() => path");
        source(text.replace('() => "ok"', "() => a"), "ORIGIN02", "() => a");
        source(text + `export function own(x: owned<Reader>): origins<Reader, never> { return move(x); }`);
        source(
            text +
                `export function later(a: string): void {
            let reader = new Reader(a, a); reader.state = () => a;
        }`,
            "ORIGIN02",
            "() => a",
        );
    });

    test("a field with no source requires an independent callback through a constructor and a list", () => {
        const fixed = `type Read = () => string;
            class Reader {
                readonly read: origins<Read, never>;
                constructor(f: owned<Read>) { this.read = move(f); }
            }
            function install(items: mut<Reader[]>, f: owned<Read>): void {
                items.push(new Reader(move(f)));
            }
            function take(items: mut<Reader[]>): origins<Reader, never> { return items.remove(0); }
            export function run(word: string): string {
                let items: Reader[] = [];
                install(items, () => "ready");
                return take(items).read();
            }`;
        source(fixed);
        source(fixed.replace('() => "ready"', "() => word"), "ORIGIN02");
        source(fixed.replace("origins<Read, never>", "origins<Read, f>"), "ORIGIN02");
    });

    test("a pooled loan of another field is not a loan of a guaranteed independent field", () => {
        const text = `type Read = () => string;
            class Pair {
                fixed: origins<Read, never>;
                other: origins<Read, other>;
                constructor(other: owned<Read>) { this.fixed = () => "fixed"; this.other = move(other); }
            }
            export function take(items: mut<Pair[]>): origins<Read, never> {
                let item = items.remove(0);
                const answer = move(item.fixed);
                item.fixed = () => "restored";
                return move(answer);
            }`;
        source(text);
        source(text.replaceAll("item.fixed", "item.other"), "ORIGIN02");
    });

    test("empty origins also apply to a loan in a closed type argument", () => {
        const closed =
            fields +
            `
            function give<T>(x: owned<T>): origins<T, never> { return move(x); }
            export function run(n: int32): void { give<int32>(n); }`;
        source(closed);
        source(closed.replace("give<int32>(n)", "give<View>(new View(n))"), "ORIGIN02");
        const box =
            fields +
            `
            class Cell<T> { value: origins<T, never>; constructor(v: owned<T>) { this.value = move(v); } }
            export function run(n: int32): void { const x = new Cell<int32>(n); }`;
        source(box);
        source(box.replace("Cell<int32>(n)", "Cell<View>(new View(n))"), "ORIGIN02");
    });

    test("empty origins cannot be mixed with names or used to describe a direct loan", () => {
        for (const term of ["a | never", "never | a", "(a | (never))"]) {
            source(`export function log(a: string): origins<() => string, ${term}> { return () => a; }`, "ORIGIN01");
        }
        for (const name of ["borrow", "mut"]) {
            source(`export function log(a: mut<string>): ${name}<string, never> { return a; }`, "ORIGIN01");
        }
        source(
            `class Fixed { state: origins<int32, a | never>;
            constructor(a: int32) { this.state = a; } } export function run(): void {}`,
            "ORIGIN01",
        );
        source(
            `class Reader { state: origins<() => string, a | never>;
            constructor(a: string) { this.state = () => a; } } export function run(): void {}`,
            "ORIGIN01",
        );
    });
}
