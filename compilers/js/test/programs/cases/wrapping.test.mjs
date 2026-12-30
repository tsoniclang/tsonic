import assert from "node:assert/strict";
import { test } from "node:test";
import { compile, exercise, text } from "../../support/project.mjs";

test("aliased modular instructions keep their width through generic selection", () => {
    const output = compile(
        {
            "operations.ts":
                'export { wrappingAdd as plus, wrappingMultiply as times, wrappingNegate as neg, wrappingSubtract as sub, wrappingPower as power } from "lang:arithmetic";',
            "main.ts": [
                'import { plus, times, neg, sub, power } from "./operations";',
                "function twice<T extends int32 | uint8>(x:T):T { return plus(x,x); }",
                "export function run(n:int32):int32 { return times(twice(n),3); }",
                "export function other(n:uint8):uint8 { return sub(power(n,256),neg(twice(n))); }",
            ].join("\n"),
        },
        { names: ["run", "other"] },
    );
    const code = output.modules.map(name => text(output, name)).join("\n");
    assert.match(code, /Math\.imul/);
    exercise(output, "assert.equal(api.run(2147483647),-6); assert.equal(api.other(255),255);");
});
