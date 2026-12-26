import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Table } from "@base/identity/table";
import { Body, BodyRows } from "@core/bodies/body";
import { Application, Instance, ordinaryForm } from "@core/bodies/function";
import type { Continuation, LivePlace } from "@core/bodies/release";
import { Facts, OperationFacts, Outcome, Verified } from "@core/bodies/verified";
import { Call } from "@core/operations/call";
import { Arithmetic, Bound, Convert } from "@core/operations/compute";
import { Choose } from "@core/operations/control";
import { type Operation, OperationRow } from "@core/operations/operation";
import { Block } from "@core/storage/block";
import { ScalarConstant } from "@core/storage/constant";
import type { InstanceKey } from "@core/storage/key";
import type { ScopeMark } from "@core/storage/marks";
import { Origin, roleWritten } from "@core/storage/origin";
import type { Taken } from "@core/storage/place";
import { Run } from "@core/storage/run";
import { CallSignature, Definition, type Input } from "@core/storage/signature";
import { Slot, temporarySlot } from "@core/storage/slot";
import { domainFloat16, domainFloat32, domainUInt32 } from "@names/declarations/standard";
import { NumericBits } from "@platform/bits";
import { is, move, type mut, type owned, type uint32 } from "@platform/core";
import { appendRow, createList, rowAt } from "@platform/list";
import type { Site } from "@program/rows/boundary";
import { FeatureTest } from "@program/rows/kernel-checks";
import { FixedFunction, KernelInstance, KernelLaunch } from "@program/rows/kernels";
import { Program, ProgramRows } from "@program/rows/program";
import type { Lines } from "@source/position";
import type { ModuleKey } from "@source/project";
import type { Node } from "@syntax/nodes/node";
import { opDivide } from "@syntax/tokens/operators";
import { kindBoolean, kindFloat16, kindFloat32, kindUInt32, kindVoid } from "@types/domains/domains";
import { modeChecked, NumericConversion, NumericOperation } from "@types/domains/operators";
import { Scalar } from "@types/domains/value";
import { Types } from "@types/formation/formation";
import type { ResultBinding } from "@types/rows/origins";
import { ownedPassing, type TypeRow } from "@types/rows/type-rows";
import { translate } from "@wgsl/index";
import { Binding } from "@wgsl/memory";
import { Invalid, Profile, type Validator } from "@wgsl/profile";
import { Request } from "@wgsl/selection";
import { concat, decimal, Restriction } from "@wgsl/tree";

class Fixture {
    rows: BodyRows;
    facts: Facts;
    operations: IdList<OperationRow>;
    constructor() {
        this.rows = new BodyRows();
        this.facts = new Facts();
        this.operations = new IdList<OperationRow>();
    }
    add(this: mut<Fixture>, op: Operation): void {
        const origin = new Origin(new Id<Node>(0), roleWritten);
        this.operations.append(this.rows.operations.add(new OperationRow(origin, op)));
        const outcome = new Outcome(true, true, true, false);
        this.facts.operations.append(new OperationFacts(outcome, null, new Run<LivePlace>(0, 0), new Run<Continuation>(0, 0)));
        this.facts.spare.append(false);
    }
    block(this: mut<Fixture>): Block {
        const block = this.rows.block(this.operations);
        this.operations.clear();
        return block;
    }
}

function finish(fixture: owned<Fixture>): Verified {
    const root = fixture.block();
    const empty = new BodyRows();
    const fresh = new Facts();
    const rows = move(fixture.rows);
    fixture.rows = move(empty);
    const facts = move(fixture.facts);
    fixture.facts = move(fresh);
    return new Verified(new Body(move(rows), new Run<Slot>(0, 0), new Run<Slot>(0, 0), null, root), move(facts));
}

