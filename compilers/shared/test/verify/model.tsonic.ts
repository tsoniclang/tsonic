import { BodyStamps } from "../../src/core/bodies/structure.js";
import { Id } from "../../src/base/identity/id.js";
import { IdList } from "../../src/base/identity/list.js";
import { Units } from "../../src/base/text/units.js";
import { type Target } from "../../src/core/operations/call.js";
import type { ConstantId } from "../../src/core/storage/constant.js";
import { type BodyForm, ordinaryForm, sequenceForm, taskForm } from "../../src/core/bodies/function.js";
import {
    type BodyId,
    type DeliveryId,
    type ExternalId,
    type InstanceId,
    InstanceKey,
} from "../../src/core/storage/key.js";
import { Field, FieldDeclaration } from "../../src/core/storage/layout.js";
import type { Declaration } from "../../src/names/declarations/declaration.js";
import { declaredStep } from "../../src/types/domains/steps.js";
import { Origin, roleClosing, roleReceiver, roleWritten } from "../../src/core/storage/origin.js";
import { Slot, type SlotId } from "../../src/core/storage/slot.js";
import { Location, type SourceIndex } from "../../src/diagnostics/location.js";
import {
    type borrow,
    Error,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type uint32,
} from "../../src/platform/core.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../../src/platform/list.js";
import { SourceText } from "../../src/platform/text.js";
import { Position } from "../../src/source/position.js";
import { ModuleKey, SourcePaths, UnitSource } from "../../src/source/project.js";
import { Span } from "../../src/source/span.js";
import type { Node } from "../../src/syntax/nodes/node.js";
import {
    type Input,
    mutablePassing,
    ownedPassing,
    type PassingMode,
    readPassing,
    type TypeId,
    type TypeRow,
} from "../../src/types/rows/type-rows.js";
import {
    type Duty,
    dutyFinish,
    dutyNothing,
    dutyPlain,
    dutyRelease,
    type Evidence,
    LoanPosition,
    OriginPromise,
    Placing,
    PlacingPath,
} from "../../src/verify/state/evidence.js";

// What a test says about its types: their fields and loans, and what a signature promises.
// Bodies from plain numbers. The operation in row n has node n. The closing brace of a scope is at closings + n, the name
// of slot n at names + n, and field f of type t at fields + 20 * t + f.
const closings: uint32 = 5000;
export const names: uint32 = 10000;
const fields: uint32 = 15000;
const routines: uint32 = 18000;
const yes: uint32 = 1;
const own: uint32 = 9;

class Member implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly content: PassingMode;

    constructor(type: TypeId, content: PassingMode) {
        this.type = type;
        this.content = content;
    }
}

// An array has one member, its elements.
export class Shape {
    readonly duty: Duty;
    readonly array: boolean;
    // What else the type is, or no text.
    readonly trait: string;
    fields: List<Member>;

    constructor(duty: Duty, array: boolean, trait: string) {
        this.duty = duty;
        this.trait = trait;
        this.array = array;
        this.fields = createList<Member>();
    }
}

export class Types {
    stamps: BodyStamps;
    shapes: List<Shape>;
    // For each instance what its signature says. The rows of a body are those of instance `own`.
    promises: List<List<OriginPromise>>;

    constructor() {
        this.stamps = new BodyStamps();
        this.shapes = createList<Shape>();
        this.promises = createList<List<OriginPromise>>();
    }
}

export function createTypes(): Types {
    return new Types();
}

export function modeOf(content: string): PassingMode {
    if (content === "read") {
        return readPassing;
    }
    return content === "mut" ? mutablePassing : ownedPassing;
}

export function originPromise(result: uint32, input: uint32, source: uint32 | null, access: string): OriginPromise {
    return new OriginPromise(result, input, source, modeOf(access), true);
}

