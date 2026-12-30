import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { checked, selection } from "../readings.mjs";

export function inferredCalls(api) {
    for (const method of [false, true]) {
        const declaration = method
            ? "class Copier { twice<U extends Clone>(v: U): origins<U, never> { return v.clone(); } }"
            : "function twice<U extends Clone>(v: U): U { return v.clone(); }";
        const twice = method ? "new Copier().twice" : "twice";
        const source = `
            import { Clone } from "lang:capabilities";
            import { has } from "lang:comptime";
            class Token {}
            ${declaration}
            function sample<U>(x: U): int32 { return 1; }
            function display<T>(x: T): int32 {
                if (has<Clone>(x)) {
                    const a: T = ${twice}(x);
                    const b: T = ${twice}(x);
                    return 1;
                }
                return 2;
            }
            export function run(): int32 {
                return sample<int32>(1) + display<int32 | Token>(1) + display<int32 | Token>(new Token());
            }
        `;
        const selected = selection(api, { library: true, source }, "run");
        // Both lookups reject zero or more than one selected body of the given name.
        const sample = api.textBody(selected, "sample", null);
        const callee = method ? api.textMethod(selected, "twice", null) : api.textBody(selected, "twice", null);
        assert.equal(sample.definition.actuals.length, 1);
        assert.deepEqual(callee.definition.actuals, sample.definition.actuals);
    }
}

async function observations(name) {
    const directory = new URL("../../../cases/corpus/generics/members/observations/", import.meta.url);
    return readFile(new URL(name + ".ts", directory), "utf8");
}

export async function distinctCalls(api) {
    const source = await observations("live-union-distinct");
    const samples = `
        function first<U>(x: U): void {}
        function second<U>(x: U): void {}
    `;
    const withSamples = source.replace("const numberPart", "first<int32>(1); second<boolean>(true); const numberPart");
    const assembly = checked(api, { library: true, source: withSamples + samples });
    const chosen = api.textSelection(assembly, "run");
    const bodies = [];
    for (const { number, device } of api.readings(assembly, chosen)) {
        const body = api.readingBody(chosen, number, device);
        if (body.definition.name === "twice") {
            bodies.push(body.definition.actuals);
        }
    }
    const integer = api.textBody(chosen, "first", null).definition.actuals;
    const flag = api.textBody(chosen, "second", null).definition.actuals;
    assert.notDeepEqual(integer, flag);
    assert.equal(bodies.length, 2);
    assert.deepEqual(new Set(bodies), new Set([integer, flag]));

    const ordinary = await observations("live-union-ordinary");
    const kept = selection(api, { library: true, source: ordinary }, "run");
    const caller = api.textBody(kept, "show", null);
    const callee = api.textBody(kept, "list", null);
    assert.equal(caller.definition.actuals.length, 1);
    assert.deepEqual(callee.definition.actuals, caller.definition.actuals);
}
