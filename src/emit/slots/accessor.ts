import { type Expression, type Operand, Invoke, Member, Reference } from "../../tree/expression.js";
import { Assign, Cleanup, End, Line, ReleaseValue, Return, SelectCase, type Statement, Storage, StorageEnd, Try, Unreachable } from "../../tree/statement.js";
import type { Routine } from "../../tree/routine.js";
import type { Tree } from "../../tree/tree.js";

// A counted copy cannot be removed in general. Recognize only a complete
// closed body that loads the payload once and releases its one input.
function readsPayload(row: Routine): boolean {
    if (row.outcome !== null || row.captures.count !== 0 || row.inputs.count !== 1 ||
        row.result.storage() || row.result.address || row.result.view || row.result.borrowed) return false;
    const input = row.inputs[0];
    const owner = row.slots[input];
    if (owner.mode !== "" || owner.type.handle !== "Shared" || owner.type.ownsElements()) return false;
    let result: uint32 | null = null;
    let released = false;
    let returned = false;
    for (const item of row.statements) {
        if (is<Line | Storage | End | Unreachable>(item)) continue;
        // A region may put its input release in a finally after the return.
        // Permit only the selector for that cleanup, never a user branch.
        if (is<Try>(item) && item.reset !== null && item.operation === null && item.handler === null) continue;
        if (is<Cleanup>(item) && item.operation === null) continue;
        if (is<SelectCase>(item) && (!item.test || returned)) continue;
        if (is<StorageEnd>(item)) {
            if (item.slots.count !== 1 || item.slots[0] !== input) return false;
        } else if (is<Assign>(item)) {
            const target: borrow<Reference | null> = item.target;
            if (target === null || target.constant || target.fields.count !== 0) return false;
            if (row.omitted.has(target.slot)) continue;
            const read: borrow<Expression> = item.value;
            if (returned || released || item.bind || item.install || !is<Reference>(read) || read.constant) return false;
            if (result === null) {
                if (read.slot !== input || read.fields.count !== 1 || read.fields[0].name !== "Data") return false;
            } else if (read.slot !== result || read.fields.count !== 0) return false;
            if (read.retain || read.take || read.materialize !== null || read.arm !== null || read.address || read.lend) return false;
            result = target.slot;
        } else if (is<ReleaseValue>(item)) {
            if (result === null || item.place.slot !== input || item.place.fields.count !== 0 ||
                !item.free || item.group !== null || item.hook !== null || item.collect || released) return false;
            released = true;
        } else if (is<Return>(item)) {
            const slot = item.slot;
            if (returned || result === null || slot === null || slot !== result) return false;
            returned = true;
        } else return false;
    }
    return returned && released;
}

// append has already placed the adjacent retain at its checked single take.
function projection(invoke: Expression, methods: Set<uint32>): Reference | null {
    if (!is<Invoke>(invoke) || !invoke.direct || invoke.native || invoke.slot !== null || invoke.callee !== null ||
        invoke.arguments.count !== 1 || !methods.has(invoke.method)) return null;
    const read: borrow<Operand> = invoke.arguments[0];
    if (!is<Reference>(read) || read.constant || read.fields.count !== 1 || read.fields[0].name !== "variable" || !read.retain || read.take || read.address || read.arm !== null ||
        read.materialize !== null || read.lend || read.descriptor) return null;
    let value = new Reference(read.slot);
    for (const field of read.fields) value.fields.add(field);
    value.fields.add(new Member("Data", null));
    return move(value);
}

function combine(row: mut<Statement>, methods: Set<uint32>): void {
    if (!is<Assign>(row) || row.install || row.bind) return;
    const value = projection(row.value, methods);
    if (value !== null) row.value = move(value);
}

function fold(row: mut<Routine>, methods: Set<uint32>): void {
    for (let i: uint32 = 0; i < row.statements.count; i += 1) {
        combine(row.statements[i], methods);
    }
}

export function foldAccessors(tree: mut<Tree>): void {
    let methods = new Set<uint32>();
    for (const row of tree.methods) if (readsPayload(row)) methods.add(row.method);
    for (let i: uint32 = 0; i < tree.methods.count; i += 1) fold(tree.methods[i], methods);
}
