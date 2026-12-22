import assert from "node:assert/strict";
import { test } from "node:test";
import { PendingLiteral } from "../../dist/check/literals.js";
import { kindInt8, kindInt16, kindInt32, kindBoolean } from "../../dist/model/type-kinds.js";
import { Types } from "../../dist/types/formation.js";
import { parsed } from "../fixtures/declarations.ts";
import { check, good } from "../fixtures/consumer.ts";
import { Accepted } from "@tsonic/host";

test("ranking reads one literal in both orders without committing a candidate", () => {
    const { syntax, reports } = parsed("const n=128;");
    const binding = syntax.child(syntax.file(0).root(),0);
    const node = syntax.child(binding,syntax.childCount(binding)-1);
    const pending = new PendingLiteral(false);
    assert.ok(pending.read(syntax,node,reports));
    const types = new Types();
    const alternatives = [kindInt8,kindInt16,kindInt32,kindBoolean].map(kind=>types.primitive(kind));
    const rank = () => alternatives.map(type=>pending.rank(types,type,reports,syntax.span(node)));
    assert.deepEqual(rank(),[null,2,0,null]);
    alternatives.reverse();
    assert.deepEqual(rank(),[null,0,2,null]);
    assert.equal(reports.errorCount(),0);
    const result=check("function choose(n:int16):int16{return n;} function choose(n:int32):int32{return n;}" +
        "const n:int32=comptime(choose(128));"+good);
    assert.equal(result.kind(),Accepted);
});