export function addPromise(types: mut<Types>, instance: uint32, promise: OriginPromise): void {
    while (rowCount(types.promises) <= instance) {
        appendRow(types.promises, createList<OriginPromise>());
    }
    let rows: mut<List<OriginPromise>> = editRow(types.promises, instance);
    appendRow(rows, promise);
}

export function addType(types: mut<Types>, duty: string, array: boolean, trait: string): void {
    const known =
        duty === "nothing" ? dutyNothing : duty === "plain" ? dutyPlain : duty === "release" ? dutyRelease : dutyFinish;
    appendRow(types.shapes, new Shape(known, array, trait));
}

export function addField(types: mut<Types>, type: uint32, content: string): void {
    const last = rowCount(types.shapes) - 1;
    let shape: mut<Shape> = editRow(types.shapes, last);
    appendRow(shape.fields, new Member(typeAt(type), modeOf(content)));
}

// The loans of a type with the fields on the way. A path ends at an array.
class Way {
    readonly access: PassingMode;
    readonly cleanup: boolean;
    steps: IdList<Member>;

    constructor(access: PassingMode, cleanup: boolean, steps: IdList<Member>) {
        this.access = access;
        this.cleanup = cleanup;
        this.steps = new IdList<Member>();
        for (let position: uint32 = 0; position < steps.count(); position += 1) {
            this.steps.append(steps.at(position));
        }
    }
}

function ways(types: Types, type: TypeId, steps: mut<IdList<Member>>, cleanup: boolean, found: mut<List<Way>>): void {
    const shape: borrow<Shape> = rowAt(types.shapes, type.position);
    const hook = cleanup || shape.duty.same(dutyRelease);
    for (let position: uint32 = 0; position < rowCount(shape.fields); position += 1) {
        const member = rowAt(shape.fields, position);
        if (shape.array) {
            let inside = createList<Way>();
            if (member.content.owned()) {
                ways(types, member.type, steps, hook, inside);
            }
            const mode = member.content.owned() ? ownedPassing : member.content;
            if (!member.content.owned() || rowCount(inside) !== 0) {
                appendRow(found, new Way(mode, hook, steps));
            }
            return;
        }
        steps.append(new Id<Member>(position));
        if (member.content.owned()) {
            ways(types, member.type, steps, hook, found);
        } else {
            appendRow(found, new Way(member.content, hook, steps));
        }
        steps.pop();
    }
}

function waysOf(types: Types, type: TypeId): List<Way> {
    let found = createList<Way>();
    let steps = new IdList<Member>();
    ways(types, type, steps, false, found);
    return move(found);
}

export function typeAt(position: uint32): TypeId {
    return new Id<TypeRow>(position);
}
export function at(node: uint32): Origin {
    return new Origin(new Id<Node>(node), roleWritten);
}
export function slotAt(position: uint32): SlotId {
    return new Id<Slot>(position);
}

// Constant 1 is true, constant 0 is false, and every other constant is a number.
export class Answers implements Evidence, SourceIndex {
    private readonly unit: UnitSource;
    private readonly types: borrow<Types, types>;
    private readonly ending: boolean;
    private readonly releasing: boolean;
    private readonly bodyForm: BodyForm;

    // Positions are only numbers here, but a location has to be inside the text.
    constructor(text: string, types: Types, role: string) {
        this.types = types;
        this.ending = role === "finish";
        this.releasing = role === "drop";
        this.bodyForm = role === "suspend" ? sequenceForm : role === "wait" ? taskForm : ordinaryForm;
        const paths = new SourcePaths("a.ts", "a.ts", "a.ts");
        this.unit = new UnitSource(
            new Id<ModuleKey>(0),
            new ModuleKey("app", "a", 0),
            paths,
            new SourceText(text, 2 * names),
            null,
        );
    }

    at(position: uint32): Span {
        return new Span(this.unit.key(), position, position);
    }

    span(origin: Origin): Span {
        const node = origin.node.position;
        const position = origin.role.same(roleClosing) ? closings + node : node;
        return new Span(this.unit.key(), position, position);
    }

