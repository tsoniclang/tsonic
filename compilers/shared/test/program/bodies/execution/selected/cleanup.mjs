import assert from "node:assert/strict";

function index(guard) {
    return guard.scope.position + "/" + guard.position;
}

export function enterRegion(flags, region) {
    for (const { guard, value } of region?.initial ?? []) {
        flags.set(index(guard), value);
    }
}

function sampled(snapshot, guard) {
    const key = index(guard);
    assert.ok(snapshot.has(key), "unsampled guard " + key);
    return snapshot.get(key);
}

function change(flags, snapshot, changes) {
    for (const { guard, value, unless } of changes) {
        if (unless === null || !sampled(snapshot, unless)) {
            const key = index(guard);
            assert.ok(flags.has(key), "uninitialized guard " + key);
            flags.set(key, value);
        }
    }
}

// Follow explicit entries only. A failed end may still owe an installation
// or a later end before the pending error can escape.
export function followCleanup(api, cleanup, key, result, { end, pending = null, flags = new Map() }) {
    const visited = new Set();
    entries: for (;;) {
        assert.ok(!visited.has(key.position), "cycle in selected cleanup");
        visited.add(key.position);
        const entry = cleanup.entries[key.position];
        const snapshot = new Map();
        for (const guard of entry.sample) {
            const name = index(guard);
            assert.ok(flags.has(name), "guard before entry " + name);
            snapshot.set(name, flags.get(name));
        }
        change(flags, snapshot, entry.changes);
        const start = api.variantStart(entry.start);
        if (start === "OrderedStart") {
            const region = cleanup.regions[entry.scope.position];
            assert.equal(api.variantRegion(region.form), "Ordered");
            const ends = region.form.value.ends;
            assert.ok(entry.start.value.index < ends.length);
            let failed = false;
            for (const item of ends.slice(entry.start.value.index)) {
                if (item.condition !== null && !sampled(snapshot, item.condition)) {
                    continue;
                }
                change(flags, snapshot, item.before);
                assert.equal(api.variantWork(item.work), "EndValue");
                const error = end(item.work.value);
                if (error) {
                    assert.ok(item.fails);
                    failed = true;
                    result = error;
                }
            }
            if (failed) {
                key = entry.onFailure.entry;
                continue;
            }
        } else {
            assert.ok(start === "StepRef" || start === "NoWork", start);
        }
        let ref = start === "StepRef" ? entry.start.value : null;
        const seen = new Set();
        while (ref !== null) {
            const id = ref.plan.position + "/" + ref.position;
            assert.ok(!seen.has(id), "cycle in selected plan");
            seen.add(id);
            const action = cleanup.generals[ref.plan.position].steps[ref.position];
            if (api.variantStep(action) === "Guarded") {
                ref = sampled(snapshot, action.value.sample) ? action.value.yes : action.value.no;
                continue;
            }
            assert.equal(api.variantStep(action), "Action");
            const step = action.value;
            change(flags, snapshot, step.before);
            const kind = api.variantWork(step.work);
            const work = step.work.value;
            if (kind === "EndValue") {
                const error = end(work);
                if (error) {
                    result = error;
                    key = step.failure.entry;
                    continue entries;
                }
            } else {
                assert.equal(kind, "Install");
                assert.ok(pending, "install without a pending store");
                assert.deepEqual(work.entry, pending.key);
                const install = cleanup.entries[work.entry.position].install;
                assert.equal(api.variantRoot(install.destination.root), "BindingRef");
                assert.deepEqual(install.destination.root.value, pending.destination);
                assert.deepEqual(install.at, pending.at);
                pending.write(pending.destination, pending.value);
                pending = null;
            }
            ref = step.success;
        }
        if (api.variantSuccess(entry.success) === "Arrive") {
            assert.equal(pending, null, "store did not install");
            return result;
        }
        key = entry.success.value;
    }
}
