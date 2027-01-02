import { identityDefinitions } from "./identity-definitions.mjs";
import { supplierDefinitions } from "./supplier-definitions.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { checked, selection } from "../readings.mjs";

export function inferredCalls(api) {
    for (const method of [false, true]) {
        const declaration = method
            ? "class Copier { twice<U extends Clone>(v: U): origins<U, never> { return v.clone(); } }"
            : "function twice<U extends Clone>(v: U): U { return v.clone(); }";
        const twice = method ? "new Copier().twice" : "twice";
        const source = `
            import { Clone } from "lang:capabilities";
            import { has } from "lang:comptime";
            class Token {}
            ${declaration}
            function sample<U>(x: U): int32 { return 1; }
            function display<T>(x: T): int32 {
                if (has<Clone>(x)) {
                    const a: T = ${twice}(x);
                    const b: T = ${twice}(x);
                    return 1;
                }
                return 2;
            }
            export function run(): int32 {
                return sample<int32>(1) + display<int32 | Token>(1) + display<int32 | Token>(new Token());
            }
        `;
        const selected = selection(api, { library: true, source }, "run");
        // Both lookups reject zero or more than one selected body of the given name.
        const sample = api.textBody(selected, "sample", null);
        const callee = method ? api.textMethod(selected, "twice", null) : api.textBody(selected, "twice", null);
        assert.equal(sample.definition.actuals.length, 1);
        assert.deepEqual(callee.definition.actuals, sample.definition.actuals);
    }
}

async function observations(name) {
    const directory = new URL("../../../cases/corpus/generics/members/observations/", import.meta.url);
    return readFile(new URL(name + ".ts", directory), "utf8");
}

export async function distinctCalls(api) {
    const source = await observations("live-union-distinct");
    const samples = `
        function first<U>(x: U): void {}
        function second<U>(x: U): void {}
    `;
    const withSamples = source.replace("const numberPart", "first<int32>(1); second<boolean>(true); const numberPart");
    const assembly = checked(api, { library: true, source: withSamples + samples });
    const chosen = api.textSelection(assembly, "run");
    const bodies = [];
    for (const { number, device } of api.readings(assembly, chosen)) {
        const body = api.readingBody(chosen, number, device);
        if (body.definition.name === "twice") {
            bodies.push(body.definition.actuals);
        }
    }
    const integer = api.textBody(chosen, "first", null).definition.actuals;
    const flag = api.textBody(chosen, "second", null).definition.actuals;
    assert.notDeepEqual(integer, flag);
    assert.equal(bodies.length, 2);
    assert.deepEqual(new Set(bodies), new Set([integer, flag]));

    const ordinary = await observations("live-union-ordinary");
    const kept = selection(api, { library: true, source: ordinary }, "run");
    const caller = api.textBody(kept, "show", null);
    const callee = api.textBody(kept, "list", null);
    assert.equal(caller.definition.actuals.length, 1);
    assert.deepEqual(callee.definition.actuals, caller.definition.actuals);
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
    const base = api.writtenDefinitions(assembly, selected, null, null);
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
    const split = api.writtenDefinitions(assembly, selected, null, leaves[1]);
    for (const [a, b] of [leaves, callers, outer]) {
        assert.equal(base[a + 1], base[b + 1]);
        assert.equal(split[a + 1] === split[b + 1], a !== leaves[0]);
    }
    for (const id of callers) {
        assert.deepEqual(api.directChoices(assembly, selected, id, leaves[1], null), leaves);
        assert.deepEqual(api.directChoices(assembly, selected, id, unrelated[0], null), []);
        assert.throws(() => api.directChoices(assembly, selected, id, leaves[1], outer[0]), /written body/);
    }
    assert.deepEqual(api.directChoices(assembly, selected, outer[0], leaves[1], null), []);
    // An identical body from a different declaration can never join this group.
    assert.notEqual(base[leaves[0] + 1], base[unrelated[0] + 1]);
    assert.equal(split[unrelated[0] + 1], split[unrelated[1] + 1]);
    // The branch compares fixed operands and has identical exits.
    assert.equal(base[branches[0] + 1], base[branches[1] + 1]);
    assert.equal(split[branches[0] + 1], split[branches[1] + 1]);
    const [a, b] = owners.map(t => base[0] + 1 + t);
    assert.equal(base[a], base[b]);
    assert.throws(() => api.writtenDefinitions(assembly, selected, owners[0], null), /Only records and unions/);
    const [left, right] = constructors.map(i => i + 1);
    assert.equal(base[left], base[right]);
    assert.deepEqual(base, api.writtenDefinitions(assembly, selected, null, null));
}

function copyOwners(api) {
    const source = `
        import { operators } from "lang:arithmetic";
        import { Clone } from "lang:capabilities";
        class Owner { constructor() {} }
        class Rc<T> implements Clone {
            n: int32;
            constructor(n: int32) { this.n = n; }
            [operators.clone](this: Rc<T>): Rc<T> { return new Rc<T>(this.n + 1); }
        }
        function current<T>(v: Rc<T>): Rc<T> { return v.clone(); }
        function duplicate<T extends Clone>(v: T): T { return v.clone(); }
        export function run(): boolean {
            const a = new Rc<Owner>(1);
            const b = new Rc<string>(2);
            return current<Owner>(a).n === 2 && current<string>(b).n === 3
                && duplicate<Rc<Owner>>(a).n === 2 && duplicate<string>("test") === "test";
        }
    `;
    const assembly = checked(api, { library: true, source });
    const selected = api.textSelection(assembly, "run");
    const rows = api
        .readings(assembly, selected)
        .map(({ number, device }) => api.readingBody(selected, number, device));
    for (const name of ["current", "duplicate"]) {
        const group = rows.filter(b => b.definition.name === name);
        assert.equal(group.length, 2);
        const keys = group.map(b => api.originalTypes(assembly, selected, b.number));
        assert.deepEqual(keys[0], keys[1]);
        const [input, result] = keys[0];
        assert.equal(input, result);
        assert.deepEqual(keys[0], name === "current" ? [input, result, input] : [input, result]);
    }
}

