import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { load, Project, store, texts } from "./build.mjs";

before(load);

// A library with one module.
function library() {
    const project = new Project();
    return { project, main: project.module("main.ts") };
}
const provider = 'export const calls = [];\nexport function run() { calls.push("run"); }\nexport function other() { calls.push("other"); }\n';

test("types of definitions that nothing reaches are not in the output", () => {
    const make = left => {
        const { project, main } = library();
        if (left) project.leaveTypes();
        project.publish(main, "run", project.function(main, "run", code => { code.call(project.taking(main, "take", project.holder(project.number))); }));
        return project;
    };
    for (const worker of [false, true]) assert.deepEqual(texts(make(true).done(worker)), texts(make(false).done(worker)));
});

test("the interface of the frontend lists the modules and the entries that a selection names", () => {
    const make = () => {
        const { project, main } = library(), other = project.module("other.ts");
        project.entry(main, "run", project.function(main, "run"));
        project.entry(other, "stop", project.function(other, "halt"));
        return project;
    };
    const modules = make().modules();
    assert.deepEqual(modules.map(row => row.module), ["main.ts", "other.ts"]);
    for (const row of modules) assert.deepEqual(Object.keys(row), ["instance", "module", "path"]);
    assert.deepEqual(make().entries(), [{ root: 0, name: "run" }, { root: 1, name: "stop" }]);
});

// R458
test("an application emits its main and selects nothing", () => {
    const start = extra => {
        const { project, main } = library(), run = project.function(main, "main");
        project.main(run);
        project.entry(main, "main", run);
        extra?.(project, main);
        return project;
    };
    const { launcher, exports, files } = start().done();
    assert.equal(launcher, "start.mjs");
    assert.deepEqual(exports, [{ module: "module0.mjs", types: null, name: "main", parameters: [], result: "Direct" }]);
    assert.deepEqual(files.map(file => file.path), ["module0.mjs", "start.mjs"]);
    const refused = "JS_EXPORT Application emission uses the selected main entry";
    assert.equal(start((project, main) => project.choose(main, "main")).refused(), refused);
    assert.equal(start(project => project.chooseEntry(0)).refused(), refused);
});

test("a library needs a selection that its roots export", () => {
    const start = choose => {
        const { project, main } = library(), other = project.module("other.ts");
        project.entry(main, "run", project.function(main, "run"));
        project.function(other, "inner");
        choose?.(project, main, other);
        return project.refused();
    };
    assert.equal(start(), "JS_EXPORT Select concrete exported library entries");
    assert.equal(start((project, main) => project.choose(main, "absent")), "JS_EXPORT Missing concrete function export absent in main.ts");
    assert.equal(start((project, main) => project.choose(main, "run", "absent")), "JS_EXPORT Missing concrete function export absent in main.ts");
    assert.equal(start((project, main, other) => project.choose(other, "inner")), "JS_EXPORT Missing concrete function export inner in other.ts");
    assert.equal(start(project => project.choose(2, "run")), "JS_EXPORT Selected module is not a library root");
    assert.equal(start(project => project.chooseEntry(1)), "JS_EXPORT Entry belongs to another checked program");
});

// R459
test("an exported name must select one function", () => {
    const start = () => {
        const { project, main } = library();
        const [first, second] = [1, 2].map(() => project.entry(main, "size", project.function(main, "size")));
        return { project, main, first, second };
    };
    const several = start();
    several.project.choose(several.main, "size");
    assert.equal(several.project.refused(), "JS_EXPORT Several concrete entries for export size");
    const one = start();
    one.project.chooseEntry(one.second);
    assert.deepEqual(one.project.done().exports.map(row => row.name), ["size"]);
    const both = start();
    both.project.chooseEntry(both.first);
    both.project.chooseEntry(both.second);
    assert.equal(both.project.refused(), "JS_EXPORT Several selected entries export size at main.ts@200");
});

test("the same function under one name is one entry, but can be exported only once", () => {
    const { project, main } = library(), run = project.function(main, "run");
    project.entry(main, "run", run);
    project.publish(main, "run", run);
    assert.equal(project.done().exports.length, 1);
    const twice = library(), again = twice.project.function(twice.main, "run");
    twice.project.publish(twice.main, "run", again);
    twice.project.choose(twice.main, "run");
    assert.equal(twice.project.refused(), "JS_EXPORT Several selected entries export run at main.ts@100");
});

