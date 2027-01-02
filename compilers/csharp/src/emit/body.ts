import { copied } from "./values/transfer.js";
import { optionalForm } from "./values/optional.js";
import { comments } from "./comments.js";
import { Declare, Label, Raise, Yield } from "../tree/statement.js";
import { Syntax, Reference, runtimeCall } from "../tree/expression.js";
import { rowAt, rowCount } from "@platform/list";
import { replace } from "lang:storage";
import { Requirements } from "../layout/requirements.js";
import type { SelectedBody, Signature } from "@program/targets/control/bodies";
import type { Suspension } from "@program/targets/control/events";
import type { InstanceKey } from "@core/storage/key";
import { Id } from "@base/identity/id";
import type { ModuleKey } from "@source/project";
import type { TypeRow } from "@types/rows/type-rows";
import { kindVoid, kindNever } from "@types/domains/domains";
import { ConstructorBody, Task, SequenceBody, AsyncSequence } from "@program/targets/control/bodies";
import { internal } from "../selection/diagnostic.js";
import { valueName, title } from "../layout/platform.js";
import { selectedResult, wholeUnion } from "../layout/loan.js";
import { Type } from "../tree/type.js";
import { Homes, reserveMember } from "./frame/bindings.js";
import { Frame, loaded } from "./frame/frame.js";
import { Conversion } from "./values/optional.js";
import { deliverValue } from "./values/union.js";
import { Source } from "./frame/source.js";
import { projectCleanup, reserveGuards, freshGuards } from "./cleanup/entries.js";
import { writeStatement } from "./statements/statement.js";
import { execution } from "./suspension/resume.js";
import { closeUnopened } from "./suspension/close.js";
import type { Program } from "@program/rows/program";
import type { Alternatives } from "../layout/view.js";
import { Scopes, Written } from "../layout/scopes.js";
import { itemType } from "../layout/typing.js";
import { lendsParameter, resultOf } from "./types/declared.js";
import { openParameters } from "./types/signature.js";
import { environmentEnd } from "./cleanup/stepped.js";
import { arrowForm, calledResult } from "./types/callable.js";
import type { CSharpOptions } from "../selection/options.js";
import { methodAttributes } from "../selection/attributes.js";
import type { Layout } from "../layout/layout.js";
import { distinct } from "../tree/item.js";
import { AsyncTask, Routine } from "../tree/routine.js";
import type { Selection } from "@program/targets/publication/select";
import type { Refusal, SourceSite } from "@program/targets/refusal";

export function writeBody(
    program: Program,
    choices: Alternatives,
    layout: mut<Layout>,
    number: uint32,
    options: CSharpOptions,
): Routine | Refusal {
    const selected: borrow<Selection> = choices.selected;
    const body = layout.shapes.body(number);
    const signature: borrow<Signature> = body.signature;
    let scopes = new Scopes();
    let routine = new Routine(number, new Type("void"));
    openParameters(layout.shapes, body, scopes, routine);
    const result = resultOf(layout.shapes, scopes, body);
    if (layout.select(program, signature.result.type) === null) {
        return internal("selected return type", body.definition.site);
    }
    const whole = lendsParameter(layout.shapes, body) || wholeUnion(selected.unions.result(number));
    const arrow = arrowForm(layout, body);
    if (arrow === null) {
        routine.result = selectedResult(layout.shapes.table.routines.groups, result, signature.result, whole);
    } else {
        routine.result = calledResult(arrow, layout.callables.families[arrow.family]);
        routine.base = arrow.keyword();
    }
    routine.styleNames = options.styleNames;
    nameRoutine(layout, body, number, routine);
    routine.constructs = is<ConstructorBody>(body.form);
    routine.fallible = signature.fails;
    const site = body.definition.site;
    routine.notes = comments(program, site);
    routine.sourceModule = declarationModule(program, site);
    if (is<Task>(body.form)) {
        const payload = program.types.argument(signature.result.type, 0);
        const kind = program.types.kind(payload);
        if (kind.same(kindVoid) || kind.same(kindNever)) {
            routine.outcome = new Type("global::Tsonic.Runtime.Unit");
        } else {
            if (layout.select(program, payload) === null) {
                return internal("selected task outcome", site);
            }
            const declared = result.declared === null ? null : new Id<TypeRow>(result.declared);
            const open = declared === null ? null : program.types.argument(declared, 0);
            routine.outcome = itemType(layout.shapes, scopes, new Written(open, payload, 0));
        }
    } else if (is<SequenceBody | AsyncSequence>(body.form)) {
        routine.outcome = new Type("global::Tsonic.Runtime.Unit");
    }
    let homes = new Homes(body, layout, routine, scopes);
    const issue = homes.issue;
    if (issue !== null) {
        return issue;
    }
    reserveMember(layout, routine, body);
    const attributeIssue = methodAttributes(program, options, layout, routine);
    if (attributeIssue !== null) {
        return attributeIssue;
    }
    layout.requests.runtime.type(routine.result);
    if (!routine.lexical && routine.captures.len() !== 0) {
        layout.requests.runtime.addresses = true;
        const end = environmentEnd(layout, routine);
        if (end !== null) {
            for (const id of end.endPolicies) {
                layout.policies.insert(id);
            }
            layout.environments.set(number, move(end));
        }
    }
    if (routine.fallible) {
        layout.requests.runtime.faults = true;
    }
    const outcome = routine.outcome;
    if (outcome !== null) {
        layout.requests.runtime.type(outcome);
    }
    const requests = replace(layout.requests, new Requirements());
    const cleanup = projectCleanup(body, homes);
    const source = new Source(program, body, layout, move(cleanup));
    let frame = new Frame(move(routine), move(homes), move(requests), move(scopes), source);
    reserveGuards(frame, source);
    initializeInputs(frame, source, signature);
    const initial: borrow<Suspension | null> = body.initial;
    if (initial !== null) {
        closeUnopened(frame, source, initial);
    }
    writeStatement(frame, source, body.root);
    const displaced = frame.displacedExit;
    if (displaced !== null) {
        frame.emit(new Label(displaced));
        const impossible = frame.add(new Syntax(["new global::System.Diagnostics.UnreachableException()"], []));
        frame.emit(new Raise(impossible));
    }
    if (is<SequenceBody | AsyncSequence>(body.form) && !frame.routine.yields) {
        frame.emit(new Yield(null));
    }
    freshGuards(frame, source);
    const form = execution(source, frame.routine);
    if (is<AsyncTask>(form)) {
        nameFlow(frame.routine);
    }
    frame.routine.execution = move(form);
    return move(frame).finish(layout, program);
}