export function genericCases() {
    return [
        supplierDefinitions,
        copyOwners,
        elementEndings,
        cleanupDefinitions,
        writtenEnds,
        forwardedRule,
        requirementEffects,
        appliedRule,
        unionNames,
        retainedInputs,
        boundDefinitions,
        unionDefinitions,
        frameDefinitions,
        ambiguousArms,
        optionalArms,
        callableFields,
        listDefinitions,
        identityDefinitions,
        literalDefinitions,
        checkedOperations,
        branchEnds,
        loanLayout,
        failureFinally,
    ];
}

// An operation can finish its invocation and then fail while ending the
// range. The collection itself is borrowed throughout.
function elementEndings(api) {
    function check(source, name, invocation, ends) {
        const body = api.textBody(selection(api, { library: true, source }, "run"), name, null);
        const calls = body.rows.expressions.filter(row => api.variantExpression(row.kind) === "Call");
        assert.equal(calls.length, 1, name);
        assert.equal(calls[0].kind.value.target.fails, invocation, source);
        assert.equal(body.signature.fails, invocation || ends.includes(true), source);
        const plan = api.textCleanup(body);
        const ranges = [];
        for (const region of plan.regions) {
            if (region && api.variantRegion(region.form) === "Ordered") {
                for (const end of region.form.value.ends) {
                    if (api.variantWork(end.work) === "EndRange") {
                        ranges.push(end.fails);
                    }
                }
            }
        }
        for (const step of plan.generals.flatMap(item => item.steps)) {
            if (api.variantStep(step) === "Action" && api.variantWork(step.value.work) === "EndRange") {
                ranges.push(step.value.failure !== null);
            }
        }
        assert.deepEqual(ranges, ends, source);
    }

    const block = `
        import { Block, end } from "lang:storage";
        import { unsafe } from "lang:unsafe";
        function finish<T>(rows: mut<Block<T>>): void { unsafe(() => end(rows, 0)); }
    `;
    const tasks = "tasks: Task<void>[]; constructor() { this.tasks = []; }";
    for (const [member, ends] of [
        ["", []],
        ["@drop close(this: mut<Item>): void {}", [false]],
        [tasks, [true]],
    ]) {
        check(
            `${block}
            class Item { ${member} }
            export function run(rows: mut<Block<Item>>): void { finish<Item>(rows); }
        `,
            "finish",
            false,
            ends,
        );
    }

    // A field whose callable type admits a failing end has no environment
    // in this selection. A block does not itself own its initialized rows.
    check(
        `${block}
        import { allocate, put } from "lang:storage";
        type Read = () => int32;
        class Item { readonly cb: origins<Read, cb>; constructor(cb: owned<Read>) { this.cb = move(cb); } }
        function read(): int32 { return 1; }
        function use(cb: owned<Read>): void {
            let rows = allocate<Item>(1);
            unsafe(() => put(rows, 0, new Item(move(cb))));
            finish<Item>(rows);
        }
        export function run(): void { use(read); }
    `,
        "finish",
        false,
        [],
    );

    for (const clone of [false, true]) {
        for (const release of [false, true]) {
            check(
                `
                class Item implements Clone {
                    [operators.clone](this: Item): Item { ${clone ? 'throw new Error("clone");' : "return new Item();"} }
                    ${release ? tasks : "@drop close(this: mut<Item>): void {}"}
                }
                export function run(items: mut<Item[]>, size: uint32, seed: Item): void {
                    items.resize(size, seed);
                }
            `,
                "run",
                clone,
                [release],
            );
        }
    }
}

// A guarded move and a fallible operation leave different things to do
// depending on the exit. The same plan must still match in two instances.
function cleanupDefinitions(api) {
    const source = `
        class File { @drop close(this: mut<File>): void {} }
        function take(file: owned<File>): void {}
        function check<T>(value: T, takeIt: boolean, index: uint32, rows: int32[]): int32 {
            const a = new File();
            const b = new File();
            if (takeIt) { take(move(b)); }
            return rows[index];
        }
        function finish<T>(value: owned<T>): void {}
        export function run(flag: boolean, rows: int32[]): int32 {
            finish<File>(new File());
            finish<int32>(2);
            return check<int32>(2, flag, 0, rows) + check<boolean>(true, flag, 1, rows);
        }
    `;
    const assembly = checked(api, { library: true, source });
    const selected = api.textSelection(assembly, "run");
    const rows = api
        .readings(assembly, selected)
        .map(({ number, device }) => api.readingBody(selected, number, device));
    const groups = api.writtenDefinitions(assembly, selected, null, null);
    const copies = name => rows.filter(b => b.definition.name === name).map(b => groups[b.number + 1]);
    const paired = copies("check");
    const finished = copies("finish");
    const endings = rows
        .filter(body => body.definition.name === "finish")
        .map(body => api.operationCounts(assembly, selected, body.number)[0]);
    assert.deepEqual(endings.sort(), [0, 1]);
    assert.equal(paired.length, 2);
    assert.equal(finished.length, 2);
    assert.equal(paired[0], paired[1]);
    // Only the types at the same places decide what ends here, and a target writes that as their requirement.
    assert.equal(finished[0], finished[1]);
}

