import { TypeList, Types, kindGuard, kindInt32, kindNever, kindVoid, rowCount } from "../owners/client.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { parsed } from "../fixtures/declarations.ts";

// Guards have no user-spellable constructor. Void and never are results,
// not values for an owned identity parameter. Check these at the type owner.
test("internal guards and no-value results have a closed empty origin layout", () => {
    const {syntax, reports} = parsed("function main(): void {}");
    const types = new Types();
    const args = new TypeList();
    args.append(types.primitive(kindInt32));
    const site = syntax.span(syntax.file(0).root());
    for (const id of [types.library(kindGuard, args), types.primitive(kindNever), types.primitive(kindVoid)]) {
        const paths = types.layouts.expand(types, id, reports, site);
        assert.ok(paths);
        assert.equal(rowCount(paths), 0);
    }
});
