import { move, Error, type mut, type uint32 } from "@platform/core";
import { appendRow, rowCount, createList, type List, rowAt } from "@platform/list";
import { PairIndex } from "@base/identity/pair-index";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { SourceSite, Program } from "@program/rows/program";
import type { PassingMode, TypeId } from "@types/rows/type-rows";

export class KernelOutput {
    hosts: PairIndex;
    submissions: PairIndex;
    providers: PairIndex;
    forms: PairIndex;
    fixed: PairIndex;
    private packed: PairIndex;
    constructor() {
        this.hosts = new PairIndex();
        this.submissions = new PairIndex();
        this.providers = new PairIndex();
        this.forms = new PairIndex();
        this.fixed = new PairIndex();
        this.packed = new PairIndex();
    }
    markPacked(this: mut<KernelOutput>, type: uint32): void {
        this.packed.insert(type, 0, 1);
    }
    needsPacking(type: uint32): boolean {
        return this.packed.lookup(type, 0) !== null;
    }

    // A projected register value already contains the device address. Its read loan needs no address of a register.
    registerRead(type: TypeId, content: PassingMode): boolean {
        if (!content.read()) {
            return false;
        }
        const form = this.forms.lookup(type.position, 0);
        return form !== null && !this.needsPacking(form);
    }
}
export class DeviceVariant {
    readonly launch: uint32;
    readonly provider: string;
    readonly answers: Uint32Vector;
    routines: PairIndex;
    origins: List<SourceSite>;
    messages: List<string>;
    device: boolean;
    private allocations: uint32;
    constructor(launch: uint32, provider: string, answers: Uint32Vector) {
        this.launch = launch;
        this.provider = provider;
        let choices = zeros(answers.count());
        for (let i: uint32 = 0; i < answers.count(); i += 1) {
            choices.replace(i, answers.at(i));
        }
        this.answers = move(choices);
        this.routines = new PairIndex();
        this.origins = createList<SourceSite>();
        this.messages = createList<string>();
        this.device = true;
        this.allocations = 0;
    }
    allocation(this: mut<DeviceVariant>): uint32 {
        this.allocations += 1;
        return this.allocations;
    }
    place(this: mut<DeviceVariant>, site: SourceSite, message: string): uint32 {
        appendRow(this.origins, site);
        appendRow(this.messages, message);
        return rowCount(this.origins);
    }
    answer(program: Program, feature: string): boolean {
        const launch = rowAt(program.kernels.launches, this.launch);
        const answer = launch.plan.answer(this.answers, feature);
        if (answer === null) {
            throw new Error("Unrequested device feature");
        }
        return answer;
    }
}
