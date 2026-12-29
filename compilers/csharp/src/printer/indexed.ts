// Part 11 §3. Representation is selected by storage, independently of each action.
import type { IndexedMethod } from "../tree/operator.js";

export class Indexed {
    clrList: boolean;
    array: boolean;
    fixed: boolean;
    span: boolean;
    viewItem: string;
    absence: string;
    present: string;
    clone: string;
    policy: string;

    constructor() {
        this.clrList = false;
        this.array = false;
        this.fixed = false;
        this.span = false;
        this.viewItem = "";
        this.absence = "";
        this.present = "";
        this.clone = "";
        this.policy = "";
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

export function listAction(row: IndexedMethod, layout: Indexed, args: string[], site: string): string {
    const target = args[0];
    if (row.name === "Count") {
        return layout.count(target);
    }
    if (row.name === "Exchange") {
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
    if (row.name === "Clear") {
        return target + ".Clear(" + layout.policy + ")";
    }
    if (row.name === "Add") {
        return target + ".Add(" + args[1] + ")";
    }
    if (row.name === "Insert") {
        const index = layout.clrList ? "(int)" + args[1] : args[1];
        return target + ".Insert(" + index + ", " + args[2] + ")";
    }
    if (row.name === "Append" || row.name === "AppendOwned") {
        return append(layout, args, row.name === "AppendOwned");
    }
    if (row.name === "Pop") {
        return pop(layout, target);
    }
    if (row.name === "Remove") {
        const tail = args[1] + ", " + site + ")";
        if (layout.clrList) {
            return runtime + "ListOps.Remove(" + target + ", " + tail;
        }
        return target + ".Remove(" + tail;
    }
    if (row.name === "Reserve") {
        const count = runtime + "Capacity.Length((ulong)" + layout.count(target) + " + " + args[1] + ")";
        if (layout.clrList) {
            return target + ".EnsureCapacity(" + count + ")";
        }
        return target + ".Reserve((uint)" + count + ")";
    }
    if (row.name !== "ResizeFrom") {
        throw new Error("Missing list action");
    }
    if (!layout.clrList) {
        if (row.clone !== null && layout.clone.isEmpty()) {
            throw new Error("Missing closed resize clone");
        }
        const clone = row.clone === null ? "null" : layout.clone;
        const suffix = layout.policy.isEmpty() ? "" : ", " + layout.policy;
        return target + ".ResizeFrom(" + args[1] + ", " + args[2] + ", " + clone + suffix + ")";
    }
    if (row.clone !== null) {
        throw new Error("Selected clone requires a policy list");
    }
    return runtime + "ListOps.Resize(" + target + ", " + args[1] + ", " + args[2] + ")";
}

export function sliceAction(row: IndexedMethod, layout: Indexed, args: string[], site: string): string {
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
        source += row.name === "ReadPart" ? ".ReadPart()" : ".Part()";
    }
    if (args.len() === 1) {
        return source + ".Part()";
    }
    const end = args.len() === 3 ? args[2] + ", " : "";
    return source + ".Part(" + args[1] + ", " + end + site + ")";
}