    // The length says which one it was.
    filled(origin: Origin): Span {
        return this.span(origin);
    }
    place(origin: Origin): Span {
        return this.span(origin);
    }
    root(origin: Origin): Span {
        return this.wide(origin, 1);
    }
    member(origin: Origin, depth: uint32): Span {
        return this.wide(origin, 2 + depth);
    }

    method(origin: Origin): Span | null {
        return origin.role.same(roleReceiver) ? this.wide(origin, 4) : null;
    }
    declaration(name: Origin): Span {
        return this.wide(name, 3);
    }

    private wide(origin: Origin, length: uint32): Span {
        const start = this.span(origin).start();
        return new Span(this.unit.key(), start, start + length);
    }

    private shape(type: TypeId): borrow<Shape, this> {
        return rowAt(this.types.shapes, type.position);
    }
    terminal(): boolean {
        return this.ending;
    }
    hook(): boolean {
        return this.releasing;
    }
    routine(): Span {
        return this.span(at(routines));
    }
    replaces(target: Target, input: uint32): boolean {
        return true;
    }
    launches(target: Target): boolean {
        return false;
    }
    keeps(target: Target, input: uint32): boolean {
        return false;
    }
    form(): BodyForm {
        return this.bodyForm;
    }
    isNever(type: TypeId): boolean {
        return false;
    }
    isAbsence(type: TypeId): boolean {
        return false;
    }
    taskResult(type: TypeId): TypeId | null {
        return null;
    }
    // Even external operations can fail, and those from ten on are tied to their thread.
    mayFail(external: ExternalId): boolean {
        return external.position % 2 === 0;
    }
    executionMayFail(external: ExternalId): boolean {
        return (external.position & 2) !== 0;
    }
    closeMayFail(external: ExternalId): boolean {
        return (external.position & 4) !== 0;
    }
    externalName(external: ExternalId): string {
        return "operation";
    }
    independent(external: ExternalId): boolean {
        return external.position < 10;
    }
    supplies(external: ExternalId): boolean {
        return false;
    }
    methods(delivery: DeliveryId): IdList<InstanceKey> {
        return new IdList<InstanceKey>();
    }
    supplied(constant: ConstantId): InstanceId | ExternalId | null {
        return null;
    }
    // The class of a ticket that is `kept` has to be finished, but the storage around it does not.
    obliged(type: TypeId): Span | null {
        const shape: borrow<Shape> = this.shape(type);
        return shape.duty.same(dutyFinish) || shape.trait === "kept" ? this.span(at(routines)) : null;
    }
    stores(target: Target): boolean {
        return false;
    }
    doubtful(_type: TypeId): boolean {
        return false;
    }
    errorType(): TypeId {
        return typeAt(0);
    }
    constantType(id: ConstantId): TypeId {
        return typeAt(0);
    }
    waitsAtEnd(type: TypeId, closing: boolean): boolean {
        return false;
    }
    delayed(type: TypeId): boolean {
        return this.shape(type).trait === "delayed";
    }
    unreliable(type: TypeId): boolean {
        return this.delayed(type) || this.shape(type).trait === "unreliable" || this.conceals(type);
    }
    conceals(type: TypeId): boolean {
        return this.shape(type).trait === "conceals";
    }
    hooks(type: TypeId): IdList<InstanceKey> {
        return new IdList<InstanceKey>();
    }
    excludesSuspension(type: TypeId): boolean {
        return false;
    }
    duty(type: TypeId): Duty {
        return this.shape(type).duty;
    }

    element(type: TypeId): TypeId | null {
        return null;
    }
    inside(type: TypeId): TypeId | null {
        return null;
    }
    partial(type: TypeId): boolean {
        return false;
    }
    armCount(type: TypeId): uint32 {
        return 0;
    }
    arm(type: TypeId, position: uint32): TypeId {
        return type;
    }
    noSource(type: TypeId, position: uint32): boolean {
        return false;
    }
    fieldCount(type: TypeId): uint32 {
        const shape: borrow<Shape> = this.shape(type);
        return shape.array ? 0 : rowCount(shape.fields);
    }