// One group must provide both static ends even if no closed member has both.
function subjectRows(api, source, name) {
    const assembly = checked(api, { library: true, source });
    const selected = api.textSelection(assembly, "run");
    const rows = api
        .readings(assembly, selected)
        .map(({ number, device }) => api.readingBody(selected, number, device))
        .filter(row => row.definition.name === name);
    return { assembly, selected, rows };
}

function branchEnds(api) {
    const { assembly, selected, rows } = subjectRows(
        api,
        `
        class File { @drop close(this: mut<File>): void {} }
        function finish<A,B,K>(a: owned<A>, b: owned<B>, tag: K): int32 {
            if (is<string>(tag)) { return 1; }
            return 2;
        }
        export function run(): int32 {
            return finish<int32,File,string>(1,new File(),"x")
                + finish<File,int32,string>(new File(),2,"x")
                + finish<File,int32,boolean>(new File(),3,true)
                + finish<int32,File,boolean>(4,new File(),true);
        }
    `,
        "finish",
    );
    assert.equal(rows.length, 4);
    for (const last of [false, true]) {
        const values = rows.map(row => api.branchEnds(assembly, selected, row.number, last));
        assert.equal(new Set(values.map(v => v[0])).size, 2);
        assert.equal(values.filter(v => v.length === 3).length, 2);
        for (const [i, value] of values.entries()) {
            const key = rows[i].definition.actuals[2].position;
            const group = rows.filter(row => row.definition.actuals[2].position === key);
            assert.equal(value[0], group[last ? 1 : 0].number);
            assert.equal(value[1], 2);
        }
    }
}

function loanLayout(api) {
    const { assembly, selected, rows } = subjectRows(
        api,
        `
        class View { text: borrow<string,text>; constructor(text:string) { this.text = text; } }
        class Box<T> { value: origins<T,arg>; constructor(arg:owned<T>) { this.value = move(arg); } }
        export function run(text:string):void {
            const a = new Box<int32>(0);
            const b = new Box<View>(new View(text));
        }
    `,
        "constructor",
    );
    const groups = api.writtenDefinitions(assembly, selected, null, null);
    const boxes = rows.filter(
        row =>
            row.definition.owner !== null &&
            row.definition.name === "constructor" &&
            rows.some(
                other =>
                    other.number !== row.number &&
                    groups[groups[0] + 1 + other.definition.owner.position] ===
                        groups[groups[0] + 1 + row.definition.owner.position],
            ),
    );
    assert.equal(boxes.length, 2);
    assert.equal(groups[boxes[0].number + 1], groups[boxes[1].number + 1]);
}

function failureFinally(api) {
    const { assembly, selected, rows } = subjectRows(
        api,
        `
        function* bad(): Sequence<int32> { try { yield 1; } finally { throw new Error("end"); } }
        function finish<A,B>(a:owned<A>, b:owned<B>):void {
            try { const x = move(a); } finally { const y = move(b); }
        }
        export function run():void {
            finish<int32,Sequence<int32>>(1,bad());
            finish<Sequence<int32>,int32>(bad(),2);
        }
    `,
        "finish",
    );
    assert.equal(rows.length, 2);
    for (const row of rows) {
        const result = api.writtenRequirements(assembly, selected, row.number);
        assert.deepEqual([result[5], result[6], result[11], result[12]], [1, 1, 1, 1]);
        assert.ok(result[1] >= 2);
    }
}

function writtenEnds(api) {
    for (const extra of ["", "finish<int32,int32>(1,2); finish<File,File>(new File(), new File());"]) {
        const source = `
            class File { @drop close(this: mut<File>): void {} }
            function finish<A,B>(a: owned<A>, b: owned<B>): void {}
            export function run(): void {
                finish<int32,File>(1, new File());
                finish<File,int32>(new File(), 2);
                ${extra}
            }
        `;
        const assembly = checked(api, { library: true, source });
        const selected = api.textSelection(assembly, "run");
        const rows = api
            .readings(assembly, selected)
            .map(({ number, device }) => api.readingBody(selected, number, device))
            .filter(row => row.definition.name === "finish");
        assert.equal(rows.length, extra ? 4 : 2);
        const results = rows.map(row => api.writtenRequirements(assembly, selected, row.number));
        assert.equal(new Set(results.map(r => r[0])).size, 1);
        for (const [i, r] of results.entries()) {
            assert.equal(r[1], 2);
            assert.notEqual(r[2], r[8]);
            assert.deepEqual(
                [r[3], r[9]],
                rows[i].definition.actuals.map(t => t.position),
            );
            assert.deepEqual([r[5], r[6], r[11], r[12]], [1, 0, 1, 0]);
            assert.deepEqual([r[7], r[13]], [r[2], r[8]]);
        }
        assert.deepEqual(
            results.map(r => [r[4], r[10]]).sort(),
            extra
                ? [
                      [0, 0],
                      [0, 1],
                      [1, 0],
                      [1, 1],
                  ]
                : [
                      [0, 1],
                      [1, 0],
                  ],
        );
    }
}

