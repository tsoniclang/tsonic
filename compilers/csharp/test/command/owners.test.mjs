import { application, moduleSource, sdkTargets } from "../support/project.mjs";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { temporaryDirectory } from "../support/temporary.mjs";
import { join, resolve } from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import test from "node:test";

const supplier = contract => `namespace probe;
public struct Grant : ${contract}
{
    private static int open, ended;
    private int id, uses;
    public static Grant Open(int id) { ++open; return new Grant { id = id }; }
    public static int Balance() => open * 100 + ended;
    public void Use() => ++uses;
    public readonly int Uses() => uses;
    public static void Twice(ref Grant grant) { grant.Use(); grant.Use(); }
    public static int Read(in Grant grant) => grant.uses;
    public static int Keep(Grant grant) { grant.Dispose(); return grant.uses; }
    public void Dispose() 
    {
        if (id == 0) throw new System.InvalidOperationException("vacant");
        ++ended;
        var last = id;
        id = 0;
        if (last == 9) throw new System.InvalidOperationException("end");
    }
}`;

const declarations = `import { attr, native } from "lang:attributes";
import { mut, owned } from "lang:ownership";
import { Grant as NativeGrant } from "./grant.cs";
attr(native({ binds: NativeGrant, category: "owner", release: "platform" }), {
    Use: native({ receiver: { escapes: "no", writes: ["contents", "none"] }, thread: "any", requires: "nothing", fails: false }),
    Uses: native({ receiver: { escapes: "no" }, thread: "any", requires: "nothing", fails: false }),
});
export declare class Grant { Use(this: mut<Grant>): void; Uses(): int32; }
attr(native({ binds: NativeGrant.Open, thread: "any", requires: "nothing", fails: false }));
export declare function open(id: int32): Grant;
attr(native({ binds: NativeGrant.Balance, thread: "any", requires: "nothing", fails: false }));
export declare function balance(): int32;
attr(native({ binds: NativeGrant.Twice, thread: "any", requires: "nothing", fails: false }), { grant: native({ escapes: "no", writes: ["contents", "contents"] }) });
export declare function twice(grant: mut<Grant>): void;
attr(native({ binds: NativeGrant.Read, thread: "any", requires: "nothing", fails: false }), { grant: native({ escapes: "no" }) });
export declare function read(grant: Grant): int32;
attr(native({ binds: NativeGrant.Keep, thread: "any", requires: "nothing", fails: false }));
export declare function keep(grant: owned<Grant>): int32;
`;

const program = `import { mut } from "lang:ownership";
import { balance, Grant, keep, open, read, twice } from "./grant";
class Holder { grant: Grant; constructor(grant: owned<Grant>) { this.grant = move(grant); } }
function check(actual: int32, expected: int32): void { if (actual !== expected) { throw new Error("grant"); } }
function change(grant: mut<Grant>): void { grant.Use(); }
function local(leave: boolean): int32 {
    let grant = open(1);
    grant.Use();
    change(grant);
    if (leave) { return grant.Uses(); }
    twice(grant);
    return read(grant);
}
function field(): int32 {
    let holder = new Holder(open(2));
    twice(holder.grant);
    change(holder.grant);
    return holder.grant.Uses();
}
// The old owner fails at its end. The new one is installed all the same and ends with the local.
function replaced(): void {
    let grant = open(9);
    grant.Use();
    grant = open(5);
    grant.Use();
}
function replacedField(holder: mut<Holder>): void { holder.grant = open(6); }
function refused(run: () => void): void {
    let failed = false;
    try { run(); } catch (error) { failed = true; }
    if (!failed) { throw new Error("missing failure"); }
}
function failing(): void { let grant = open(3); grant.Use(); throw new Error("exit"); }
export function main(): void {
    check(local(true), 2); check(balance(), 101);
    check(local(false), 4); check(balance(), 202);
    check(field(), 3); check(balance(), 303);
    try { failing(); } catch (error) { check(balance(), 404); }
    check(keep(open(4)), 0); check(balance(), 505);
    refused(replaced); check(balance(), 707);
    refused(() => {
        let holder = new Holder(open(9));
        replacedField(holder);
    });
    check(balance(), 909);
}`;

function project(name, contract) {
    const cwd = temporaryDirectory(name);
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), '{"main":"src/main.ts","targets":["csharp"]}');
    writeFileSync(join(cwd, "src/grant.cs"), supplier(contract));
    writeFileSync(join(cwd, "src/grant.ts"), declarations);
    writeFileSync(join(cwd, "src/main.ts"), program);
    const entry = resolve(process.env.TSONIC_CSHARP_COMMAND);
    const result = spawnSync(process.execPath, [entry, "build"], { cwd, encoding: "utf8", timeout: 60000 });
    return { cwd, status: result.status, report: result.stdout + result.stderr };
}

test("a native struct owner stays inline, is lent by reference and ends once on each exit", () => {
    const { cwd, status, report } = project("struct owner ", "global::Tsonic.Native.Owner");
    assert.equal(status, 0, report);
    const text = moduleSource(cwd) + readFileSync(join(cwd, "out/csharp/generated/Types0.cs"), "utf8");
    assert.match(text, /ForeignValue<global::probe\.Grant>/);
    assert.doesNotMatch(text, /Runtime\.Foreign\b|\(global::System\.IDisposable\)/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "--disable-build-servers", ...sdkTargets(cwd)], {
        cwd,
        timeout: 90000,
    });
});

test("a native struct with IDisposable alone is no owner", () => {
    const { status, report } = project("plain struct ", "global::System.IDisposable");
    assert.notEqual(status, 0);
    assert.match(report, /CSHARP_LINK[^\n]*Grant has an end, and its native type does not name Tsonic\.Native\.Owner/);
});
