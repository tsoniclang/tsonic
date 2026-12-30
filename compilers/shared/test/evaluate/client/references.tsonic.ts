import { BodyStamps } from "../../../src/core/bodies/structure.js";
import { proofRows, proofOperation, proofBody } from "../../lowering/proof.tsonic.js";
import { ListAction, MachineTarget, listPush, ReplaceValue } from "../../../src/core/operations/machine.js";
import { Id } from "../../../src/base/identity/id.js";
import { IdList } from "../../../src/base/identity/list.js";
import { Block } from "../../../src/core/storage/block.js";
import { Ways } from "../../../src/core/bodies/ways.js";
import { Body, BodyRows } from "../../../src/core/bodies/body.js";
import { ArrayBuild, ArrayFill, Begin, Widen } from "../../../src/core/operations/build.js";
import { Call, elementUse } from "../../../src/core/operations/call.js";
import { Arithmetic, below, Bound, OpenCompute, through, Test } from "../../../src/core/operations/compute.js";
import { ScopeMark } from "../../../src/core/storage/marks.js";
import { type Operation, OperationRow } from "../../../src/core/operations/operation.js";
import { Place, type Step, type Taken } from "../../../src/core/storage/place.js";
import { Run, type BodyPool } from "../../../src/core/storage/run.js";
import { localSlot, Slot } from "../../../src/core/storage/slot.js";
import { Borrow, Write } from "../../../src/core/operations/transfer.js";
import { ScalarConstant } from "../../../src/core/storage/constant.js";
import type { ExternalId } from "../../../src/core/storage/key.js";
import type { Origin } from "../../../src/core/storage/origin.js";
import { issueINDEX01 } from "../../../src/diagnostics/codes.js";
import type { Finding } from "../../../src/diagnostics/finding.js";
import type { Reports } from "../../../src/diagnostics/reports.js";
import { checks, Dimensions, Locations, type Sites } from "../../../src/instances/checks.js";
import { Code, References } from "../../../src/instances/part.js";
import { Relocation } from "../../../src/instances/relocate.js";
import { SharedFields, type Shapes } from "../../../src/instances/shared-fields.js";
import { substitute } from "../../../src/instances/substitute.js";
import { domainInt8, domainUInt32 } from "../../../src/names/declarations/standard.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../../../src/platform/core.js";
import { NumericBits } from "../../../src/platform/bits.js";
import { ModuleKey } from "../../../src/source/project.js";
import { Span } from "../../../src/source/span.js";
import { Scalar } from "../../../src/types/domains/value.js";
import { opAdd } from "../../../src/syntax/tokens/operators.js";
import { Kind, kindUInt32 } from "../../../src/types/domains/domains.js";
import type { Types } from "../../../src/types/formation/formation.js";
import { OpenOperation } from "../../../src/types/builtins/open-numbers.js";
import { ownedPassing, readPassing, type TypeId, type TypeRow } from "../../../src/types/rows/type-rows.js";
import { type Builder, createBuilder, origin, typeAt } from "./builder.tsonic.js";
import { createReports } from "./checked.tsonic.js";
import { openType } from "./instances.tsonic.js";

// The types of the template are open: 1 to 4 for the operation in the order of its fields, and 5 for the place. The instance has
// another one for each: 1 to 5 stand for them too. They are type parameters as well, because only their identity counts here.
const count: uint32 = 5;

class Sample {
    builder: Builder;
    first: uint32;
    // What the first one becomes if the operation needs a number.
    readonly number: TypeId;

    constructor() {
        let builder = createBuilder();
        const first = openType(builder);
        for (let i: uint32 = 1; i < 2 * count; i += 1) {
            openType(builder);
        }
        this.first = first;
        this.number = builder.types.primitive(new Kind(domainInt8));
        this.builder = move(builder);
    }

    type(number: uint32): TypeId {
        return typeAt(this.first + number - 1);
    }
    // The number of a closed type, 9 for one that is still that of the template.
    closed(type: TypeId): uint32 {
        return type.position < this.first + count ? 9 : type.position - this.first - count + 1;
    }
}

// Every type has the shape.
class Everything implements Shapes {
    constructor() {}
    field(_type: TypeId, _name: string, _content: TypeId): uint32 | null {
        return null;
    }
    fits(_type: TypeId, _shape: TypeId): boolean {
        return true;
    }
}

