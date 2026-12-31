import { test } from "node:test";
import { engine, generated } from "../../../support/generated.mjs";

const { compareUnions } = await generated("unions");

test("each union keeps its value when used as another union", async context => {
    context.diagnostic(JSON.stringify(await compareUnions(engine)));
});

test("a generic test can only match an arm still present in the operand", async () => {
    const { runSet } = await generated("run");
    await runSet(engine, [
        {
            name: "closed generic membership",
            source: `
class P {}
class X {}
function test<T>(xs: mut<T[]>): boolean {
    let a: T | P | null = null;
    a = xs.pop();
    return is<P>(a);
}
export function run(): boolean {
    let xs: X[] = [new X()];
    let ps: P[] = [new P()];
    return !test<X>(xs) && xs.len() === 0 && test<P>(ps) && !test<P>(ps);
}`,
            calls: [{ call: "run", gives: true }],
        },
    ]);
});
