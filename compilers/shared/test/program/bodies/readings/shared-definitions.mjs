import assert from "node:assert/strict";
import { checked } from "../readings.mjs";

function returnedText(api, source) {
    const assembly = checked(api, { library: true, source });
    const selected = api.textSelection(assembly, "run");
    const row = api
        .readings(assembly, selected)
        .map(({ number, device }) => api.readingBody(selected, number, device))
        .find(body => body.definition.name === "run");
    const sites = api.returnedSites(selected, row.number);
    const result = [];
    for (let i = 0; i < sites.length; i += 2) {
        result.push(source.slice(sites[i], sites[i + 1]));
    }
    return result.sort();
}

export function returnedAlternatives(api) {
    const choice = "export function run(wide: boolean, a: int32, b: int32): int32 { return wide ? a : b; }";
    assert.deepEqual(returnedText(api, choice), ["a", "b", "wide ? a : b"]);
    const coalesce = "export function run(a: int32 | null, b: int32): int32 { return a ?? b; }";
    assert.deepEqual(returnedText(api, coalesce), ["a", "a ?? b", "b"]);
}

export function returnedLocal(api) {
    const source = "export function run(a: int32): int32 { const v = a; return v; }";
    assert.deepEqual(returnedText(api, source), ["v"]);
}

export function externalModes(api) {
    const source = `
        import { attr, native } from "lang:attributes";
        attr(native({ fails: false, reenters: false, thread: "program", requires: "nothing" }));
        declare function mark<T>(): int32;
        export function run(): int32 { return mark<int32>() + mark<boolean>() + mark<string>(); }
    `;
    const assembly = checked(api, { library: true, source });
    assert.equal(api.sharedExternal(assembly), true);
    const selected = api.textSelection(assembly, "run");
    const { nodes, marks } = selected.facts.executor;
    assert.deepEqual(api.externalHeads(assembly, selected), [0, 0, 0]);
    // Give the second and third application the same different calling convention.
    for (const modes of [
        [0, 1, 1],
        [1, 0, 0],
    ]) {
        for (const [index, mode] of modes.entries()) {
            marks.rows[nodes.types + index] = mode;
        }
        assert.deepEqual(api.externalHeads(assembly, selected), [0, 1, 1]);
    }
    // Keep the declaration, linkage and effect evidence identical. Damage
    // only the second application's return mode in this private assembly.
    const second = api.selectedExternal(assembly, 1);
    second.signature.content = api.changeMode();
    assert.equal(api.sharedExternal(assembly), false);
}

// keep holds its value and declares that it calls nothing of the program. put declares nothing about that: it can
// end a value that it replaces, so an application whose value ends with the executor is another call.
export function externalKeeping(api) {
    const source = `
        import { attr, native } from "lang:attributes";
        attr(native({ fails: false, reenters: false, thread: "any", requires: "nothing" }), { value: native({ keeps: true, calls: [] }) });
        declare function keep<T>(value: owned<T>): int32;
        attr(native({ fails: false, thread: "any", requires: "nothing" }), { value: native({ keeps: true, calls: [] }) });
        declare function put<T>(value: owned<T>): int32;
        async function step(n: int32): Task<int32> { return n; }
        async function later(n: int32): Task<int32> { const next = await step(n); return next; }
        class Busy { work: Task<int32>; constructor(work: owned<Task<int32>>) { this.work = move(work); } }
        export async function run(): Task<int32> {
            const first = keep<Busy>(new Busy(later(2))) + keep<int32>(1);
            return first + put<Busy>(new Busy(later(2))) + put<int32>(1);
        }
    `;
    const assembly = checked(api, { library: true, source });
    const selected = api.textSelection(assembly, "run");
    const executors = new Map();
    for (let index = 0; index < 4; index += 1) {
        const { effects } = api.selectedExternal(assembly, index).rules;
        const needs = api.externalExecutor(selected, index);
        executors.set(effects.reenters, [...(executors.get(effects.reenters) ?? []), needs].sort());
    }
    assert.deepEqual(executors.get(false), [false, false]);
    assert.deepEqual(executors.get(true), [false, true]);
}

// The work in an argument is no property of the native declaration that hands the argument back.
export function externalWork(api) {
    const source = `
        import { attr, native } from "lang:attributes";
        attr(native({ fails: false, thread: "any", requires: "nothing" }), { value: native({ keeps: false, escapes: "result" }) });
        declare function pass<T>(value: owned<T>): T;
        async function later(n: int32): Task<int32> { return n; }
        class Busy { work: Task<int32>; constructor(work: owned<Task<int32>>) { this.work = move(work); } }
        export async function run(): Task<int32> {
            const busy = pass<Busy>(new Busy(later(2)));
            return pass<int32>(1);
        }
    `;
    const assembly = checked(api, { library: true, source });
    const effects = [0, 1].map(index => api.selectedExternal(assembly, index).rules.effects);
    assert.notEqual(effects[0].closeMayFail, effects[1].closeMayFail);
    assert.equal(api.sharedExternal(assembly), true);
}

