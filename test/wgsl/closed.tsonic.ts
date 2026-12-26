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
import type { ExternalKey, InstanceKey } from "@core/storage/key";
import type { ScopeMark } from "@core/storage/marks";
import { Origin, roleWritten } from "@core/storage/origin";
import type { Taken } from "@core/storage/place";
import { Run } from "@core/storage/run";
import { CallSignature, Definition, type Input } from "@core/storage/signature";
import { CaptureSlot, Slot, temporarySlot } from "@core/storage/slot";
import { domainFloat16, domainFloat32, domainUInt32, domainInt64, domainUInt64 } from "@names/declarations/standard";
import { NumericBits } from "@platform/bits";
import { is, move, type mut, type owned, type uint32 } from "@platform/core";
import { type List, appendRow, createList, rowAt } from "@platform/list";
import { External, type Site } from "@program/rows/boundary";
import { FeatureTest } from "@program/rows/kernel-checks";
import { FixedFunction, KernelCapture, KernelInstance, KernelLaunch } from "@program/rows/kernels";
import { Program, ProgramRows } from "@program/rows/program";
import { DeviceOperation, ExternalRules, InputRules, OperationRule, type ParameterRule, type PlaceRule } from "@source/external";
import type { Lines } from "@source/position";
import type { ModuleKey } from "@source/project";
import type { Node } from "@syntax/nodes/node";
import { opMultiply, opAdd, opDivide, opPower, opShiftRightUnsigned } from "@syntax/tokens/operators";
import { kindBoolean, kindInt64, kindUInt64, kindUInt8, kindFloat16, kindFloat32, kindUInt32, kindVoid } from "@types/domains/domains";
import { modeChecked, NumericConversion, NumericOperation } from "@types/domains/operators";
import { Scalar } from "@types/domains/value";
import { Types } from "@types/formation/formation";
import type { ResultBinding } from "@types/rows/origins";
import { ownedPassing, type TypeRow } from "@types/rows/type-rows";
import { translate } from "@wgsl/index";
import { Binding } from "@wgsl/memory";
import { Invalid, Link, Profile, type Validator } from "@wgsl/profile";
import { Request } from "@wgsl/selection";
import { concat, decimal, Restriction } from "@wgsl/tree";

