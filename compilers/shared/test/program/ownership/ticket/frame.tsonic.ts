import { type BodyStamps, Point } from "../../../../src/core/bodies/structure.js";
import { TicketTree, record } from "./tree.tsonic.js";
// The exported task needs the package registration as well as the executor.
// Its two callbacks end here. An independent host supplies the two handles.
// Only this supporting body uses the verifier. Ticket's facts stay handwritten.
import { zeros } from "../../../../src/base/identity/uint32-vector.js";
import { Id } from "../../../../src/base/identity/id.js";
import { IdList } from "../../../../src/base/identity/list.js";
import { Body, BodyRows, Result } from "../../../../src/core/bodies/body.js";
import { Application, Instance, ordinaryForm } from "../../../../src/core/bodies/function.js";
import { Call } from "../../../../src/core/operations/call.js";
import { Leave, ReturnExit } from "../../../../src/core/operations/control.js";
import { OperationRow } from "../../../../src/core/operations/operation.js";
import type { ExternalKey, InstanceKey } from "../../../../src/core/storage/key.js";
import { Cleanup, type CleanupPart, Field, FieldPart, RecordLayout } from "../../../../src/core/storage/layout.js";
import { ScopeMark } from "../../../../src/core/storage/marks.js";
import type { Origin } from "../../../../src/core/storage/origin.js";
import type { Taken } from "../../../../src/core/storage/place.js";
import { type BodyPool, type ProgramPool, Run } from "../../../../src/core/storage/run.js";
import { CallSignature, Definition, Input } from "../../../../src/core/storage/signature.js";
import { InputSlot, Slot, temporarySlot } from "../../../../src/core/storage/slot.js";
import { Error, move, type mut, type uint32 } from "../../../../src/platform/core.js";
import { createList } from "../../../../src/platform/list.js";
import { External, Overload } from "../../../../src/program/rows/boundary.js";
import type { ProgramRows } from "../../../../src/program/rows/program.js";
import {
    ExternalRules,
    Failures,
    InputRules,
    OperationPlatform,
    OperationRule,
    OperationSupport,
    type ParameterRule,
    type PlaceRule,
} from "../../../../src/source/external.js";
import { ModuleKey } from "../../../../src/source/project.js";
import { Span } from "../../../../src/source/span.js";
import { kindAbsence, kindBoolean, kindVoid } from "../../../../src/types/domains/domains.js";
import { namedStep } from "../../../../src/types/domains/steps.js";
import type { Types } from "../../../../src/types/formation/formation.js";
import { RecordFields } from "../../../../src/types/rows/records.js";
import { ownedPassing, ParameterList, type TypeId, type TypeRow } from "../../../../src/types/rows/type-rows.js";
import { checked, createReports } from "../../../evaluate/client/checked.tsonic.js";

function rights(types: mut<Types>, rows: mut<ProgramRows>, action: TypeId, place: Span): TypeId {
    const wake = types.qualify(action, true, false, false);
    rows.addCleanup(new Cleanup(wake, null, new Run<CleanupPart, ProgramPool>(0, 0)));
    rows.addEvidence(wake, false, false);
    let names = new RecordFields();
    names.append("stop", action);
    names.append("wake", wake);
    let reports = createReports();
    const type = types.record(names, reports, place);
    if (type === null) {
        throw new Error("Invalid ticket rights");
    }
    let fields = new IdList<Field>();
    let parts = new IdList<CleanupPart>();
    for (let i: uint32 = 0; i < 2; i += 1) {
        const value = types.argument(type, i);
        fields.append(
            rows.fields.add(
                new Field(null, namedStep(types.recordNames(type), i), types.fieldName(type, i), value, ownedPassing),
            ),
        );
        parts.append(rows.parts.add(new FieldPart(i, value)));
    }
    parts.reverse();
    const layout = rows.pool.run(fields);
    rows.addRecord(new RecordLayout(type, layout));
    rows.addEvidence(type, false, false);
    const end = rows.pool.run(parts);
    rows.addCleanup(new Cleanup(type, null, end));
    return type;
}

