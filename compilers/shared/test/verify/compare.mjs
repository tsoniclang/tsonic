import assert from "node:assert/strict";
import { each, repair } from "./bodies.mjs";
import { check, client, count, exitsOf, instances, plain, steps } from "./check.mjs";
import { owners, TooMany } from "./owners.mjs";
// Compares everything about one body, and counts what it had.
export function compare(body, seen, name) {
    const actual = check(body, instances),
        wanted = owners(body, instances),
        stores = new Set();
    // Two returns with the same state wait together. The finding names one of them.
    each(body.operations, ({ kind, to, id }) => {
        if (kind === "write" && body.slots[to]?.kind === "result") {
            stores.add(String(id));
        }
    });
    const one = item => {
        const [code, at, related] = item.split(" ");
        return code === "FINISH02" && stores.has(related) ? code + " " + at + " result" : item;
    };
    // Several regions can have closed the body on the way to one suspension. The finding names one of them.
    actual.finds = actual.finds.map(item =>
        item.startsWith("CLOSE01") && wanted.closings.has(Number(item.split(" ")[2])) ? item.replace(/\d+$/, "") : item,
    );
    for (const answer of [actual, wanted]) {
        answer.finds = [...new Set(answer.finds.map(one))].sort();
    }
    // It is not known which fields are there together. So an object can seem complete, or a field alone, that never is.
    const parts = ["0", "t" + body.slots[0].type + ".0"],
        unknown = item => body.building && item.startsWith("FINISH02") && parts.includes(item.split(" ")[2]);
    const loose = actual.finds.filter(item => !wanted.finds.includes(item) && unknown(item));
    assert.deepEqual(
        actual.finds.filter(item => !loose.includes(item)),
        wanted.finds,
        "findings of " + name,
    );
    const add = (key, count = 1) => {
        seen[key] = (seen[key] ?? 0) + count;
    };
    for (const code of new Set(wanted.finds.map(item => item.split(" ")[0]))) {
        add(code);
    }
    if (actual.finds.length !== 0) {
        return;
    }
    add("accepted");
    assert.deepEqual(actual.exits, wanted.exits, "exits of " + name);
    for (const [id, [fails, completes]] of wanted.outcomes) {
        assert.equal(client.fails(actual.answer, id), fails, name + " operation " + id);
        assert.equal(client.completes(actual.answer, id), completes, name + " operation " + id);
    }
    each(body.operations, ({ kind, id, waits }) => {
        if (!["start", "await", "yield"].includes(kind) && waits !== true) {
            return;
        }
        const slots = count(client.liveCount(actual.answer, id), i => client.liveSlot(actual.answer, id, i)).sort(
            (a, b) => a - b,
        );
        assert.deepEqual(
            slots,
            [...wanted.live]
                .map(item => item.split(" ").map(Number))
                .filter(([at]) => at === id)
                .map(([, slot]) => slot)
                .sort((a, b) => a - b),
            "what lives across operation " + id + " of " + name,
        );
        add("suspensions");
        add("living", slots.length);
    });
    const facts = plain(actual.answer, body);
    assert.deepEqual(owners(body, instances, facts).wrong.slice(0, 3), [], "releases of " + name);
    assert.deepEqual([...facts.unvisited], [], "unused intervals of " + name);
    add("flags", facts.flags.length);
    add("conditions", facts.flags.filter(({ changes }) => changes.some(({ unless }) => unless !== null)).length);
    for (const key of [...exitsOf(actual.answer, body).values()]) {
        if (steps(actual.answer, key).some(({ first }) => first !== undefined)) {
            add("choices");
        }
    }
}

export function several(from, to, make) {
    const seen = {};
    for (let seed = from; seed <= to; seed += 1) {
        try {
            compare(make(seed), seen, "seed " + seed);
        } catch (error) {
            if (!(error instanceof TooMany)) {
                throw error;
            }
            seen.large = (seen.large ?? 0) + 1;
        }
    }
    return seen;
}

// Changes the body until it has no finding, or none that `counts`.
export function repaired(body, counts = () => true) {
    const finds = () => check(body, instances).finds.filter(counts);
    for (let found = finds(); found.length !== 0 && repair(body, found);) {
        found = finds();
    }
    return body;
}
