import assert from "node:assert/strict";
import test from "node:test";
import { emit } from "./source.mjs";

for (const conditional of [false, true]) {
    test("a moved capture is refilled before the next call, conditional = " + conditional, () => {
        const { project, diagnostic } = emit(`
class R {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<R>): void {}
}
function eat(r: owned<R>): void {}
export function run(): void {
    let r = new R(1);
    let k = move((take: boolean): void => {
        ${conditional ? "if (take) " : ""}{ eat(move(r)); }
        r = new R(2);
    });
    k(true);
    k(false);
}`);
        assert.equal(diagnostic, null);
        const text = project.files.map(file => file.text).join("\n");
        assert.match(text, /&raw const [^;]*environment\d+\)\.field0[^;]*\.read\(\)/);
        assert.match(text, /&raw mut [^;]*environment\d+\)\.field0[^;]*\.write\(/);
    });
}

test("the frozen program cannot supply unused requirements without a delivery", () => {
    const { project, diagnostic } = emit(`
interface Read { number(): int32; other(x: int32): boolean; }
export function use(x: Read): int32 { return x.number(); }`);
    assert.equal(project, null);
    assert.equal(diagnostic.code, "RUST_UNSUPPORTED");
    assert.match(diagnostic.message, /interface delivery/);
});

test("two runtime reads borrow the same module list", () => {
    const { project, diagnostic } = emit(`
const row: int32[] = [4, 6, 8];
export function pair(i: uint32, j: uint32): int32 { return row[i] + row[j]; }`);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.equal(text.match(/static VALUE_\d+: std::sync::LazyLock/g)?.length, 1);
    assert.equal(text.match(/vec!\[/g)?.length, 1);
    assert.match(text, /crate::tsonic_types::VALUE_\d+\.get\(\)/);
});