function operation(sample: Sample, name: string, rows: mut<BodyRows>, place: Id<Place>): Operation {
    const slot = new Id<Slot>(0);
    const value: Taken = slot;
    const none = new Run<Taken, BodyPool>(0, 0);
    const one = sample.type(1);
    const two = sample.type(2);
    if (name === "Begin") {
        return new Begin(slot, one);
    }
    if (name === "ArrayBuild") {
        return new ArrayBuild(slot, one, none);
    }
    if (name === "ArrayFill") {
        return new ArrayFill(slot, one);
    }
    if (name === "Widen") {
        return new Widen(slot, one, two, value);
    }
    if (name === "Write") {
        return new Write(place, value, one);
    }
    if (name === "Borrow") {
        return new Borrow(slot, place, readPassing, one);
    }
    if (name === "OpenCompute") {
        return new OpenCompute(slot, new OpenOperation(opAdd, one), place, place, false);
    }
    if (name === "MachineTarget") {
        return new Call(slot, new MachineTarget(new ReplaceValue(null), one), none);
    }
    if (name === "ReplaceValue") {
        // Give the view the first type so hasLayout checks that the view gets a layout.
        return new Call(slot, new MachineTarget(new ReplaceValue(one), two), none);
    }
    if (name === "ElementAccess") {
        return new Call(slot, new MachineTarget(new ListAction(listPush), one), none);
    }
    let arms = new IdList<TypeRow>();
    arms.append(one);
    if (name === "Test") {
        return new Test(slot, place, rows.pool.run(arms), null, two);
    }
    if (name === "Test with a shape") {
        return new Test(slot, place, new Run<TypeRow, BodyPool>(0, 0), one, two);
    }
    throw new Error("Unknown operation");
}

function template(stamps: mut<BodyStamps>, sample: Sample, name: string): Body {
    let rows = new BodyRows(stamps.next());
    const type = sample.type(count);
    rows.scopes.add(new ScopeMark());
    rows.slots.add(new Slot(localSlot, type, ownedPassing, null, new Id<ScopeMark>(0)));
    const place = rows.places.add(new Place(new Id<Slot>(0), new Run<Step, BodyPool>(0, 0), type));
    let operations = new IdList<OperationRow>();
    const row = operation(sample, name, rows, place);
    operations.append(proofOperation(rows, new OperationRow(origin(), row)));
    const root: Block = rows.block(operations);
    const none = new Run<Slot, BodyPool>(0, 0);
    return proofBody(move(rows), none, none, null, root);
}

// The numbers of the types that an operation has, one digit for each.
function digits(sample: Sample, rows: BodyRows, row: Operation): uint32 {
    if (is<Begin>(row)) {
        return sample.closed(row.type);
    }
    if (is<ArrayBuild>(row)) {
        return sample.closed(row.type);
    }
    if (is<ArrayFill>(row)) {
        return sample.closed(row.type);
    }
    if (is<Widen>(row)) {
        return sample.closed(row.from) * 10 + sample.closed(row.to);
    }
    if (is<Write>(row)) {
        return row.view === null ? 0 : sample.closed(row.view);
    }
    if (is<Borrow>(row)) {
        return sample.closed(row.view);
    }
    // The closed operation has the kind of its type.
    if (is<Arithmetic>(row)) {
        return row.domain.same(domainInt8) ? 1 : 9;
    }
    if (is<Call>(row)) {
        const target = row.target;
        if (!is<MachineTarget>(target)) {
            return 0;
        }
        const elements = elementUse(target);
        if (elements !== null) {
            return sample.closed(elements.type);
        }
        const action = target.operation;
        if (!is<ReplaceValue>(action)) {
            return 0;
        }
        const closed = sample.closed(target.type);
        const view = action.view;
        return view === null ? closed : closed * 10 + sample.closed(view);
    }
    if (is<Test>(row)) {
        let result: uint32 = 0;
        for (let i: uint32 = 0; i < row.arms.count; i += 1) {
            result = result * 10 + sample.closed(rows.pool.at(row.arms, i));
        }
        return result * 10 + sample.closed(row.view);
    }
    throw new Error("Unknown operation");
}

