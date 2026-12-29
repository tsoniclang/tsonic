import type { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Origin } from "@core/storage/origin";
import type { OperationId } from "@core/operations/operation";
import { Error, type mut, type uint32 } from "@platform/core";
import { createList, type List, rowAt, rowCount } from "@platform/list";
import type { PassingMode, TypeId } from "@types/rows/type-rows";
import type { Program } from "@program/rows/program";
import type { Expression } from "../../tree/expression.js";

// The current host specialization and the names of one device variant in this module.
export class KernelOutput {
    hosts: Uint32Vector;
    host: uint32 | null;
    launch: uint32 | null;
    device: uint32 | null;
    provider: string;
    position: Id<Expression> | null;
    routines: PairIndex;
    forms: PairIndex;
    // Output types that need a register carrier when a closure captures them.
    private packed: PairIndex;
    fixed: PairIndex;
    submissions: PairIndex;
    answers: Uint32Vector;
    places: PairIndex;
    bounds: PairIndex;
    origins: List<Origin>;
    messages: List<string>;
    private roots: PairIndex;
    private allocations: PairIndex;

    constructor(program: Program) {
        this.hosts = zeros(rowCount(program.kernels.hosts));
        this.host = null;
        this.launch = null;
        this.device = null;
        this.position = null;
        this.provider = "";
        this.routines = new PairIndex();
        this.forms = new PairIndex();
        this.packed = new PairIndex();
        this.fixed = new PairIndex();
        this.submissions = new PairIndex();
        this.places = new PairIndex();
        this.bounds = new PairIndex();
        this.origins = createList<Origin>();
        this.messages = createList<string>();
        this.answers = zeros(0);
        this.roots = new PairIndex();
        this.allocations = new PairIndex();
        for (let i: uint32 = 0; i < rowCount(program.kernels.hosts); i += 1) {
            const row = rowAt(program.kernels.hosts, i);
            if (row.bindings === 0) {
                this.roots.insert(row.body, 0, i);
            }
        }
    }

    // One scratch identity for the original method call and the allocation within its helper.
    allocation(this: mut<KernelOutput>, method: Origin | null, origin: Origin): uint32 {
        const caller: uint32 = method === null ? 0 : method.node.position + 1;
        const site = origin.node.position;
        const known = this.allocations.lookup(caller, site);
        if (known !== null) {
            return known;
        }
        const next = this.allocations.count() + 1;
        this.allocations.insert(caller, site, next);
        return next;
    }

    markPacked(this: mut<KernelOutput>, type: uint32): void {
        this.packed.insert(type, 0, 1);
    }
    needsPacking(type: uint32): boolean {
        return this.packed.lookup(type, 0) !== null;
    }

    // A projected register value already contains the device address. Its read loan needs no address of a register.
    registerRead(type: TypeId, content: PassingMode): boolean {
        if (this.device === null || !content.read()) {
            return false;
        }
        const form = this.forms.lookup(type.position, 0);
        return form !== null && !this.needsPacking(form);
    }

    variant(this: mut<KernelOutput>): void {
        this.routines = new PairIndex();
        this.bounds = new PairIndex();
        this.places = new PairIndex();
        this.origins = createList<Origin>();
        this.messages = createList<string>();
    }

    selected(program: Program, body: uint32, id: OperationId): uint32 | null {
        const host = this.host ?? this.roots.lookup(body, 0);
        if (host === null) {
            return null;
        }
        return rowAt(program.kernels.hosts, host).calls.lookup(id.position, 0);
    }

    submission(program: Program, body: uint32, id: OperationId, input: uint32): uint32 | null {
        const host = this.host ?? this.roots.lookup(body, 0);
        if (host === null) {
            return null;
        }
        for (let i: uint32 = 0; i < rowCount(program.kernels.launches); i += 1) {
            const launch = rowAt(program.kernels.launches, i);
            if (launch.host === host && launch.operation.same(id) && launch.input === input) {
                return i;
            }
        }
        return null;
    }

    at(): Id<Expression> {
        if (this.position === null) {
            throw new Error("A device call without its position");
        }
        return this.position;
    }

    answer(program: Program, feature: string): boolean {
        if (this.launch === null) {
            throw new Error("A device test without a launch");
        }
        const launch = rowAt(program.kernels.launches, this.launch);
        const answer = launch.plan.answer(this.answers, feature);
        if (answer === null) {
            throw new Error("A device test that the program did not request");
        }
        return answer;
    }
}
