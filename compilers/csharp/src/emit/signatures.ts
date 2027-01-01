import { Id } from "@base/identity/id";
import type { TypeRow } from "@types/rows/type-rows";
import type { Layout } from "../layout/layout.js";
import type { Routine } from "../tree/routine.js";
import { Member, type Tree } from "../tree/tree.js";
import { formHome } from "./types/struct.js";

// A function enters the tree when its signature is final. That of a function with a
// returned reference depends on the functions it calls, so all bodies are written first.
export function enterTree(layout: Layout, tree: mut<Tree>, bodies: owned<Routine[]>): void {
    let rows = move(bodies);
    references(rows);
    homes(layout, tree, rows);
    tree.methods = move(rows);
}

// No reference that a function returns into an array can refer to an input.
function references(rows: mut<Routine[]>): void {
    let calls = new Map<uint32, uint32[]>();
    for (const row of rows) {
        if (!row.result.refReturn.isEmpty()) {
            const reached = row.arrayReturns();
            if (reached !== null) {
                calls.set(row.method, move(reached));
            }
        }
    }
    let proven = new Set<uint32>();
    let changed = true;
    while (changed) {
        changed = false;
        for (const entry of calls) {
            let holds = !proven.contains(entry.key);
            for (const method of entry.value) {
                holds = holds && proven.contains(method);
            }
            if (holds) {
                proven.insert(entry.key);
                changed = true;
            }
        }
    }
    for (let i: uint32 = 0; i < rows.len(); i += 1) {
        if (rows[i].result.refReturn.isEmpty()) {
            continue;
        }
        if (!proven.contains(rows[i].method)) {
            rows[i].explicitReceiver = rows[i].explicitReceiver || rows[i].returnsReceiver;
            continue;
        }
        for (let j: uint32 = 0; j < rows[i].inputs.len(); j += 1) {
            const slot = rows[i].inputs[j];
            if (!rows[i].variables[slot].mode.isEmpty()) {
                rows[i].variables[slot].scoped = true;
            }
        }
    }
}

// A member belongs to the file of its struct, a local function to that of the function around it.
function homes(layout: Layout, tree: mut<Tree>, rows: mut<Routine[]>): void {
    let inner = new Map<uint32, uint32>();
    let pending: uint32[] = [];
    for (let i: uint32 = 0; i < rows.len(); i += 1) {
        if (rows[i].lexical) {
            inner.set(rows[i].method, i);
            continue;
        }
        pending.push(i);
        const receiver = rows[i].receiver;
        if (receiver !== null && !rows[i].explicitReceiver) {
            const type = rows[i].variables[receiver].type;
            const home = formHome(layout.shapes.program, layout.shapes, new Id<TypeRow>(type.closed ?? type.struct()));
            if (home !== null) {
                rows[i].sourceModule = home;
            }
            if (!rows[i].constructs && !rows[i].authored.isEmpty()) {
                tree.members.push(new Member(rows[i].method, type.keyword, rows[i].authored));
            }
        }
        tree.modules.insert(rows[i].sourceModule);
    }
    for (let at: uint32 = 0; at < pending.len(); at += 1) {
        const owner = pending[at];
        for (let j: uint32 = 0; j < rows[owner].nested.len(); j += 1) {
            const index = inner[rows[owner].nested[j]];
            rows[index].sourceModule = rows[owner].sourceModule;
            pending.push(index);
        }
    }
}