// The name of the source, or the one that shared chose for a function without a name.
function nameRoutine(layout: Layout, body: SelectedBody, number: uint32, routine: mut<Routine>): void {
    const name = body.definition.name;
    const identity = body.id;
    if (name !== null && !name.isEmpty()) {
        const form = layout.shapes.table.routines.suffix(number);
        routine.authored = valueName(title(name, routine.styleNames) + form);
        if (is<Id<InstanceKey>>(identity) && layout.shapes.table.routines.applied(body)) {
            routine.application = valueName(
                title(layout.shapes.selected.facts.names.instance(identity), routine.styleNames),
            );
        }
    } else if (is<Id<InstanceKey>>(identity)) {
        const suggested = layout.shapes.selected.facts.names.instance(identity);
        if (!suggested.isEmpty()) {
            routine.authored = valueName(title(suggested, routine.styleNames));
        }
    }
}

// An async function whose inputs are all values can run as a local function beside its flow.
function nameFlow(routine: mut<Routine>): void {
    if (routine.receiver !== null || routine.captures.len() !== 0) {
        return;
    }
    for (const home of routine.inputs) {
        if (!routine.variables[home].mode.isEmpty()) {
            return;
        }
    }
    const flow = distinct("flow", routine.taken);
    const execute = distinct("Run", routine.taken);
    routine.flow = flow;
    routine.execute = execute;
}

function initializeInputs(frame: mut<Frame>, source: Source, signature: Signature): void {
    const previous = frame.type;
    // An input of an arrow has the form of the function type. A body that needs a place for it makes one.
    const placed = replace(frame.homes.placed, []);
    for (const input of placed) {
        const place = frame.add(new Reference(input.formal));
        const type = frame.routine.variables[input.home].type;
        frame.type = type;
        const made = frame.add(runtimeCall(type.unionLoan ? "UnionLoan" : "Loan", [".Snapshot(", ")"], [place]));
        frame.emit(new Declare(input.home, made, false));
    }
    for (let i: uint32 = 0; i < rowCount(signature.homes); i += 1) {
        const pair = rowAt(signature.homes, i);
        const input = frame.homes.local(pair.input);
        const home = frame.homes.local(pair.home);
        const type = frame.routine.variables[home].type;
        frame.type = frame.routine.variables[input].type;
        const place = frame.add(new Reference(input));
        const id = source.body.binding(pair.home).type;
        const held = loaded(frame, place);
        const value =
            type.union || optionalForm(type) ? deliverValue(frame, source, new Conversion(id, id), held, type) : held;
        frame.type = type;
        const initial = type.storage() && type.copyMethod() ? copied(frame, type, value) : value;
        frame.emit(new Declare(home, initial, false));
    }
    frame.type = previous;
}

function declarationModule(program: Program, site: SourceSite): uint32 {
    for (let i: uint32 = 0; i < program.modules(); i += 1) {
        const module = program.module(new Id<ModuleKey>(i));
        if (module.packageInstance === site.instance && module.name === site.source) {
            return i;
        }
    }
    return 0;
}
