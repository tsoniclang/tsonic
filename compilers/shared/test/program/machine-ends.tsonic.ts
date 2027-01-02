import {
    BodyStamps,
    Complete,
    Enter,
    Handoff,
    Invoke,
    Leave,
    type StatementRef,
} from "../../src/core/bodies/structure.js";
import { Child } from "../../src/core/bodies/links.js";
import { CallPoints, Call as Invocation } from "../../src/core/bodies/expressions.js";
import { Evaluate, Sequence } from "../../src/core/bodies/statements.js";
import { zeros } from "../../src/base/identity/uint32-vector.js";
import { Id } from "../../src/base/identity/id.js";
import { IdList } from "../../src/base/identity/list.js";
import { Table } from "../../src/base/identity/table.js";
import { Builder } from "../../src/core/bodies/builder.js";
import { Application, Instance, ordinaryForm } from "../../src/core/bodies/function.js";
import type { LivePlace, Start, Waiting } from "../../src/core/bodies/release.js";
import { Facts, neverFails, OperationFacts, Outcome, type Use, Verified } from "../../src/core/bodies/verified.js";
import { Call, type Target } from "../../src/core/operations/call.js";
import {
    listClear,
    storageEnd,
    ListAction,
    MachineTarget,
    Resize,
    Storage,
    storageTake,
    storageTransfer,
} from "../../src/core/operations/machine.js";
import type { OperationRow } from "../../src/core/operations/operation.js";
import type { ExternalKey, InstanceKey } from "../../src/core/storage/key.js";
import { Cleanup, type CleanupPart, PayloadPart } from "../../src/core/storage/layout.js";
import { Origin, roleWritten } from "../../src/core/storage/origin.js";
import type { Taken } from "../../src/core/storage/place.js";
import { Run, type BodyPool, type ProgramPool, type VerifiedPool } from "../../src/core/storage/run.js";
import { CallSignature, Definition, type Input } from "../../src/core/storage/signature.js";
import type { Declaration } from "../../src/names/declarations/declaration.js";
import { move, type mut, type uint32 } from "../../src/platform/core.js";
import { appendRow, createList } from "../../src/platform/list.js";
import { BodyList } from "../../src/program/rows/body-list.js";
import { Entry, External, Module, Overload, Site } from "../../src/program/rows/boundary.js";
import { type Demand } from "../../src/program/rows/demand.js";
import { EntryPoints, noDriver } from "../../src/program/rows/driver.js";
import { Program, ProgramRows } from "../../src/program/rows/program.js";
import { Context } from "../../src/program/targets/selection/cycles.js";
import { Discovery } from "../../src/program/targets/selection/demand.js";
import { Dispatch } from "../../src/program/targets/selection/dispatch.js";
import { CallScope, Invocations } from "../../src/program/targets/selection/invocations.js";
import { Outside } from "../../src/program/types/outside.js";
import { TypeContents } from "../../src/program/types/type-contents.js";
import {
    ExternalRules,
    Failures,
    InputRules,
    OperationRule,
    OperationPlatform,
    OperationSupport,
    type ParameterRule,
    type PlaceRule,
} from "../../src/source/external.js";
import type { Lines } from "../../src/source/position.js";
import type { ModuleKey } from "../../src/source/project.js";
import type { Node } from "../../src/syntax/nodes/node.js";
import { kindBlock, kindList, kindNominal, kindUnsafeCell, kindVoid } from "../../src/types/domains/domains.js";
import { Types } from "../../src/types/formation/formation.js";
import { ownedPassing, type TypeId, type TypeRow } from "../../src/types/rows/type-rows.js";

const here = new Origin(new Id<Node>(0), roleWritten);
const home = new Id<ModuleKey>(0);
const application = new Application(null, new Run<TypeRow, ProgramPool>(0, 0));

// Only the reached targets and the ownership edges enter these two graphs.
// The ordinary call fixtures in machine.tsonic.ts cover the operand layouts.
function operation(
    stamps: mut<BodyStamps>,
    rows: mut<ProgramRows>,
    signature: CallSignature,
    target: Target,
    name: string,
): void {
    let builder = new Builder(stamps.next());
    const root = builder.statement(here);
    const enter = builder.point(new Enter());
    const use = builder.statement(here);
    const expression = builder.expression(here, signature.result);
    const handoff = builder.point(new Handoff());
    const invoke = builder.point(new Invoke());
    let ops = new IdList<OperationRow>();
    builder.append(ops, here, new Call(null, target, new Run<Taken, BodyPool>(0, 0)), invoke);
    builder.endExpression(
        expression,
        new Invocation<Child, Target>(target, null, null, createList<Child>(), new CallPoints(handoff, invoke, null)),
    );
    const child = new Child(expression, ownedPassing, builder.point(new Complete()), null, null);
    builder.endStatement(use, new Evaluate<Child>(child));
    let children = createList<StatementRef>();
    appendRow(children, use);
    const scope = builder.scopeRef(builder.root);
    const leave = builder.point(new Leave());
    builder.endStatement(root, new Sequence(scope, move(children), enter, leave));
    const block = builder.rows.block(ops);
    const body = move(builder).finish(block, null);
    let facts = new Facts(neverFails);
    facts.operations.append(
        new OperationFacts(
            new Outcome(true, false, true),
            new Run<Start, VerifiedPool>(0, 0),
            new Run<LivePlace, VerifiedPool>(0, 0),
            new Run<Waiting, VerifiedPool>(0, 0),
            new Run<Use, VerifiedPool>(0, 0),
        ),
    );
    const definition = new Definition(here, home, name);
    rows.instances.append(
        new Instance(definition, application, ordinaryForm, signature, new Verified(move(body), move(facts))),
    );
}