class Fixture {
    rows: BodyRows;
    facts: Facts;
    captures: IdList<Slot>;
    operations: IdList<OperationRow>;
    constructor() {
        this.rows = new BodyRows();
        this.facts = new Facts();
        this.captures = new IdList<Slot>();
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
    const captures = fixture.rows.pool.run(fixture.captures);
    const rows = move(fixture.rows);
    fixture.rows = move(empty);
    const facts = move(fixture.facts);
    fixture.facts = move(fresh);
    return new Verified(new Body(move(rows), new Run<Slot>(0, 0), captures, null, root), move(facts));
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

function wide(f: mut<Fixture>, types: mut<Types>, rows: mut<ProgramRows>, signed: boolean): void {
    const domain = signed ? domainInt64 : domainUInt64;
    const type = types.primitive(signed ? kindInt64 : kindUInt64);
    const integer = types.primitive(kindUInt32);
    const mark = new Id<ScopeMark>(0);
    const input = rows.constants.add(new ScalarConstant(type, Scalar.number(domain, new NumericBits(1, 2))));
    const count = rows.constants.add(new ScalarConstant(integer, Scalar.number(domainUInt32, new NumericBits(0, 2))));
    const zero = rows.constants.add(new ScalarConstant(type, Scalar.number(domain, new NumericBits(0, 0))));
    for (let i: uint32 = 0; i < 5; i += 1) {
        const slot = f.rows.slots.add(new Slot(temporarySlot, type, ownedPassing, null, mark));
        const op = i === 0 ? opMultiply : i === 1 ? opAdd : i === 2 ? opDivide : i === 3 ? opPower : opShiftRightUnsigned;
        const operand = i === 2 ? zero : i > 2 ? count : input;
        f.add(new Arithmetic(slot, NumericOperation.select(op, domain, true), input, operand, true));
    }
    const result = f.rows.slots.add(new Slot(temporarySlot, integer, ownedPassing, null, mark));
    f.add(new Convert(result, new NumericConversion(domain, domainUInt32, modeChecked), input, true));
}

function captures(f: mut<Fixture>, types: mut<Types>, launch: mut<KernelLaunch>): void {
    const origin = new Origin(new Id<Node>(0), roleWritten);
    for (let i: uint32 = 0; i < 3; i += 1) {
        const type = types.primitive(i === 0 ? kindUInt8 : i === 1 ? kindFloat16 : kindUInt64);
        const slot = f.rows.slots.add(new Slot(new CaptureSlot(i), type, ownedPassing, null, new Id<ScopeMark>(0)));
        f.captures.append(slot);
        appendRow(launch.captures, new KernelCapture(0, i, slot, type, origin));
    }
}

function program(scenario: string, launch: mut<KernelLaunch>): Program {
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
    } else if (scenario === "signed" || scenario === "unsigned") wide(fixture, types, rows, scenario === "signed");
    else if (scenario === "captures") captures(fixture, types, launch);
    else if (scenario === "link" || scenario === "invalid" || scenario === "missing") {
        fixture.add(new Call(null, new Id<ExternalKey>(0), new Run<Taken>(0, 0)));
    } else numeric(fixture, types, rows, false);
    const origin = new Origin(new Id<Node>(0), roleWritten);
    const definition = new Definition(origin, new Id<ModuleKey>(0), "run");
    const app = new Application(null, new Run<TypeRow>(0, 0));
    const signature = new CallSignature(new Run<Input>(0, 0), false, types.primitive(kindVoid), ownedPassing, new Id<ResultBinding>(0));
    const inputs = new InputRules(createList<ParameterRule>(), createList<PlaceRule>());
    const effect = new OperationRule(false, true, true, null, null, new DeviceOperation(null, null, false));
    const rules = new ExternalRules("linked", true, effect, null, move(inputs));
    rows.externals.append(new External(definition, app, signature, move(rules)));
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
    validate(this: mut<Replay>, source: string, _requirements: List<string>): Invalid | null {
        return this.offset === 0 ? null : new Invalid(this.offset, "diagnostic");
    }
}

export function closed(scenario: string, available: boolean, excluded: boolean, offset: uint32): string {
    let launch = new KernelLaunch(0, new Id<OperationRow>(0), 0, 0, 0);
    const input = program(scenario, launch);
    if (scenario === "choice" || scenario === "recursive") {
        launch.plan.query("float16", 0);
        const guard = launch.plan.guard(0, "float16", true);
        if (guard === null) return "invalid guard";
        launch.plan.require("float16", guard);
    }
    if (scenario === "captures") launch.plan.require("float16", 0);
    if (scenario === "signed" || scenario === "unsigned" || scenario === "captures") launch.plan.require("int64", 0);
    if (scenario === "atomic64" || scenario === "float64" || scenario === "bfloat16") launch.plan.require(scenario, 0);
    let profile = new Profile(100000, 0, 0);
    appendRow(profile.bindings, new Binding(0, 2, "outputWords", 4, true));
    if (excluded) appendRow(profile.excluded, scenario === "signed" ? "int64" : "float16");
    if (scenario === "link" || scenario === "invalid") {
        const text = scenario === "link" ? "fn linked() { let x = sqrt(2.0f); }" : "fn linked() { /* π */ unknown(); }";
        appendRow(profile.links, new Link(0, "linked", text, ""));
    }
    let validator = new Replay(offset);
    const shader = translate(new Request(input, launch, profile), validator);
    if (is<Restriction>(shader)) {
        const at = shader.at;
        const native = shader.native;
        if (native !== null && at !== null) return concat(decimal(at.operation), concat("/", concat(decimal(native.link), concat("/", decimal(native.offset)))));
        return at === null ? shader.reason : concat(shader.reason, concat(" at ", decimal(at.operation)));
    }
    let features = createList<string>();
    if (available) appendRow(features, "float16");
    if (available) appendRow(features, "int64");
    const index = shader.choose(features);
    if (index === null) return "missing feature";
    const fragment = rowAt(shader.leaves, index).variant.fragment;
    return rowAt(shader.fragments, fragment).text;
}
