import { comments } from "./comments.js";
import { Declare, Label, Raise, Yield } from "../tree/statement.js";
import { Syntax, Reference } from "../tree/expression.js";
import { rowAt, rowCount } from "@platform/list";
import { replace } from "lang:storage";
import { Requirements } from "../layout/requirements.js";
import type { Signature } from "@program/targets/control/bodies";
import type { Suspension } from "@program/targets/control/events";
import type { InstanceKey } from "@core/storage/key";
import { Id } from "@base/identity/id";
import type { ModuleKey } from "@source/project";
import type { TypeRow } from "@types/rows/type-rows";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Shapes } from "../layout/size.js";
import { routineSubject } from "@program/targets/parameters/subject";
import { kindVoid, kindNever } from "@types/domains/domains";
import { ConstructorBody, Task, SequenceBody, AsyncSequence } from "@program/targets/control/bodies";
import { internal } from "../selection/diagnostic.js";
import { valueName, title } from "../layout/platform.js";
import { selectedResult } from "../layout/loan.js";
import { Type } from "../tree/type.js";
import { Homes, reserveMember } from "./frame/bindings.js";
import { Frame, loaded } from "./frame/frame.js";
import { deliverValue } from "./values/union.js";
import { Source } from "./frame/source.js";
import { projectCleanup, reserveGuards, freshGuards, combineFailures } from "./cleanup/entries.js";
import { writeStatement } from "./statements/statement.js";
import { execution } from "./suspension/resume.js";
import { closeUnopened } from "./suspension/close.js";
import type { Program } from "@program/rows/program";
import { Host } from "@program/targets/control/bodies";
import type { Alternatives } from "../layout/view.js";
import { Scopes, Written } from "../layout/scopes.js";
import { slotType } from "../layout/typing.js";
import { openBody, resultOf } from "./types/declared.js";
import { environmentEnd } from "./cleanup/stepped.js";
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
    openScope(program, layout.shapes, body, scopes, options.styleNames);
    const result = resultOf(layout.shapes, scopes, body);
    if (layout.select(program, signature.result.type) === null) {
        return internal("selected return type", body.definition.site);
    }
    const supply = selected.unions.result(number);
    const output = selectedResult(layout.shapes.table.routines.groups, result, signature.result, supply);
    let routine = new Routine(number, output);
    routine.styleNames = options.styleNames;
    const name = body.definition.name;
    const identity = body.id;
    if (name !== null && !name.isEmpty()) {
        routine.authored = valueName(title(name, options.styleNames));
        if (is<Id<InstanceKey>>(identity) && rowCount(body.definition.actuals) !== 0) {
            routine.application = valueName(title(selected.facts.names.instance(identity), options.styleNames));
        }
    } else if (is<Id<InstanceKey>>(identity)) {
        const suggested = selected.facts.names.instance(identity);
        if (!suggested.isEmpty()) {
            routine.authored = valueName(title(suggested, options.styleNames));
        }
    }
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
            routine.outcome = slotType(layout.shapes, scopes, new Written(open, payload, 0));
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
        const end = environmentEnd(layout, number);
        if (end !== null) {
            for (const id of end.endPolicies) {
                layout.policies.insert(id);
            }
            layout.environments.push(move(end));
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
    let frame = new Frame(move(routine), move(homes), move(requests), move(scopes), site, body.emission(source.cleanup));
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
    combineFailures(frame, source);
    const form = execution(source, frame.routine);
    if (is<AsyncTask>(form) && frame.routine.receiver === null && frame.routine.captures.len() === 0) {
        let local = true;
        for (const home of frame.routine.inputs) {
            if (!frame.routine.variables[home].mode.isEmpty()) {
                local = false;
            }
        }
        if (local) {
            const flow = distinct("flow", frame.routine.taken);
            const execute = distinct("Run", frame.routine.taken);
            frame.routine.flow = flow;
            frame.routine.execute = execute;
        }
    }
    frame.routine.execution = move(form);
    return move(frame).finish(layout, program);
}

// The parameters that the body can name: those of its class and its own.
function openScope(program: Program, shapes: Shapes, body: SelectedBody, scopes: mut<Scopes>, style: boolean): void {
    const id = openBody(shapes, body);
    if (id === null) {
        return;
    }
    let taken = new Set<string>();
    const table = shapes.table;
    const names = table.generics.routine(program, shapes.selected, table.definitions, id, taken, style);
    scopes.open(routineSubject(program, shapes.selected, id), move(names));
}

function initializeInputs(frame: mut<Frame>, source: Source, signature: Signature): void {
    const previous = frame.type;
    for (let i: uint32 = 0; i < rowCount(signature.homes); i += 1) {
        const pair = rowAt(signature.homes, i);
        const input = frame.homes.local(pair.input);
        const home = frame.homes.local(pair.home);
        const type = frame.routine.variables[home].type;
        frame.type = frame.routine.variables[input].type;
        const place = frame.add(new Reference(input));
        const id = source.body.binding(pair.home).type;
        const value = type.union ? deliverValue(frame, source, id, id, place) : loaded(frame, place);
        frame.type = type;
        const initial =
            type.storage() && type.copyMethod() ? frame.add(new Syntax(["", type.operation("Copy")], [value])) : value;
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
