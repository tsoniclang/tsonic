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

test("WithoutNull in common:prelude and by explicit import", () => {
    const cases = [
        ["plain", "WithoutNull<int32>", "int32"],
        ["empty", "WithoutNull<null>", "never"],
        ["residual", "WithoutNull<int32 | string | null>", "int32 | string"],
        ["deferred", "RemoveNull<int32 | string | null>", "int32 | string"],
    ];
    for (const ambient of [true, false]) {
        const modules = new Map();
        for (const [name, actual, expected] of cases) {
            const source = ambient ? "" : 'import { WithoutNull } from "common:nullable";';
            modules.set(
                name + ".ts",
                source +
                    `
                type RemoveNull<T> = WithoutNull<T>;
                type Actual = ${actual};
                type Expected = ${expected};
                export function actualToExpected(value: Actual): Expected { return value; }
                export function expectedToActual(value: Expected): Actual { return value; }
            `,
            );
        }
        const imports = ambient ? ["lang:defaults", "common:prelude"] : ["lang:defaults"];
        check(modules, [...modules.keys()], "csharp", imports, null, "app");
    }
});
