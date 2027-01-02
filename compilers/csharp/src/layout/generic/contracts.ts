// The bounds that name other parameters of the function: R extends Rule<K, V>. The member of a policy for such a function
// has those parameters too, TakeItems<R, K, V, VItems>, and every use of it gives an argument for each.
import type { ImplicitlyCopyable } from "@platform/core";
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import type { InstanceKey, RequirementKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import { Host } from "@program/targets/control/bodies";
import type { Definitions } from "@program/targets/definitions";
import { instanceTarget } from "@program/targets/parameters/dependence";
import { routineSubject, type Subject } from "@program/targets/parameters/subject";
import type { Selection } from "@program/targets/publication/select";
import { optionalPayload } from "@program/types/type-contents";
import { kindArray, kindUnion } from "@types/domains/domains";
import { InterfaceType, Variable, type TypeId } from "@types/rows/type-rows";
import { applied } from "../class.js";

// What a bound gives for one parameter of its interface: a parameter in the scope of the declaration, or a closed type.
export class BoundArgument implements ImplicitlyCopyable {
    readonly closed: TypeId | null;
    readonly declaration: uint32;
    readonly position: uint32;

    constructor(closed: TypeId | null, declaration: uint32, position: uint32) {
        this.closed = closed;
        this.declaration = declaration;
        this.position = position;
    }
}

// The first call of a function whose interface has parameters. Its caller names them.
export class OpenCall {
    readonly caller: Id<InstanceKey>;
    readonly owner: TypeId;
    readonly signature: TypeId;
    // The own parameters of the caller that the bound names, in the order of the interface.
    readonly variables: TypeId[];

    constructor(caller: Id<InstanceKey>, key: RequirementKey, variables: owned<TypeId[]>) {
        this.caller = caller;
        this.owner = key.owner;
        this.signature = key.signature;
        this.variables = move(variables);
    }
}

// The same place for a parameter of the class, whether the method names it itself or as an own parameter.
export function boundArgument(program: Program, subject: Subject | null, type: TypeId): BoundArgument | null {
    if (!program.types.open(type)) {
        return new BoundArgument(type, 0, 0);
    }
    const shape = program.types.at(type).shape;
    if (!is<Variable>(shape)) {
        return null;
    }
    const owner = subject === null ? null : subject.owner;
    const position = subject === null ? null : subject.position(program, type);
    return subject !== null && owner !== null && position !== null && position < subject.offset
        ? new BoundArgument(null, program.types.nominalOwner(owner).position, position)
        : new BoundArgument(null, shape.declaration.position, shape.position);
}

// The open arguments of the bound in the order of the interface, without the own type.
export function openArguments(program: Program, key: RequirementKey): TypeId[] {
    const head = program.types.at(key.contract).shape;
    if (!is<InterfaceType>(head)) {
        throw new Error("Expected the interface of a requirement");
    }
    let result: TypeId[] = [];
    for (let i: uint32 = 0; i < head.actuals.count; i += 1) {
        const type = program.types.argument(head.actuals, i);
        if (program.types.open(type) && !type.same(key.owner)) {
            result.push(type);
        }
    }
    return move(result);
}

// What stands at the place of a parameter that a bound names.
export function argumentOf(program: Program, key: InstanceKey, callee: uint32, row: BoundArgument): TypeId {
    const closed = row.closed;
    if (closed !== null) {
        return closed;
    }
    const owner = key.owner;
    if (row.declaration === callee || owner === null) {
        return program.types.argument(key.actuals, row.position);
    }
    return program.types.argument(owner, row.position);
}

// Whether the signature of the member can be written with the parameters of the interface.
export function writable(program: Program, type: TypeId): boolean {
    if (!program.types.open(type) || is<Variable>(program.types.at(type).shape)) {
        return true;
    }
    const payload = optionalPayload(program, type);
    if (payload !== null) {
        return !is<Variable>(program.types.at(payload).shape) && writable(program, payload);
    }
    const kind = program.types.kind(type);
    if (kind.same(kindArray) || kind.same(kindUnion) || !applied(program, type)) {
        return false;
    }
    for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
        if (!writable(program, program.types.argument(type, i))) {
            return false;
        }
    }
    return true;
}

// The parameters of functions that get a composed type of a caller, K[] for V. A bound cannot pass that on.
export class Composed {
    private rows: PairIndex;

    constructor(program: Program, selected: Selection, source: Definitions) {
        this.rows = new PairIndex();
        let last: uint32 = 0xffff_ffff;
        while (this.rows.count() !== last) {
            last = this.rows.count();
            for (let i: uint32 = 0; i < program.instances(); i += 1) {
                if (selected.facts.index.body(i)) {
                    this.body(program, selected, source, new Id<InstanceKey>(i));
                }
            }
        }
    }

    has(program: Program, subject: Subject, type: TypeId): boolean {
        const place = boundArgument(program, subject, type);
        return (
            place === null || (place.closed === null && this.rows.lookup(place.declaration, place.position) !== null)
        );
    }

    private body(
        this: mut<Composed>,
        program: Program,
        selected: Selection,
        source: Definitions,
        id: Id<InstanceKey>,
    ): void {
        const subject = routineSubject(program, selected, id);
        if (subject.count === 0) {
            return;
        }
        const body = selected.body(id.position, new Host());
        for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
            const ref = body.expressionRef(i);
            const row = body.expression(ref);
            const target = row.reachable ? instanceTarget(row.kind) : null;
            const key = target === null ? null : source.call(id, ref);
            if (target === null || key === null) {
                continue;
            }
            const owner = key.owner;
            if (owner !== null && program.types.open(owner) && applied(program, owner)) {
                const declaration = program.types.nominalOwner(owner).position;
                for (let j: uint32 = 0; j < program.types.argumentCount(owner); j += 1) {
                    this.add(program, subject, program.types.argument(owner, j), declaration, j);
                }
            }
            const callee = program.generic(target);
            for (let j: uint32 = 0; callee !== null && j < key.actuals.count; j += 1) {
                this.add(program, subject, program.types.argument(key.actuals, j), callee.position, j);
            }
        }
    }

    private add(
        this: mut<Composed>,
        program: Program,
        subject: Subject,
        type: TypeId,
        declaration: uint32,
        position: uint32,
    ): void {
        if (this.has(program, subject, type)) {
            this.rows.insert(declaration, position, 1);
        }
    }
}
