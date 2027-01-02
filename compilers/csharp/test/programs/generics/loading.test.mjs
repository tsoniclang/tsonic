import assert from "node:assert/strict";
import test from "node:test";
import { run } from "../../support/generated-program.mjs";

const struct = (code, name) => {
    const start = code.search(new RegExp(`internal struct ${name}\\b`));
    assert.notEqual(start, -1, name);
    return code.slice(start, code.indexOf("\n}", start));
};
const boxed = (code, name) => struct(code, name).includes("StrongBox<Storage>");

test("a class with a list or a map of itself keeps its fields inline", () => {
    const code = run(`import { Map } from "common:collections";
class Tree { n: int32; children: Tree[]; constructor(n: int32) { this.n = n; this.children = []; } }
class Names { inner: Map<string, Tree>; constructor() { this.inner = new Map<string, Tree>(); } }
export function main(): void {
    let root = new Tree(1);
    root.children.push(new Tree(2));
    root.children[0].children.push(new Tree(3));
    let names = new Names();
    names.inner.set("root", move(root));
    const found = names.inner.get("root");
    if (found === null || found.children[0].children[0].n !== 3) throw new Error("tree");
}`);
    assert.equal(boxed(code, "Tree"), false);
    assert.equal(boxed(code, "Names"), false);
});

test("two classes with lists of each other need one box", () => {
    const code = run(`class Node { n: int32; edges: Edge[]; constructor(n: int32) { this.n = n; this.edges = []; } }
class Edge { weight: int32; nodes: Node[]; constructor(weight: int32) { this.weight = weight; this.nodes = []; } }
export function main(): void {
    let node = new Node(1);
    let edge = new Edge(5);
    edge.nodes.push(new Node(7));
    node.edges.push(move(edge));
    if (node.edges[0].nodes[0].n + node.edges[0].weight !== 12) throw new Error("graph");
}`);
    assert.equal(Number(boxed(code, "Node")) + Number(boxed(code, "Edge")), 1);
});

test("the values of a settings file box their own classes and not the map", () => {
    const code = run(`import { Map } from "common:collections";
class Text { text: string; constructor(text: owned<string>) { this.text = text; } }
class List { items: Value[]; constructor(items: owned<Value[]>) { this.items = move(items); } }
class Entries { fields: Map<string, Value>; constructor() { this.fields = new Map<string, Value>(); } }
type Value = Text | List | Entries;
function depth(value: Value): int32 {
    if (is<List>(value)) { return value.items.len() === 0 ? 1 : 1 + depth(value.items[0]); }
    if (is<Entries>(value)) {
        const inner = value.fields.get("inner");
        return inner === null ? 1 : 1 + depth(inner);
    }
    return 1;
}
export function main(): void {
    let fields = new Entries();
    fields.fields.set("inner", new Text("end"));
    const all: Value = new List([move(fields)]);
    if (depth(all) !== 3) throw new Error("depth");
    let other = new Map<string, int32>();
    other.set("a", 1);
    if (other.len() !== 1) throw new Error("other");
}`);
    assert.equal(boxed(code, "List"), true);
    assert.equal(boxed(code, "Entries"), true);
    assert.doesNotMatch(code, /internal struct Map<[^{]*\{\s*private struct Storage/);
});

test("a union with a list of itself loads", () => {
    run(`class Group { items: Item[]; constructor(items: owned<Item[]>) { this.items = move(items); } }
type Item = string | Group;
function count(item: Item): int32 {
    if (is<string>(item)) { return 1; }
    let sum: int32 = 0;
    for (const part of item.items) { sum += count(part); }
    return sum;
}
export function main(): void {
    const item: Item = new Group(["a", new Group(["b", "c"])]);
    if (count(item) !== 3) throw new Error("count");
}`);
});

test("a generic class whose parts reach it again has one placement for all applications", () => {
    run(`class Tree<T> { value: T; rest: Forest<T>; constructor(value: owned<T>) { this.value = move(value); this.rest = new Forest<T>(); } }
class Forest<T> { trees: Tree<T>[]; constructor() { this.trees = []; } }
export function main(): void {
    let a = new Tree<int32>(1);
    a.rest.trees.push(new Tree<int32>(2));
    let b = new Tree<string>("x");
    b.rest.trees.push(new Tree<string>("y"));
    if (a.rest.trees[0].value !== 2 || b.rest.trees[0].value !== "y") throw new Error("forest");
}`);
});

test("only a parameter without storage that closes a group is left out", () => {
    const code = run(`class Key<Row> { index: uint32; constructor(index: uint32) { this.index = index; } }
class Edge { next: Key<Row>; constructor(next: owned<Key<Row>>) { this.next = move(next); } }
class Row { edge: Edge; constructor(edge: owned<Edge>) { this.edge = move(edge); } }
class Id<Part> { index: uint32; constructor(index: uint32) { this.index = index; } }
class Part { next: Id<Part>; constructor(next: owned<Id<Part>>) { this.next = move(next); } }
export function main(): void {
    const row = new Row(new Edge(new Key<Row>(4)));
    const part = new Part(new Id<Part>(5));
    if (row.edge.next.index + part.next.index !== 9) throw new Error("keys");
}`);
    assert.match(code, /internal struct Key\s*\{/);
    assert.match(code, /internal struct Id<Part>\s*\{/);
});