export function writtenDefinitions(api) {
    const source = `
        function leaf<T>(x: T, n: int32): int32 { return n; }
        function caller<U>(x: U, n: int32): int32 { return leaf<U>(x, n); }
        function outer<V>(x: V, n: int32): int32 { return caller<V>(x, n); }
        function other<W>(x: W, n: int32): int32 { return n; }
        function branch<T>(x: T, n: int32): int32 { if (n === 0) { return 1; } return n; }
        class Pair<A,B> {
            left: origins<A,a>;
            right: origins<B,b>;
            constructor(a: owned<A>, b: owned<B>) {
                this.left = move(a);
                this.right = move(b);
            }
        }
        export function run(): int32 {
            const a = new Pair<int32,int32>(1,2);
            const b = new Pair<int32,boolean>(3,true);
            return outer<int32>(a.right, 3) + outer<boolean>(b.right, 2)
                + other<int32>(1, 2) + other<boolean>(true, 3)
                + branch<int32>(1, 0) + branch<boolean>(true, 1);
        }
    `;
    const assembly = checked(api, { library: true, source });
    const selected = api.textSelection(assembly, "run");
    const base = api.writtenDefinitions(assembly, selected);
    const rows = api
        .readings(assembly, selected)
        .map(({ number, device }) => api.readingBody(selected, number, device));
    const bodies = name => rows.filter(b => b.definition.name === name);
    const numbers = name => bodies(name).map(b => b.number);
    const leaves = numbers("leaf");
    const callers = numbers("caller");
    const outer = numbers("outer");
    const unrelated = numbers("other");
    const branches = numbers("branch");
    const constructors = numbers("constructor");
    const owners = bodies("constructor").map(b => b.definition.owner.position);
    for (const group of [leaves, callers, outer, unrelated, branches, constructors, owners]) {
        assert.equal(group.length, 2);
        assert.notEqual(group[0], group[1]);
    }
    for (const ctor of constructors) {
        const [left, right, a, b] = api.originalTypes(assembly, selected, ctor);
        assert.notEqual(left, right);
        assert.equal(left, a);
        assert.equal(right, b);
    }
    for (const caller of callers) {
        const [x, n, result, value, arg] = api.originalTypes(assembly, selected, caller);
        assert.notEqual(x, n);
        assert.equal(x, arg);
        assert.equal(n, result);
        assert.equal(result, value);
    }
    for (const caller of callers) {
        const [, , comparisons, calls] = api.operationCounts(assembly, selected, caller);
        assert.equal(comparisons, 0);
        assert.equal(calls, 1);
    }
    for (const branch of branches) {
        const [, copies, comparisons, calls] = api.operationCounts(assembly, selected, branch);
        assert.ok(copies > 0);
        assert.equal(comparisons, 1);
        assert.equal(calls, 0);
    }
    for (const [a, b] of [leaves, callers, outer]) {
        assert.equal(base[a + 1], base[b + 1]);
        assert.ok([a, b].includes(base[a + 1]));
    }
    for (const id of callers) {
        assert.deepEqual(api.directApplications(assembly, selected, id, null), leaves);
        assert.throws(() => api.directApplications(assembly, selected, id, outer[0]), /outside this selected body/);
    }
    for (const id of outer) {
        assert.deepEqual(api.directApplications(assembly, selected, id, null), callers);
        // The same expression position in a called definition is not ours.
        for (const foreign of callers) {
            assert.throws(() => api.directApplications(assembly, selected, id, foreign), /outside this selected body/);
        }
    }
    // An identical body from a different declaration can never join this group.
    assert.notEqual(base[leaves[0] + 1], base[unrelated[0] + 1]);
    assert.equal(base[unrelated[0] + 1], base[unrelated[1] + 1]);
    // The branch compares fixed operands and has identical exits.
    assert.equal(base[branches[0] + 1], base[branches[1] + 1]);
    const [a, b] = owners.map(t => base[0] + 1 + t);
    assert.equal(base[a], base[b]);
    assert.ok(owners.includes(base[a]));
    const [left, right] = constructors.map(i => i + 1);
    assert.equal(base[left], base[right]);
    assert.deepEqual(base, api.writtenDefinitions(assembly, selected));
}

