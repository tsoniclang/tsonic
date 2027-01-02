import {
    Declare,
    ForEach,
    For,
    While,
    If,
    Try,
    Switch,
    BlockStatement,
    type Reader,
    type Statement,
} from "./statement.js";
import { suffixed } from "./item.js";
import type { Routine } from "./routine.js";

// Only native braces create a local declaration space. A saved prefix
// can have several block entries. Its first emitted parent owns the name.
class LocalSpace {
    readonly parent: uint32;
    slots: uint32[];
    names: Set<string>;

    constructor(parent: uint32) {
        this.parent = parent;
        this.slots = [];
        this.names = new Set<string>();
    }
}

function claim(spaces: mut<LocalSpace[]>, id: uint32, name: string): boolean {
    let at = id;
    while (true) {
        if (spaces[at].names.contains(name)) {
            return false;
        }
        if (at === 0) {
            return spaces[id].names.insert(name);
        }
        at = spaces[at].parent;
    }
}

function pickLocal(row: Routine, slot: uint32, spaces: mut<LocalSpace[]>, id: uint32): string {
    const stem = row.variables[slot].suggestion;
    const authored = row.variables[slot].fromSource;
    const alternatives: borrow<string[] | null> = row.alternatives.get(slot);
    for (let pass: uint32 = 0; pass < 2; pass += 1) {
        const escaped = pass !== 0;
        if ((!authored && stem.startsWith("@")) === escaped && claim(spaces, id, stem)) {
            return stem;
        }
        if (alternatives !== null) {
            for (const word of alternatives) {
                if (word.startsWith("@") === escaped && claim(spaces, id, word)) {
                    return word;
                }
            }
        }
    }
    for (let n: uint32 = 2; ; n += 1) {
        const next = suffixed(stem, n);
        if (claim(spaces, id, next)) {
            return next;
        }
    }
}

export function localNames(row: Routine, visible: Set<uint32>, reserved: Set<string>): Map<uint32, string> {
    let chosen = new Map<uint32, string>();
    if (visible.len() === 0) {
        return move(chosen);
    }
    let spaces: LocalSpace[] = [];
    spaces.push(new LocalSpace(0));
    let positions = new Map<uint32, uint32>();
    let assigned = new Set<uint32>();
    let queue: uint32[] = [0];
    positions.set(0, 0);
    for (let cursor: uint32 = 0; cursor < queue.len(); cursor += 1) {
        const i = queue[cursor];
        const space = positions[i];
        for (const id of row.blocks[i].nodes) {
            const node: borrow<Statement> = row.statements[id];
            if (is<If>(node)) {
                queue.push(node.yes);
                positions.set(node.yes, spaces.len());
                spaces.push(new LocalSpace(space));
                const other = node.no;
                if (other !== null) {
                    queue.push(other);
                    positions.set(other, spaces.len());
                    spaces.push(new LocalSpace(space));
                }
            } else if (is<While | For | ForEach>(node)) {
                queue.push(node.body);
                positions.set(node.body, spaces.len());
                spaces.push(new LocalSpace(space));
            } else if (is<BlockStatement>(node)) {
                queue.push(node.block);
                positions.set(node.block, space);
            } else if (is<Switch>(node)) {
                const section = spaces.len();
                spaces.push(new LocalSpace(space));
                for (const arm of node.arms) {
                    queue.push(arm.body);
                    positions.set(arm.body, section);
                }
            } else if (is<Try>(node)) {
                let edges: (uint32 | null)[] = [node.body, node.handler, node.finalizer, node.closing];
                const reader: borrow<Reader | null> = node.reader;
                if (reader !== null) {
                    edges.push(reader.continuation);
                }
                for (const target of edges) {
                    if (target !== null) {
                        queue.push(target);
                        positions.set(target, space);
                    }
                }
            } else if (is<Declare>(node) && visible.contains(node.variable) && assigned.insert(node.variable)) {
                spaces[space].slots.push(node.variable);
            }
        }
    }
    for (let i: uint32 = 0; i < row.variables.len(); i += 1) {
        if (visible.contains(i) && !assigned.contains(i)) {
            spaces[0].slots.push(i);
        }
    }
    for (const fixed of reserved) {
        spaces[0].names.insert(fixed);
    }
    for (let i: uint32 = 0; i < spaces.len(); i += 1) {
        for (let pass: uint32 = 0; pass < 2; pass += 1) {
            for (let j: uint32 = 0; j < spaces[i].slots.len(); j += 1) {
                const slot = spaces[i].slots[j];
                if (row.variables[slot].fromSource === (pass === 0)) {
                    chosen.set(slot, pickLocal(row, slot, spaces, i));
                }
            }
        }
    }
    return move(chosen);
}
