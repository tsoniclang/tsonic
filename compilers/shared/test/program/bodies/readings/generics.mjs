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

function implicitCapture(api) {
    const source = `
        class Handle<T> implements Copy {
            number: uint32;
            constructor(n: uint32) { this.number = n; }
        }
        function consume<T>(x: owned<Handle<T>>): void {}
        function keep<T>(n: uint32): uint32 {
            const id = new Handle<T>(n);
            const cleanup: once<() => void> = move((): void => { consume<T>(id); });
            cleanup();
            return id.number;
        }
        export function run(): uint32 { return keep<string>(2) + keep<int32>(3); }
    `;
    const { assembly, selected, rows } = subjectRows(api, source, "keep");
    const needs = api.coverageNeeds(assembly, selected);
    assert.equal(rows.length, 2);
    for (const { number } of rows) {
        assert.equal(api.captureCopy(assembly, needs, number), true);
        assert.equal(api.coverageProperty(assembly, selected, needs, number), 0);
    }
}

function copyOwners(api) {
    const source = `
        import { operators } from "lang:arithmetic";
        import { Clone } from "lang:capabilities";
        class Owner { constructor() {} }
        class RecordValue implements Clone { n: int32; constructor(n: int32) { this.n = n; } }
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
                && duplicate<Rc<Owner>>(a).n === 2 && duplicate<string>("test") === "test"
                && duplicate<RecordValue>(new RecordValue(7)).n === 7;
        }
    `;
    const assembly = checked(api, { library: true, source });
    const selected = api.textSelection(assembly, "run");
    const rows = api
        .readings(assembly, selected)
        .map(({ number, device }) => api.readingBody(selected, number, device));
    for (const name of ["current", "duplicate"]) {
        const group = rows.filter(b => b.definition.name === name);
        assert.equal(group.length, name === "duplicate" ? 3 : 2);
        const keys = group.map(b => api.originalTypes(assembly, selected, b.number));
        assert.deepEqual(keys[0], keys[1]);
        const [input, result] = keys[0];
        assert.equal(input, result);
        assert.deepEqual(keys[0], [input, result, input]);
        const needs = api.coverageNeeds(assembly, selected);
        assert.equal(api.explicitCopies(assembly, selected, needs, group[0].number), name === "duplicate" ? 7 : 4);
        for (const { number } of group) {
            assert.equal(api.coverageProperty(assembly, selected, needs, number), 0, name);
        }
    }
}

export function genericCases() {
    return [
        supplierDefinitions,
        copyOwners,
        checkedClones,
        joinedFailures,
        replacedFields,
        implicitCapture,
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
        remainingArms,
        projectedArms,
        projectedResults,
        optionalArms,
        callableFields,
        listDefinitions,
        identityDefinitions,
        literalDefinitions,
        checkedOperations,
        branchEnds,
        closedFunctionHead,
        machineElementRequirements,
        selectedRangeEffects,
        conditionalFieldOperations,
        storedHookOperations,
        nativeCellHolders,
        wholeChoice,
        permutedTests,
        declaredProviders,
        testSubjectForms,
        sharedQuestions,
        discardedCalls,
        discardedOwners,
        openFaults,
        displacedBeforeExit,
        absenceQuestion,
        storageJoinOrder,
        voidCallbackField,
        arithmeticProof,
        loanLayout,
        failureFinally,
        differentExit,
        temporaryExit,
        callChoices,
        fieldOperations,
        joinedStorage,
        collectionEnds,
        generatorAndConversion,
        boundLiterals,
        publishedLiterals,
        boundRecursion,
        foldedPhases,
        declaredEndEffects,
        declaredEndProviders,
        endConstruction,
        nativeConstruction,
        appliedConversion,
        phantomApplication,
        nestedApplication,
        independentFields,
        overlappingRecords,
        contractShapes,
        contractScopes,
        memberProofs,
        applicationInputs,
        constructorImages,
    ];
}

function releaseAnswers(api, body) {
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
    return ranges;
}