// A constraint selects different concrete methods. A split in a direct
// callee still propagates, but a witness is called through the open bound.
function boundDefinitions(api) {
    const source = `
        interface Rule { score(): int32; }
        class First implements Rule { score(): int32 { return 1; } }
        class Second implements Rule { score(): int32 { return 2; } }
        function ask<R extends Rule>(rule: R): int32 { return rule.score(); }
        export function run(): int32 { return ask(new First()) + ask(new Second()); }
    `;
    const assembly = checked(api, { library: true, source });
    const selected = api.textSelection(assembly, "run");
    const rows = api
        .readings(assembly, selected)
        .map(({ number, device }) => api.readingBody(selected, number, device));
    const numbers = name => rows.filter(b => b.definition.name === name).map(b => b.number);
    const callers = numbers("ask");
    const methods = numbers("score");
    assert.equal(callers.length, 2);
    assert.equal(methods.length, 2);
    const keys = callers.map(i => api.originalTypes(assembly, selected, i));
    assert.deepEqual(keys[0], keys[1]);
    const [input, result, receiver, contract, member, signature, argumentsCount] = keys[0];
    assert.equal(keys[0].length, 7);
    assert.equal(receiver, input);
    assert.notEqual(contract, receiver);
    assert.notEqual(result, signature);
    assert.ok(Number.isInteger(member));
    assert.equal(argumentsCount, 0);
    const groups = api.writtenDefinitions(assembly, selected, null, null);
    assert.notEqual(groups[methods[0] + 1], groups[methods[1] + 1]);
    assert.equal(groups[callers[0] + 1], groups[callers[1] + 1]);
    const separate = api.writtenDefinitions(assembly, selected, null, callers[0]);
    assert.notEqual(separate[callers[0] + 1], separate[callers[1] + 1]);
}

// Neither sorting by the substituted id nor guessing the first matching
// declaration gives a writer an unambiguous arm in both directions.
function ambiguousArms(api) {
    const source = `
        class Tag<T> {}
        class Buffer<T> {
            rows: (Tag<T> | Tag<int32>)[];
            constructor() { this.rows = []; }
            count(): uint32 { return this.rows.len(); }
        }
        export function run(): uint32 {
            const first = new Buffer<boolean>();
            const second = new Buffer<string>();
            return first.count() + second.count();
        }
    `;
    const assembly = checked(api, { library: true, source });
    const selected = api.textSelection(assembly, "run");
    const groups = api.writtenDefinitions(assembly, selected, null, null);
    const rows = api
        .readings(assembly, selected)
        .map(({ number, device }) => api.readingBody(selected, number, device))
        .filter(row => row.definition.name === "count");
    assert.equal(rows.length, 2);
    for (const row of rows) {
        api.originalTypes(assembly, selected, row.number);
    }
    const [left, right] = rows.map(row => groups[groups[0] + 1 + row.definition.owner.position]);
    assert.equal(left, right);
}

// Every tag test and projection has to name the arm from the same open
// declaration. Closing over a parameter must not conflate it with a field
// of a fixed type, even when one of the actuals happens to be that type.
function frameDefinitions(api) {
    const source = `
        class Plain { start: int32; constructor(n: int32) { this.start = n; } }
        class Active<K, V> implements Copy {
            item: int32;
            constructor(n: int32) { this.item = n; }
        }
        class Waiting<K, V> {
            item: int32;
            constructor(n: int32) { this.item = n; }
        }
        type Frame<K,V> = Plain | Active<V,K> | Waiting<V,K>;
        function readFrame<K,V>(frame: Frame<K,V>): int32 {
            if (is<Plain>(frame)) { return frame.start; }
            if (is<Active<V,K>>(frame)) { return frame.item; }
            return frame.item;
        }
        function keep<K,V>(frame: Active<K,V>, flag: boolean): Active<K,V> | null {
            return flag ? null : frame;
        }
        function present<K,V>(frame: Active<K,V> | null): int32 {
            if (frame === null) { return 0; }
            return frame.item;
        }
        function score<T>(value: T, n: int32): int32 { return n; }
        function forward<T>(value: T, n: int32): int32 { return score<T>(value,n); }
        export function run(): int32 {
            const first = new Active<int32,int32>(3);
            const last = new Waiting<boolean,string>(5);
            const second = new Active<boolean,string>(7);
            const a = readFrame<int32,int32>(first) + readFrame<string,boolean>(last);
            const b = present<int32,int32>(keep<int32,int32>(first,false)) + present<boolean,string>(keep<boolean,string>(second,true));
            return forward<int32>(1,a) + forward<boolean>(true,b) + forward<string>("text",2);
        }
    `;
    const assembly = checked(api, { library: true, source });
    const selected = api.textSelection(assembly, "run");
    const groups = api.writtenDefinitions(assembly, selected, null, null);
    const rows = api
        .readings(assembly, selected)
        .map(({ number, device }) => api.readingBody(selected, number, device));
    for (const name of ["readFrame", "present", "keep", "score", "forward"]) {
        const calls = rows.filter(row => row.definition.name === name);
        if (name === "readFrame") {
            for (const row of calls) {
                const args = api.frameArguments(assembly, selected, row.number);
                assert.deepEqual(
                    args,
                    row.definition.actuals.map(t => t.position),
                );
            }
        }
        assert.equal(calls.length, name === "score" || name === "forward" ? 3 : 2, name);
        assert.equal(new Set(calls.map(row => groups[1 + row.number])).size, 1, name);
    }
}

