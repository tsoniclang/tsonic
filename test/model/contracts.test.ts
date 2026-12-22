import { decodeSource } from "../../dist/platform/utf8.js";
import { leftValue } from "../../dist/platform/choice.js";
import assert from "node:assert/strict";
import { evaluation } from "../fixtures/consumer.ts";
import { test } from "node:test";
import { EntryId, ModuleId, NodeId, TypeId } from "../../dist/model/ids.js";
import { ModuleKey, ProjectLimits, UnitSource } from "../../dist/model/project.js";
import { Span } from "../../dist/model/span.js";

test("IDs are nominal and spans may end at the last address", () => {
    const key = new ModuleKey("app", "entry");
    const node = new NodeId(0);
    const type = new TypeId(0);
    const sameDomain: typeof type extends typeof node ? true : false = false;
    assert.equal(sameDomain, false);
    assert.equal(node.index(), type.index());
    assert.throws(() => new EntryId(-1), RangeError);
    assert.throws(() => new Span(key, 4, 3), RangeError);
    assert.throws(() => new Span(key, 0, 2 ** 32), RangeError);
    const end = new Span(key, 0xffff_ffff, 0xffff_ffff);
    assert.equal(end.within(0xffff_ffff), true);
    assert.equal(end.within(0xffff_fffe), false);
});

test("module lookup uses two scalar strings in UTF-16 order, not display names", () => {
    const key = new ModuleKey("ab", "c");
    assert.equal(ModuleKey.valid(key), true);
    assert.equal(ModuleKey.valid(new ModuleKey("", "c")), false);
    assert.equal(ModuleKey.valid(new ModuleKey("ab", "\ud800")), false);
    assert.equal(key.compare(new ModuleKey("ab", "c")), 0);
    assert.equal(key.compare(new ModuleKey("a", "bc")), 1);
    assert.equal(key.compare(new ModuleKey("ac", "c")), -1);
    assert.equal(new ModuleKey("a", "😃").compare(new ModuleKey("a", "\ue000")), -1);
    const text = leftValue(decodeSource(new TextEncoder().encode("ok"), 2));
    const unit = new UnitSource(new ModuleId(7), key, "a.ts", "p/a.ts", text, null);
    assert.equal(unit.id().index(), 7);
    assert.equal(unit.key().module(), "c");
    assert.equal(unit.text().matches(0, 2, "ok"), true);
    assert.equal(unit.logicalPath(), "a.ts");
    assert.equal(unit.diagnosticPath(), "p/a.ts");
    const limits = new ProjectLimits(1, 2, 3, 0, 128, 0xffff_ffff, 0xffff_ffff, evaluation);
    assert.equal(ProjectLimits.present(limits), true);
    assert.deepEqual([limits.modules(), limits.bytes(), limits.nodes(), limits.diagnostics(), limits.depth(), limits.work(), limits.instances()],
        [1, 2, 3, 0, 128, 0xffff_ffff, 0xffff_ffff]);
});
