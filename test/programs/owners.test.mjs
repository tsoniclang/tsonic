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

test("shared payload, list clear and map replacement run the element hook once", () => {
    run(`class Ticket {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop end(this: mut<Ticket>): void {
        while (this.id === 0) {}
        this.id = 0;
    }
}
export function main(): void {
    let tickets: Ticket[] = [];
    tickets.add(new Ticket(1));
    tickets.add(new Ticket(2));
    let map = new Map<int32, Ticket>();
    map.set(7, tickets.remove(0));
    map.set(7, new Ticket(3));
    const a = new Shared<Ticket>(new Ticket(4));
    const b = copy(a);
    tickets.clear();
    map.clear();
}
`);
});

test("a list of native owners transfers exactly one selected object", () => {
    run(`@reference class Box {
    id: int32;
    constructor(id: int32) { this.id = id; }
}
export function main(): void {
    let items = [new Box(1), new Box(2)];
    const first = items.remove(0);
    while (first.id !== 1 || items[0].id !== 2) {}
}
`);
});

test("recursive lists and maps drain from their last live element", () => {
    run(`class Many { rows: Many[]; constructor() { this.rows = []; } }
class Named {
    rows: Map<int32, Named>;
    constructor() { this.rows = new Map<int32, Named>(); }
}
export function main(): void {
    let many = new Many();
    let named = new Named();
    for (let i: int32 = 0; i < 150000; i += 1) {
        let outer = new Many();
        outer.rows.add(move(many));
        many = move(outer);
        let other = new Named();
        other.rows.set(i, move(named));
        named = move(other);
    }
    while (many.rows.count !== 1 || named.rows.count !== 1) {}
}
`);
});