function selectedRangeEffects(api) {
    function joined(source, name, count, clone, release) {
        const { assembly, selected, rows } = subjectRows(api, source, name);
        assert.equal(rows.length, count, source);
        const needs = api.coverageNeeds(assembly, selected);
        for (const { number } of rows) {
            assert.equal(api.coverageProperty(assembly, selected, needs, number), 0, source);
            const body = api.coverageBody(needs, selected, number);
            const calls = body.rows.expressions.filter(row => api.variantExpression(row.kind) === "Call");
            assert.equal(calls.length, 1, name);
            assert.equal(calls[0].kind.value.target.fails, clone, source);
            assert.equal(body.signature.fails, clone || release, source);
            const answers = releaseAnswers(api, body);
            assert.equal(answers.includes(true), release, name + " " + answers);
        }
    }
    const block = `
        import { Block, end, allocate, put } from "lang:storage";
        import { unsafe } from "lang:unsafe";
        function finish<T>(rows: mut<Block<T>>): void { unsafe(() => end(rows, 0)); }
    `;
    // Both callback types have a conservative release, but neither selected
    // callback carries an environment. No failed exit remains in the range.
    joined(
        `${block}
        type Read = () => int32;
        class First { readonly cb: origins<Read, cb>; constructor(cb: owned<Read>){this.cb=move(cb);} }
        class Second { readonly cb: origins<Read, cb>; constructor(cb: owned<Read>){this.cb=move(cb);} }
        function both(first: owned<Read>, second: owned<Read>): void {
            let a = allocate<First>(1);
            let b = allocate<Second>(1);
            unsafe(() => put(a, 0, new First(move(first))));
            unsafe(() => put(b, 0, new Second(move(second))));
            finish<First>(a);
            finish<Second>(b);
        }
        function left(): int32 { return 1; }
        function right(): int32 { return 2; }
        export function run(): void { both(left, right); }
    `,
        "finish",
        2,
        false,
        false,
    );
    for (const order of [
        ["finish<int32>(a);", "finish<Job>(b);"],
        ["finish<Job>(b);", "finish<int32>(a);"],
    ]) {
        joined(
            `${block}
            class Job { tasks: Task<void>[]; constructor() { this.tasks = []; } }
            export function run(a: mut<Block<int32>>, b: mut<Block<Job>>): void { ${order.join(" ")} }
        `,
            "finish",
            2,
            false,
            true,
        );
    }
    joined(
        `
        import { Clone } from "lang:capabilities";
        class Item implements Clone {
            [operators.clone](this: Item): Item { throw new Error("clone"); }
            @drop close(this: mut<Item>): void {}
        }
        function grow<T extends Clone>(items: mut<T[]>, size:uint32, seed:T): void { items.resize(size,seed); }
        export function run(items: mut<Item[]>, size:uint32, seed:Item):void { grow<Item>(items,size,seed); }
    `,
        "grow",
        1,
        true,
        false,
    );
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
        const ranges = releaseAnswers(api, body);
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
    const groups = api.writtenDefinitions(assembly, selected);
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

function checkedClones(api) {
    const method = 'copy<Name>([new Name("a")]);';
    const direct = 'copy<string>(["b"]);';
    for (const order of [[method, direct], [direct, method], [direct]]) {
        const source = `
            import { Clone } from "lang:capabilities";
            class Name implements Clone {
                text: string;
                constructor(text: string) { this.text = text; }
                clone(): Name { return new Name(this.text); }
            }
            function copy<T extends Clone>(items: T[]): T[] {
                let out: T[] = [];
                for (const item of items) { out.push(item.clone()); }
                return move(out);
            }
            export function run(): void { ${order.join(" ")} }
        `;
        const { assembly, selected, rows } = subjectRows(api, source, "copy");
        assert.equal(rows.length, order.length);
        const needs = api.coverageNeeds(assembly, selected);
        for (const { number } of rows) {
            assert.equal(api.coverageProperty(assembly, selected, needs, number), 0, source);
        }
    }
}

function replacedFields(api) {
    const ordinary = "assign<int32>(a, 4);";
    const fallible = "assign<Job>(b, new Job());";
    for (const calls of [
        [ordinary, fallible],
        [fallible, ordinary],
    ]) {
        const source = `
            import { Block, edit } from "lang:storage";
            import { unsafe } from "lang:unsafe";
            class Job { tasks: Task<void>[]; constructor() { this.tasks = []; } }
            class Row<T> {
                value: T;
                constructor(value: owned<T>) { this.value = move(value); }
            }
            function assign<T>(rows: mut<Block<Row<T>>>, next: owned<T>): void {
                unsafe(() => edit(rows, 0)).value = move(next);
            }
            export function run(a: mut<Block<Row<int32>>>, b: mut<Block<Row<Job>>>): void { ${calls.join(" ")} }
        `;
        const { assembly, selected, rows } = subjectRows(api, source, "assign");
        assert.equal(rows.length, 2);
        const needs = api.coverageNeeds(assembly, selected);
        const bodies = new Set();
        for (const { number } of rows) {
            assert.equal(api.coverageProperty(assembly, selected, needs, number), 0);
            const body = api.coverageBody(needs, selected, number);
            assert.equal(body.signature.fails, true);
            bodies.add(body.number);
        }
        assert.equal(bodies.size, 1);
    }
}

function joinedFailures(api) {
    const first = "close<int32>(a);";
    const second = "close<Job>(b);";
    for (const order of [
        [first, second],
        [second, first],
    ]) {
        const source = `
            import { Block, end } from "lang:storage";
            import { unsafe } from "lang:unsafe";
            class Job { tasks: Task<void>[]; constructor() { this.tasks = []; } }
            function last<T>(rows: mut<Block<T>>): void { unsafe(() => end(rows, 0)); }
            function close<T>(rows: mut<Block<T>>): void { last<T>(rows); }
            export function run(a: mut<Block<int32>>, b: mut<Block<Job>>): void { ${order.join(" ")} }
        `;
        const assembly = checked(api, { library: true, source });
        const selected = api.textSelection(assembly, "run");
        const needs = api.coverageNeeds(assembly, selected);
        const rows = api
            .readings(assembly, selected)
            .map(({ number, device }) => api.readingBody(selected, number, device));
        for (const name of ["last", "close"]) {
            const group = rows.filter(row => row.definition.name === name);
            assert.equal(group.length, 2, name);
            for (const { number } of group) {
                assert.equal(api.coverageProperty(assembly, selected, needs, number), 0, name);
            }
            const body = api.coverageBody(needs, selected, group[0].number);
            const calls = body.rows.expressions.filter(row => api.variantExpression(row.kind) === "Call");
            assert.equal(calls.length, 1, name);
            assert.equal(calls[0].kind.value.target.fails, name === "close", name);
            assert.equal(body.signature.fails, true, name);
        }
    }
}

function absenceQuestion(api) {
    const { assembly, selected, rows } = subjectRows(
        api,
        `
        function count<K>(rows:(K|null)[]):uint32 {
            let n:uint32 = 0;
            for (const value of rows) { if (value !== null) { n += 1; } }
            return n;
        }
        export function run():uint32 { return count<int32>([1,null,2]); }
    `,
        "count",
    );
    assert.equal(rows.length, 1);
    assert.deepEqual(api.disposalPlan(assembly, selected, rows[0].number), [0, 0, 1, 0]);
    assert.deepEqual(api.supplierTests(assembly, selected, rows[0].number), [2]);
}

function displacedBeforeExit(api) {
    const { assembly, selected, rows } = subjectRows(
        api,
        `
        function* pending(): Sequence<int32> { try { yield 1; } finally { throw new Error("end"); } }
        class Queue<T> {
            saved: Sequence<int32> | null;
            entries: T[];
            constructor() { this.saved = pending(); this.entries = []; }
            put(this:mut<Queue<T>>, item:owned<T>):void {
                this.saved = null;
                this.entries.push(move(item));
            }
        }
        export function run():void {
            let queue = new Queue<Sequence<int32>>();
            queue.put(pending());
        }
    `,
        "put",
    );
    const needs = api.coverageNeeds(assembly, selected);
    assert.deepEqual(
        rows.map(row => api.coverageProperty(assembly, selected, needs, row.number)),
        [0],
    );
}

function openFaults(api) {
    for (const expression of ["x << n", "x >> n", "x / y", "x % y"]) {
        const { assembly, selected, rows } = subjectRows(
            api,
            `
            function compute<T extends uint32 | uint64>(x:T, y:T, n:uint32):T { return ` +
                expression +
                `; }
            export function run(a:uint32, b:uint64, n:uint32):void {
                compute<uint32>(a, a, n);
                compute<uint64>(b, b, n);
            }
        `,
            "compute",
        );
        const needs = api.coverageNeeds(assembly, selected);
        assert.deepEqual(
            rows.map(row => api.coverageProperty(assembly, selected, needs, row.number)),
            [0, 0],
            expression,
        );
    }
}

function discardedOwners(api) {
    const owner = "consume<File>(new File());";
    const task = "consume<Task<int32>>(move(x));";
    for (const value of [owner, "consume<Sequence<int32>>(pending());"]) {
        for (const uses of [task + value, value + task]) {
            const { assembly, selected, rows } = subjectRows(
                api,
                `
                class File { @drop close(this:mut<File>):void {} }
                function* pending(): Sequence<int32> { try { yield 1; } finally { throw new Error("close"); } }
                function identity<T>(x:owned<T>):T { return move(x); }
                function consume<T>(x:owned<T>):void { identity<T>(move(x)); }
                export function run(x:owned<Task<int32>>):void { ` +
                    uses +
                    ` }`,
                "consume",
            );
            const needs = api.coverageNeeds(assembly, selected);
            assert.deepEqual(
                rows.map(row => api.coverageProperty(assembly, selected, needs, row.number)),
                [0, 0],
            );
            assert.deepEqual(api.supplierTests(assembly, selected, rows[0].number).sort(), [0, 1]);
        }
    }
    const scalar = "consume<int32>(1);";
    for (const calls of [owner + scalar, scalar + owner]) {
        const { assembly, selected, rows } = subjectRows(
            api,
            `
            class File { @drop close(this:mut<File>):void {} }
            function identity<T>(x:owned<T>):T { return move(x); }
            function consume<T>(x:owned<T>):void { identity<T>(move(x)); }
            export function run():void { ` +
                calls +
                ` }
        `,
            "consume",
        );
        assert.equal(rows.length, 2);
        const needs = api.coverageNeeds(assembly, selected);
        const property = row => api.coverageProperty(assembly, selected, needs, row.number);
        assert.deepEqual(rows.map(property), [0, 0]);
        const plan = api.coveragePlan(needs, selected, rows[0].number);
        const empty = plan.entries.find(entry => api.variantStart(entry.start) === "NoWork");
        const used = plan.entries.filter(entry => api.variantStart(entry.start) === "StepRef");
        assert.ok(empty && used.length > 0);
        const starts = used.map(entry => entry.start);
        // Move the work onto an earlier completion, then leave a second copy
        // there. In both cases the proof must detect the premature consumption.
        const early = plan.entries[plan.entries.indexOf(used[0]) - 1];
        assert.equal(api.variantStart(early.start), "NoWork");
        const prior = early.start;
        early.start = starts[0];
        assert.deepEqual(rows.map(property), [11, 11]);
        used[0].start = prior;
        assert.deepEqual(rows.map(property), [11, 11]);
        early.start = prior;
        for (const entry of used) {
            entry.start = empty.start;
        }
        assert.deepEqual(
            rows.map(property).sort((a, b) => a - b),
            [0, 11],
        );
        used.forEach((entry, i) => {
            entry.start = starts[i];
        });
        assert.deepEqual(rows.map(property), [0, 0]);
    }
}

function discardedCalls(api) {
    const text = "call<int32,string>(1, text);";
    const task = "call<int32,Task<void>>(2, wait);";
    const numbers = "call<int32,int32>(3, echo);";
    for (const [parameters, result, calls, expected, answers] of [
        ["T,U", "U", text, [1, 1, 0], [0]],
        ["T,U", "U", task, [1, 1, 0], [1]],
        ["T,U", "U", text + task, [1, 1, 0], [0, 1]],
        ["T,U", "U", task + text, [1, 1, 0], [0, 1]],
        ["T,U extends int32 | uint32", "U", numbers, [0, 0, 0], []],
        ["T", "Task<void>", "call<int32>(4, wait);", [1, 0, 0], []],
    ]) {
        const source = `
            function call<${parameters}>(item:T, f:(item:T)=>${result}):void { f(item); }
            function text(item:int32):string { return "ok"; }
            function echo(item:int32):int32 { return item; }
            async function pause():Task<void> {}
            async function wait(item:int32):Task<void> { await pause(); }
            export async function run():Task<void> { ${calls} }
        `;
        const { assembly, selected, rows } = subjectRows(api, source, "call");
        assert.equal(rows.length, Math.max(1, answers.length), source);
        for (const { number } of rows) {
            assert.deepEqual(
                api.disposalPlan(assembly, selected, number),
                [expected[0], expected[1], 0, expected[2]],
                source,
            );
        }
        assert.deepEqual(api.supplierTests(assembly, selected, rows[0].number).sort(), answers, source);
    }
}

function storageJoinOrder(api) {
    const calls = ["learn<int32>(true,1);", "learn<Job>(false,new Job());"];
    for (const order of [calls, [...calls].reverse()]) {
        const source = `
            class Job { names:string[]; constructor() { this.names = ["job"]; } }
            function take<V>(v:owned<V>):void {}
            function learn<V>(flag:boolean,value:owned<V>):void {
                if (flag) { take<V>(move(value)); }
            }
            export function run():void { ${order.join(" ")} }
        `;
        const { assembly, selected, rows } = subjectRows(api, source, "learn");
        assert.equal(rows.length, 2);
        const needs = api.coverageNeeds(assembly, selected);
        for (const { number } of rows) {
            assert.equal(api.coverageProperty(assembly, selected, needs, number), 0, source);
        }
    }
}

function storedHookOperations(api) {
    const storage = `
        import { Block, end, allocate, put } from "lang:storage";
        import { unsafe } from "lang:unsafe";
        import { drop } from "lang:classes";
        class Slot<T> {
            data: Block<T>;
            constructor(item:owned<T>) {
                this.data=allocate<T>(1);
                unsafe(()=>put(this.data,0,move(item)));
            }
            @drop close(this:mut<Slot<T>>):void { unsafe(()=>end(this.data,0)); }
        }
        class Holder<T> {
            slot:Slot<T>;
            constructor(slot:owned<Slot<T>>) { this.slot=move(slot); }
        }
        function inspect<T>(holder:Holder<T>):void {}
        function relay<T>(holder:Holder<T>):void { inspect<T>(holder); }
        function consume<T>(holder:owned<Holder<T>>):void {}
    `;
    const read = "relay<string>(holder);";
    const finish = "consume<string>(move(holder));";
    for (const calls of [read + finish, finish]) {
        const source =
            storage +
            `export function run():void {
            const holder=new Holder<string>(new Slot<string>("item"));
            ${calls}
        }`;
        const { assembly, selected } = subjectRows(api, source, "consume");
        const ends = name => {
            const body = api.textBody(selected, name, null);
            return api.fieldObligations(assembly, selected, body.number).filter(kind => kind >= 4);
        };
        if (calls !== finish) {
            for (const name of ["inspect", "relay"]) {
                const flags = ends(name);
                assert.ok(flags.includes(4) && !flags.includes(5), name + " " + flags);
            }
        }
        assert.ok(ends("consume").includes(5), "ending the owner activates the hook");
    }
}

function conditionalFieldOperations(api) {
    const declarations = `
        import { Copy, Clone } from "lang:capabilities";
        class Item<T extends Copy> implements Copy {
            value:T;
            constructor(value:T) { this.value=value; }
        }
        function observe<T extends Copy>(x:mut<Item<T>>):void {}
        function forward<T extends Copy>(x:mut<Item<T>>):void { observe<T>(x); }
        function copyOne<V extends Copy>(x: V): V { return x; }
        function cloneOne<V extends Clone>(x: V): V { return x.clone(); }
        function actual<T extends Copy>(x:Item<T>):void { const y = copyOne<Item<T>>(x); }
        function byMember<T extends Copy>(x:Item<T>):void { const y = cloneOne<Item<T>>(x); }
        function both<T extends Copy>(x:T):void { const a = copyOne<T>(x); const b = cloneOne<T>(x); }
    `;
    const first = `function first<T extends Copy>(x:mut<Item<T>>, stop:boolean):void { if (!stop) second<T>(x,true); }`;
    const second = `function second<T extends Copy>(x:mut<Item<T>>, stop:boolean):void {
        if (!stop) first<T>(x,true);
        const kept = copyOne<T>(x.value);
    }`;
    const run = `export function run():void {
        let x = new Item<int32>(1);
        forward<int32>(x);
        actual<int32>(x);
        byMember<int32>(x);
        both<int32>(1);
        first<int32>(x,false);
    }`;
    // Adjacent numbers distinguish a field obligation from its actual use.
    for (const order of [first + second, second + first]) {
        const source = declarations + order + run;
        const { assembly, selected } = subjectRows(api, source, "first");
        function flags(name) {
            const body = api.textBody(selected, name, null);
            return api.fieldObligations(assembly, selected, body.number).sort((a, b) => a - b);
        }
        for (const name of ["observe", "forward"]) {
            assert.deepEqual(flags(name), [0, 4], name);
        }
        for (const name of ["first", "second", "actual", "byMember"]) {
            const values = flags(name);
            assert.ok(values.includes(1) && !values.includes(0), name + " " + values);
        }
        assert.deepEqual(
            flags("both").filter(x => x < 4),
            [1, 3],
        );
    }
}

function machineElementRequirements(api) {
    function check(source, name, expected) {
        const { assembly, selected, rows } = subjectRows(api, source, name);
        assert.equal(rows.length, 1, source);
        assert.deepEqual(api.elementContract(assembly, selected, rows[0].number), expected, name + source);
    }
    const block = `
        import { Block, end, take } from "lang:storage";
        import { unsafe } from "lang:unsafe";
        function finish<T>(rows: mut<Block<T>>): void { unsafe(() => end(rows, 0)); }
        function forward<T>(rows: mut<Block<T>>): void { finish<T>(rows); }
    `;
    for (const [item, fails, executor] of [
        ["class Item { tasks:Task<void>[]; constructor() { this.tasks=[]; } }", true, false],
        [
            `async function ready():Task<void> {}
          async function turn(t:owned<Task<void>>):Task<void> { await move(t); }
          class Item { @drop close(this: mut<Item>): void { const task = turn(ready()); } }`,
            true,
            true,
        ],
    ]) {
        const source = `${block} ${item}
            export function run(rows: mut<Block<Item>>): void { forward<Item>(rows); }`;
        for (const name of ["finish", "forward"]) {
            check(source, name, [true, fails, executor]);
        }
    }
    check(
        `${block}
        function extract<T>(rows: mut<Block<T>>): T { return unsafe(() => take(rows, 0)); }
        export function run(rows: mut<Block<int32>>): int32 { return extract<int32>(rows); }`,
        "extract",
        [false, false, false],
    );
    for (const step of ["items.clear()", "items.resize(size, seed)"]) {
        check(
            `import { Clone } from "lang:capabilities";
            function change<T extends Clone>(items:mut<T[]>, size:uint32, seed:T):void { ${step}; }
            export function run(items:mut<int32[]>, n:uint32):void { change<int32>(items,n,1); }`,
            "change",
            [true, false, false],
        );
    }
}

function nativeCellHolders(api) {
    for (const [type, input] of [
        ["B<T>", "b"],
        ["B<T> | null", "b"],
        ["B<T>[]", "[move(b)]"],
    ]) {
        const { assembly, selected, rows } = subjectRows(
            api,
            `
            import { Word, init } from "lang:atomic";
            import { Copy } from "lang:capabilities";
            class A<T extends Copy> {
                w: Word<T>;
                constructor(v:T) { this.w = init<T>(v); }
            }
            class B<T extends Copy> {
                a:A<T>;
                constructor(v:T) { this.a = new A<T>(v); }
            }
            function hold<T extends Copy>(x:${type}): void {}
            export function run(): void {
                const b = new B<int32>(2);
                hold<int32>(${input});
            }`,
            "hold",
        );
        assert.equal(rows.length, 1);
        assert.equal(api.wordHeads(assembly, selected, rows[0].number), 3, type);
    }
}

// The subject alone is identical in both instances. The selected tags are not.
function permutedTests(api) {
    for (const subject of ["Pair<A, B>", "Pair<int32, string>"]) {
        for (const [pattern, width] of [
            ["One<A>", 2],
            ["One<A> | Bad", 3],
        ]) {
            const { assembly, selected, rows } = subjectRows(
                api,
                `
                class One<T> { value:T; constructor(v:owned<T>) { this.value = move(v); } }
                class Bad {}
                type Pair<A,B> = One<A> | One<B> | Bad;
                function first<A,B>(x:${subject}):boolean { return is<${pattern}>(x); }
                export function run():boolean {
                    return first<int32,string>(new One<int32>(1)) && first<string,int32>(new One<string>("x"));
                }`,
                "first",
            );
            assert.equal(rows.length, 2);
            assert.deepEqual(api.supplierTests(assembly, selected, rows[0].number), [width, width]);
            assert.deepEqual(api.memberTable(assembly, selected, null), [2, 0, 1, 0]);
        }
    }
}

function testSubjectForms(api) {
    const { assembly, selected } = subjectRows(
        api,
        `
        class Good {}
        class Bad {}
        function plain<T>(value: T): boolean { return is<Good>(value); }
        function other<T>(value: T): boolean { return is<Good>(value); }
        function tagged<T>(value: T | Bad): boolean { return is<Good>(value); }
        export function run(): boolean {
            return plain<Good>(new Good()) && other<Good>(new Good()) && tagged<Good>(new Good());
        }
    `,
        "plain",
    );
    assert.deepEqual(api.memberTable(assembly, selected, null), [1, 0, 1, 0, 1, 0, 1, 0]);
}

function sharedQuestions(api) {
    const { assembly, selected, rows } = subjectRows(
        api,
        `
        interface Rule { score(): int32; }
        interface Other { score(): int32; }
        class Reader implements Rule { score(): int32 { return 3; } }
        class Second implements Rule { score(): int32 { return 4; } }
        class Unused implements Rule { score(): int32 { return 5; } }
        class Third implements Other { score(): int32 { return 6; } }
        function apply<T extends Rule>(r:T): int32 { return r.score(); }
        function twice<V extends Rule>(r:V): int32 { return r.score() + r.score(); }
        function other<W extends Other>(r:W): int32 { return r.score(); }
        export function run(): int32 {
            return apply<Reader>(new Reader()) + twice<Reader>(new Reader()) + twice<Second>(new Second()) + other<Third>(new Third());
        }`,
        "apply",
    );
    // Answers, providers, ordinary function, bound. Equal spelling alone does not combine interfaces.
    const values = api.memberTable(assembly, selected, rows[0].number);
    assert.equal(values.length, 8);
    assert.deepEqual(
        [values.slice(0, 4), values.slice(4)].sort((a, b) => b[0] - a[0]),
        [
            [2, 3, 1, 1],
            [1, 1, 1, 0],
        ],
    );
}

function declaredProviders(api) {
    const { assembly, selected, rows } = subjectRows(
        api,
        `
        interface Rule<K> { count(items: K[]): uint32; }
        class Reader implements Rule<string> {
            count(items: string[]): uint32 { return items.len(); }
        }
        class Unused<K> implements Rule<K> {
            count(items: K[]): uint32 { return items.len(); }
        }
        function apply<K, R extends Rule<K>>(r:R, items:K[]):uint32 { return r.count(items); }
        export function run():uint32 { const items:string[]=[]; return apply<string,Reader>(new Reader(),items); }`,
        "apply",
    );
    assert.equal(rows.length, 1);
    assert.equal(api.memberProviders(assembly, selected), 2);
    assert.deepEqual(api.memberTable(assembly, selected, rows[0].number), [1, 2, 0, 1]);
}

function wholeChoice(api) {
    {
        const { assembly, selected, rows } = subjectRows(
            api,
            `
            class One<T> { value:T; constructor(v:owned<T>) { this.value = move(v); } }
            class Bad {}
            class Worse {}
            type Large<T> = One<T> | One<uint8[]> | Bad | Worse;
            function narrow<T>(x:Large<T>):int32 {
                if (is<Worse>(x)) return 1;
                if (is<One<uint8[]>>(x)) return 2;
                return 3;
            }
            export function run():int32 { return narrow<int32>(new Bad()) + narrow<string>(new Worse()); }
        `,
            "narrow",
        );
        assert.equal(rows.length, 2);
        assert.deepEqual(api.testStorageWidths(assembly, selected, rows[0].number), [4, 4]);
        assert.deepEqual(api.supplierTests(assembly, selected, rows[0].number), [2, 2, 2, 2]);
    }

    // The second test on the union is locally true after the first return.
    // As a supplier for the whole union it must still discriminate the tag.
    for (const reverse of [false, true]) {
        const calls = ['pick<string>("one")', "pick<boolean>(true)", "pick<string | boolean>(x)"];
        if (reverse) {
            calls.reverse();
        }
        const { assembly, selected, rows } = subjectRows(
            api,
            `
            function pick<T>(value: T): int32 {
                if (is<boolean>(value)) { return 1; }
                if (is<string>(value)) { return 2; }
                return 3;
            }
            export function run(x: string | boolean): int32 { return ${calls.join(" + ")}; }
        `,
            "pick",
        );
        assert.equal(rows.length, 3);
        const results = api.supplierTests(assembly, selected, rows[0].number);
        assert.deepEqual(results.sort(), [0, 1, 1, 2, 2]);
    }
}

function closedFunctionHead(api) {
    const { assembly, selected, rows } = subjectRows(
        api,
        `
        class Lock { @drop release(this: mut<Lock>): void {} }
        function finish<A,B>(a: owned<A>, b: owned<B>): void {}
        export function run(): void {
            finish<Lock,int32>(new Lock(), 1);
            finish<int32,Lock>(2, new Lock());
        }
    `,
        "finish",
    );
    assert.equal(rows.length, 2);
    const terms = rows.map(row => api.instanceHead(assembly, selected, row.number));
    for (const [index, row] of rows.entries()) {
        assert.deepEqual(new Set(terms[index]), new Set(row.definition.actuals.map(type => type.position)));
    }
    assert.notDeepEqual(terms[0], terms[1]);
}

function arithmeticProof(api) {
    const { assembly, selected, rows } = subjectRows(
        api,
        `
        function bump<T extends int32 | int64>(n: T): T { return n + 1; }
        export function run(): int32 {
            if (bump<int64>(2) === 3) { return bump<int32>(4); }
            return 0;
        }
    `,
        "bump",
    );
    assert.equal(rows.length, 2);
    const [first, second] = rows.map(row => api.writtenArithmetic(assembly, selected, row.number));
    assert.equal(first.length, 3);
    assert.deepEqual(first, second);
}

function voidCallbackField(api) {
    // A worker carries both the consuming and Send contracts. Neither
    // can disappear when substituting the same bare function signature.
    {
        const { assembly, selected, rows } = subjectRows(
            api,
            `
            import { Send } from "lang:capabilities";
            import { once } from "lang:ownership";
            type Job<T> = once<() => T> & Send;
            function failWorker():int32 { throw new Error("worker line"); }
            function take<T extends Send>(work:owned<Job<T>>):T { return work(); }
            export function run():int32 { return take<int32>(failWorker); }
        `,
            "take",
        );
        assert.equal(rows.length, 1);
        assert.equal(api.writtenRequirements(assembly, selected, rows[0].number)[0], rows[0].number);
    }

    // Substitution through a structural field must find the callable with
    // the very same passing modes. A closed signature needs no new head.
    for (const parameter of ["T", "owned<T>"]) {
        const listener = subjectRows(
            api,
            `
            import { Clone } from "lang:capabilities";
            type Listener<T> = { handler: (item: ${parameter}) => boolean };
            function notify<T extends Clone>(listener: Listener<T>, item: T): boolean {
                return listener.handler(item.clone());
            }
            function matches(item: ${parameter.replace("T", "string")}): boolean { return item === "read"; }
            export function run(): boolean {
                const listener: Listener<string> = { handler: matches };
                return notify<string>(listener, "read");
            }
        `,
            "notify",
        );
        assert.equal(listener.rows.length, 1);
        const head = api.writtenRequirements(listener.assembly, listener.selected, listener.rows[0].number);
        assert.equal(head[0], listener.rows[0].number);
    }
    const { assembly, selected, rows } = subjectRows(
        api,
        `
        class Work<T> {
            run: () => T;
            constructor(run: owned<() => T>) { this.run = move(run); }
        }
        function work<T>(run: owned<() => T>): Work<T> { return new Work<T>(move(run)); }
        export function run(): int32 {
            const action = work<void>((): void => {});
            action.run();
            const value = work<int32>(() => 4);
            return value.run();
        }
    `,
        "constructor",
    );
    assert.equal(rows.length, 2);
    const [[a, x], [b, y]] = rows.map(row => api.callbackField(assembly, selected, row.number));
    assert.equal(a, b);
    assert.notEqual(x, y);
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
    // Different type tests and opposing cleanup duties still share the full branch.
    const values = rows.map(row => api.branchEnds(assembly, selected, row.number));
    assert.equal(new Set(rows.map(row => row.definition.actuals[2].position)).size, 2);
    assert.equal(new Set(values.map(v => v[0])).size, 1);
    for (const [owner, ends] of values) {
        assert.equal(owner, rows[0].number);
        assert.equal(ends, 2);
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
    const groups = api.writtenDefinitions(assembly, selected);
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

function appliedConversion(api) {
    const { assembly, selected, rows } = subjectRows(
        api,
        `
        function convert<A extends int32 | uint8, B extends int32 | uint8>(value: A): B {
            return B(value);
        }
        function caller<X extends int32 | uint8, Y extends int32 | uint8>(value: Y): X {
            return convert<Y,X>(value);
        }
        export function run(left: int32, right: uint8): void {
            caller<uint8,int32>(left);
            caller<int32,uint8>(right);
        }
    `,
        "caller",
    );
    assert.equal(rows.length, 2);
    for (const row of rows) {
        assert.equal(api.appliedConversion(assembly, selected, row.number), true);
    }
}

function nestedApplication(api) {
    const { assembly, selected, rows } = subjectRows(
        api,
        `
        function ignore<T>(): void {}
        function middle<Y>(): void { ignore<Y[]>(); }
        function outer<X>(): void { middle<X[]>(); }
        export function run(): void { outer<int32>(); outer<string>(); }
    `,
        "outer",
    );
    assert.equal(rows.length, 2);
    for (const row of rows) {
        assert.equal(api.nestedImage(assembly, selected, row.number), true);
    }
}

function contractScopes(api) {
    const source = `
        interface Rule<K> { score(n: K): uint32; }
        class Wrapper<K> implements Rule<K> {
            score(n: K): uint32 { return 3; }
        }
        function ask<K, R extends Rule<K>>(r: R, key: K): uint32 { return r.score(key); }
        function forward<X, R extends Rule<X>>(r: R, key: X): uint32 { return ask<X, R>(r, key); }
        function twice<A>(key: A): uint32 { return forward<A, Wrapper<A>>(new Wrapper<A>(), key); }
        export function run(): uint32 { return twice<int32>(1) + twice<string>("two"); }
    `;
    const { assembly, selected, rows } = subjectRows(api, source, "forward");
    assert.equal(rows.length, 2);
    for (const { number } of rows) {
        assert.equal(api.contractScopes(assembly, selected, number), true);
    }
}

function memberProofs(api) {
    const members = `
        interface Rule<K> { score(n: K): uint32; }
        class A implements Rule<int32> { score(n: int32): uint32 { return 1; } }
        class B implements Rule<string> { score(n: string): uint32 { return 2; } }
        function ask<K, R extends Rule<K>>(r: R, key: K): uint32 { return r.score(key); }
        function fixed<R extends Rule<int32>>(r: R): uint32 { return r.score(1); }
        export function run(): uint32 { return ask<int32, A>(new A(), 1) + fixed<A>(new A()); }
    `;
    const primitive = `
        import { Add } from "lang:capabilities";
        function twice<T extends Add>(value: T): T { return value + value; }
        export function run(): int32 { return twice<int32>(3); }
    `;
    for (const [source, name, expected] of [
        [members, "ask", [true, false]],
        [members, "fixed", [true, true]],
        [primitive, "twice", [false, true]],
    ]) {
        const { assembly, selected, rows } = subjectRows(api, source, name);
        assert.equal(rows.length, 1);
        const proof = api.boundProof(assembly, selected, rows[0].number);
        assert.equal(proof[0], expected[0], name);
        if (source === members) {
            assert.deepEqual(proof, expected, name);
        }
    }
}

function applicationInputs(api) {
    const source = `
        import { typefn } from "lang:comptime";
        class Box<T> { value: T; constructor(value: owned<T>) { this.value = move(value); } }
        class Both<F extends typefn<1>, T> {
            first: origins<F<T>, first>;
            second: origins<F<int32>, second>;
            constructor(first: owned<F<T>>, second: owned<F<int32>>) {
                this.first = move(first);
                this.second = move(second);
            }
        }
        function both<F extends typefn<1>, T>(a: owned<F<T>>, b: owned<F<int32>>): uint32 {
            const pair = new Both<F, T>(move(a), move(b));
            return 2;
        }
        export function run(): uint32 { return both<Box, string>(new Box<string>("x"), new Box<int32>(7)); }
    `;
    const assembly = checked(api, { library: true, source });
    const selected = api.textSelection(assembly, "run");
    const body = api.textBody(selected, "both", null);
    assert.equal(api.applicationInputs(assembly, selected, body.number), 2);
}

function constructorImages(api) {
    const { assembly, selected, rows } = subjectRows(
        api,
        `
        import { typefn } from "lang:comptime";
        import { typeid } from "lang:ast";
        class One<T> { value:T; constructor(value:owned<T>) { this.value = move(value); } }
        type Ints<T> = One<int32>;
        class Queue<F extends typefn<1>> {
            entries: origins<F<int32>, entries>;
            constructor(entries:owned<F<int32>>) { this.entries = move(entries); }
        }
        function same<A,B>(): boolean { return typeid<A>() === typeid<B>(); }
        function mark<F extends typefn<1>>(q:Queue<F>): boolean {
            return same<Queue<F>, Queue<One>>();
        }
        export function run(): boolean {
            const a = new Queue<One>(new One<int32>(1));
            const b = new Queue<Ints>(new One<int32>(2));
            return mark<One>(a) && !mark<Ints>(b);
        }`,
        "mark",
    );
    assert.equal(rows.length, 2);
    for (const row of rows) {
        assert.equal(api.constructorImage(assembly, selected, row.number), true);
    }
}

function contractShapes(api) {
    const source = `
        interface Rule<T> { count(items: T[]): uint32; }
        class Reader implements Rule<string> {
            count(items: string[]): uint32 { return items.len(); }
        }
        function apply<T, R extends Rule<T>>(reader: R, items: T[]): uint32 {
            return reader.count(items);
        }
        export function run(): uint32 {
            const items: string[] = [];
            return apply<string, Reader>(new Reader(), items);
        }
    `;
    const assembly = checked(api, { library: true, source });
    const selected = api.textSelection(assembly, "run");
    assert.equal(api.contractShapes(assembly, selected, "Rule"), 1);
}

function independentFields(api) {
    for (const reverse of [false, true]) {
        const repeated = "function repeated<T>(v: { first: T; second: T }): void {}";
        const distinct = "function distinct<A,B>(v: { first: A; second: B }): void {}";
        const source = `
            ${reverse ? distinct : repeated}
            ${reverse ? repeated : distinct}
            export function run(same: { first: int32; second: int32 }, other: { first: string; second: string }): void {
                repeated<int32>(same);
                repeated<string>(other);
                distinct<int32,int32>(same);
            }
        `;
        const assembly = checked(api, { library: true, source });
        const selected = api.textSelection(assembly, "run");
        const rows = api
            .readings(assembly, selected)
            .map(({ number, device }) => api.readingBody(selected, number, device))
            .filter(row => row.definition.name === "repeated" || row.definition.name === "distinct");
        assert.equal(rows.length, 3);
        const patterns = new Set();
        for (const row of rows) {
            const [pattern, left, right] = api.familyProjection(assembly, selected, row.number);
            patterns.add(pattern);
            assert.equal(left === right, row.definition.name === "repeated");
        }
        assert.equal(patterns.size, 1);
    }
}

function overlappingRecords(api) {
    function check(parts, inputs, actions, expected, options = {}) {
        for (const reverse of [false, true]) {
            const declarations = reverse ? [...parts].reverse() : parts;
            const source = `
                ${declarations.join("\n")}
                export function run(${inputs}):void { ${actions} }
            `;
            const assembly = checked(api, { library: true, source });
            const selected = api.textSelection(assembly, "run");
            const patterns = new Set();
            let count = 0;
            for (const { number, device } of api.readings(assembly, selected)) {
                const body = api.readingBody(selected, number, device);
                if (!["first", "second", "third"].includes(body.definition.name)) {
                    continue;
                }
                const [pattern, ...columns] = api.recordColumns(assembly, selected, number, !!options.nested);
                assert.deepEqual(columns, expected, source);
                patterns.add(pattern);
                count += 1;
            }
            assert.equal(count, options.count ?? parts.length, source);
            assert.equal(patterns.size, options.distinct ?? 1, source);
        }
    }

    // Only second can meet both other sources. No single image joins all three.
    check(
        [
            "function first<X>(v:{a:X,b:int32,c:string}):void {}",
            "function second<Y>(v:{a:string,b:Y,c:string}):void {}",
            "function third<Z>(v:{a:string,b:boolean,c:Z}):void {}",
        ],
        "a:{a:string,b:int32,c:string}, b:{a:string,b:boolean,c:string}",
        "first<string>(a); second<int32>(a); second<boolean>(b); third<string>(b);",
        [3, 1, 2, 3],
        { count: 4 },
    );

    const diagonal = "function first<X>(v:{a:X,b:X}):void {}";
    check([diagonal], "a:{a:string,b:string}", "first<string>(a);", [1, 1, 1]);
    check(
        [diagonal, "function second<Y>(v:{a:string,b:Y}):void {}"],
        "a:{a:string,b:string}, b:{a:string,b:int32}",
        "first<string>(a); second<string>(a); second<int32>(b);",
        [2, 1, 2],
        { count: 3 },
    );

    check(
        ["function first<X>(v:{a:X[],b:int32}):void {}", "function second<Y>(v:{a:Y,b:int32}):void {}"],
        "a:{a:string[],b:int32}",
        "first<string>(a); second<string[]>(a);",
        [1, 1, 0],
    );

    check(
        [
            "function first<X>(v:{p:{a:X,b:int32}|null}):void {}",
            "function second<Y>(v:{p:{a:string,b:Y}|null}):void {}",
        ],
        "a:{p:{a:string,b:int32}|null}",
        "first<string>(a); second<int32>(a);",
        [2, 1, 2],
        { nested: true },
    );

    check(
        ["function first<X>(v:{a:borrow<X>}):void {}", "function second<Y>(v:{a:Y}):void {}"],
        "a:{a:borrow<string>}, b:{a:string}",
        "first<string>(a); second<string>(b);",
        [1, 1],
        { distinct: 2 },
    );

    // Repeated columns stay linked through the fallback. The last field
    // is constant even though the first three fields need two positions.
    check(
        [
            "function first<X>(v:{a:X,b:X,c:int32,d:boolean}):void {}",
            "function second<Y>(v:{a:string,b:string,c:Y,d:boolean}):void {}",
        ],
        "a:{a:string,b:string,c:int32,d:boolean}",
        "first<string>(a); second<int32>(a);",
        [2, 1, 1, 2, 0],
    );
}

function phantomApplication(api) {
    const { assembly, selected, rows } = subjectRows(
        api,
        `
        function ignore<T>(): void {}
        function caller<X>(): void { ignore<X[]>(); }
        export function run(): void { caller<int32>(); caller<string>(); }
    `,
        "caller",
    );
    assert.equal(rows.length, 2);
    for (const row of rows) {
        assert.equal(api.phantomImage(assembly, selected, row.number), true);
    }
}

function nativeConstruction(api) {
    const { assembly, selected, rows } = subjectRows(
        api,
        `
        class Container<T> { read(): int32 { return 7; } }
        function observe<T>(source: Container<T>): int32 { return source.read(); }
        export function run(): int32 {
            const source = new Container<int32>();
            return observe<int32>(source);
        }
    `,
        "observe",
    );
    assert.equal(rows.length, 1);
    assert.equal(api.nativeConstruction(assembly, selected, rows[0].number), true);
}

function declaredEndEffects(api) {
    // Call all four declarations with the same plain type. Only the written bound
    // can prove that every admitted element ends plainly.
    for (const [bound, expected] of [
        ["", [2, 2]],
        [" extends int32 | int64", [0, 0]],
    ]) {
        for (const [type, argument] of [
            ["T[]", "[1]"],
            ["Box<T> | null", "new Box<int32>(1)"],
        ]) {
            const { assembly, selected, rows } = subjectRows(
                api,
                `
                class Box<U> { item: U; constructor(item: owned<U>) { this.item = move(item); } }
                function finish<T${bound}>(items: owned<${type}>): void {}
                export function run(): void { finish<int32>(${argument}); }
            `,
                "finish",
            );
            assert.equal(rows.length, 1);
            assert.deepEqual(api.declaredEndEffects(assembly, selected, rows[0].number), expected, bound + " " + type);
        }
    }
}

function declaredEndProviders(api) {
    const work = "tasks: Task<void>[]; constructor() { this.tasks = []; }";
    // The family has just one application. A provider that never reaches
    // it still participates in the declared domain. A bystander does not.
    for (const [provider, effects] of [
        ["", [0, 0]],
        [`class Other { ${work} }`, [0, 0]],
        [`class Unused implements Rule { score():int32 { return 1; } ${work} }`, [2, 2]],
    ]) {
        const { assembly, selected, rows } = subjectRows(
            api,
            `
            interface Rule { score(): int32; }
            class Plain implements Rule { score(): int32 { return 0; } }
            ${provider}
            class Box<U> { item: U; constructor(item: owned<U>) { this.item = move(item); } }
            function finish<T extends Rule>(items: owned<Box<T> | null>): void {}
            export function run(): void { finish<Plain>(new Box<Plain>(new Plain())); }
        `,
            "finish",
        );
        assert.equal(rows.length, 1);
        assert.deepEqual(api.declaredEndEffects(assembly, selected, rows[0].number), effects, provider);
    }

    // The fields end plainly. The class hook rules out escaping failure
    // without proving anything about an executor in the declared contract.
    const { assembly, selected, rows } = subjectRows(
        api,
        `
        import { drop } from "lang:classes";
        class Ticket<U> {
            id: U;
            constructor(id: owned<U>) { this.id = move(id); }
            @drop close(this: mut<this>): void {}
        }
        function finish<T extends int32 | int64>(items: owned<Ticket<T>[]>): void {}
        export function run(): void { finish<int32>([new Ticket<int32>(1)]); }
    `,
        "finish",
    );
    assert.equal(rows.length, 1);
    assert.deepEqual(api.declaredEndEffects(assembly, selected, rows[0].number), [0, 2]);
}

function endConstruction(api) {
    const { assembly, selected, rows } = subjectRows(
        api,
        `
        import { drop } from "lang:classes";
        class Item { @drop close(this: mut<this>): void {} }
        function finish<T>(items: owned<T[]>): void {}
        export function run(): void { finish<Item>([new Item()]); }
    `,
        "finish",
    );
    assert.equal(rows.length, 1);
    for (const whole of [false, true]) {
        assert.equal(api.endConstruction(assembly, selected, rows[0].number, whole), true);
    }
}

function foldedPhases(api) {
    const { assembly, selected, rows } = subjectRows(
        api,
        `
        function choose<N extends comptime<int32>>(value: int32): int32 {
            if (N === 0) return value + 1;
            if (N === 1) return value + 2;
            return value + 3;
        }
        export function run(): int32 { return choose<0>(1) + choose<1>(2) + choose<2>(3); }
    `,
        "choose",
    );
    assert.equal(rows.length, 3);
    const forms = rows.map(row => api.writtenRequirements(assembly, selected, row.number)[0]);
    assert.equal(new Set(forms).size, 1);
}

function boundRecursion(api) {
    const { assembly, selected, rows } = subjectRows(
        api,
        `
        interface Rule { score(): int32; }
        class Wrap<N extends comptime<int32>> implements Rule {
            score(): int32 {
                if (N === 0) return 0;
                const next = N - 1;
                return visit<Wrap<next>>(new Wrap<next>());
            }
        }
        function visit<T extends Rule>(item: T): int32 { return item.score(); }
        export function run(): int32 { return visit<Wrap<2>>(new Wrap<2>()); }
    `,
        "score",
    );
    assert.ok(rows.length >= 2);
    for (const row of rows) {
        assert.equal(api.growingCall(assembly, selected, row.number), true);
    }
}

function fieldOperations(api) {
    // The available fields, including ends, belong to the class even with no open callers.
    for (const calls of [
        `const a = new Box<int32>(1);`,
        `const a = new Box<string[]>(["one"]); const b = new Box<int32>(1);`,
    ]) {
        const source = `
            class Box<T> { item: T; constructor(item: owned<T>) { this.item = move(item); } }
            export function run(): void { ${calls} }
        `;
        const assembly = checked(api, { library: true, source });
        const selected = api.textSelection(assembly, "run");
        assert.deepEqual(api.fieldOperations(assembly, selected), [1, 0]);
    }
}

function generatorAndConversion(api) {
    const source = `
        import { Sequence } from "lang:sequences";
        function* two<T>(a: owned<T>, b: owned<T>): Sequence<T> {
            yield move(a); yield move(b);
        }
        function digit<I extends uint32 | uint64>(code: uint32): I { return I(code - 48); }
        export function run(): void {
            for (const x of two<string>("a", "b")) { break; }
            for (const x of two<int32>(1, 2)) { break; }
            digit<uint32>(50); digit<uint64>(49);
        }
    `;
    for (const name of ["two", "digit"]) {
        const { assembly, selected, rows } = subjectRows(api, source, name);
        assert.equal(rows.length, 2, name);
        for (const { number } of rows) {
            assert.equal(api.hasOpenResult(assembly, selected, number), true, name);
            if (name === "digit") {
                assert.equal(api.destinationOperations(assembly, selected, number), 1);
            }
        }
    }
}

function collectionEnds(api) {
    const source = `
        class Item implements Clone {
            [operators.clone](this: Item): Item { return new Item(); }
            @drop close(this: mut<Item>): void {}
        }
        function leave<T>(items: owned<T[]>): void {
            for (const x of move(items)) { break; }
        }
        function shorten<T extends Clone>(items: mut<T[]>, n: uint32, seed: T): void {
            items.resize(n, seed);
        }
        export function run(n: uint32): void {
            let a: Item[] = [new Item(), new Item()]; let b: string[] = ["a", "b"];
            shorten<Item>(a,n,new Item()); shorten<string>(b,n,"s");
            leave<Item>(move(a)); leave<string>(move(b));
        }
    `;
    for (const name of ["leave", "shorten"]) {
        const { assembly, selected, rows } = subjectRows(api, source, name);
        const needs = api.coverageNeeds(assembly, selected);
        assert.equal(rows.length, 2, name);
        for (const { number } of rows) {
            const open = api.coveragePlan(needs, selected, number);
            const kinds = [];
            for (const region of open.regions) {
                if (region && api.variantRegion(region.form) === "Ordered") {
                    for (const end of region.form.value.ends) {
                        kinds.push(api.variantWork(end.work));
                    }
                }
            }
            for (const step of open.generals.flatMap(item => item.steps)) {
                if (api.variantStep(step) === "Action") {
                    kinds.push(api.variantWork(step.value.work));
                }
            }
            assert.equal(kinds.includes("EndRange"), name === "shorten", name);
            if (name === "leave") {
                assert.ok(kinds.includes("EndValue"));
            }
            assert.equal(api.coverageProperty(assembly, selected, needs, number), 0, name);
        }
    }
}

function joinedStorage(api) {
    const cases = [
        [
            "replace",
            `
            function replace<T>(x: mut<T>, y: owned<T>): void { x = move(y); }
            export function run(): void {
                let a: int32[] = [1]; let b: int32 = 2;
                replace(a, [2]); replace(b, 3);
            }
        `,
        ],
        [
            "bump",
            `
            class Guard<T extends int32 | int64> {
                n: T;
                constructor(n: T) { this.n = n; }
                bump(this: mut<Guard<T>>): void { if (this.n > 1) { this.n -= 1; } }
            }
            export function run(): void {
                let a = new Guard<int32>(2); let b = new Guard<int64>(3);
                a.bump(); b.bump();
            }
        `,
        ],
    ];
    for (const [name, source] of cases) {
        const { assembly, selected, rows } = subjectRows(api, source, name);
        assert.equal(rows.length, 2, name);
        for (const row of rows) {
            assert.equal(api.callChoices(assembly, selected, row.number)[0], 0, name);
        }
    }
}

function boundLiterals(api) {
    const source = `
        import { type comptime } from "lang:comptime";
        function at<N extends comptime<uint32>>(rows: int32[N], i: uint32): int32 { return rows[i]; }
        export function run(): void {
            const first: int32[2] = [1, 2];
            const second: int32[3] = [2, 3, 4];
            at<2>(first,1); at<3>(second,2);
        }
    `;
    const { assembly, selected, rows } = subjectRows(api, source, "at");
    assert.equal(rows.length, 2);
    for (const row of rows) {
        assert.equal(api.boundLiterals(assembly, selected, row.number), true);
    }
}

function publishedLiterals(api) {
    const source = `
        import { type comptime } from "lang:comptime";
        function half<N extends comptime<uint32>>(): uint32 { return N / 2 + 7; }
        function size<T>(value: T): int32 { if (is<string>(value)) { return 3; } return 1; }
        function label<T>(value: T): string {
            if (is<string>(value)) { return "chosen"; }
            return "chosen";
        }
        export function run(): void {
            half<8>(); half<6>(); size<int32>(5); size<string>("x"); label<int32>(1); label<string>("x");
        }
    `;
    for (const [name, expected] of [
        ["half", [71, 102, 107]],
        ["size", [201, 203]],
        ["label", [73, 73]],
    ]) {
        const { assembly, selected, rows } = subjectRows(api, source, name);
        assert.equal(rows.length, 2);
        for (const row of rows) {
            assert.deepEqual(
                api.publishedLiterals(assembly, selected, row.number).sort((a, b) => a - b),
                expected,
                name,
            );
        }
    }
}

function callChoices(api) {
    const read = (source, name) => {
        const { assembly, selected, rows } = subjectRows(api, source, name);
        assert.ok(rows.length > 1);
        const result = rows.map(row => api.callChoices(assembly, selected, row.number));
        for (const value of result) {
            assert.equal(value[0], 0, name);
            assert.deepEqual(value, result[0]);
        }
        return result[0].slice(1);
    };
    const operator = `
        import { Add } from "lang:capabilities";
        import { operators } from "lang:arithmetic";
        class Count {
            static [operators.add](a: Count, b: Count): Count { return new Count(); }
        }
        function twice<T extends Add>(value: T): T { return value + value; }
    `;
    const few = read(
        operator +
            `
        export function run(): void { twice<int32>(3); twice<float64>(1.5); }
    `,
        "twice",
    );
    const all = read(
        operator +
            `
        export function run(): void {
            twice<Count>(new Count()); twice<string>("a"); twice<int32>(3); twice<float64>(1.5);
        }
    `,
        "twice",
    );
    // Fourteen numeric types, text and Count. Count is not used in few.
    assert.deepEqual(few, [1, 16, 2, 0, 0]);
    assert.deepEqual(all, [1, 16, 2, 1, 1]);
    const overload = read(
        `
        import { base } from "lang:comptime";
        type Key = base<string | int32>;
        function scalar(x: int32): uint32 { return 1; }
        function scalar(x: string): uint32 { return 2; }
        function hash<K extends Key>(key: K): uint32 { return scalar(base(key)); }
        export function run(): void { hash<int32>(3); hash<string>("x"); }
    `,
        "hash",
    );
    assert.deepEqual(overload, [2, 2, 0, 0, 2]);
    const positions = subjectRows(
        api,
        `
        import { base } from "lang:comptime";
        type Key = base<int32 | uint32>;
        function choose(first: boolean, x: int32, y: int32): boolean { return first && x < y; }
        function choose(first: boolean, x: uint32, y: uint32): boolean { return first && x > y; }
        function order<K extends Key>(x: K, y: K): boolean { return choose(true, base(x), base(y)); }
        export function run(): boolean { return order<int32>(1, 2) && order<uint32>(2, 1); }
        `,
        "order",
    );
    assert.deepEqual(
        api.selectorPositions(positions.assembly, positions.selected, positions.rows[0].number),
        [1, 0, 1, 1],
    );
    // Only the branches needed by the selected clients become executable.
    // Every client must nevertheless see the same proof of both overloads.
    for (const [use, calls] of [
        ["hash<int32>(2);", 1],
        ['hash<string>("x");', 1],
        ['hash<string>("x"); hash<int32>(2);', 2],
    ]) {
        const { assembly, selected, rows } = subjectRows(
            api,
            `
            import { base } from "lang:comptime";
            type Key = base<string | int32>;
            function scalar(x: int32): uint32 { return 1; }
            function scalar(x: string): uint32 { return 2; }
            function hash<K extends Key>(key: K): uint32 { return scalar(base(key)); }
            export function run(): void { ${use} }
        `,
            "hash",
        );
        assert.deepEqual(api.declaredChoices(assembly, selected, rows[0].number), [2, calls, 0, 0]);
    }
    const question = subjectRows(
        api,
        `
        function pick<T>(x: T): boolean { return is<string>(x); }
        export function run(): boolean { return pick<int32>(1); }
    `,
        "pick",
    );
    assert.deepEqual(api.declaredChoices(question.assembly, question.selected, question.rows[0].number), [0, 0, 1, 0]);
    const machine = read(
        `
        function map<T, U>(items: T[], f: (item: T) => U): origins<U[], f> {
            let out: U[] = [];
            for (const x of items) { out.push(f(x)); }
            return move(out);
        }
        export function run(): void {
            const a: int32[] = [1, 2];
            const b = map(a, n => n === 2);
            map(b, bit => bit ? 1 : 2);
        }
    `,
        "map",
    );
    assert.ok(machine.length >= 10);
}

function temporaryExit(api) {
    const { assembly, selected, rows } = subjectRows(
        api,
        `
        class File { @drop close(this: mut<File>): void {} }
        function finish<T>(x: owned<T>, stop: boolean): void {
            if (stop) { return; }
        }
        export function run(stop: boolean): void {
            finish<File>(new File(), stop);
            finish<int32>(1, stop);
        }
    `,
        "finish",
    );
    const needs = api.coverageNeeds(assembly, selected);
    const property = number => api.coverageProperty(assembly, selected, needs, number);
    // Simulate a verifier-only temporary in one closed member. Ordinary
    // argument temporaries already have a binding in the source prefix.
    let exercised = false;
    for (const row of rows) {
        const { number, bindings } = row;
        const closed = api.coverageClosedPlan(selected, number);
        const steps = closed.generals.flatMap(plan => plan.steps);
        const end = steps.find(
            step => api.variantStep(step) === "Action" && api.variantWork(step.value.work) === "EndValue",
        );
        if (!end) {
            continue;
        }
        const open = api.coveragePlan(needs, selected, number);
        const empty = open.entries.find(entry => api.variantStart(entry.start) === "NoWork");
        assert.ok(empty);
        assert.equal(property(number), 0);
        const location = end.value.work.value.value;
        const original = location.root;
        const position = bindings.length;
        assert.ok(position >= api.coveragePrefix(assembly, selected, needs, number));
        const entries = open.entries.map(entry => entry.start);
        bindings.push({ ...bindings[original.value.position], temporary: true });
        location.root = { ...original, value: { ...original.value, position } };
        for (const entry of open.entries) {
            entry.start = empty.start;
        }
        assert.equal(property(number), 11);
        location.root = original;
        bindings.pop();
        open.entries.forEach((entry, i) => {
            entry.start = entries[i];
        });
        assert.equal(property(number), 0);
        exercised = true;
    }
    assert.ok(exercised);
}

function differentExit(api) {
    const { assembly, selected, rows } = subjectRows(
        api,
        `
        class File { @drop close(this: mut<File>): void {} }
        function finish<T>(x: owned<T>, stop: boolean): void {
            if (stop) { return; }
        }
        export function run(stop: boolean): void {
            finish<File>(new File(), stop);
            finish<int32>(1, stop);
        }
    `,
        "finish",
    );
    assert.equal(rows.length, 2);
    const needs = api.coverageNeeds(assembly, selected);
    const property = row => api.coverageProperty(assembly, selected, needs, row.number);
    const plan = api.coveragePlan(needs, selected, rows[0].number);
    const exits = plan.entries.filter(entry => api.variantStart(entry.start) === "StepRef");
    const empty = plan.entries.find(entry => api.variantStart(entry.start) === "NoWork");
    assert.ok(empty);
    assert.ok(exits.length >= 2);
    assert.deepEqual(rows.map(property), [0, 0]);
    // Keep the action in the plan and the other exit unchanged. Only the
    // particular entry has lost the end owed by the File application.
    for (const entry of exits) {
        const original = entry.start;
        entry.start = empty.start;
        assert.deepEqual(
            rows.map(property).sort((a, b) => a - b),
            [0, 11],
        );
        entry.start = original;
    }
    assert.deepEqual(rows.map(property), [0, 0]);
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
        // Each parameter has already moved at either exit. Ending it again
        // would consume the same value twice. The owners are x and y.
        assert.deepEqual([result[5], result[6], result[11], result[12]], [0, 0, 0, 0]);
        for (const name of ["x", "y"]) {
            assert.deepEqual(api.writtenEndAt(assembly, selected, row.number, name), [true, true]);
        }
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
    const groups = api.writtenDefinitions(assembly, selected);
    assert.notEqual(groups[methods[0] + 1], groups[methods[1] + 1]);
    assert.equal(groups[callers[0] + 1], groups[callers[1] + 1]);
    assert.ok(callers.includes(groups[callers[0] + 1]));
}

// Neither sorting by the substituted id nor guessing the first matching
// declaration gives a writer an unambiguous arm in both directions.
function remainingArms(api) {
    for (const reverse of [false, true]) {
        const calls = [
            "opt<int32>(2) + many<int32>([1]) + large<int32>(new One<int32>())",
            'opt<string>("x") + many<string>(["y"]) + large<string>(new One<string>())',
        ];
        if (reverse) {
            calls.reverse();
        }
        const source = `
            class One<T> { constructor() {} }
            class Bad {}
            class Worse {}
            type Opt<T> = T | Bad;
            type Many<T> = T[] | Bad;
            type Large<T> = One<T> | One<uint8[]> | Bad | Worse;
            function opt<T>(x: Opt<T>): uint32 { return is<Bad>(x) ? 1 : 2; }
            function many<T>(x: Many<T>): uint32 { return is<Bad>(x) ? 1 : x.len(); }
            function large<T>(x: Large<T>): uint32 { return is<Bad>(x) ? 1 : 3; }
            export function run(): uint32 { return ${calls.join(" + ")}; }
        `;
        const assembly = checked(api, { library: true, source });
        const selected = api.textSelection(assembly, "run");
        const rows = api
            .readings(assembly, selected)
            .map(({ number, device }) => api.readingBody(selected, number, device));
        for (const name of ["opt", "many", "large"]) {
            const uses = rows.filter(row => row.definition.name === name);
            assert.equal(uses.length, 2, name);
            for (const row of uses) {
                assert.equal(api.checkedArms(assembly, selected, row.number), true, name);
            }
        }
    }
}

function projectedArms(api) {
    const source = `
        class One<T> { constructor() {} }
        class Bad {}
        type Pair<A, B> = One<A> | One<B> | Bad;
        type Opt<T> = T | Bad;
        function choose<A, B>(v: Pair<A, B>): boolean { return is<Bad>(v); }
        function missing<T>(v: Opt<T>): boolean { return is<Bad>(v); }
        export function run(): boolean {
            return choose<int32, string>(new Bad()) && choose<string, int32>(new Bad()) && missing<Bad>(new Bad());
        }
    `;
    for (const [name, count] of [
        ["choose", 2],
        ["missing", 1],
    ]) {
        const { assembly, selected, rows } = subjectRows(api, source, name);
        assert.equal(rows.length, count);
        for (const row of rows) {
            assert.equal(api.applicationArms(assembly, selected, row.number, name === "choose"), count);
        }
    }
}

function projectedResults(api) {
    for (const reverse of [false, true]) {
        const calls = ["pick<int32>(null, 3);", 'pick<string>(null, "b");'];
        if (reverse) {
            calls.reverse();
        }
        const source = `
            class Box<T> {
                value: T;
                constructor(value: owned<T>) { this.value = move(value); }
            }
            function pick<T>(first: owned<T | null>, other: owned<T>): origins<Box<T>, first | other> {
                return new Box<T>(move(first) ?? move(other));
            }
            export function run(): void { ${calls.join(" ")} }
        `;
        const { assembly, selected, rows } = subjectRows(api, source, "pick");
        assert.equal(rows.length, 2);
        assert.equal(new Set(rows.map(row => api.coveredForm(assembly, selected, row.number))).size, 1);
    }
}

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
    const groups = api.writtenDefinitions(assembly, selected);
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
    const groups = api.writtenDefinitions(assembly, selected);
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
    const groups = api.writtenDefinitions(assembly, selected);
    const offset = groups[0] + 1;
    const owners = rows.filter(b => b.definition.name === "constructor").map(b => b.definition.owner.position);
    const stacks = rows.filter(b => b.definition.name === "count");
    assert.equal(stacks.length, 2);
    assert.equal(owners.length, 6);
    assert.equal(new Set(owners.map(i => groups[offset + i])).size, 3);
    const [a, b] = stacks.map(row => offset + row.definition.owner.position);
    assert.equal(groups[a], groups[b]);
    const [first, second] = stacks.map(row => api.originalTypes(assembly, selected, row.number));
    for (const i of [1, 4]) {
        assert.ok(Number.isInteger(first[i + 1]));
        assert.equal(first[i + 1], second[i + 1]);
        assert.notEqual(first[i], second[i]);
        assert.equal(groups[offset + first[i]], groups[offset + second[i]]);
        assert.ok([first[i], second[i]].includes(groups[offset + first[i]]));
    }
    for (const type of owners) {
        assert.ok(owners.includes(groups[offset + type]));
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
    const groups = api.writtenDefinitions(assembly, selected);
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
    const groups = api.writtenDefinitions(assembly, selected);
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
    const base = api.writtenDefinitions(assembly, selected);
    for (const group of [constructors, makers, counters]) {
        assert.equal(group.length, 2);
        const [a, b] = group.map(i => i + 1);
        assert.equal(base[a], base[b], "equivalent " + rows.find(row => row.number === a - 1).definition.name);
        assert.ok(group.includes(base[a]));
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
    const groups = api.writtenDefinitions(assembly, selected);
    const rows = api
        .readings(assembly, selected)
        .map(({ number, device }) => api.readingBody(selected, number, device));
    for (const name of ["first", "at", "size"]) {
        const pair = rows.filter(b => b.definition.name === name);
        assert.equal(pair.length, 2, name);
        const [a, b] = pair.map(body => groups[body.number + 1]);
        assert.equal(a, b, name);
        for (const row of pair) {
            assert.deepEqual(api.factPaths(assembly, selected, row.number, 1), name === "size" ? [0] : [], name);
        }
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
    const groups = api.writtenDefinitions(assembly, selected);
    const rows = api
        .readings(assembly, selected)
        .map(({ number, device }) => api.readingBody(selected, number, device));
    for (const name of ["pop", "exchange", "sum", "constructor", "room"]) {
        const pair = rows.filter(b => b.definition.name === name);
        assert.equal(pair.length, 2, name);
        const [a, b] = pair.map(row => row.number);
        assert.equal(groups[a + 1], groups[b + 1], name);
        assert.ok([a, b].includes(groups[a + 1]), name);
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
    const groups = api.writtenDefinitions(assembly, selected);
    for (const name of ["ask", "handle", "askEcho"]) {
        const pair = rows.filter(row => row.definition.name === name);
        assert.equal(pair.length, 2, name);
        const observed = pair.map(item => {
            assert.equal(item.signature.fails, name !== "handle", name);
            return api.requirementEffects(assembly, selected, item.number);
        });
        // Compare the declared range, the joined invocation and the individual application.
        // A handler changes the caller's outward failure, never the member at this site.
        const member = name !== "askEcho";
        assert.deepEqual(
            observed.sort(),
            [
                [member, member, false],
                [member, member, member],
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
    const groups = api.writtenDefinitions(assembly, selected);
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
    const groups = api.writtenDefinitions(assembly, selected);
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
