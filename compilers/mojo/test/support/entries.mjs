import assert from "node:assert/strict";

// A single output cannot export two functions with the same name. Group the
// first occurrences together, then the second occurrences, and so on.
export function entryGroups(entries, accepted) {
    if (Array.isArray(accepted)) {
        assert.deepEqual(
            entries.map(entry => entry.name),
            accepted,
        );
    } else {
        assert.ok(
            accepted === true || entries.length > 0,
            "A library without entries must state its empty export list",
        );
    }
    const groups = [],
        seen = new Map();
    entries.forEach(({ name }, position) => {
        const round = seen.get(name) ?? 0;
        seen.set(name, round + 1);
        (groups[round] ??= []).push(position);
    });
    return groups;
}