// The numbers of the types that the operation has in an instance. The instance knows only the types that `References` collects, as in
// a program, so a type that is not collected ends in an error, and one that is not translated gives 9.
export function closedTypes(name: string): uint32 {
    const sample = new Sample();
    let stamps = new BodyStamps();
    const body = template(stamps, sample, name);
    let references = new References();
    references.collect(body, 0);
    let map = new Relocation();
    // The first entry of a type stays.
    if (name === "OpenCompute") {
        map.types.insert(sample.type(1).position, 0, sample.number.position);
    }
    for (let i: uint32 = 0; i < references.types.count(); i += 1) {
        close(map, references.types.at(i));
    }
    for (let i: uint32 = 0; i < references.asked.count(); i += 1) {
        close(map, references.asked.at(i));
    }
    // What the answer to the test leaves. `program/applications/instantiate` asks for it with the closed types.
    map.matches.insert(0, 0, sample.type(count + 1).position);
    const types: borrow<Types> = sample.builder.types;
    const shapes = new Everything();
    let ways = new Ways();
    for (let i: uint32 = 0; i < body.operationCount(); i += 1) {
        ways.add(false, true, 0);
    }
    let selected = new Ways();
    const code = new Code(move(body), move(ways));
    const instance = substitute(new SharedFields(types, shapes), code, map, selected, stamps);
    return digits(sample, instance.rows, instance.rows.operations.at(new Id<OperationRow>(0)).operation);
}

function close(map: mut<Relocation>, type: TypeId): void {
    map.types.insert(type.position, 0, type.position + count);
}

// Whether the first type of the operation is one that gets a layout.
export function hasLayout(name: string): boolean {
    const sample = new Sample();
    let stamps = new BodyStamps();
    const body = template(stamps, sample, name);
    let references = new References();
    references.collect(body, 0);
    for (let i: uint32 = 0; i < references.types.count(); i += 1) {
        if (references.types.at(i).same(sample.type(1))) {
            return true;
        }
    }
    return false;
}

class BoundSites implements Sites {
    readonly site: Span;
    constructor() {
        this.site = new Span(new ModuleKey("app", "bounds", 0), 0, 1);
    }

    operation(at: Origin): Span {
        throw new Error("Unexpected arithmetic operation");
    }
    index(row: Bound, at: Origin): Locations {
        return new Locations(this.site, this.site);
    }
    shift(at: Origin): Locations {
        throw new Error("Unexpected shift");
    }
    part(at: Origin, input: uint32): Locations {
        throw new Error("Unexpected slice");
    }
    typeArgument(at: Origin, input: uint32): Locations {
        throw new Error("Unexpected type argument");
    }
    array(at: Origin): Span {
        throw new Error("Unexpected array");
    }
    lacking(at: Origin): Finding {
        throw new Error("Unexpected built-in");
    }
    refused(target: ExternalId, at: Origin, reports: mut<Reports>): boolean {
        throw new Error("Unexpected refusal");
    }
    excludes(target: ExternalId, input: uint32): boolean {
        throw new Error("Unexpected exclusion");
    }
    input(at: Origin, target: ExternalId, position: uint32): Locations {
        throw new Error("Unexpected argument");
    }
}

// The same pair of closed operands protects an insertion and an element access.
export function boundAtLength(insertion: boolean): boolean {
    let builder = createBuilder();
    const type = builder.types.primitive(kindUInt32);
    const size = Scalar.number(domainUInt32, new NumericBits(0, 0, 0, 3));
    const n = builder.rows.constants.add(new ScalarConstant(type, size));
    let rows = proofRows();
    proofOperation(rows, new OperationRow(origin(), new Bound(n, n, insertion ? through : below, true, false)));
    const sites = new BoundSites();
    const dimensions = new Dimensions(builder.rows.constants, sites, sites.site);
    let map = new Relocation();
    let reports = createReports();
    const valid = checks(builder.types, rows, map, dimensions, reports);
    if (!valid) {
        if (reports.findingCount() !== 1 || reports.codeAt(0).priority !== issueINDEX01.diagnostic.priority) {
            throw new Error("Expected INDEX01");
        }
        return false;
    }
    if (reports.findingCount() !== 0 || map.fails(0, true)) {
        throw new Error("Missing proof at the end");
    }
    return true;
}
