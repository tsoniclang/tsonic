import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { selection } from "../bodies/readings.mjs";
import { addExecutor, addFrame } from "../entry/executor.mjs";
import { build, outcomeOf } from "../../cases/current.mjs";
import { projectOf } from "../../cases/read.mjs";

const file = `
    class File {
        number: int32;
        constructor(number: int32) { this.number = number; }
        @drop close(this: mut<File>): void { this.number += 1; }
    }
    function discard(it: owned<File>): void {}
`;

function changes(plan) {
    return plan.entries.flatMap(entry => entry.changes);
}

function same(a, b) {
    return a.position === b.position && a.scope.position === b.scope.position;
}

function noLastClear(plan, guard) {
    const before = [
        ...plan.generals.flatMap(general => general.steps.flatMap(step => step.value.before ?? [])),
        ...plan.regions.flatMap(region => (region?.form.value.ends ?? []).flatMap(end => end.before)),
    ];
    assert.ok(!before.some(change => same(change.guard, guard) && !change.value));
}

export function terminalClear(api, compile) {
    const body = compile(
        file +
            `
        export function run(last: boolean, take: boolean): void {
            const item = new File(1);
            if (last) { discard(move(item)); return; }
            if (take) { discard(move(item)); }
        }
    `,
    )();
    for (const keep of [false, true]) {
        const plan = api.cleanupOf(body.sample, keep);
        const [initial] = plan.regions.flatMap(region => region?.initial ?? []);
        assert.equal(initial.value, false);
        assert.equal(initial.initialRead, false);
        assert.equal(initial.rewritten, true);
        const writes = changes(plan).filter(change => same(change.guard, initial.guard));
        assert.equal(writes.filter(change => change.value).length, 1);
        assert.equal(writes.filter(change => !change.value).length, 1);
        const [first, second] = body
            .named("call")
            .filter(row => body.source.slice(row.row.site.start, row.row.site.end).startsWith("discard("));
        assert.ok(first.row.site.start < second.row.site.start);
        const clearAt = call => {
            const sites = body.expressions.filter(
                row => row.row.site.start >= call.row.site.start && row.row.site.end <= call.row.site.end,
            );
            return sites
                .flatMap(site => site.events)
                .some(event =>
                    [event.outcomes.value].flat().some(row => {
                        const key = row.completed?.value.transfer?.entry;
                        return (
                            key &&
                            plan.entries[key.position].changes.some(
                                change => same(change.guard, initial.guard) && !change.value,
                            )
                        );
                    }),
                );
        };
        assert.equal(clearAt(first), false);
        assert.equal(clearAt(second), true);
        noLastClear(plan, initial.guard);
    }
}

export function loopClear(api, compile) {
    const body = compile(
        file +
            `
        export function run(stop: boolean): void {
            let item = new File(1);
            while (true) {
                item = new File(2);
                if (stop) { return; }
                discard(move(item));
            }
        }
    `,
    )();
    for (const keep of [false, true]) {
        const plan = api.cleanupOf(body.sample, keep);
        const [clear] = changes(plan).filter(change => !change.value);
        assert.ok(clear);
        const flag = plan.regions.flatMap(region => region?.initial ?? []).find(row => same(row.guard, clear.guard));
        assert.equal(flag.rewritten, true);
        const replace = body.event(body.named("store")[0].value.replace);
        const key = replace.outcomes.value.replacement;
        assert.ok(plan.entries[key.position].sample.some(bit => same(bit, clear.guard)));
        noLastClear(plan, clear.guard);
    }
}

export function waitClear(api, compile) {
    const body = compile(
        file +
            `
        export async function run(take: owned<boolean>, t: owned<Task<void>>): Task<void> {
            const item = new File(1);
            if (take) { discard(move(item)); }
            await move(t);
        }
    `,
        (client, project) => {
            addExecutor(client, project);
            addFrame(client, project);
        },
    )();
    const pause = body.named("wait")[0].events.find(event => api.phaseName(event.phase) === "Suspend");
    const close = pause.outcomes.value.closed.value.transfer.entry;
    for (const keep of [false, true]) {
        const plan = api.cleanupOf(body.sample, keep);
        const tested = [];
        let key = close;
        while (key !== null) {
            const entry = plan.entries[key.position];
            tested.push(...entry.sample);
            key = api.variantSuccess(entry.success) === "Arrive" ? null : entry.success.value;
        }
        const clear = changes(plan).find(change => !change.value && tested.some(bit => same(bit, change.guard)));
        assert.ok(clear);
        noLastClear(plan, clear.guard);
    }
}

