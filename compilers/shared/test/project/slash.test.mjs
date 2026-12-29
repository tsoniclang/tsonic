import assert from "node:assert/strict";
import { test } from "node:test";
import * as api from "@tsonic/host";

const factory = `
    import { uint32 } from "lang:numbers";
    type Failure = { flags: boolean, offset: uint32, reason: string };
    type Parsed = { value: string, error: null } | { value: null, error: Failure };
    export function parse(text: string, flags: string): Parsed { return { value: text, error: null }; }
`;

function add(project, owner, path, source) {
    api.addModule(project, owner, path, Buffer.from(source));
}

function setting(project, owner, specifier) {
    api.useSlash(
        project,
        owner,
        specifier,
        "literal",
        "cfg/tsonic.json",
        api.settingsSpan(11, 22),
        api.settingsSpan(34, 43),
    );
}

function project(source = 'export function run(): string { return "ok"; }') {
    const p = api.createProject(false);
    api.limitSource(p, 100, 100000, 100000, 100);
    api.limitAnalysis(p, 128, 10000000, 100);
    api.limitEvaluation(p, 10000, 100, 10000);
    api.beginAutoImports(p, "app", "cfg/tsonic.json", 0, 2);
    add(p, "app", "main.ts", source);
    api.addRoot(p, "app", "main.ts");
    return p;
}

function check(p) {
    const result = api.checkSource(p);
    assert.equal(result.issue, null);
    assert.equal(result.limit, null);
    return result;
}

test("a package setting requests only its export and follows an alias through a star without any literal or ambient", () => {
    const p = project();
    setting(p, "app", "pkg:pattern");
    for (let i = 0; i < 2; i++) {
        assert.deepEqual(
            api.wantedModules(p).rows.map(r => [r.instance, r.module, r.start, r.end, r.specifier, r.path, r.names]),
            [["app", "cfg/tsonic.json", 11, 22, "pkg:pattern", null, ["literal"]]],
        );
    }
    add(p, "patterns", "outer.ts", 'export * from "./inner";');
    add(p, "patterns", "inner.ts", 'export { parse as literal } from "./parse";');
    add(p, "patterns", "parse.ts", factory);
    api.mapModule(p, "app", "pkg:pattern", "patterns", "outer.ts");
    assert.deepEqual(api.wantedModules(p).rows, []);
    const result = check(p);
    assert.deepEqual(result.diagnostics, []);
    assert.ok(result.assembly?.program);
});

test("relative factory paths resolve at the setting and do not introduce an ambient callable", () => {
    const p = project('export function run(): void { literal("a", ""); }');
    setting(p, "app", "./parse");
    assert.deepEqual(
        api.wantedModules(p).rows.map(r => [r.path, r.names]),
        [["cfg/parse.ts", ["literal"]]],
    );
    add(p, "app", "cfg/parse.ts", factory.replace("function parse", "function literal"));
    assert.deepEqual(
        check(p).diagnostics.map(d => [d.code, d.site.module]),
        [["BIND04", "main.ts"]],
    );
});

test("only reached owners request a factory, once per owner including a transitive dependency", () => {
    const p = project();
    setting(p, "app", "pattern:root");
    add(p, "unused", "spare.ts", "");
    setting(p, "unused", "pattern:unreachable");
    add(p, "tools", "factory.ts", factory.replace("function parse", "function literal"));
    setting(p, "tools", "pattern:tools");
    api.mapModule(p, "app", "pattern:root", "tools", "factory.ts");
    const rows = api.wantedModules(p).rows;
    assert.deepEqual(
        rows.map(r => [r.instance, r.specifier, r.names]),
        [["tools", "pattern:tools", ["literal"]]],
    );
});

test("unresolved module and missing or type-only factory point at distinct setting values", () => {
    for (const [source, code, start, end] of [
        [null, "LINK07", 11, 22],
        ["export function other(): void {}", "LINK03", 34, 43],
        ["export type literal = string;", "LINK03", 34, 43],
    ]) {
        const p = project();
        setting(p, "app", "pkg:pattern");
        if (source !== null) {
            add(p, "patterns", "pattern.ts", source);
            api.mapModule(p, "app", "pkg:pattern", "patterns", "pattern.ts");
        }
        const result = check(p);
        assert.deepEqual(
            result.diagnostics.map(d => [d.code, d.site.module, d.site.start, d.site.end, d.site.line, d.site.column]),
            [[code, "cfg/tsonic.json", start, end, null, null]],
        );
    }
});

