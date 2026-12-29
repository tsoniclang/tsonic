// Part 11 §3. Representation is selected by storage, independently of each action.
import {
    type ListAction,
    Resize,
    listLen,
    listPush,
    listInsert,
    listAppend,
    listAppendOwned,
    listPop,
    listRemove,
    listSwap,
    listClear,
    listReserve,
    type SliceAction,
    slicePart,
} from "@core/operations/machine";
import type { InstanceId } from "@core/storage/key";

export class Indexed {
    clrList: boolean;
    array: boolean;
    fixed: boolean;
    span: boolean;
    viewItem: string;
    absence: string;
    present: string;
    clones: Map<uint32, string>;

    constructor() {
        this.clrList = false;
        this.array = false;
        this.fixed = false;
        this.span = false;
        this.viewItem = "";
        this.absence = "";
        this.present = "";
        this.clones = new Map<uint32, string>();
    }

    count(value: string): string {
        if (this.clrList) {
            return "(uint)" + value + ".Count";
        }
        if (this.array || this.span) {
            return "(uint)" + value + ".Length";
        }
        return value + ".Count()";
    }

    duplicate(id: InstanceId | null): string {
        if (id === null) {
            return "null";
        }
        const name = this.clones.get(id.position);
        if (name === null || name.isEmpty()) {
            throw new Error("Missing closed resize clone");
        }
        return name;
    }
}

const runtime = "global::Tsonic.Runtime.";

function pop(layout: Indexed, target: string): string {
    if (layout.absence.isEmpty()) {
        throw new Error("Missing selected Pop absence");
    }
    const length = layout.count(target);
    const take = layout.clrList
        ? runtime + "ListOps.Pop(" + target + ")"
        : target + ".RemoveKnown(" + length + " - 1U)";
    const present = layout.present.isEmpty() ? take : layout.present + "(" + take + ")";
    return "(" + length + " == 0U ? " + layout.absence + " : " + present + ")";
}

function append(layout: Indexed, args: string[], owned: boolean): string {
    const method = owned ? "AppendOwned" : "Append";
    const source = args[2];
    const tail = args[1] + ", " + source + ")";
    if (layout.clrList) {
        return runtime + "ListOps." + method + "(" + args[0] + ", " + tail;
    }
    return args[0] + "." + method + "(" + tail;
}

export function listAction(row: ListAction, layout: Indexed, args: string[], site: string): string {
    const target = args[0];
    const action = row.action;
    if (listLen.same(action)) {
        return layout.count(target);
    }
    if (listSwap.same(action)) {
        const tail = args[1] + ", " + args[2] + ", " + site + ")";
        if (layout.clrList) {
            return runtime + "ListOps.Exchange(" + target + ", " + tail;
        }
        if (layout.array) {
            return "global::System.MemoryExtensions.AsSpan(" + target + ").Exchange(" + tail;
        }
        return target + ".Exchange(" + tail;
    }
    if (layout.array || layout.fixed || layout.span) {
        throw new Error("Expected growable storage");
    }
    if (listClear.same(action)) {
        return target + ".Clear()";
    }
    if (listPush.same(action)) {
        return target + ".Add(" + args[1] + ")";
    }
    if (listInsert.same(action)) {
        const index = layout.clrList ? "(int)" + args[1] : args[1];
        return target + ".Insert(" + index + ", " + args[2] + ")";
    }
    if (listAppend.same(action) || listAppendOwned.same(action)) {
        return append(layout, args, listAppendOwned.same(action));
    }
    if (listPop.same(action)) {
        return pop(layout, target);
    }
    if (listRemove.same(action)) {
        const tail = args[1] + ", " + site + ")";
        if (layout.clrList) {
            return runtime + "ListOps.Remove(" + target + ", " + tail;
        }
        return target + ".Remove(" + tail;
    }
    if (listReserve.same(action)) {
        const count = runtime + "Capacity.Length((ulong)" + layout.count(target) + " + " + args[1] + ")";
        if (layout.clrList) {
            return target + ".EnsureCapacity(" + count + ")";
        }
        return target + ".Reserve((uint)" + count + ")";
    }
    if (!is<Resize>(action)) {
        throw new Error("Missing list action");
    }
    if (!layout.clrList) {
        return target + ".ResizeFrom(" + args[1] + ", " + args[2] + ", " + layout.duplicate(action.clone) + ")";
    }
    if (action.clone !== null) {
        throw new Error("Selected clone requires a policy list");
    }
    return runtime + "ListOps.Resize(" + target + ", " + args[1] + ", " + args[2] + ")";
}

export function sliceAction(row: SliceAction, layout: Indexed, args: string[], site: string): string {
    let source = args[0];
    if (layout.clrList) {
        throw new Error("Unstable list projection");
    }
    if (layout.array) {
        if (layout.viewItem.isEmpty()) {
            source = "global::System.MemoryExtensions.AsSpan(" + source + ")";
        } else {
            source = "new Slice<" + layout.viewItem + ">(" + source + ", (uint)" + source + ".Length)";
        }
    }
    if (layout.fixed) {
        source += slicePart.same(row.action) ? ".ReadPart()" : ".Part()";
    }
    if (args.len() === 1) {
        return source + ".Part()";
    }
    const end = args.len() === 3 ? args[2] + ", " : "";
    return source + ".Part(" + args[1] + ", " + end + site + ")";
}