export function protectedClear(api, compile) {
    lostReturn(api);
    const selected = compile(
        file +
            `
        export function caught(take: boolean): void {
            const item = new File(1);
            try {
                if (take) { discard(move(item)); }
                throw new Error("caught");
            } catch { return; }
        }
        export function finished(take: boolean, log: mut<int32[]>): void {
            const item = new File(1);
            try {
                if (take) { discard(move(item)); }
                return;
            } finally { log.push(1); }
        }
    `,
    );
    for (const name of ["caught", "finished"]) {
        const body = selected(name);
        for (const keep of [false, true]) {
            const plan = api.cleanupOf(body.sample, keep);
            const [clear] = changes(plan).filter(change => !change.value);
            assert.ok(clear);
            assert.ok(plan.entries.some(entry => entry.sample.some(bit => same(bit, clear.guard))));
            noLastClear(plan, clear.guard);
        }
    }
}

// A return from a finalizer used to lose the inner return and sample its
// payload in the next finalizer. That form is now refused lexically.
function lostReturn(api) {
    const source =
        file +
        `
        function* pending(): Sequence<int32> {
            try { yield 1; } finally { throw new Error("close"); }
        }
        class Bad {
            @drop end(this: mut<Bad>): void { const t = pending(); }
        }
        export function run(flag: boolean): File | Bad {
            try {
                try { return new File(1); }
                finally { const t = pending(); return new Bad(); }
            } finally {
                try { return new Bad(); }
                finally { if (flag) {} else {} }
            }
        }
    `;
    const result = api.checkSource(build(api, projectOf({ library: true, source, ambient: { app: ["lang:all"] } })));
    const outcome = outcomeOf(api, result);
    assert.ok(outcome.refused?.length);
    assert.ok(outcome.refused.every(row => row.code === "FINALLY01"));
}

export function initialGuards(api, compile) {
    const traversal = compile(`
        function* values(): Sequence<int32> {
            let a: int32[] = [1, 2];
            try { yield a[0]; yield a[1]; } finally { a.clear(); }
        }
        export function run(): string {
            for (const n of values()) { if (n === 1) { break; } }
            return "ok";
        }
    `)();
    const parameter = compile(
        file +
            `
            export function run(item: owned<File>, close: boolean): void {
                if (close) { discard(move(item)); }
            }
        `,
    )();
    for (const keep of [false, true]) {
        const cursor = api.cleanupOf(traversal.sample, keep);
        const flags = cursor.regions.flatMap(region => region?.initial ?? []);
        const changed = flags.filter(flag =>
            changes(cursor).some(change => same(change.guard, flag.guard) && change.value),
        );
        assert.ok(changed.length > 0);
        for (const flag of changed) {
            assert.equal(flag.value, false);
            assert.equal(flag.initialRead, false);
        }
        const plan = api.cleanupOf(parameter.sample, keep);
        const supplied = plan.regions.flatMap(region => region?.initial ?? []).filter(flag => flag.value);
        assert.equal(supplied.length, 1);
        assert.equal(supplied[0].initialRead, true);
        assert.equal(supplied[0].rewritten, false);
    }
}

export async function joinedGuards(api) {
    for (const [path, name, count] of [
        ["ownership/control/departures/trace-73a", "example", 1],
        ["failure/results/waiting/replace-during-return", "choose", 2],
    ]) {
        const source = await readFile("test/cases/corpus/" + path + ".ts", "utf8");
        const selected = selection(api, { library: true, source, boundary: true }, "run");
        const body = api.textBody(selected, name, null);
        for (const plan of [api.textFullCleanup(body), api.textCleanup(body)]) {
            const flags = plan.regions.flatMap(region => region?.initial ?? []);
            assert.equal(flags.length, 1, path);
            const [flag] = flags;
            assert.equal(changes(plan).filter(c => same(c.guard, flag.guard)).length, count, path);
            assert.equal(flag.initialRead, true, path);
            assert.equal(flag.rewritten, false, path);
        }
    }
}

// The check has to expect an error from the end of an interface value. If no class behind it can fail, the cleanup after
// that error has no steps and its test needs no flag.
export function excludedFailure(api, compile) {
    const flags = held => {
        const body = compile(
            `
            ${file}
            interface Port { read(): int32; }
            class Quiet implements Port {
                read(): int32 { return 1; }
            }
            class Busy implements Port {
                work: Task<void>;
                constructor(work: owned<Task<void>>) { this.work = move(work); }
                read(): int32 { return 2; }
            }
            async function step(): Task<void> {}
            async function work(): Task<void> {
                try { await step(); } finally { throw new Error("late"); }
            }
            export function run(first: boolean): File {
                const port: Port = ${held};
                if (first) { return new File(1); }
                return new File(2);
            }
        `,
            (client, project) => {
                addExecutor(client, project);
                addFrame(client, project);
            },
        )();
        const plan = api.cleanupOf(body.sample, true);
        return plan.regions.flatMap(region => region?.initial ?? []).length;
    };
    assert.equal(flags("new Quiet()"), 0);
    assert.equal(flags("new Busy(work())"), 1);
}
