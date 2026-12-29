import { test } from "node:test";
import { compile, exercise } from "../support/project.mjs";

function check(declaration, native, reject) {
    return compile(
        {
            "main.ts": `import { attr, native } from "lang:attributes";
                import { action as host } from "./provided.js";
                attr(native({ binds: host, thread: "any", requires: "nothing", fails: false, reenters: false }),
                    { x: native({ escapes: "result", writes: ["replace", "none"] }) });
                declare function action(x: mut<int32>): mut<int32, x>;
                ${declaration}`,
            "provided.js": native,
        },
        { names: ["run"], settings: { autoImport: ["lang:all"] }, reject },
    );
}

test("the native input and result use separate key slots", () => {
    const output = check(
        `function increment(x: mut<int32>): void { x += 1; }
         export function run(): int32 {
            let n: int32 = 7;
            increment(action(n));
            return n;
         }`,
        "export function action(base, key, out) { base[key] += 2; out[0] = key; return base; }",
    );
    exercise(output, "assert.equal(api.run(), 10);");
});

test("missing or excess native keys fail even on an unused binding", () => {
    for (const formals of ["value", "base, key", "base, key, out, extra"]) {
        check("export function run(): void {}", "export function action(" + formals + ") {}", /EXTERNAL02/);
    }
});

test("a value method requires its explicit receiver even when no body calls it", () => {
    for (const [member, reject] of [
        ["static read(point) { return point.x; }", undefined],
        ["static read() { return 0; }", /EXTERNAL02/],
        ["read() { return this.x; }", /EXTERNAL02/],
    ]) {
        compile(
            {
                "main.ts": `import { attr, native } from "lang:attributes";
                    import { Point as HostPoint } from "./provided.js";
                    attr(native({ binds: HostPoint, category: "value" }), {
                        read: native({ thread: "any", requires: "nothing", fails: false,
                            reenters: false, receiver: { escapes: "no" } })
                    });
                    declare class Point implements Copy { x: float64; read(): float64; }
                    export function run(): void {}`,
                "provided.js": "export class Point { " + member + " }",
            },
            { names: ["run"], settings: { autoImport: ["lang:all"] }, reject },
        );
    }
});
