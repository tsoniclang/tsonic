import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as api from "@tsonic/host";

function check(text, { ambient = false, broken = false, missing = false } = {}) {
    const project = api.createProject(false);
    api.limitSource(project, 32, 1000000, 100000, 100);
    api.limitAnalysis(project, 128, 10000000, 1000);
    api.limitEvaluation(project, 1000000, 128, 8000000);
    const add = (owner, name, source) => api.addModule(project, owner, name, Buffer.from(source));
    for (const file of ["ast", "ast/types", "ast/functions", "ast/expressions"]) {
        const source = new URL(`../../../libs/common/src/${file}.ts`, import.meta.url);
        let body = readFileSync(source, "utf8").replaceAll("./ast/", "./model/");
        if (broken) body = body.replace("readonly hidden: boolean", "hidden: boolean");
        add("reader", file.replace("ast", "model") + ".ts", body);
    }
    add("reader", "expose.ts", 'export * from "./model";');
    api.mapModule(project, "app", "foreign", "reader", "expose.ts");
    if (ambient) {
        api.beginAutoImports(project, "app", "config.json", 0, 50);
        api.useAmbient(project, "app", "lang:defaults", "config.json", 0, 12);
        api.useAmbient(project, "app", "foreign", "config.json", 16, 25);
    }
    const graph = ambient || missing ? "" : 'import { TypeAst, TypeReference, FunctionAst, BasicType, ClassType } from "foreign";';
    add("app", "app.ts", 'import { ast as inspect } from "lang:ast"; import { comptime } from "lang:comptime";' + graph + text);
    api.addRoot(project, "app", "app.ts");
    const result = api.checkSource(project);
    const details = JSON.stringify([result.issue, result.limit, result.diagnostics]);
    assert.deepEqual(result.diagnostics.map(d => d.code), broken || missing ? ["LINK07"] : [], details);
    assert.equal(result.program !== null, !broken && !missing, details);
}

test("a re-exported graph keeps class declaration identity and argument positions", () => {
    const source = `class Slot<T> {}
        class Other<T> {}
        function verify(): boolean {
            const a = inspect<Slot<int32>>();
            const b = inspect<Slot<string>>();
            const c = inspect<Other<int32>>();
            const d = inspect<Slot<() => void>>();
            if (!is<ClassType>(a) || !is<ClassType>(b) || !is<ClassType>(c) || !is<ClassType>(d)) throw new Error("class");
            if (!a.sameDeclaration(b) || a.sameDeclaration(c)) throw new Error("identity");
            if (a.arguments.len() !== 1 || d.arguments[0] !== null) throw new Error("arguments");
            const value = a.arguments[0];
            if (value === null) throw new Error("missing");
            const basic = inspect(value);
            if (!is<BasicType>(basic) || basic.name !== "int32") throw new Error("reference");
            return true;
        }
        export function run(): boolean { return comptime(verify()); }`;
    check(source);
    check(source, { ambient: true });
});

test("an AST request rejects a missing family or a mutable field", () => {
    const source = "export function read(): void { const a = inspect<int32>(); }";
    check(source, { missing: true });
    check(source, { broken: true });
});