function unionDefinitions(api) {
    const source = `
        class Key<T> { id: int32; constructor(id: int32) { this.id = id; } }
        class Frame<T> { key: Key<T> | null; constructor() { this.key = null; } }
        class Stop {}
        class Stack<T> {
            values: (Key<T> | null)[];
            frames: (Stop | Key<T> | Frame<T>)[];
            constructor() { this.values = []; this.frames = []; }
            count(): uint32 { return this.frames.len(); }
        }
        export function run(): uint32 {
            const one = new Key<int32>(1);
            const two = new Frame<boolean>();
            const three = new Frame<int32>();
            const four = new Key<boolean>(2);
            const a = new Stack<int32>();
            const b = new Stack<boolean>();
            return a.count() + b.count();
        }
    `;
    const assembly = checked(api, { library: true, source });
    const selected = api.textSelection(assembly, "run");
    const rows = api
        .readings(assembly, selected)
        .map(({ number, device }) => api.readingBody(selected, number, device));
    const groups = api.writtenDefinitions(assembly, selected, null, null);
    const offset = groups[0] + 1;
    const owners = rows.filter(b => b.definition.name === "constructor").map(b => b.definition.owner.position);
    const stacks = rows.filter(b => b.definition.name === "count");
    assert.equal(stacks.length, 2);
    assert.equal(owners.length, 6);
    assert.equal(new Set(owners.map(i => groups[offset + i])).size, 3);
    const [a, b] = stacks.map(row => offset + row.definition.owner.position);
    assert.equal(groups[a], groups[b]);
    const separated = api.writtenDefinitions(assembly, selected, null, stacks[1].number);
    assert.equal(separated[a], separated[b]);
    const [first, second] = stacks.map(row => api.originalTypes(assembly, selected, row.number));
    for (const i of [1, 4]) {
        assert.ok(Number.isInteger(first[i + 1]));
        assert.equal(first[i + 1], second[i + 1]);
        assert.notEqual(first[i], second[i]);
        assert.equal(groups[offset + first[i]], groups[offset + second[i]]);
        const refined = api.writtenDefinitions(assembly, selected, first[i], null);
        assert.notEqual(refined[offset + first[i]], refined[offset + second[i]]);
        assert.equal(refined[a], refined[b]);
    }
    // A structural refinement leaves all enclosing nominal declarations intact.
    for (const type of owners) {
        assert.throws(() => api.writtenDefinitions(assembly, selected, type, null), /Only records and unions/);
    }
}

// The closed types of each field differ, and both belong to one definition. Every entry has to be there.
function sameFields(groups, first, second, count) {
    const offset = groups[0] + 1;
    for (let field = 0; field < count; field += 1) {
        const i = 1 + field * 3;
        for (const types of [first, second]) {
            assert.equal(Number.isInteger(types[i]), true, `type of field ${field}`);
            assert.equal(Number.isInteger(types[i + 1]), true, `source of field ${field}`);
            assert.equal(Number.isInteger(groups[offset + types[i]]), true, `group of field ${field}`);
        }
        assert.equal(first[i + 1], second[i + 1]);
        assert.notEqual(first[i], second[i]);
        assert.equal(groups[offset + first[i]], groups[offset + second[i]]);
    }
}

// The one arm beside null is a record or a list. Its contents decide whether it is the same definition.
function optionalArms(api) {
    const source = `
        class Slot<T> {
            part: { value: T } | null;
            rows: T[] | null;
            other: { other: T } | null;
            constructor() { this.part = null; this.rows = null; this.other = null; }
            empty(): boolean { return this.part === null && this.rows === null && this.other === null; }
        }
        export function run(): boolean { return new Slot<int32>().empty() && new Slot<boolean>().empty(); }
    `;
    const assembly = checked(api, { library: true, source });
    const selected = api.textSelection(assembly, "run");
    const rows = api
        .readings(assembly, selected)
        .map(({ number, device }) => api.readingBody(selected, number, device))
        .filter(row => row.definition.name === "empty");
    assert.equal(rows.length, 2);
    const groups = api.writtenDefinitions(assembly, selected, null, null);
    const offset = groups[0] + 1;
    const [first, second] = rows.map(row => api.originalTypes(assembly, selected, row.number));
    sameFields(groups, first, second, 3);
    assert.notEqual(first[2], first[8]);
    assert.notEqual(groups[offset + first[1]], groups[offset + first[7]]);
}

// { call: () => T } has one definition for all T. Another convention of the function is another record.
function callableFields(api) {
    const source = `
        class Work<T> {
            job: { call: () => T } | null;
            change: { call: (value: mut<T>) => void } | null;
            read: { call: (value: T) => void } | null;
            left: { call: (a: T, b: T) => borrow<T, a> } | null;
            right: { call: (a: T, b: T) => borrow<T, b> } | null;
            constructor() {
                this.job = null;
                this.change = null;
                this.read = null;
                this.left = null;
                this.right = null;
            }
            empty(): boolean {
                const calls = this.job === null && this.change === null && this.read === null;
                return calls && this.left === null && this.right === null;
            }
        }
        class Row { n: int32; constructor() { this.n = 1; } }
        export function run(): boolean { return new Work<string>().empty() && new Work<Row>().empty(); }
    `;
    const assembly = checked(api, { library: true, source });
    const selected = api.textSelection(assembly, "run");
    const rows = api
        .readings(assembly, selected)
        .map(({ number, device }) => api.readingBody(selected, number, device))
        .filter(row => row.definition.name === "empty");
    assert.equal(rows.length, 2);
    const groups = api.writtenDefinitions(assembly, selected, null, null);
    const offset = groups[0] + 1;
    const [first, second] = rows.map(row => api.originalTypes(assembly, selected, row.number));
    sameFields(groups, first, second, 5);
    assert.notEqual(groups[offset + first[4]], groups[offset + first[7]]);
    // Only the input that lends the result differs.
    assert.notEqual(groups[offset + first[10]], groups[offset + first[13]]);
}

