import {
    ModuleId,
    ModuleKey,
    NodeId,
    TypeId,
    SourcePaths,
    UnitSource,
    decodeSource,
    leftValue,
    newSpan,
} from "../owners/client.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";

test("IDs are nominal and spans may end at the last address", () => {
    const key = new ModuleKey("app", "entry", 0);
    const node = new NodeId(0);
    const type = new TypeId(0);
    const sameDomain: typeof type extends typeof node ? true : false = false;
    assert.equal(sameDomain, false);
    assert.equal(node.position, type.position);
    assert.throws(() => newSpan(key, 4, 3), RangeError);
    const end = newSpan(key, 0xffff_ffff, 0xffff_ffff);
    assert.equal(end.within(0xffff_ffff), true);
    assert.equal(end.within(0xffff_fffe), false);
});

test("a module key is two scalar strings in the order of their characters, not display names", () => {
    const key = new ModuleKey("ab", "c", 0);
    assert.equal(key.valid(), true);
    assert.equal(new ModuleKey("", "c", 0).valid(), false);
    assert.equal(new ModuleKey("ab", "\ud800", 0).valid(), false);
    assert.equal(key.compare(new ModuleKey("ab", "c", 0)), 0);
    assert.equal(key.compare(new ModuleKey("a", "bc", 0)), 1);
    assert.equal(key.compare(new ModuleKey("ac", "c", 0)), -1);
    assert.equal(new ModuleKey("a", "😃", 0).compare(new ModuleKey("a", "\ue000", 0)), 1);
    const text = leftValue(decodeSource(new TextEncoder().encode("ok"), 2));
    const unit = new UnitSource(new ModuleId(7), key, new SourcePaths("a.ts", "a.ts", "p/a.ts"), text, null);
    assert.equal(unit.id().position, 7);
    assert.equal(unit.key().module, "c");
    assert.equal(unit.text().matches(0, 2, "ok"), true);
    assert.equal(unit.logicalPath(), "a.ts");
    assert.equal(unit.diagnosticPath(), "p/a.ts");
});
