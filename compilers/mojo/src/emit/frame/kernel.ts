import type { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { SourceSite } from "@program/rows/program";
import type { Invocation } from "@program/targets/control/bodies";
import { Error, type mut, type uint32 } from "@platform/core";
import { createList, type List, rowAt, rowCount } from "@platform/list";
import type { PassingMode, TypeId } from "@types/rows/type-rows";
import type { Program } from "@program/rows/program";
import type { Expression } from "../../tree/expression.js";

// The current host specialization and the names of one device variant in this module.
export class KernelOutput {
    hosts: PairIndex;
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
    origins: List<SourceSite>;
    messages: List<string>;
    providers: PairIndex;
    private allocations: PairIndex;

    constructor() {
        this.hosts = new PairIndex();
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
        this.origins = createList<SourceSite>();
        this.messages = createList<string>();
        this.answers = zeros(0);
        this.providers = new PairIndex();
        this.allocations = new PairIndex();
    }

    allocation(this:mut<KernelOutput>,site:SourceSite):uint32{
        const next=this.allocations.count()+1;
        this.allocations.insert(next,0,next);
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
        this.origins = createList<SourceSite>();
        this.messages = createList<string>();
    }

    routine(call:Invocation):uint32{
        const number=call.device;
        if(number===null){throw new Error("Missing closed device invocation");}
        return number;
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