// The list constructor has an installation and an implicit return. Its caller
// depends on both the constructor group and the result layout.
function listDefinitions(api) {
    const source = `
        class Bag<T> {
            rows: T[];
            constructor() { this.rows = []; }
        }
        function make<T>(): Bag<T> { return new Bag<T>(); }
        function count<T>(bag: Bag<T>): uint32 { return bag.rows.len(); }
        export function run(): uint32 {
            return count<int32>(make<int32>()) + count<boolean>(make<boolean>());
        }
    `;
    const assembly = checked(api, { library: true, source });
    const selected = api.textSelection(assembly, "run");
    const rows = api
        .readings(assembly, selected)
        .map(({ number, device }) => api.readingBody(selected, number, device));
    const members = name => rows.filter(b => b.definition.name === name).map(b => b.number);
    const constructors = members("constructor");
    const makers = members("make");
    const counters = members("count");
    const owner = rows.find(b => b.number === constructors[0]).definition.owner.position;
    const base = api.writtenDefinitions(assembly, selected, null, null);
    const split = api.writtenDefinitions(assembly, selected, null, constructors[0]);
    assert.throws(() => api.writtenDefinitions(assembly, selected, owner, null), /Only records and unions/);
    for (const group of [constructors, makers, counters]) {
        assert.equal(group.length, 2);
        const [a, b] = group.map(i => i + 1);
        assert.equal(base[a], base[b], "equivalent " + rows.find(row => row.number === a - 1).definition.name);
        assert.equal(split[a] === split[b], group !== constructors);
    }
}

// The same zero is both a saved selector and an operand of the bounds check.
// A projected static input also becomes a literal, but its value belongs to the application.
function literalDefinitions(api) {
    const source = `
        import { comptime } from "lang:comptime";
        class Rows<T> {
            data: T[];
            constructor() { this.data = []; }
        }
        function first<T>(rows: Rows<T>): borrow<T, rows> { return rows.data[0]; }
        function at<T>(rows: Rows<T>, i: uint32): borrow<T, rows> { return rows.data[i]; }
        function size<N extends comptime<uint32>>(): uint32 { return N; }
        export function run(a: Rows<int32>, b: Rows<boolean>): uint32 {
            if (first<int32>(a) === at<int32>(a, 0) && first<boolean>(b) === at<boolean>(b, 0)) {
                return size<1>();
            }
            return size<2>();
        }
    `;
    const assembly = checked(api, { library: true, source });
    const selected = api.textSelection(assembly, "run");
    const groups = api.writtenDefinitions(assembly, selected, null, null);
    const rows = api
        .readings(assembly, selected)
        .map(({ number, device }) => api.readingBody(selected, number, device));
    for (const name of ["first", "at", "size"]) {
        const pair = rows.filter(b => b.definition.name === name);
        assert.equal(pair.length, 2, name);
        const [a, b] = pair.map(body => groups[body.number + 1]);
        assert.equal(a === b, name !== "size", name);
    }
}

// The failure path releases only the temporary list storage. The element
// itself has no release duty. Keep checked arithmetic and both throw edges.
function checkedOperations(api) {
    const source = `
        import { Block, allocate, capacity } from "lang:storage";
        function pop<T>(rows: mut<T[]>): T {
            const count = rows.len();
            if (count === 0) throw new Error("empty");
            return rows.remove(count - 1);
        }
        function exchange<T>(rows: mut<T[]>, index: uint32, item: owned<T>): origins<T, rows> {
            const count = rows.len();
            if (index >= count) {
                let unused: T[] = [move(item)];
                unused.clear();
                throw new Error("index");
            }
            rows.push(move(item));
            rows.swap(index, count);
            return rows.remove(count);
        }
        function sum<T>(rows: T[], limit: uint32): uint32 {
            let total: uint32 = 0;
            for (let i: uint32 = 0; i < rows.len(); i += 1) {
                if (i >= limit) break;
                if (i === 1) continue;
                total += i === 0 || i === 3 ? 2 : i;
            }
            return total;
        }
        class Store<T> {
            private data: Block<T>;
            constructor() { this.data = allocate<T>(0); }
            room(): uint32 { return capacity(this.data); }
        }
        export function run(a: mut<int32[]>, b: mut<boolean[]>): boolean {
            const one = new Store<int32>();
            const two = new Store<boolean>();
            const same = sum<int32>(a, 3) === sum<boolean>(b, 4) && one.room() === two.room();
            const x = exchange<int32>(a, 0, 42);
            const y = exchange<boolean>(b, 0, true);
            return same && pop<int32>(a) === x && pop<boolean>(b) === y;
        }
    `;
    const assembly = checked(api, { library: true, source });
    const selected = api.textSelection(assembly, "run");
    const groups = api.writtenDefinitions(assembly, selected, null, null);
    const rows = api
        .readings(assembly, selected)
        .map(({ number, device }) => api.readingBody(selected, number, device));
    for (const name of ["pop", "exchange", "sum", "constructor", "room"]) {
        const pair = rows.filter(b => b.definition.name === name);
        assert.equal(pair.length, 2, name);
        const [a, b] = pair.map(row => row.number);
        assert.equal(groups[a + 1], groups[b + 1], name);
        const split = api.writtenDefinitions(assembly, selected, null, b);
        assert.notEqual(split[a + 1], split[b + 1], name);
        // A higher rank leaves the other member as the representative.
        const ranked = api.rankedDefinitions(assembly, selected, groups[a + 1]);
        assert.equal(ranked[a + 1], ranked[b + 1], name);
        assert.notEqual(ranked[a + 1], groups[a + 1], name);
    }
}

