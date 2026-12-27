import type { Id } from "../../../base/identity/id.js";
import { type ImplicitlyCopyable, is, move, type owned, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../platform/list.js";
import type { ModuleId } from "../../../source/project.js";
import { LoanFlow, LoanScope } from "../../loans/flow.js";
import { BodyList } from "../../rows/body-list.js";
import { Entry } from "../../rows/boundary.js";
import type { Program } from "../../rows/program.js";
import { TypeContents } from "../../types/type-contents.js";
import { TypeNames } from "../../types/public-names.js";
import { type Demand, DemandIndex } from "../../rows/demand.js";
import { collectDemand, Context, SelectedKernels } from "./demand.js";

export type { Entry } from "../../rows/boundary.js";
export type { Demand, Subject, Source } from "../../rows/demand.js";
export type { SelectedKernels } from "./demand.js";

export class ById implements ImplicitlyCopyable {
    readonly entry: Id<Entry>;
    constructor(entry: Id<Entry>) { this.entry = entry; }
}

export class ByName implements ImplicitlyCopyable {
    readonly root: ModuleId;
    readonly name: string;
    constructor(root: ModuleId, name: string) {
        this.root = root;
        this.name = name;
    }
}

export type Choice = ById | ByName;

export class SelectionIssue implements ImplicitlyCopyable {
    readonly position: uint32 | null;
    readonly reason: string;

    constructor(position: uint32 | null, reason: string) {
        this.position = position;
        this.reason = reason;
    }
}

export class Selection {
    readonly entries: List<Entry>;
    readonly demand: List<Demand>;
    readonly index: DemandIndex;
    readonly contents: TypeContents;
    readonly bodies: BodyList;
    readonly loans: LoanFlow;
    readonly names: TypeNames;
    readonly kernels: SelectedKernels;
    readonly attributes: List<uint32>;

    constructor(program: Program, entries: owned<List<Entry>>) {
        const bodies = new BodyList(program);
        const contents = new TypeContents(program);
        let kernels = new SelectedKernels();
        let attributes = createList<uint32>();
        const demand = collectDemand(new Context(program, bodies, contents), entries, kernels, attributes);
        this.attributes = move(attributes);
        const index = new DemandIndex(program, bodies, entries, demand);
        this.demand = move(demand);
        this.names = new TypeNames(program, entries);
        this.loans = new LoanFlow(program, new LoanScope(bodies, contents, index));
        this.index = move(index);
        this.kernels = move(kernels);
        this.contents = move(contents);
        this.bodies = move(bodies);
        this.entries = move(entries);
    }
}

function resolve(program: Program, choice: Choice, position: uint32): Entry | SelectionIssue {
    if (is<ById>(choice)) {
        if (choice.entry.position >= program.entries()) return new SelectionIssue(position, "InvalidId");
        return program.entry(choice.entry.position);
    }
    if (!program.libraryRoot(choice.root)) return new SelectionIssue(position, "InvalidRoot");
    let found: Entry | null = null;
    for (let i: uint32 = 0; i < program.entries(); i += 1) {
        const row = program.entry(i);
        if (!row.root.same(choice.root)) continue;
        if (row.name !== choice.name) continue;
        if (found !== null && !found.instance.same(row.instance)) return new SelectionIssue(position, "Ambiguous");
        found = row;
    }
    if (found !== null) return found;
    return new SelectionIssue(position, "Missing");
}

export function select(program: Program, choices: List<Choice>): Selection | SelectionIssue {
    let entries = createList<Entry>();
    const main = program.main;
    if (main !== null) {
        if (rowCount(choices) !== 0) return new SelectionIssue(null, "ApplicationChoices");
        const instance = program.instance(main);
        appendRow(entries, new Entry(instance.module, instance.name, main, instance.origin));
    } else {
        if (rowCount(choices) === 0) return new SelectionIssue(null, "NoLibraryEntry");
        for (let i: uint32 = 0; i < rowCount(choices); i += 1) {
            const entry = resolve(program, rowAt(choices, i), i);
            if (is<SelectionIssue>(entry)) return entry;
            for (let j: uint32 = 0; j < i; j += 1) {
                const prior = rowAt(entries, j);
                if (prior.root.same(entry.root) && prior.name === entry.name) return new SelectionIssue(i, "Repeated");
            }
            appendRow(entries, entry);
        }
    }
    return new Selection(program, move(entries));
}