function hook(stamps: mut<BodyStamps>, rows: mut<ProgramRows>, signature: CallSignature, item: TypeId): void {
    const source = new Definition(here, home, "tick");
    const effects = new OperationRule(
        new Failures(false, false, false),
        true,
        false,
        new OperationSupport(false, null, null, null, false),
        new OperationPlatform(null, null, false, true, true),
    );
    const inputs = new InputRules(createList<ParameterRule>(), createList<PlaceRule>());
    const rules = new ExternalRules("tick", true, effects, null, move(inputs));
    rows.externals.append(
        new External(
            source,
            new Overload(null, 0, null, zeros(signature.inputs.count + 1)),
            application,
            signature,
            move(rules),
        ),
    );
    operation(stamps, rows, signature, new Id<ExternalKey>(0), "close");
    rows.addCleanup(new Cleanup(item, new Id<InstanceKey>(1), new Run<CleanupPart, ProgramPool>(0, 0)));
    rows.addEvidence(item, false, false);
}

function call(types: mut<Types>, rows: mut<ProgramRows>, item: TypeId, action: string): MachineTarget {
    let args = new IdList<TypeRow>();
    args.append(item);
    const block = types.library(kindBlock, args);
    if (action === "End") {
        return new MachineTarget(new Storage(storageEnd), block);
    }
    if (action === "Take") {
        return new MachineTarget(new Storage(storageTake), block);
    }
    if (action === "Transfer") {
        return new MachineTarget(new Storage(storageTransfer), block);
    }
    if (action === "Cell") {
        const cell = types.library(kindUnsafeCell, args);
        const part = rows.parts.add(new PayloadPart(item));
        const stored = rows.pool.single(part);
        rows.addCleanup(new Cleanup(cell, null, stored));
        rows.addEvidence(cell, false, false);
        args.clear();
        args.append(cell);
    }
    const list = types.library(kindList, args);
    const op = new ListAction(action === "Resize" ? new Resize(null) : listClear);
    return new MachineTarget(op, list);
}

function fixture(action: string): Program {
    let types = new Types();
    const item = types.nominal(new Id<Declaration>(0), new IdList<TypeRow>(), kindNominal);
    const result = types.primitive(kindVoid);
    const signature = new CallSignature(
        new Run<Input, ProgramPool>(0, 0),
        false,
        result,
        ownedPassing,
        types.ownedBinding(),
    );
    let stamps = new BodyStamps();
    let rows = new ProgramRows();
    rows.modules.append(new Module("demo", "main", "main.ts"));
    const target = call(types, rows, item, action);
    operation(stamps, rows, signature, target, "run");
    hook(stamps, rows, signature, item);
    rows.entries.add(new Entry(home, "run", new Id<InstanceKey>(0), here));
    rows.addLibraryRoot(home);
    let sites = new Table<Node, Site>();
    sites.append(new Site(home, 0, 1));
    return new Program(move(types), move(rows), move(sites), createList<Lines>(), new EntryPoints(null, noDriver));
}

export function endDemand(action: string): uint32 {
    const program = fixture(action);
    const bodies = new BodyList(program);
    const contents = new TypeContents(program);
    let entries = createList<Entry>();
    appendRow(entries, program.entry(0));
    let demand = createList<Demand>();
    const context = new Context(program, bodies, contents);
    let discovery = new Discovery(demand, context);
    discovery.roots(context, entries);
    const index = discovery.selected(context, entries);
    const outside = new Outside(program, bodies, contents, index);
    const dispatch = new Dispatch(program, bodies, index);
    const scope = new CallScope(bodies, contents, dispatch, outside, true);
    const calls = new Invocations(program, scope, index, null);
    const reached = calls.executorDemand();
    let bits: uint32 = 0;
    if (index.body(1)) {
        bits += 1;
    }
    if (index.external(new Id<ExternalKey>(0))) {
        bits += 2;
    }
    if (reached.body(0)) {
        bits += 4;
    }
    return bits;
}
