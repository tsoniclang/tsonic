const prelude = `import { record as note, notes, started } from "./boundary";
function* start(): Sequence<int32> { try { yield 1; } finally { throw new Error("close"); } }
class Item {
    id: int32;
    bad: boolean;
    constructor(id: int32, bad: boolean) { this.id = id; this.bad = bad; }
    @drop end(this: mut<Item>): void {
        note(this.id);
        if (this.bad) { const pending = started(start()); }
    }
}`;

function exits(kind, action, depth, caught, bad) {
    const async = kind === "async",
        iterator = kind === "generator";
    const jump = action === "throw" ? 'throw new Error("exit");' : action + ";";
    const pause = async ? "await later();" : iterator ? "yield 1;" : "";
    let body = `const inner = new Item(1, ${bad}); ${pause} ${jump}`;
    const trace = [1];
    for (let i = 0; i < depth; i++) {
        body = `try { ${body} } finally { const f${i} = new Item(${2 + i}, false); }`;
        trace.push(2 + i);
    }
    const fails = bad || action === "throw";
    if (caught) {
        body = `try { ${body} } catch (error) { note(4); }`;
        if (fails) {
            trace.push(4);
        }
    }
    if (action === "continue" || action === "break") {
        body = `for (let i: int32 = 0; i < 1; i += 1) { ${body} }`;
    }
    trace.push(5);
    if (fails && !caught) {
        trace.push(6);
    }
    const drive = iterator ? "for (const n of work()) {}" : async ? "await work();" : "work();";
    const source = `${prelude}
${async ? 'import { later } from "./turn";' : ""}
${async ? "async " : ""}function${iterator ? "*" : ""} work(): ${iterator ? "Sequence<int32>" : async ? "Task<void>" : "void"} {
    const outer = new Item(5, false);
    ${body}
}
export ${async ? "async " : ""}function run(): ${async ? "Task<int32[]>" : "int32[]"} {
    try { ${drive} } catch (error) { note(6); }
    return notes();
}`;
    return {
        name: [kind, action, depth, caught, bad].join(" "),
        source,
        boundary: true,
        turn: async,
        calls: [{ call: "run", gives: trace }],
    };
}

export function* exitCases() {
    for (const async of [false, true]) {
        const call = async ? "await work(finishItem, failFirst);" : "work(finishItem, failFirst);";
        yield {
            name: "throwing ordered end selects outer cleanup on " + (async ? "task" : "ordinary") + " exit",
            boundary: true,
            source: `${prelude}
class Transaction {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @finish end(this: owned<Transaction>): void { note(this.id); }
}
type Owner = Item | Transaction | null;
function make(finishItem: boolean): Owner {
    if (finishItem) return new Transaction(1);
    return new Item(2, false);
}
function step(failFirst: boolean): void {
    note(3);
    if (failFirst) throw new Error("step");
}
${async ? "async " : ""}function work(finishItem: ${async ? "owned<boolean>" : "boolean"}, failFirst: ${async ? "owned<boolean>" : "boolean"}): ${async ? "Task<void>" : "void"} {
    let owner: Owner = make(finishItem);
    try {
        const cursor = started(start());
        if (is<Transaction>(owner)) move(owner).end();
        step(failFirst);
    } finally {}
}
export ${async ? "async " : ""}function run(finishItem: ${async ? "owned<boolean>" : "boolean"}, failFirst: ${async ? "owned<boolean>" : "boolean"}): ${async ? "Task<int32[]>" : "int32[]"} {
    try { ${call} } catch (error) { if (error.message === "close") note(99); }
    return notes();
}`,
            calls: [
                { call: "run", with: [false, false], gives: [3, 2, 99] },
                { call: "run", with: [false, true], gives: [3, 2, 99] },
                { call: "run", with: [true, false], gives: [1, 3, 99] },
                { call: "run", with: [true, true], gives: [1, 3, 99] },
            ],
        };
    }

    for (const kind of ["ordinary", "async", "generator"]) {
        for (const action of ["return", "break", "continue", "throw"]) {
            for (const depth of [1, 2]) {
                for (const caught of [false, true]) {
                    for (const bad of [false, true]) {
                        yield exits(kind, action, depth, caught, bad);
                    }
                }
            }
        }
    }

    // On bounds failure the list still owns the item at the inner catch.
    // On success the discarded result fails during release before that catch.
    yield {
        name: "failed remove versus release of its taken result",
        boundary: true,
        source: `${prelude}
function take(index: uint32): void {
    try {
        let items: Item[] = [new Item(1, true)];
        try { items.remove(index); } catch (error) { note(2); }
        note(3);
    } catch (error) { note(4); }
}
export function run(): int32[] {
    take(1);
    take(0);
    return notes();
}`,
        calls: [{ call: "run", gives: [2, 3, 1, 4, 1, 2, 3] }],
    };

    yield {
        name: "clear releases a failing element before a generator yields",
        boundary: true,
        source: `${prelude}
function* items(): Sequence<int32> {
    const a = new Item(2, false);
    let items: Item[] = [new Item(1, true)];
    items.clear();
    yield 1;
}
export function run(): int32[] {
    try { for (const n of items()) {} } catch (error) { note(3); }
    return notes();
}`,
        calls: [{ call: "run", gives: [1, 2, 3] }],
    };
}