// An arrow in which nothing names the parameter is one function for all applications of the body around it.
export function arrowDefinitions(api) {
    const source = `
        function pick(n: int32, f: (x: int32) => int32): int32 { return f(n); }
        function same<T>(x: T, n: int32): int32 { return pick(n, v => v + 1); }
        function outer<T>(x: T, n: int32): int32 { return same<T>(x, n); }
        function chosen<T>(x: T, n: int32): int32 { return n === 0 ? pick(n, v => v + 1) : pick(n, v => v + 2); }
        function asked<T>(x: T, n: int32, f: (x: int32) => int32): int32 { return f(n); }
        function mapped<T>(x: T, f: (x: T) => int32): int32 { return f(x); }
        function local<T>(x: T, n: int32): int32 { const twice = (v: int32): int32 => v * 2; return twice(n); }
        export function run(): int32 {
            const add = (v: int32): int32 => v + 5;
            const sum = asked<int32>(1, 2, add) + asked<boolean>(true, 3, add) + local<int32>(1, 2) + local<boolean>(true, 1);
            const other = mapped<int32>(1, v => v) + mapped<boolean>(true, v => v ? 1 : 0);
            return sum + other + outer<int32>(1, 2) + outer<boolean>(true, 3) + chosen<int32>(1, 0) + chosen<boolean>(true, 1);
        }
    `;
    const assembly = checked(api, { library: true, source });
    const selected = api.textSelection(assembly, "run");
    const groups = api.writtenDefinitions(assembly, selected);
    const rows = api
        .readings(assembly, selected)
        .map(({ number, device }) => api.readingBody(selected, number, device));
    for (const name of ["same", "outer", "chosen", "asked", "local", "mapped"]) {
        const pair = rows.filter(body => body.definition.name === name);
        assert.equal(pair.length, 2, name);
        assert.equal(groups[pair[0].number + 1], groups[pair[1].number + 1], name);
        if (name === "mapped") {
            for (const row of pair) {
                assert.deepEqual(api.factPaths(assembly, selected, row.number, 3), [0]);
            }
        }
    }
}

// What an arrow reads about a parameter belongs to the body that creates the arrow, however deep it lies.
export function arrowIdentities(api) {
    const source = `
        import { typeid } from "lang:ast";
        import { has } from "lang:comptime";
        import type { Clone } from "lang:capabilities";
        class Sealed { n: int32; constructor(n: int32) { this.n = n; } }
        function key<T>(): uint32 { return typeid<T>(); }
        function direct<T>(x: T): uint32 { const read = (): uint32 => typeid<T>(); return read(); }
        function nested<T>(x: T): uint32 { const read = (): uint32 => { const inner = (): uint32 => typeid<T>(); return inner(); }; return read(); }
        function called<T>(x: T): uint32 { const read = (): uint32 => key<T>(); return read(); }
        function above<T>(x: T): uint32 { return called<T>(x); }
        function chosen<T>(x: T): uint32 { const read = (): uint32 => { if (has<Clone>(x)) { return 1; } return 2; }; return read(); }
        function plain<T>(x: T): uint32 { const read = (): uint32 => 7; return read(); }
        export function run(): uint32 {
            const s = new Sealed(1);
            const one = direct<int32>(1) + nested<int32>(1) + above<int32>(1) + chosen<int32>(1) + plain<int32>(1);
            return one + direct<Sealed>(s) + nested<Sealed>(s) + above<Sealed>(s) + chosen<Sealed>(s) + plain<Sealed>(s);
        }
    `;
    const assembly = checked(api, { library: true, source });
    const selected = api.textSelection(assembly, "run");
    const groups = api.writtenDefinitions(assembly, selected);
    const rows = api
        .readings(assembly, selected)
        .map(({ number, device }) => api.readingBody(selected, number, device));
    for (const name of ["direct", "nested", "called", "above", "chosen", "plain"]) {
        const pair = rows.filter(body => body.definition.name === name);
        assert.equal(pair.length, 2, name);
        assert.equal(groups[pair[0].number + 1], groups[pair[1].number + 1], name);
        for (const row of pair) {
            const identities = api.factPaths(assembly, selected, row.number, 0);
            assert.deepEqual(identities, name === "direct" ? [1] : name === "nested" ? [2] : [], name);
            if (name === "called" || name === "above") {
                assert.deepEqual(api.factPaths(assembly, selected, row.number, 3), [name === "above" ? 0 : 1], name);
            }
            if (name === "chosen") {
                assert.deepEqual(api.factPaths(assembly, selected, row.number, 2), [1], name);
            }
        }
    }
}
