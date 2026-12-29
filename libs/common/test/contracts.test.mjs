import { test } from "node:test";
import { check } from "./project.mjs";

function probe(source, expected = null) {
    check(new Map([["probe.ts", source]]), ["probe.ts"], "csharp", [], expected);
}

test("the public graph supplies the requested declarations", () =>
    probe(`
    import { comptime } from "lang:comptime";
    import { ast as inspect } from "lang:ast";
    import { TypeAst, TypeReference, FunctionAst, ClassType } from "./ast";
    class Box<T> {}
    function verify(): boolean {
        const a = inspect<Box<int32>>();
        const b = inspect<Box<string>>();
        if (!is<ClassType>(a) || !is<ClassType>(b) || !a.sameDeclaration(b)) throw new Error("declaration");
        const x = a.arguments[0];
        const y = b.arguments[0];
        if (x === null || y === null || x.same(y)) throw new Error("arguments");
        return true;
    }
    export function run(): boolean { return comptime(verify()); }
`));

const orders = ["Relaxed", "Acquire", "Release", "AcqRel", "SeqCst"];
const atomic = `import { Atomic, ${orders.join(", ")} } from "./atomic";`;
test("compare exchange admits exactly the independent load orders", () => {
    const variants = [""];
    for (const success of orders) {
        variants.push(", " + success);
        for (const failure of ["Relaxed", "Acquire", "SeqCst"]) {
            variants.push(", " + success + ", " + failure);
        }
    }
    probe(
        atomic +
            `export function run(a: Atomic<uint32>): void {
        ${variants.map(args => "a.compareExchange(1, 2" + args + ");").join("\n")}
    }`,
    );
});

test("Rust allocation and pointer contracts", () => check(new Map(), ["allocation.ts", "pointers.ts"], "rust"));

const factory = 'import { literal } from "./pattern";';
test("literal translates a named capture and Unicode property with all flags", () =>
    probe(
        factory +
            String.raw`
    function verify(): boolean {
        const parsed = literal("(?<π>\\p{Letter}+)\\k<π>", "ims");
        if (parsed.value === null) throw new Error("refused");
        return true;
    }
    export const checked = verify();
`,
    ));
test("literal locates syntax and flag errors separately", () =>
    probe(
        factory +
            `
    function verify(): boolean {
        const syntax = literal("😀)", "i").error;
        if (syntax === null || syntax.flags || syntax.offset !== 2) throw new Error("place");
        const flag = literal("a", "mii").error;
        if (flag === null || !flag.flags || flag.offset !== 2 || flag.reason !== "This flag stands twice") throw new Error("flag");
        return true;
    }
    export const checked = verify();
`,
    ));
