import { application } from "../support/project.mjs";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

function run(source) {
    const cwd = mkdtempSync(join(tmpdir(), "csharp owners "));
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(join(cwd, "src/main.ts"), source);
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd });
    execFileSync("dotnet", ["run", "--project", "Example.csproj"], { cwd, timeout: 30000 });
}

test("release a nullable chain of native owners without recursive calls", () => {
    run(`@reference class Node {
    next: Node | null;
    n: int32;
    constructor(next: owned<Node | null>, n: int32) { this.next = move(next); this.n = n; }
}
export function main(): void {
    let head: Node | null = null;
    for (let i: int32 = 0; i < 300000; i += 1) head = new Node(move(head), i);
    while (head === null || head.n !== 299999) {}
}
`);
});

test("a hook runs before a child and a sibling remains live after descending", () => {
    run(`class Mark {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<Mark>): void { while (this.n < 0) {} }
}
@reference class Chain {
    mark: Mark;
    next: Chain | null;
    constructor(child: owned<Chain | null>) { this.mark = new Mark(-1); this.next = move(child); }
    @drop end(this: mut<Chain>): void { this.mark.n = 1; }
}
export function main(): void {
    let head: Chain | null = null;
    for (let i: int32 = 0; i < 150000; i += 1) head = new Chain(move(head));
}
`);
});