const launch = `
    import {once} from "lang:ownership";
    export function launch(main: owned<once<() => void>>): void {}
    export function launch(main: owned<once<() => Task<void>>>): void {}
`;

test("private launch wrappers use their registered export alongside a package factory", () => {
    for (const application of [false, true]) {
        const p = api.createProject(application);
        api.limitSource(p, 100, 1000000, 100000, 100);
        api.limitAnalysis(p, 128, 100000000, 100);
        api.limitEvaluation(p, 10000, 100, 10000);
        api.beginAutoImports(p, "app", "cfg/tsonic.json", 0, 2);
        setting(p, "app", "./parse");
        add(p, "app", "cfg/parse.ts", factory.replace("function parse", "function literal"));
        add(p, "app", "main.ts", "export function main():void{}");
        api.addRoot(p, "app", "main.ts");
        add(p, "driver", "entry.ts", 'export { launch as drive } from "./work";');
        add(p, "driver", "work.ts", launch);
        api.addDriver(p, "launch", "driver", "entry.ts", "drive");
        assert.deepEqual(api.wantedModules(p).rows, []);
        const result = check(p);
        assert.deepEqual(result.diagnostics, []);
        assert.ok(result.assembly?.program);
    }
});

test("a repeated driver slot and an unknown driver slot are refused on admission", () => {
    for (const slots of [["launch", "launch"], ["suspend"]]) {
        const p = project();
        add(p, "driver", "entry.ts", launch);
        for (const slot of slots) {
            api.addDriver(p, slot, "driver", "entry.ts", "launch");
        }
        const result = api.checkSource(p);
        assert.equal(result.assembly, null);
        assert.equal(result.issue?.field, "driver");
    }
});

test("each installation supplies its own factory with its first modules, even in later rounds", () => {
    const p = project('import { word } from "words:first"; export function run():string { return word(); }');
    const requests = () => api.wantedModules(p).rows.map(r => [r.instance, r.specifier, r.path, r.names]);
    assert.deepEqual(requests(), [["app", "words:first", null, ["word"]]]);
    setting(p, "copy-one", "./grammar");
    add(
        p,
        "copy-one",
        "first.ts",
        `
        import { other } from "words:second";
        export function word():string { return /first/ + other(); }
    `,
    );
    api.mapModule(p, "app", "words:first", "copy-one", "first.ts");
    const first = [
        ["copy-one", "./grammar", "cfg/grammar.ts", ["literal"]],
        ["copy-one", "words:second", null, ["other"]],
    ];
    assert.deepEqual(requests(), first);
    assert.deepEqual(requests(), first);
    add(p, "copy-one", "cfg/grammar.ts", factory.replace("function parse", "function literal"));
    add(p, "copy-two", "second.ts", "export function other():string { return /second/; }");
    setting(p, "copy-two", "./grammar");
    api.mapModule(p, "copy-one", "words:second", "copy-two", "second.ts");
    assert.deepEqual(requests(), [["copy-two", "./grammar", "cfg/grammar.ts", ["literal"]]]);
    add(p, "copy-two", "cfg/grammar.ts", factory.replace("function parse", "function literal"));
    assert.deepEqual(requests(), []);
    const result = check(p);
    assert.deepEqual(result.diagnostics, []);
    assert.ok(result.assembly?.program);
});

test("a setting supplied in the closing round is checked and a later settings-path collision is refused", () => {
    for (const collision of [false, true]) {
        const p = project('import { word } from "words:first"; export function run():string { return word(); }');
        api.wantedModules(p);
        setting(p, "words", "./grammar");
        add(p, "words", "first.ts", "export function word():string { return /word/; }");
        add(p, "words", "cfg/grammar.ts", factory.replace("function parse", "function literal"));
        api.mapModule(p, "app", "words:first", "words", "first.ts");
        if (collision) {
            assert.deepEqual(api.wantedModules(p).rows, []);
            add(p, "words", "cfg/tsonic.json", "");
            const { issue } = api.checkSource(p);
            assert.deepEqual([issue.code, issue.instance, issue.module], ["IN04", "words", "cfg/tsonic.json"]);
        } else {
            const result = check(p);
            assert.deepEqual(result.diagnostics, []);
            assert.ok(result.assembly?.program);
        }
    }
});
