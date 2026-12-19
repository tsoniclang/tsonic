import assert from "node:assert/strict";
import { test } from "node:test";
import {
    prepareSourceModules,
    type LanguageInput,
    type StringInput,
    type TypesInput,
} from "../../dist/source/modules.js";

const language = {
    moduleSpecifier: "sample",
    exports: [
        { kind: "call-marker", marker: "field", exportName: "one" },
        { kind: "call-marker", marker: "move", exportName: "two" },
    ],
} satisfies LanguageInput;

test("conflicting calls cannot silently replace an earlier declaration in either order", () => {
    const conflict = language.exports.map(declaration => ({ ...declaration, exportName: "same" }));
    for (const exports of [conflict, conflict.toReversed()]) {
        const result = prepareSourceModules([language, { moduleSpecifier: "other", exports }], []);
        assert.deepEqual(result, { kind: "duplicate", namespace: "value", index: 1, name: "same" });
    }
});

test("primitive and type markers occupy one namespace but type and value are distinct", () => {
    const conflict: TypesInput = {
        moduleSpecifier: "numeric",
        exports: [
            { kind: "source-primitive", exportName: "shared", primitive: "bool", runtimeBase: "boolean" },
            { kind: "type-marker", exportName: "shared", marker: "pointer" },
        ],
    };
    assert.deepEqual(prepareSourceModules([conflict], []),
        { kind: "duplicate", namespace: "type", index: 0, name: "shared" });
    const distinct: StringInput = {
        moduleSpecifier: "explicit",
        exports: [
            { kind: "type-marker", exportName: "shared", marker: "js-string" },
            { kind: "call-marker", exportName: "shared", marker: "js-string" },
        ],
    };
    const inputs = [distinct, language];
    const result = prepareSourceModules(inputs, []);
    assert.ok(result.kind === "ready" && result.modules === inputs);
});

test("module overlap follows specifier and actual version and package constraints, not subpath", () => {
    const specific = { ...language, packageName: "pkg", packageVersion: "1" };
    for (const candidate of [
        specific,
        language,
        { ...specific, subpath: "other" },
        { ...language, packageName: "pkg" },
        { ...language, packageVersion: "1" },
    ]) {
        for (const inputs of [[candidate, specific], [specific, candidate]]) {
            assert.deepEqual(prepareSourceModules(inputs, []), { kind: "overlap", first: 0, second: 1 });
        }
    }
    const inputs = [
        specific,
        { ...specific, packageName: "distinct" },
        { ...specific, packageVersion: "2" },
        { ...specific, moduleSpecifier: "peer" },
    ];
    const result = prepareSourceModules(inputs, []);
    assert.ok(result.kind === "ready" && result.modules === inputs);
    assert.deepEqual(prepareSourceModules([...inputs, language], []), { kind: "overlap", first: 0, second: 4 });
});

test("unversioned provider selection cannot distinguish two package names at its specifier", () => {
    const first = { ...language, packageName: "first" };
    const second = { ...language, packageName: "second" };
    const library = { moduleSpecifier: language.moduleSpecifier, providerModuleId: "test", exports: [] };
    const inputs = [first, second];
    assert.equal(prepareSourceModules(inputs, []).kind, "ready");
    assert.equal(prepareSourceModules(inputs, [{ ...library, moduleSpecifier: "another" }]).kind, "ready");
    assert.deepEqual(prepareSourceModules(inputs, [library]), { kind: "overlap", first: 0, second: 1 });
    assert.equal(prepareSourceModules([first, { ...second, packageVersion: "2" }], [library]).kind, "ready");
});
