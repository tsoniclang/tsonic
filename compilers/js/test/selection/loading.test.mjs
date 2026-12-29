import assert from "node:assert/strict";
import test from "node:test";
import { compile, exercise, inert } from "../support/project.mjs";

const leaf = "export function then(): int32 { return 17; }";

for (const worker of [false, true]) {
    const profile = worker ? "worker" : "main";
    test(profile + " refuses every public callable then before publishing", () => {
        const names = ["then"];
        const reject = /JS_EXPORT Export then/;
        compile({ "main.ts": leaf }, { names, worker, reject });
        compile(
            {
                "leaf.ts": leaf,
                "main.ts": 'export { then } from "./leaf.js";',
            },
            { names, worker, reject },
        );
        compile(
            {
                "leaf.ts": "export function other(): int32 { return 17; }",
                "main.ts": 'export { other as then } from "./leaf.js";',
            },
            { names, worker, reject },
        );
    });

    test(profile + " can rename then or link it privately across an ESM cycle", () => {
        const output = compile(
            {
                "leaf.ts":
                    'import { finish } from "./main.js";' + "export function then(): int32 { return finish(40); }",
                "main.ts": `
                import { then } from "./leaf.js";
                export { then as later } from "./leaf.js";
                export function finish(n: int32): int32 { return n + 2; }
                export function call(): int32 { return then(); }
                export function unrelated(): int32 { return 8; }
            `,
            },
            { names: ["later", "call", "unrelated"], worker },
        );
        assert.ok(output.modules.length >= 2);
        inert(output);
        exercise(
            output,
            `
            assert.equal(api.then, undefined);
            assert.equal(api.unrelated(), 8);
            assert.equal(api.call(), 42);
            assert.equal(api.later(), 42);
        `,
        );
    });

    test(profile + " accepts a local then, a method then and an unselected then", () => {
        const output = compile(
            {
                "main.ts": `
            class Value { then(): int32 { return 20; } }
            export function then(): int32 { return 1; }
            export function run(): int32 {
                const then: int32 = 22;
                const item = new Value();
                return item.then() + then;
            }
        `,
            },
            { names: ["run"], worker },
        );
        inert(output);
        exercise(output, "assert.equal(api.run(), 42); assert.equal(api.then, undefined);");
    });
}