function handles(types: Types, rows: mut<ProgramRows>, site: Origin, result: TypeId): Id<ExternalKey> {
    const effects = new OperationRule(
        new Failures(false, false, false),
        true,
        false,
        new OperationSupport(false, null, null, null, false),
        new OperationPlatform(null, null, false, false, true),
    );
    const inputs = new InputRules(createList<ParameterRule>(), createList<PlaceRule>());
    const rules = new ExternalRules("handles", true, effects, null, move(inputs));
    const source = new Definition(site, new Id<ModuleKey>(0), "handles");
    const app = new Application(null, new Run<TypeRow, ProgramPool>(0, 0));
    const signature = new CallSignature(
        new Run<Input, ProgramPool>(0, 0),
        false,
        result,
        ownedPassing,
        types.ownedBinding(),
    );
    const id = new Id<ExternalKey>(rows.externals.count());
    rows.externals.append(
        new External(
            source,
            new Overload(null, 0, null, zeros(signature.inputs.count + 1)),
            app,
            signature,
            move(rules),
        ),
    );
    return id;
}

export function ticketFrame(
    stamps: mut<BodyStamps>,
    types: mut<Types>,
    rows: mut<ProgramRows>,
    site: Origin,
): Id<InstanceKey> {
    let reports = createReports();
    const place = new Span(new ModuleKey("app", "a", 0), 0, 1);
    const flag = types.primitive(kindBoolean);
    let alternatives = new IdList<TypeRow>();
    alternatives.append(flag);
    alternatives.append(types.primitive(kindAbsence));
    const status = types.union(alternatives, reports, place);
    if (status === null) {
        throw new Error("Invalid poll status");
    }
    const nothing = types.primitive(kindVoid);
    const binding = types.ownedBinding();
    const action = types.callable(new ParameterList(), nothing, binding);
    const poll = types.callable(new ParameterList(), status, binding);
    rows.addEvidence(status, true, false);
    rows.addEvidence(action, false, false);
    rows.addEvidence(poll, false, false);
    rows.addCleanup(new Cleanup(action, null, new Run<CleanupPart, ProgramPool>(0, 0)));
    rows.addCleanup(new Cleanup(poll, null, new Run<CleanupPart, ProgramPool>(0, 0)));
    const result = rights(types, rows, action, place);
    const host = handles(types, rows, site, result);
    let code = new BodyRows(stamps.next());
    const root = code.scopes.add(new ScopeMark());
    let args = new IdList<Slot>();
    let inputs = new IdList<Input>();
    for (let i: uint32 = 0; i < 3; i += 1) {
        const type = i === 0 ? poll : i === 1 ? action : flag;
        args.append(code.slots.add(new Slot(new InputSlot(i), type, ownedPassing, null, root)));
        inputs.append(rows.inputs.add(new Input(type, ownedPassing)));
    }
    const output = code.slots.add(new Slot(temporarySlot, result, ownedPassing, null, root));
    let ids = new IdList<OperationRow>();
    let tree = new TicketTree(code.owner);
    const scope = tree.scope(null);
    const call = tree.call(site, host, result, false);
    const returned = tree.use(site, call, true);
    const entry = tree.sequence(site, scope, returned, null);
    const invoke = new Call(output, host, new Run<Taken, BodyPool>(0, 0));
    ids.append(record(code, new OperationRow(site, invoke), new Point(call, 1)));
    ids.append(record(code, new OperationRow(site, new Leave(new ReturnExit(output))), new Point(returned, 0)));
    move(tree).seal(code, entry);
    const block = code.block(ids);
    const slots = code.pool.run(args);
    const body = new Body(move(code), slots, new Run<Slot, BodyPool>(0, 0), new Result(result, ownedPassing), block);
    const verified = checked(move(body), rows, types);
    const id = new Id<InstanceKey>(rows.instances.count());
    const definition = new Definition(site, new Id<ModuleKey>(0), "frame");
    const app = new Application(null, new Run<TypeRow, ProgramPool>(0, 0));
    const signature = new CallSignature(rows.pool.run(inputs), false, result, ownedPassing, binding);
    rows.instances.append(new Instance(definition, app, ordinaryForm, signature, move(verified)));
    return id;
}
