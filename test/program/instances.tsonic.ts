import { Id } from "../../src/base/id.js";
import { IdList } from "../../src/base/id-list.js";
import { InstanceKey } from "../../src/core/key.js";
import { Keys } from "../../src/instances/keys.js";
import type { Declaration } from "../../src/names/declaration.js";
import type { Node } from "../../src/syntax/node.js";
import { kindInt32, kindString } from "../../src/types/domains.js";
import { Types } from "../../src/types/formation.js";
import { noArguments, type TypeRow } from "../../src/types/type-rows.js";

export function identities(): boolean {
    let types = new Types();
    const first = new Id<Declaration>(0);
    const second = new Id<Declaration>(1);
    const integer = types.primitive(kindInt32);
    const text = types.primitive(kindString);
    let items = new IdList<TypeRow>();
    items.append(integer);
    items.append(text);
    const a = types.environment(first, items, null);
    const b = types.environment(second, items, null);
    let reverse = new IdList<TypeRow>();
    reverse.append(text);
    reverse.append(integer);
    const c = types.environment(first, reverse, null);
    if (a.actuals.start === b.actuals.start || a.domain !== b.domain) return false;
    let keys = new Keys();
    const original = new InstanceKey(first, integer, a.actuals, null);
    if (keys.lookup(original) !== null) return false;
    const selected = keys.intern(original);
    if (!keys.intern(new InstanceKey(first, integer, b.actuals, null)).same(selected)) return false;
    keys.intern(new InstanceKey(second, integer, a.actuals, null));
    keys.intern(new InstanceKey(first, text, a.actuals, null));
    keys.intern(new InstanceKey(first, null, a.actuals, null));
    keys.intern(new InstanceKey(first, integer, noArguments, null));
    keys.intern(new InstanceKey(first, integer, c.actuals, null));
    // The place of an arrow makes a key of its own.
    const place = new Id<Node>(3);
    const quoted = keys.intern(new InstanceKey(first, integer, a.actuals, place));
    if (quoted.same(selected) || !keys.intern(new InstanceKey(first, integer, b.actuals, place)).same(quoted)) return false;
    if (keys.intern(new InstanceKey(first, integer, a.actuals, new Id<Node>(4))).same(quoted)) return false;
    if (keys.count() !== 8 || keys.at(5).actuals.domain !== c.domain) return false;
    const found = keys.lookup(new InstanceKey(first, integer, a.actuals, null));
    return found !== null && found.same(selected);
}
