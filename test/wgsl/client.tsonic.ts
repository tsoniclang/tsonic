import { faultBounds } from "@types/domains/operators";
import { zeros } from "@base/identity/uint32-vector";
import { KernelPlan } from "@program/rows/kernel-checks";
import { Id } from "@base/identity/id";
import { Origin, roleWritten } from "@core/storage/origin";
import { is, type mut, type uint32 } from "@platform/core";
import { type List, appendRow, createList, rowAt, rowCount } from "@platform/list";
import type { Node } from "@syntax/nodes/node";
import { kindInt8, kindUInt16, kindUInt64 } from "@types/domains/domains";
import { Faults } from "@wgsl/faults";
import { translate } from "@wgsl/index";
import { aligned, bytes } from "@wgsl/layout";
import { Binding, compatible, endOffset, grid, regions, Shape, View } from "@wgsl/memory";
import { bits, literal, scalar } from "@wgsl/numbers";
import { print } from "@wgsl/print";
import { Invalid, Link, Profile, type Validator } from "@wgsl/profile";
import type { Request } from "@wgsl/selection";
import { Definition, Location, Restriction, Statement, Tree } from "@wgsl/tree";

function equal(value: uint32 | null, expected: uint32): boolean {
    return value !== null && value === expected;
}

export function limits(): boolean {
    return equal(aligned(1, 4), 4) && equal(aligned(4, 4), 4) && aligned(0, 0) === null
        && aligned(0xffff_ffff, 4) === null && bytes(8, 0x2000_0000) === null
        && equal(bytes(1, 0xffff_ffff), 0xffff_ffff) && equal(bytes(8, 0), 0)
        && equal(endOffset(2, 3, 4, 20), 20) && endOffset(2, 3, 4, 19) === null
        && endOffset(0xffff_ffff, 1, 1, 0xffff_ffff) === null;
}

export function aliases(): boolean {
    let views = createList<View>();
    appendRow(views, new View(1, 3, 0, 2, true));
    appendRow(views, new View(1, 3, 2, 4, false));
    appendRow(views, new View(1, 3, 1, 1, false));
    appendRow(views, new View(1, 4, 0, 4, false));
    if (!compatible(1, views) || compatible(2, views)) return false;
    appendRow(views, new View(1, 3, 1, 2, false));
    return !compatible(1, views);
}

export function ranges(): boolean {
    const origin = new Origin(new Id<Node>(1), roleWritten);
    const at = new Location(2, 3, origin);
    let tree = new Tree(2);
    tree.line(null, "//");
    tree.add(new Statement(at, new Definition(6, "//é")));
    const result = print(tree, 8);
    if (is<Restriction>(result) || result.length !== 8) return false;
    const linked = result.native(6);
    if (linked === null || linked.link !== 6 || linked.offset !== 3) return false;
    const last = result.locate(7);
    if (last === null || last.operation !== 3 || result.locate(2) !== null || result.locate(8) !== null) return false;
    return is<Restriction>(print(tree, 7));
}

export function notes(): boolean {
    const at = new Location(0, 0, new Origin(new Id<Node>(0), roleWritten));
    let faults = new Faults();
    let tree = new Tree(1);
    faults.note(tree, at, faultBounds);
    if (rowCount(faults.sites) !== 1 || tree.failure !== null) return false;
    const bounds = rowAt(faults.sites, 0);
    if (bounds.message !== faultBounds.text) return false;
    faults.literal(tree, at, "bounds");
    const literal = rowAt(faults.sites, 1);
    const fault = literal.kind;
    return tree.failure !== null && fault !== null && fault.label === "Throw" && literal.message === "bounds"
        && faults.register(at, null) === 3;
}

export function lanes(): boolean {
    const signed = literal(kindInt8, 255, 0);
    const wide = scalar(kindUInt64);
    return wide !== null && wide === "u64" && signed !== null && bits(kindUInt16) === 16
        && signed === "(((bitcast<i32>(255u)) << 24u) >> 24u)"
        && new Binding(1, 2, "outbox", 4, true).declaration()
            === "@group(1) @binding(2) var<storage, read_write> outbox: array<atomic<u32>>;";
}

export function links(): boolean {
    let profile = new Profile(64, 0, 1);
    appendRow(profile.links, new Link(1, "first", "", ""));
    appendRow(profile.excluded, "waves");
    if (profile.resolve(0, 0, 1) === null || profile.supports("waves")) return false;
    appendRow(profile.links, new Link(1, "second", "", ""));
    return profile.resolve(0, 0, 1) === null && profile.resolve(0, 0, 2) === null;
}

class Reject implements Validator {
    validate(this: mut<Reject>, source: string, _requirements: List<string>): Invalid | null {
        return new Invalid(0, source);
    }
}

export function refuses(request: Request): boolean {
    let validator = new Reject();
    return is<Restriction>(translate(request, validator));
}

export function packed(): boolean {
    let views = createList<View>();
    appendRow(views, new View(1, 2, 258, 260, false));
    appendRow(views, new View(1, 2, 256, 258, true));
    const result = regions(1, views, 256, 4);
    if (result === null || rowCount(result) !== 1) return false;
    const first = rowAt(result, 0);
    return first.offset === 256 && first.length === 4 && first.writable;
}

export function dispatch(): boolean {
    const shape = new Shape(10, 5, 1);
    const limit = new Shape(8, 4, 1);
    const plan = grid(shape, limit);
    if (plan === null) return false;
    return plan.threads.x === 2 && plan.threads.y === 1 && plan.groups.x === 5
        && plan.valid(shape, limit, 2) && !plan.valid(shape, limit, 1);
}

export function guards(): boolean {
    let plan = new KernelPlan();
    plan.query("outer", 0);
    const inner = plan.guard(0, "outer", true);
    if (inner === null) return false;
    plan.query("nested", inner);
    let answers = zeros(2);
    if (!equal(plan.question(answers), 0)) return false;
    answers.replace(0, 2);
    if (plan.question(answers) !== null || plan.enabled(answers, inner)) return false;
    answers.replace(0, 1);
    return equal(plan.question(answers), 1) && plan.enabled(answers, inner)
        && plan.guard(inner, "outer", false) === null;
}
