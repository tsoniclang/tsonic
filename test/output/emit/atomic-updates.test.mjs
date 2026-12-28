import assert from "node:assert/strict";
import { test } from "node:test";
import { run } from "../../support/source.mjs";

const integers = ["int8", "uint8", "int16", "uint16", "int32", "uint32", "int64", "uint64"];
const domains = ["boolean", ...integers];

function boundary(type) {
    const bits = Number(type.match(/\d+/)[0]);
    const signed = type.startsWith("int");
    const top = 1n << BigInt(bits - Number(signed));
    const values = [top - 1n, 1n, signed ? -top : 0n];
    return bits === 64 ? values : values.map(Number);
}

for (const worker of [false, true]) {
    test("atomic updates keep the old value and width in " + (worker ? "shared" : "local") + " storage", async () => {
        const methods = domains.map(t => `
            export function make_${t}(n:${t}):Atomic<${t}> {return new Atomic<${t}>(n)}
            export function put_${t}(a:Atomic<${t}>,n:${t}):${t} {return a.exchange(n)}
        ` + (t === "boolean" ? "" : `
            export function add_${t}(a:Atomic<${t}>,n:${t}):${t} {return a.fetchAdd(n)}
        `));
        const { api, text } = await run('import { Atomic } from "lang:threads";\n' + methods.join("\n"), { worker });
        assert.equal(text.match(/Atomics\.exchange\(/g)?.length ?? 0, worker ? domains.length : 0);
        assert.equal(text.match(/Atomics\.add\(/g)?.length ?? 0, worker ? integers.length : 0);
        const flag = api.make_boolean(false);
        assert.equal(api.put_boolean(flag, true), false);
        assert.equal(api.put_boolean(flag, false), true);
        for (const type of integers) {
            const [max, one, next] = boundary(type);
            const cell = api["make_" + type](max);
            assert.equal(api["add_" + type](cell, one), max, type);
            assert.equal(api["put_" + type](cell, one), next, type);
            assert.equal(api["put_" + type](cell, max), one, type);
        }
    });
}

test("atomic updates observe the operand effect and commit even for ignored results", async () => {
    const { api } = await run(`
        import { Atomic } from "lang:threads";
        function operand(cell:Atomic<int32>):int32 { cell.store(40); return 2 }
        export function exercise():int32 {
            const cell = new Atomic<int32>(0);
            const old = cell.fetchAdd(operand(cell));
            if (old !== 40 || cell.load() !== 42) return -1;
            if (cell.exchange(operand(cell)) !== 40) return -2;
            cell.exchange(39);
            cell.fetchAdd(3);
            return cell.load();
        }
    `);
    assert.equal(api.exercise(), 42);
});
