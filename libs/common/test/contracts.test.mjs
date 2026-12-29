import { test } from "node:test";
import { check } from "./project.mjs";

test("the public graph supplies the requested declarations", () => {
    const source = `
    import { comptime } from "lang:comptime";
    import { ast as inspect } from "lang:ast";
    import { TypeAst, ClassType } from "./ast";
    class Box<T> {}
    function verify(a: TypeAst, b: TypeAst): boolean {
        if (!is<ClassType>(a) || !is<ClassType>(b) || !a.sameDeclaration(b)) {
            throw new Error("declaration");
        }
        const x = a.arguments[0];
        const y = b.arguments[0];
        if (x === null || y === null || x.same(y)) {
            throw new Error("arguments");
        }
        return true;
    }
    export function run(): boolean { return comptime(verify(inspect<Box<int32>>(), inspect<Box<string>>())); }
`;
    check(new Map([["probe.ts", source]]), ["probe.ts"]);
});
