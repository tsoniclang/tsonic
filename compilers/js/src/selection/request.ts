import { Report, reportProviders } from "./failure.js";
import { ProviderIssue } from "@program/targets/selection/cycles";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { ClosureKey, ExternalKey, InstanceKey, ModuleConstantKey } from "@core/storage/key";
import {
    type borrow,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type origins,
    type owned,
    type uint32,
} from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Entry } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import {
    ById,
    ByName,
    type Choice,
    selectWithProviders,
    type Selection,
    SelectionIssue,
} from "@program/targets/selection/selection";
import type { ModuleKey } from "@source/project";

export class JavaScriptChoices {
    rows: List<Choice>;
    report: Report;

    constructor() {
        this.rows = createList<Choice>();
        this.report = new Report();
    }

    name(this: mut<JavaScriptChoices>, root: uint32, name: string): void {
        appendRow<Choice>(this.rows, new ByName(new Id<ModuleKey>(root), name));
    }

    entry(this: mut<JavaScriptChoices>, position: uint32): void {
        appendRow<Choice>(this.rows, new ById(new Id<Entry>(position)));
    }
}

// Index the checked host demand in encounter order. Link describes a use
// from another module. The defining module needs only one ES export for it.
export class JavaScriptRequest {
    readonly program: borrow<Program, program>;
    readonly selection: Selection;
    readonly report: Report;
    externals: IdList<ExternalKey>;
    providerUses: Uint32Vector;
    bodies: Uint32Vector;
    linkedInstances: Uint32Vector;
    linkedConstants: Uint32Vector;

    constructor(program: Program, selection: owned<Selection>, requested: Report) {
        this.program = program;
        this.externals = new IdList<ExternalKey>();
        this.providerUses = new Uint32Vector(0xffff_ffff);
        this.bodies = new Uint32Vector(0xffff_ffff);
        this.linkedInstances = zeros(program.instances());
        this.linkedConstants = zeros(program.constants());
        for (let i: uint32 = 0; i < rowCount(selection.demand); i += 1) {
            const row = rowAt(selection.demand, i);
            const id = row.subject;
            if (row.reason === "External" && is<Id<ExternalKey>>(id)) {
                this.externals.append(id);
                this.providerUses.append(i);
            } else if (row.reason === "Code") {
                if (is<Id<InstanceKey>>(id)) {
                    this.bodies.append(selection.bodies.instance(id));
                }
                if (is<Id<ClosureKey>>(id)) {
                    this.bodies.append(selection.bodies.closure(id));
                }
            } else if (row.reason === "Link") {
                if (is<Id<InstanceKey>>(id)) {
                    this.linkedInstances.replace(id.position, 1);
                }
                if (is<Id<ModuleConstantKey>>(id)) {
                    this.linkedConstants.replace(id.position, 1);
                }
            }
        }
        let report = new Report();
        const factory = requested.factory;
        if (factory !== null && selection.providers.count() !== 0) {
            report.takePlan(requested);
            this.linkedInstances.replace(factory.position, 1);
        }
        this.report = move(report);
        this.selection = move(selection);
    }
}

export class PreparationIssue implements ImplicitlyCopyable {
    readonly position: uint32 | null;
    readonly reason: string;
    constructor(position: uint32 | null, reason: string) {
        this.position = position;
        this.reason = reason;
    }
}

export function prepare(
    program: Program,
    choices: JavaScriptChoices,
): origins<JavaScriptRequest | PreparationIssue, program> {
    const providers = reportProviders(program, choices.report.factory);
    const answer = selectWithProviders(program, choices.rows, providers);
    if (is<ProviderIssue>(answer)) {
        return new PreparationIssue(null, answer.reason);
    }
    if (is<SelectionIssue>(answer)) {
        return new PreparationIssue(answer.position, answer.reason);
    }
    return new JavaScriptRequest(program, move(answer), choices.report);
}