    loanCount(type: TypeId): uint32 {
        const found = waysOf(this.types, type);
        return rowCount(found);
    }

    loan(type: TypeId, position: uint32): LoanPosition {
        const found = waysOf(this.types, type);
        const way: borrow<Way> = rowAt(found, position);
        return new LoanPosition(way.access, way.cleanup, way.steps.count(), false);
    }

    openLoans(type: TypeId): boolean {
        return false;
    }

    loanField(type: TypeId, position: uint32, depth: uint32): uint32 {
        const found = waysOf(this.types, type);
        const way: borrow<Way> = rowAt(found, position);
        return way.steps.at(depth).position;
    }

    private rows(instance: uint32): uint32 {
        return instance < rowCount(this.types.promises) ? rowCount(rowAt(this.types.promises, instance)) : 0;
    }

    promiseCount(target: Target | null, callee: TypeId | null): uint32 {
        return is<Id<InstanceKey>>(target) ? this.rows(target.position) : 0;
    }

    promise(target: Target | null, callee: TypeId | null, position: uint32): OriginPromise {
        if (!is<Id<InstanceKey>>(target)) {
            throw new Error("No promises");
        }
        return rowAt(rowAt(this.types.promises, target.position), position);
    }

    ownPromiseCount(): uint32 {
        return this.rows(own);
    }
    ownPromise(position: uint32): OriginPromise {
        return rowAt(rowAt(this.types.promises, own), position);
    }
    lasting(type: TypeId): boolean {
        return this.shape(type).trait === "reference";
    }
    fits(place: TypeId, seen: TypeId): boolean {
        return place.same(seen);
    }

    // No type here contains itself.
    placing(outer: TypeId, seen: TypeId | null): Placing {
        let holds = seen === null || outer.same(seen);
        let lasts = false;
        let nested = false;
        let behind = false;
        const shape: borrow<Shape> = this.shape(outer);
        for (let position: uint32 = 0; position < rowCount(shape.fields); position += 1) {
            const member = rowAt(shape.fields, position);
            const part = this.placing(member.type, seen);
            if (part.behind || (part.holds && !member.content.owned())) {
                behind = true;
            }
            if (!member.content.owned()) {
                continue;
            }
            if (!part.holds) {
                continue;
            }
            holds = true;
            nested = true;
            if (part.lasts || this.lasting(outer)) {
                lasts = true;
            }
        }
        return new Placing(holds, lasts, nested, new PlacingPath(behind, false), 1);
    }

    inputCount(type: TypeId): uint32 {
        return 0;
    }
    input(type: TypeId, position: uint32): Input {
        throw new Error("The type is not a function");
    }
    parameter(body: BodyId | ExternalId, position: uint32): Span | null {
        return this.span(at(names + position));
    }
    named(body: InstanceId): Span {
        return this.span(at(names));
    }
    returns(target: Target, callee: TypeId | null): boolean {
        return true;
    }
    index(constant: ConstantId): uint32 | null {
        return constant.position;
    }

    field(type: TypeId, position: uint32): Field {
        const origin = at(fields + 20 * type.position + position);
        const member = rowAt(this.shape(type).fields, position);
        return new Field(
            new FieldDeclaration(origin, member.type, false, false),
            declaredStep(new Id<Declaration>(position)),
            "f",
            member.type,
            member.content,
        );
    }
    singleUseRoot(): boolean {
        return false;
    }

    truth(constant: ConstantId): boolean | null {
        return constant.position > yes ? null : constant.position === yes;
    }
    location(span: Span): Location {
        const units = new Units(this.unit.text().content());
        return Location.source(span, this.unit, units, new Position(1, 1));
    }
}
