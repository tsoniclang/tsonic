import type { ExecutorPlan } from "@program/targets/selection/executor";
import type { FailurePlan } from "@program/targets/selection/failure";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { ClosureKey, ExternalKey, InstanceId, InstanceKey, ModuleConstantKey } from "@core/storage/key";
import type { Origin } from "@core/storage/origin";
import { type borrow, is, move, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import {
    ById,
    select,
    selectWithProviders,
    type Choice,
    type Selection,
    SelectionIssue,
} from "@program/targets/selection/selection";
import { concat, decimal } from "../platform/format.js";
import { Refusal } from "@program/targets/refusal";
import type { ModuleKey } from "@source/project";
import type { TypeRow } from "@types/rows/type-rows";
import { ProviderIssue } from "@program/targets/selection/cycles";
import { providerProblem, ReportRequests } from "./report.js";

export function selectForOutput(
    program: Program,
    entries: List<Choice>,
    source: FailurePlan | null,
    executor: ExecutorPlan | null,
    idle: InstanceId | null,
): Selection | Refusal {
    if (source === null) {
        if (executor !== null) {
            return new Refusal("MOJO_LINK", "A common executor requires the checked failure provider", null);
        }
        return selectExports(program, entries);
    }
    const reports = new ReportRequests(program, source.factory, executor, idle);
    const result = selectWithProviders(program, entries, reports.providers);
    if (is<ProviderIssue>(result)) {
        return providerProblem(program, result);
    }
    if (is<SelectionIssue>(result)) {
        return exportIssue(program, entries, result);
    }
    const problem = reports.check(program, result.providers);
    if (problem !== null) {
        return problem;
    }
    return move(result);
}

export function selectExports(program: Program, entries: List<Choice>): Selection | Refusal {
    let result = select(program, entries);
    if (!is<SelectionIssue>(result)) {
        return move(result);
    }
    return exportIssue(program, entries, result);
}

function exportIssue(program: Program, entries: List<Choice>, result: SelectionIssue): Refusal {
    const position = result.position;
    if (position === null) {
        const message =
            result.reason === "NoLibraryEntry"
                ? "Nothing of the library was selected."
                : "An application selects its own entry.";
        return new Refusal("MOJO_EXPORT", message, null);
    }
    const index = concat("Export request at index ", decimal(position));
    if (result.reason === "InvalidId") {
        return new Refusal("MOJO_EXPORT", concat(index, ". The selected position belongs to another program."), null);
    }
    const choice = rowAt(entries, position);
    const name = is<ById>(choice) ? program.entry(choice.entry.position).name : choice.name;
    if (result.reason === "InvalidRoot") {
        return new Refusal("MOJO_EXPORT", concat(index, concat(". InvalidRoot export ", name)), null);
    }
    const root = is<ById>(choice) ? program.entry(choice.entry.position).root : choice.root;
    const prefix = concat(index, concat(" in ", program.module(root).path));
    const reason =
        result.reason === "Repeated"
            ? ". Several selected functions are exported as "
            : result.reason === "Missing"
              ? ". This module does not export a function "
              : ". Ambiguous export ";
    return new Refusal("MOJO_EXPORT", concat(prefix, concat(reason, name)), null);
}

// Indices for Mojo file and binding order. A definition with several demand reasons is written once.
export class OutputOrder {
    readonly selection: borrow<Selection, selection>;
    readonly constants: Uint32Vector;
    readonly types: Uint32Vector;
    readonly bodies: Uint32Vector;
    readonly homes: IdList<ModuleKey>;
    readonly externals: IdList<ExternalKey>;
    readonly origins: List<Origin>;
    // Positions in selection.demand for first uses of native classes and calls, interleaved.
    readonly providers: Uint32Vector;

    constructor(program: Program, selection: Selection) {
        this.selection = selection;
        let instances = zeros(program.instances());
        let constants = zeros(program.constants());
        let types = zeros(program.types.count());
        let linked = zeros(program.externals());
        let closures = zeros(program.closures());
        let bodies = new Uint32Vector(0xffff_ffff);
        let homes = new IdList<ModuleKey>();
        let externals = new IdList<ExternalKey>();
        let origins = createList<Origin>();
        let providers = new Uint32Vector(0xffff_ffff);
        for (let i: uint32 = 0; i < rowCount(selection.demand); i += 1) {
            const row = rowAt(selection.demand, i);
            const key = row.subject;
            if (is<Id<TypeRow>>(key)) {
                if (types.at(key.position) !== 0) {
                    continue;
                }
                types.replace(key.position, 1);
                const layout = program.classLayout(key);
                if (layout !== null && layout.form.external !== null) {
                    providers.append(i);
                }
            } else if (is<Id<ModuleConstantKey>>(key)) {
                constants.replace(key.position, 1);
            } else if (is<Id<InstanceKey>>(key)) {
                if (!selection.index.body(selection.bodies.instance(key)) || instances.at(key.position) !== 0) {
                    continue;
                }
                instances.replace(key.position, 1);
                bodies.append(selection.bodies.instance(key));
                homes.append(program.instance(key).module);
            } else if (is<Id<ClosureKey>>(key)) {
                // A device arrow still needs its capture environment at the host launch.
                if ((row.reason !== "Code" && row.reason !== "DeviceCode") || closures.at(key.position) !== 0) {
                    continue;
                }
                closures.replace(key.position, 1);
                bodies.append(selection.bodies.closure(key));
                homes.append(program.instance(program.closure(key).owner).module);
            } else if (is<Id<ExternalKey>>(key)) {
                // Placement and capability questions alone use no executable symbol.
                if ((row.reason !== "External" && row.reason !== "Device") || linked.at(key.position) !== 0) {
                    continue;
                }
                linked.replace(key.position, 1);
                providers.append(i);
                externals.append(key);
                appendRow(origins, row.origin);
            }
        }
        this.constants = move(constants);
        this.types = move(types);
        this.bodies = move(bodies);
        this.homes = move(homes);
        this.externals = move(externals);
        this.origins = move(origins);
        this.providers = move(providers);
    }
}