function unionNames(api) {
    const source = `
        class Read {}
        class Write {}
        class Close {}
        class Open {}
        class Release {}
        class Flush {}
        class Inspect {}
        type Largest = Read | Write | Close | Open | Release | Flush;
        type Operation = Read | Write | Close | Open | Release;
        type Alternative = Read | Write | Close | Open | Flush;
        function check(operation: Write | Flush | Open | Inspect):void {}
        export function run(
            exact: Operation, near: Read | Write | Close | Open,
            two: Read | Write | Close, brief: Close | Flush,
            later: Write | Flush | Open | Inspect,
            optional: Read | Write | Close | Open | null
        ):void { check(later); }
    `;
    const assembly = checked(api, { library: true, source });
    const selected = api.textSelection(assembly, "run");
    const names = name => api.inputNames(assembly, selected, api.textBody(selected, name, null));
    const [exact, near, two, brief, later, optional] = names("run");
    assert.equal(exact, "Operation");
    assert.equal(near, "OperationWithoutRelease");
    assert.match(two, /^OperationWithout(OpenOrRelease|ReleaseOrOpen)$/);
    assert.match(brief, /^(CloseOrFlush|FlushOrClose)$/);
    assert.equal(later, "CheckOperation");
    assert.equal(optional, near);
    assert.deepEqual(names("check"), [later]);
}

function requirementEffects(api) {
    const source = `
        interface Rule { score(n:int32):int32; echo(n:int32):int32; }
        class First implements Rule {
            score(n:int32):int32 { return n; }
            echo(n:int32):int32 { return n; }
        }
        class Second implements Rule {
            score(n:int32):int32 { if (n < 0) throw new Error("negative"); return n; }
            echo(n:int32):int32 { return n; }
        }
        function ask<R extends Rule>(r:R,n:int32):int32 {
            if (n === 123) throw new Error("stop");
            return r.score(n);
        }
        function handle<R extends Rule>(r:R,n:int32):int32 {
            try { return r.score(n); } catch (error) { return 7; }
        }
        function askEcho<R extends Rule>(r:R,n:int32):int32 {
            if (n === 123) throw new Error("stop");
            return r.echo(n);
        }
        function closed(n:int32):int32 { return new First().score(n); }
        export function run():int32 {
            return ask(new First(),1) + ask(new Second(),2)
                + handle(new First(),3) + handle(new Second(),4)
                + askEcho(new First(),5) + askEcho(new Second(),6) + closed(7);
        }
    `;
    const assembly = checked(api, { library: true, source });
    const selected = api.textSelection(assembly, "run");
    const rows = api
        .readings(assembly, selected)
        .map(({ number, device }) => api.readingBody(selected, number, device));
    assert.equal(api.textBody(selected, "closed", null).signature.fails, false);
    const groups = api.writtenDefinitions(assembly, selected, null, null);
    for (const name of ["ask", "handle", "askEcho"]) {
        const pair = rows.filter(row => row.definition.name === name);
        assert.equal(pair.length, 2, name);
        const observed = pair.map(item => {
            assert.equal(item.signature.fails, name !== "handle", name);
            return api.requirementEffects(assembly, selected, item.number);
        });
        // Read the member and then its invocation, before and after
        // refining down to one witness. A local catch keeps its own path.
        const member = name !== "askEcho";
        assert.deepEqual(
            observed.sort(),
            [
                [member, member, member, false],
                [member, member, member, member],
            ],
            name,
        );
        assert.equal(groups[pair[0].number + 1], groups[pair[1].number + 1], name);
    }
}

function forwardedRule(api) {
    const source = `
        interface Rule { score(n:int32):int32; }
        class First implements Rule { score(n:int32):int32 { return n; } }
        class Second implements Rule { score(n:int32):int32 { return n+2; } }
        function ask<R extends Rule>(r:R,n:int32):int32 { return r.score(n); }
        function forward<R extends Rule>(r:R,n:int32):int32 { return ask<R>(r,n); }
        export function run():int32 { return forward(new First(),10)+forward(new Second(),30); }
    `;
    const assembly = checked(api, { library: true, source });
    const selected = api.textSelection(assembly, "run");
    const groups = api.writtenDefinitions(assembly, selected, null, null);
    const rows = api
        .readings(assembly, selected)
        .map(({ number, device }) => api.readingBody(selected, number, device));
    for (const name of ["ask", "forward"]) {
        const pair = rows.filter(row => row.definition.name === name);
        assert.equal(pair.length, 2);
        assert.equal(groups[pair[0].number + 1], groups[pair[1].number + 1], name);
        for (const item of pair) {
            assert.equal(api.ruleDeclaration(assembly, selected, item.number), true, name);
        }
    }
}