test("nothing is exported to the caller as then", () => {
    const refused = "JS_EXPORT Export then under a different name for safe dynamic import at ";
    const own = library();
    own.project.publish(own.main, "then", own.project.function(own.main, "then"));
    assert.equal(own.project.refused(), refused + "main.ts@100");
    const other = library(), leaf = other.project.module("leaf.ts");
    other.project.publish(other.main, "then", other.project.function(leaf, "other"));
    assert.equal(other.project.refused(), refused + "leaf.ts@100");
    const main = library(), run = main.project.function(main.main, "then");
    main.project.main(run);
    assert.equal(main.project.refused(), refused + "main.ts@100");
});

test("two roots can export the same name", () => {
    const { project, main } = library(), other = project.module("other.ts");
    project.publish(main, "run", project.function(main, "run"));
    project.publish(other, "run", project.function(other, "run"));
    assert.deepEqual(project.done().exports.map(({ module, name }) => module + " " + name), ["module0.mjs run", "module1.mjs run"]);
});

test("the manifest keeps the order of the selection", () => {
    const { project, main } = library();
    for (const name of ["a", "b", "c"]) project.entry(main, name, project.function(main, name));
    project.chooseEntry(2);
    project.choose(main, "a", "b");
    assert.deepEqual(project.done().exports.map(row => row.name), ["c", "a", "b"]);
});

test("only what the selection needs is emitted", () => {
    const { project, main } = library(), unused = project.module("unused.ts"), leaf = project.module("leaf.ts");
    const native = project.module("native.ts"), external = project.external(native, "print");
    const inner = project.function(leaf, "inner");
    project.publish(main, "run", project.function(main, "run", code => code.call(inner)));
    project.entry(main, "show", project.function(main, "show", code => code.external(external)));
    project.function(unused, "nobody");
    const files = texts(project.done());
    assert.deepEqual(Object.keys(files), ["module0.mjs", "module1.mjs"]);
    assert.doesNotMatch(files["module0.mjs"], /show/);
    assert.match(files["module1.mjs"], /function inner/);
});

// Each way in which a body can need the function `needed` of another module. `need` makes it with these inputs.
const file = (project, need) => { const type = project.owner("File"); project.hook(type, need(type)); return type; };
const ways = {
    "a call": (project, code, need) => code.call(need()),
    "a function value": (project, code, need) => code.call(project.taking(0, "take", project.arrow), project.functionValue(need())),
    "a function inside a constant": (project, code, need) => {
        const inner = project.holder(project.arrow), outer = project.holder(inner);
        code.call(project.taking(0, "take", outer), project.aggregate(outer, project.aggregate(inner, project.functionValue(need()))));
    },
    "a function inside an array that is mostly empty": (project, code, need) => {
        const type = project.optional(project.arrow), row = project.row(type, 9);
        const inside = project.aggregate(type, project.functionValue(need()));
        code.call(project.taking(0, "take", row), project.filled(row, 4, inside));
    },
    "a module constant": (project, code, need) => code.read(project.constant(0, "table", project.arrow, project.functionValue(need())), project.arrow),
    "a closure": (project, code, need) => {
        const needed = need();
        code.close(project.closure(0, project.number, inner => inner.call(needed)), code.local(project.number));
    },
    "a release": (project, code, need) => { const type = file(project, need); code.release(code.local(type), type); },
    "a captured owner": (project, code, need) => { const type = file(project, need); code.close(project.closure(0, type), code.local(type)); },
    "an interface member": (project, code, need) => {
        const type = project.owner("File"), seen = project.face();
        code.show(project.shown(type, seen, need(type)), code.local(type), seen);
    },
    "the release of an interface value": (project, code, need) => {
        const type = file(project, need), seen = project.face();
        code.show(project.shown(type, seen, project.taking(0, "draw", type)), code.local(type), seen);
    },
};
for (const [name, use] of Object.entries(ways)) test("a body needs a function through " + name, () => {
    const { project, main } = library(), leaf = project.module("leaf.ts"), need = (...types) => project.taking(leaf, "needed", ...types);
    project.publish(main, "run", project.function(main, "run", code => use(project, code, need)));
    assert.match(texts(project.done())["module1.mjs"], /function needed\((\$1)?\) \{\s*\}\s*export \{ needed \};/);
});

