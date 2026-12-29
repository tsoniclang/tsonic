import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Table } from "@base/identity/table";
import { Body, BodyRows, Result } from "@core/bodies/body";
import { Application, Instance, ordinaryForm } from "@core/bodies/function";
import type { Verified } from "@core/bodies/verified";
import { Arithmetic, below, Bound, Compare, Convert, Not, through, Unary } from "@core/operations/compute";
import { Leave, ReturnExit } from "@core/operations/control";
import { type Operation, OperationRow } from "@core/operations/operation";
import { Copy, Move } from "@core/operations/transfer";
import type { InstanceKey } from "@core/storage/key";
import { ScopeMark } from "@core/storage/marks";
import { Origin, roleWritten } from "@core/storage/origin";
import { Place, type PlaceId, type Step } from "@core/storage/place";
import { type BodyPool, type ProgramPool, Run } from "@core/storage/run";
import { CallSignature, Definition, Input } from "@core/storage/signature";
import { InputSlot, Slot, type SlotId, temporarySlot } from "@core/storage/slot";
import { domainInt8, domainInt32, domainUInt32 } from "@names/declarations/standard";
import { Error, move, type owned, type uint32 } from "@platform/core";
import { appendRow, createList } from "@platform/list";
import { validateProgram } from "@program/assembly/validation";
import { Entry, Module, Site } from "@program/rows/boundary";
import { EntryPoints, noDriver } from "@program/rows/driver";
import { Program, ProgramRows } from "@program/rows/program";
import { Lines } from "@source/position";
import type { ModuleKey } from "@source/project";
import type { Node } from "@syntax/nodes/node";
import { opAdd, opNegate } from "@syntax/tokens/operators";
import { Kind, kindBoolean, kindError } from "@types/domains/domains";
import { modeWrapping, NumericConversion, NumericOperation, relationLess } from "@types/domains/operators";
import { Types } from "@types/formation/formation";
import { ownedPassing, type TypeId, type TypeRow } from "@types/rows/type-rows";

class Inputs {
    types: Types;
    rows: ProgramRows;
    readonly parameter: TypeId;
    readonly result: TypeId;
    readonly arity: uint32;

    constructor(op: string) {
        let types = new Types();
        let rows = new ProgramRows();
        const error = types.library(kindError, new IdList<TypeRow>());
        rows.addEvidence(error, false, false);
        const bounds = op === "through" || op === "below";
        const number = types.primitive(new Kind(bounds ? domainUInt32 : domainInt32));
        const truth = types.primitive(kindBoolean);
        const byte = types.primitive(new Kind(domainInt8));
        rows.addEvidence(number, true, true);
        rows.addEvidence(truth, true, true);
        rows.addEvidence(byte, true, true);
        this.parameter = op === "not" ? truth : number;
        this.result = op === "not" || op === "less" ? truth : op === "narrow" ? byte : number;
        this.arity = bounds || op === "add" || op === "less" ? 2 : 1;
        rows.modules.append(new Module("cases", "main", "main.ts"));
        rows.addLibraryRoot(new Id<ModuleKey>(0));
        rows.modules.append(new Module("", "", ""));
        this.rows = move(rows);
        this.types = move(types);
    }
}

export function inputsFor(op: string): Inputs {
    return new Inputs(op);
}

function site(id: uint32): Origin {
    return new Origin(new Id<Node>(id), roleWritten);
}

function calculation(op: string, result: SlotId, input: PlaceId): Operation {
    if (op === "not") {
        return new Not(result, input);
    }
    if (op === "move") {
        return new Move(result, input);
    }
    if (op === "copy" || op === "through" || op === "below") {
        return new Copy(result, input);
    }
    if (op === "negate") {
        return new Unary(result, new NumericOperation(opNegate, domainInt32, modeWrapping), input);
    }
    if (op === "narrow") {
        return new Convert(result, new NumericConversion(domainInt32, domainInt8, modeWrapping), input, false);
    }
    const right = new Id<Place>(1);
    if (op === "less") {
        return new Compare(result, relationLess, domainInt32, input, right);
    }
    if (op === "add") {
        return new Arithmetic(result, new NumericOperation(opAdd, domainInt32, modeWrapping), input, right, false);
    }
    throw new Error("Unknown operation");
}

export function bodyFor(input: Inputs, op: string): Body {
    let body = new BodyRows();
    const scope = body.scopes.add(new ScopeMark());
    let inputs = new IdList<Slot>();
    for (let i: uint32 = 0; i < input.arity; i += 1) {
        const slot = body.slots.add(new Slot(new InputSlot(i), input.parameter, ownedPassing, null, scope));
        inputs.append(slot);
        body.places.add(new Place(slot, new Run<Step, BodyPool>(0, 0), input.parameter));
    }
    const result = body.slots.add(new Slot(temporarySlot, input.result, ownedPassing, null, scope));
    let steps = new IdList<OperationRow>();
    if (op === "through" || op === "below") {
        const rule = op === "through" ? through : below;
        const bound = new Bound(new Id<Place>(0), new Id<Place>(1), rule, true, false);
        steps.append(body.operations.add(new OperationRow(site(3), bound)));
    }
    steps.append(body.operations.add(new OperationRow(site(1), calculation(op, result, new Id<Place>(0)))));
    steps.append(body.operations.add(new OperationRow(site(2), new Leave(new ReturnExit(result)))));
    const root = body.block(steps);
    const args = body.pool.run(inputs);
    return new Body(move(body), args, new Run<Slot, BodyPool>(0, 0), new Result(input.result, ownedPassing), root);
}

export function programFor(input: owned<Inputs>, code: owned<Verified>): Program {
    const module = new Id<ModuleKey>(0);
    const definition = new Definition(site(0), module, "run");
    const application = new Application(null, new Run<TypeRow, ProgramPool>(0, 0));
    let args = new IdList<Input>();
    for (let i: uint32 = 0; i < input.arity; i += 1) {
        args.append(input.rows.inputs.add(new Input(input.parameter, ownedPassing)));
    }
    const signature = new CallSignature(
        input.rows.pool.run(args),
        false,
        input.result,
        ownedPassing,
        input.types.ownedBinding(),
    );
    input.rows.instances.append(new Instance(definition, application, ordinaryForm, signature, move(code)));
    input.rows.entries.add(new Entry(module, "run", new Id<InstanceKey>(0), definition.origin));
    let sites = new Table<Node, Site>();
    for (let n: uint32 = 0; n < 4; n += 1) {
        sites.append(new Site(module, n, n + 1));
    }
    let lines = createList<Lines>();
    appendRow(lines, new Lines());
    appendRow(lines, new Lines());
    const noTypes = new Types();
    const types = move(input.types);
    input.types = move(noTypes);
    const noRows = new ProgramRows();
    const rows = move(input.rows);
    input.rows = move(noRows);
    const program = new Program(move(types), move(rows), move(sites), move(lines), new EntryPoints(null, noDriver));
    if (!validateProgram(program)) {
        throw new Error("Invalid arithmetic fixture");
    }
    return move(program);
}