// These two K and V pairs have different owners and opposite positions.
// The forwarding routine never reads a member of the constraint.
function appliedRule(api) {
    const source = `
        interface Rule<K,V> { score(n:K):origins<V, never>; }
        class First implements Rule<int32,string> { score(n:int32):string { return "ok"; } }
        function ask<V,K,R extends Rule<K,V>>(r:R,n:K):origins<V, never> { return r.score(n); }
        function forward<V,K,R extends Rule<K,V>>(r:R,n:K):origins<V, never> { return ask<V,K,R>(r,n); }
        export function run():string { return forward<string,int32,First>(new First(),10); }
    `;
    const assembly = checked(api, { library: true, source });
    const selected = api.textSelection(assembly, "run");
    for (const name of ["ask", "forward"]) {
        const body = api.textBody(selected, name, null);
        assert.equal(api.ruleDeclaration(assembly, selected, body.number), true, name);
    }
}

// One implementation stores a borrow in a field. Its sibling's callers
// must also preserve their lenders, even across another direct call.
function retainedInputs(api) {
    const source = `
        class Log { value: int32; constructor() { this.value = 0; } }
        class Holder {
            saved: mut<Log, log>;
            constructor(log: mut<Log>) { this.saved = log; }
        }
        interface Rule { touch(log: mut<Log>): void; }
        class Local implements Rule { touch(log: mut<Log>): void { log.value = 1; } }
        class Kept implements Rule { touch(log: mut<Log>): void { const h = new Holder(log); } }
        function visit<R extends Rule>(r: R, log: mut<Log>): void { r.touch(log); }
        function one(log: mut<Log>): void { visit(new Local(), log); }
        function two(log: mut<Log>): void { visit(new Kept(), log); }
        function pass<T>(log: mut<Log>): mut<Log, log> { return log; }
        export function run(a: mut<Log>, b: mut<Log>, c: mut<Log>, d: mut<Log>, spare: mut<Log>): void {
            one(a);
            two(b);
            let x: mut<Log> = pass<int32>(c);
            x.value = 2;
            const y = new Holder(pass<boolean>(d));
            spare.value = 3;
        }
    `;
    const assembly = checked(api, { library: true, source });
    const selected = api.textSelection(assembly, "run");
    const groups = api.writtenDefinitions(assembly, selected, null, null);
    const rows = api
        .readings(assembly, selected)
        .map(({ number, device }) => api.readingBody(selected, number, device));
    const called = name => rows.filter(b => b.definition.name === name);
    const needs = body => api.familyRequirements(assembly, selected, body.number);
    for (const name of ["touch", "visit", "pass"]) {
        const pair = called(name);
        assert.equal(pair.length, 2, name);
        if (name !== "touch") {
            assert.equal(groups[pair[0].number + 1], groups[pair[1].number + 1], name);
        }
        for (const body of pair) {
            assert.deepEqual(needs(body).slice(-2), [true, false], name);
            if (name === "pass") {
                assert.deepEqual(needs(body).slice(0, 2), [true, false]);
            }
        }
        const raw = pair.map(b => api.textBinding(b, b.signature.parameters.at(-1).position).storage.storedLoan);
        assert.deepEqual(raw.sort(), [false, true], name);
    }
    for (const name of ["one", "two"]) {
        assert.deepEqual(needs(called(name)[0]).slice(2), [true, false], name);
    }
    assert.deepEqual(needs(called("run")[0]).slice(2), [
        true,
        false,
        true,
        false,
        true,
        false,
        true,
        false,
        false,
        false,
    ]);
}

// The open result is the one in the signature: Task<T> and Sequence<T>, although the body returns a T or nothing.
export function writtenResults(api) {
    const source = `
        import { Sequence } from "lang:sequences";
        async function put<T>(x: owned<T>): Task<T[]> { return [move(x)]; }
        function* two<T>(a: owned<T>, b: owned<T>): Sequence<T[]> { yield [move(a)]; yield [move(b)]; }
        function none<T>(x: owned<T>): void {}
        function list<T>(x: owned<T>): T[] { return [move(x)]; }
        class Box<T> { value: T; constructor(value: owned<T>) { this.value = move(value); } }
        export function run(): uint32 {
            let n: uint32 = 0;
            for (const x of two<int32>(1, 2)) { n += x.len(); }
            for (const x of two<string>("a", "b")) { n += x.len(); }
            const a = put<int32>(1);
            const b = put<string>("a");
            none<int32>(1);
            none<string>("a");
            const c = new Box<int32>(1);
            const d = new Box<string>("a");
            return n + list<int32>(1).len() + list<string>("a").len();
        }
    `;
    const assembly = checked(api, { library: true, source });
    const selected = api.textSelection(assembly, "run");
    const rows = api
        .readings(assembly, selected)
        .map(({ number, device }) => api.readingBody(selected, number, device));
    const results = name =>
        rows
            .filter(body => body.definition.name === name)
            .map(body => api.writtenResult(assembly, selected, body.number));
    assert.deepEqual(results("put"), [1, 1]);
    assert.deepEqual(results("two"), [1, 1]);
    assert.deepEqual(results("list"), [1, 1]);
    assert.deepEqual(results("none"), [0, 0]);
    for (const result of results("constructor")) {
        assert.notEqual(result, 2);
    }
}