function numeric(f: mut<Fixture>, types: mut<Types>, rows: mut<ProgramRows>, half: boolean): void {
    const domain = half ? domainFloat16 : domainFloat32;
    const type = types.primitive(half ? kindFloat16 : kindFloat32);
    const integer = types.primitive(kindUInt32);
    const mark = new Id<ScopeMark>(0);
    const value = f.rows.slots.add(new Slot(temporarySlot, type, ownedPassing, null, mark));
    const result = f.rows.slots.add(new Slot(temporarySlot, integer, ownedPassing, null, mark));
    const one = Scalar.number(domain, new NumericBits(0, half ? 0x3c00 : 0x3f800000));
    const input = rows.constants.add(new ScalarConstant(type, one));
    f.add(new Arithmetic(value, new NumericOperation(opDivide, domain, modeChecked), input, input, false));
    f.add(new Convert(result, new NumericConversion(domain, domainUInt32, modeChecked), input, true));
    const index = rows.constants.add(new ScalarConstant(integer, Scalar.number(domainUInt32, new NumericBits(0, 1))));
    f.add(new Bound(index, index, new Id<Node>(0), true));
}

function program(scenario: string): Program {
    let types = new Types();
    let rows = new ProgramRows();
    let fixture = new Fixture();
    let device = new KernelInstance(0, 0);
    if (scenario === "recursive" || scenario === "choice") {
        if (scenario === "recursive") {
            fixture.add(new Call(null, new Id<InstanceKey>(0), new Run<Taken>(0, 0)));
            device.calls.insert(0, 0, 0);
        } else numeric(fixture, types, rows, true);
        const yes = fixture.block();
        const condition = rows.constants.add(new ScalarConstant(types.primitive(kindBoolean), Scalar.logical(true)));
        const id = new Id<OperationRow>(fixture.rows.operations.count());
        fixture.add(new Choose(condition, yes, new Block(0, 0)));
        device.checks.noteChoice(id, new FeatureTest("float16", true));
    } else numeric(fixture, types, rows, false);
    const origin = new Origin(new Id<Node>(0), roleWritten);
    const definition = new Definition(origin, new Id<ModuleKey>(0), "run");
    const app = new Application(null, new Run<TypeRow>(0, 0));
    const signature = new CallSignature(new Run<Input>(0, 0), false, types.primitive(kindVoid), ownedPassing, new Id<ResultBinding>(0));
    rows.instances.append(new Instance(definition, app, ordinaryForm, signature, finish(move(fixture))));
    let result = new Program(move(types), move(rows), new Table<Node, Site>(), createList<Lines>(), null);
    appendRow(result.kernels.functions, new FixedFunction(0, 0, 0, null));
    appendRow(result.kernels.devices, move(device));
    return move(result);
}

// Node checks the returned bytes with Naga, then replays the byte offset for mapping.
class Replay implements Validator {
    readonly offset: uint32;
    constructor(offset: uint32) { this.offset = offset; }
    validate(this: mut<Replay>, source: string): Invalid | null {
        return this.offset === 0 ? null : new Invalid(this.offset, "diagnostic");
    }
}

export function closed(scenario: string, available: boolean, excluded: boolean, offset: uint32): string {
    const input = program(scenario);
    let launch = new KernelLaunch(0, new Id<OperationRow>(0), 0, 0, 0);
    if (scenario !== "single") launch.plan.query("float16", 0);
    let profile = new Profile(100000, 0, 0);
    appendRow(profile.bindings, new Binding(0, 2, "outputWords", 4, true));
    if (excluded) appendRow(profile.excluded, "float16");
    let validator = new Replay(offset);
    const shader = translate(new Request(input, launch, profile), validator);
    if (is<Restriction>(shader)) {
        const at = shader.at;
        return at === null ? shader.reason : concat(shader.reason, concat(" at ", decimal(at.operation)));
    }
    let features = createList<string>();
    if (available) appendRow(features, "float16");
    const index = shader.choose(features);
    if (index === null) return "missing feature";
    const fragment = rowAt(shader.leaves, index).variant.fragment;
    return rowAt(shader.fragments, fragment).text;
}