test("a task or an exported owner needs the release hook, a plain local release does not", () => {
    const start = write => {
        const { project, main } = library(), leaf = project.module("leaf.ts"), type = project.owner("File");
        project.hook(type, project.taking(leaf, "close", type));
        write(project, main, type);
        return project.done().files;
    };
    const publish = (project, main, write, task) => project.publish(main, "run", project.function(main, "run", write, task));
    const task = start((project, main, type) => publish(project, main, code => code.output(type), true));
    assert.equal(task.length, 2);
    const owned = start((project, main, type) => publish(project, main, code => code.output(type), false));
    assert.deepEqual(owned.map(file => file.path), ["module0.mjs", "module1.mjs"]);
    assert.match(owned[1].text, /function close\(/);
    const plain = start((project, main, type) => publish(project, main, code => code.release(code.local(type), type, true)));
    assert.deepEqual(plain.map(file => file.path), ["module0.mjs"]);
});

test("functions that call each other in a circle are found once", async () => {
    const { project, main } = library(), leaf = project.module("leaf.ts");
    // The third function is written after the two that call it.
    const second = project.function(leaf, "second", code => code.call(1));
    const first = project.function(main, "first", code => code.call(second));
    project.publish(main, "first", first);
    const output = project.done(), at = await store(output);
    assert.equal(output.files.length, 2);
    assert.equal(typeof (await import(at("module0.mjs"))).first, "function");
});

test("link names keep the names for the caller and get a number if they are taken", async () => {
    const { project, main } = library(), leaf = project.module("leaf.ts");
    const run = project.external(project.module("native.ts"), "run");
    const sizes = [1, 2, 3].map(() => project.function(leaf, "size", code => code.external(run)));
    const then = project.function(leaf, "then", code => code.external(run));
    const constant = project.constant(leaf, "size", project.arrow, project.functionValue(then));
    // The caller gets the last one as `size`, and one with the name that a number would give.
    project.publish(leaf, "size", sizes[2]);
    project.publish(leaf, "size_1", project.function(leaf, "other"));
    project.publish(main, "all", project.function(main, "all", code => {
        for (const needed of [...sizes, then]) code.call(needed);
        code.read(constant, project.arrow);
    }));
    project.link("run");
    const output = project.done(), files = texts(output), exported = files["module1.mjs"].match(/(?<= as |\{ )[\w$]+(?= \};)/g);
    assert.deepEqual(exported, ["size", "size_1", "size_2", "size_3", "then_1", "size_4"]);
    assert.match(files["module0.mjs"], /import \{ size as size_2 \} from "\.\/module1\.mjs"/);
    const at = await store(output, { "provider.mjs": provider });
    (await import(at("module0.mjs"))).all();
    assert.equal((await import(at("../provider.mjs"))).calls.length, 4);
    assert.equal((await import(at("module1.mjs"))).then, undefined);
});

test("a root exports a function of another module again", async () => {
    const { project, main } = library(), leaf = project.module("leaf.ts");
    const inner = project.function(leaf, "inner");
    project.publish(main, "outer", inner);
    project.publish(main, "twice", inner);
    project.publish(leaf, "shown", inner);
    const output = project.done(), files = texts(output), at = await store(output);
    assert.equal(files["module0.mjs"], 'export { shown as outer } from "./module1.mjs";\nexport { shown as twice } from "./module1.mjs";\n');
    const [outer, own] = [await import(at("module0.mjs")), await import(at("module1.mjs"))];
    assert.deepEqual([Object.keys(outer), Object.keys(own)], [["outer", "twice"], ["shown"]]);
    assert.equal(outer.outer, own.shown);
});

test("a function without a body is imported from its native file, and its module has no file", async () => {
    const { project, main } = library(), native = project.module("native.ts");
    const [first, second] = ["print", "open", "none"].map((name, i) => project.external(native, name, { start: 10 * i, change: i === 1 }));
    project.publish(main, "run", project.function(main, "run", code => {
        code.external(second);
        code.external(first);
        code.external(second);
    }));
    // The output does not use these.
    project.link("none", { form: "function" });
    project.link("none");
    project.link("another");
    project.link("print");
    project.link("open", { name: "other" });
    const output = project.done(), at = await store(output, { "provider.mjs": provider });
    assert.deepEqual(output.files.map(file => file.path), ["module0.mjs"]);
    assert.equal(JSON.stringify(output.bindings), JSON.stringify(["open", "print"].map(name => ({ id: name, name, specifier: "../provider.mjs" }))));
    (await import(at("module0.mjs"))).run();
    assert.deepEqual((await import(at("../provider.mjs"))).calls, ["other", "run", "other"]);
});

test("a function of a library is written once in each module that uses it, and its module is imported once", async () => {
    const { project, main } = library(), leaf = project.module("leaf.ts"), native = project.module("native.ts");
    const [print, open, last] = ["print", "open", "last"].map((name, i) => project.external(native, name, { start: 10 * i }));
    const inner = project.function(leaf, "inner", code => { code.external(print); code.external(print); });
    project.publish(main, "run", project.function(main, "run", code => { code.call(inner); code.external(open); code.external(last); }));
    const result = { form: "function", specifier: "../provider.mjs", values: [["same", 0]] };
    project.link("print", result);
    project.link("open", { ...result, access: "member", name: "other" });
    project.link("last", { ...result, access: "named", name: "default" });
    const output = project.done(), files = texts(output);
    assert.equal(files["module0.mjs"].match(/^import .*provider/gm).length, 1);
    assert.equal(files["module1.mjs"].match(/^function print/gm).length, 1);
    const at = await store(output, { "provider.mjs": provider + "const all = () => { calls.push(\"all\"); };\nall.other = other;\nexport default all;\n" });
    (await import(at("module0.mjs"))).run();
    assert.deepEqual((await import(at("../provider.mjs"))).calls, ["run", "run", "other", "all"]);
});

const several = [["same", 0], ["same", 0]];
for (const [name, options, problem] of [
    ["is missing", null, "no link"],
    ["has too many values", { form: "function", values: several }, "a link that does not fit its inputs"],
    ["has no value for the result", { form: "function" }, "a link that does not fit its inputs"],
    ["is for a native file and has a value", { values: [["same", 0]] }, "a link that does not fit its inputs"],
    ["has a conversion without its part", { form: "function", values: [["null", 1]] }, "a link that does not fit its inputs"],
    ["has a conversion with a wrong number of parts", { form: "function", values: [["same", 1], ["same", 0]] }, "a link that does not fit its inputs"],
    ["has a union of what cannot be told apart", { form: "function", values: [["union", 1], ["null", 1], ["same", 0]] }, "a link that does not fit its inputs"],
    ["writes a value and gets none", { form: "write", access: "member", values: several }, "a link that does not fit its inputs"],
    ["is for a library and lends a place", { form: "function", values: several, change: true }, "a link that does not fit its inputs"],
]) test("a link is refused if it " + name, () => {
    const { change = false, ...link } = options ?? {};
    const { project, main } = library(), print = project.external(project.module("native.ts"), "print", { change });
    project.publish(main, "run", project.function(main, "run", code => code.external(print)));
    if (options) project.link("print", link);
    assert.equal(project.refused(), "JS_PROVIDER print has " + problem + " at main.ts@101");
});

test("two links are refused at the first use, also if it is a constant", () => {
    const { project, main } = library(), print = project.external(project.module("native.ts"), "print");
    // The use is a constant, and its place is the operation that reads it.
    const take = project.taking(main, "take", project.arrow);
    project.publish(main, "run", project.function(main, "run", code => code.call(take, project.externalValue(print))));
    project.link("print");
    project.link("print");
    assert.equal(project.refused(), "JS_PROVIDER print has two links at main.ts@201");
});

const largest = 2 ** 29 - 1, own = ["mutex.mjs", "fault.mjs", "shared-worker.mjs"], across = ["mutex-worker.mjs", "fault.mjs"];
for (const [name, type, runtime] of [
    ["a text", project => project.words, own],
    ["a function", project => project.arrow, own],
    ["an interface", project => project.holder(project.face()), own],
    ["a resource", project => project.shared(project.number), own],
    ["a loan", project => project.holder(project.number, true), own],
    ["a class that contains itself", project => project.endless(), own],
    ["too many numbers", project => project.numbers(largest + 1), own],
    ["too many bytes together", project => project.holder(project.holder(project.numbers(largest + 1))), own],
    ["the largest array", project => project.numbers(largest), across],
    ["a number", project => project.holder(project.number), across],
]) test("a mutex with " + name + " is " + (runtime === own ? "an object of its thread" : "in shared memory") + " for a worker", () => {
    const start = seen => {
        const { project, main } = library(), payload = type(project), mutex = project.mutex(payload);
        project.publish(main, "run", project.function(main, "run", code => { if (seen) code.input(mutex); code.lock(payload, true); code.lock(payload); }));
        return project;
    };
    assert.deepEqual(start(true).done(true).runtime, runtime);
    // No code outside can have it, or there is one thread.
    assert.deepEqual(start(false).done(true).runtime, ["mutex.mjs", "fault.mjs"]);
    assert.deepEqual(start(true).done(false).runtime, ["mutex.mjs", "fault.mjs"]);
});

test("the manifest says which parameters are addresses", () => {
    const { project, main } = library(), { number } = project, pixel = project.owner("Pixel");
    project.publish(main, "raise", project.function(main, "raise", code => {
        code.input(number);
        const target = code.input(number, true);
        code.input(pixel, true);
        code.replace(target, number);
    }));
    assert.deepEqual(project.done().exports[0].parameters, ["Direct", "Location", "Direct"]);
});

test("a value is direct if an external function has the same type", () => {
    const { project, main } = library(), print = project.external(project.module("native.ts"), "print");
    const count = project.function(main, "count", code => code.output(project.number)), take = project.taking(main, "take", project.arrow, project.arrow);
    project.publish(main, "count", count);
    project.publish(main, "run", project.function(main, "run", code => code.call(take, project.functionValue(count), project.externalValue(print))));
    project.link("print");
    assert.equal(project.done().exports[0].result, "Direct");
});

test("a diagnostic of emit ends the emission", () => {
    const { project, main } = library(), first = project.owner("File");
    project.hook(first, project.taking(main, "close", first));
    // Every class releases the one inside it.
    let type = first;
    for (let depth = 0; depth < 300; depth += 1) type = project.owns(type);
    // A closure needs the release of its capture. A task hands its result to the caller.
    project.publish(main, "deep", project.function(main, "deep", code => {
        code.close(project.closure(main, type), code.input(type));
    }));
    assert.equal(project.refused(), "JS_LIMIT Types are nested too deep at main.ts@200");
});

for (const worker of [false, true]) test("an application runs" + (worker ? " with worker" : "") + ", with the runtime files it uses", async () => {
    const { project, main } = library(), print = project.external(project.module("native.ts"), "print");
    const report = project.function(main, "report", code => { code.double(code.input(project.number)); code.external(print); });
    project.main(project.function(main, "main", code => {
        code.call(report, project.whole(4));
        if (worker) code.lock(project.number, true);
    }));
    project.link("print");
    const output = project.done(worker);
    assert.deepEqual(output.runtime, ["fault.mjs", ...worker ? ["mutex.mjs"] : []]);
    assert.deepEqual(output.files.map(file => file.path), ["module0.mjs", "start.mjs"]);
    const at = await store(output, { "provider.mjs":
        'import { isMainThread } from "node:worker_threads";\nexport function run() { console.log(isMainThread ? "main" : "worker"); }\n' });
    assert.equal(execFileSync(process.execPath, [fileURLToPath(at("start.mjs"))], { encoding: "utf8", timeout: 15000 }), "main\n");
});

test("the output is the same for the same program", () => {
    const make = () => {
        const { project, main } = library(), leaf = project.module("leaf.ts"), inner = project.function(leaf, "inner");
        project.publish(main, "run", project.function(main, "run", code => code.call(inner)));
        return JSON.stringify(project.done());
    };
    assert.equal(make(), make());
});
