import type { ImplicitlyCopyable } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { SharedShape } from "@program/targets/families";
import type { Subject } from "@program/targets/parameters/subject";
import { kindRecord } from "@types/domains/domains";
import { Application, ClassType, Variable, type TypeId } from "@types/rows/type-rows";

// A type as its declaration writes it and as it is in the body to write. The scope names the parameters of the declaration.
export class Written implements ImplicitlyCopyable {
    readonly declared: TypeId | null;
    readonly type: TypeId;
    readonly scope: uint32;

    constructor(declared: TypeId | null, type: TypeId, scope: uint32) {
        this.declared = declared;
        this.type = type;
        this.scope = scope;
    }

    // The part of this type that the program knows by its closed form alone.
    closed(type: TypeId): Written {
        return new Written(null, type, this.scope);
    }

    open(program: Program): boolean {
        const declared = this.declared;
        return declared !== null && program.types.open(declared);
    }
}

// A parameter with its native name and the policy of its values: V and VItems.
export class NativeParameter implements ImplicitlyCopyable {
    readonly name: string;
    readonly policy: string;
    // Its declaration, and its position there.
    readonly declaration: uint32;
    readonly position: uint32;

    constructor(name: string, policy: string, declaration: uint32, position: uint32) {
        this.name = name;
        this.policy = policy;
        this.declaration = declaration;
        this.position = position;
    }
}

// The body or the declaration that is written. A record and a union have the parameters of their alias.
class Root {
    readonly subject: Subject | null;
    readonly variables: TypeId[];
    readonly names: NativeParameter[];

    constructor(subject: Subject | null, variables: owned<TypeId[]>, names: owned<NativeParameter[]>) {
        this.subject = subject;
        this.variables = move(variables);
        this.names = move(names);
    }

    position(program: Program, type: TypeId): uint32 | null {
        const subject = this.subject;
        if (subject !== null) {
            return subject.position(program, type);
        }
        for (let i: uint32 = 0; i < this.variables.len(); i += 1) {
            if (this.variables[i].same(type)) {
                return i;
            }
        }
        return null;
    }
}

// What the parameters of a declaration stand for: an application of a type, or one call of a function.
class Applied {
    readonly owner: Written | null;
    readonly subject: Subject | null;
    readonly actuals: Written[];

    constructor(owner: Written | null, subject: Subject | null, actuals: owned<Written[]>) {
        this.owner = owner;
        this.subject = subject;
        this.actuals = move(actuals);
    }
}

// The scope of a body, and one for each application whose fields it reaches. The field `key: K` of a Row<string, V> is a
// string there, and its `value: V` has the V of the body.
export class Scopes {
    private root: Root | null;
    private rows: Applied[];

    constructor() {
        this.root = null;
        this.rows = [];
    }

    open(this: mut<Scopes>, subject: Subject, names: owned<NativeParameter[]>): void {
        this.root = new Root(subject, [], move(names));
    }

    openShape(this: mut<Scopes>, pattern: SharedShape, names: owned<NativeParameter[]>): void {
        let variables: TypeId[] = [];
        for (let i: uint32 = 0; i < rowCount(pattern.parameters); i += 1) {
            variables.push(rowAt(pattern.parameters, i).type);
        }
        this.root = new Root(null, move(variables), move(names));
    }

    // The signature of a policy member. The names are those of parameters or of the types that stand for them.
    openVariables(this: mut<Scopes>, variables: owned<TypeId[]>, names: owned<NativeParameter[]>): void {
        this.root = new Root(null, move(variables), move(names));
    }

    enter(this: mut<Scopes>, application: Written): uint32 {
        for (let i: uint32 = 0; i < this.rows.len(); i += 1) {
            const row = this.rows[i].owner;
            if (row !== null && row.scope === application.scope && row.type.same(application.type)) {
                const left = row.declared;
                const right = application.declared;
                if (left === null ? right === null : right !== null && left.same(right)) {
                    return i + 1;
                }
            }
        }
        this.rows.push(new Applied(application, null, []));
        return this.rows.len();
    }

    // The same value as the declaration of its own type writes it, if a parameter stands for that type.
    resolved(program: Program, definitions: Definitions, written: Written): Written {
        let value = written;
        for (;;) {
            const next = this.actual(program, definitions, value);
            if (next === null) {
                return this.fixed(program, value) ? value.closed(value.type) : value;
            }
            value = next;
        }
    }

    // The scope of the signature of a function that is called.
    enterCall(this: mut<Scopes>, subject: Subject, actuals: owned<Written[]>): uint32 {
        this.rows.push(new Applied(null, subject, move(actuals)));
        return this.rows.len();
    }

    // A parameter of the body that is written. Null if the body depends on its argument, or for any other type.
    parameter(program: Program, written: Written): NativeParameter | null {
        const root: borrow<Root | null> = this.root;
        const declared = written.declared;
        if (root === null || declared === null || written.scope !== 0) {
            return null;
        }
        const position = root.position(program, declared);
        if (position === null || position >= root.names.len() || root.names[position].name.isEmpty()) {
            return null;
        }
        return root.names[position];
    }

    // A parameter of the body that the body is written for one argument of.
    fixed(program: Program, written: Written): boolean {
        const declared = written.declared;
        return declared !== null && is<Variable>(program.types.at(declared).shape);
    }

    // What a parameter stands for where its declaration is applied.
    actual(program: Program, definitions: Definitions, written: Written): Written | null {
        const declared = written.declared;
        if (declared === null) {
            return null;
        }
        const shape = program.types.at(declared).shape;
        if (!is<Variable>(shape) || shape.asked) {
            return null;
        }
        if (written.scope === 0) {
            return null;
        }
        const row: borrow<Applied> = this.rows[written.scope - 1];
        const subject = row.subject;
        const owner = row.owner;
        if (subject !== null) {
            const position = subject.position(program, declared);
            if (position === null) {
                throw new Error("A parameter outside the signature of its function");
            }
            return row.actuals[position];
        }
        if (owner === null) {
            throw new Error("Missing an application");
        }
        const source = program.types.at(owner.type).shape;
        if (is<ClassType>(source)) {
            return argumentAt(program, owner, shape.position);
        }
        const pattern = shapeOf(program, definitions, owner.type);
        if (pattern === null) {
            throw new Error("Missing the declaration of an application");
        }
        for (let i: uint32 = 0; i < rowCount(pattern.parameters); i += 1) {
            if (rowAt(pattern.parameters, i).type.same(declared)) {
                return shapeArgument(pattern, owner, i);
            }
        }
        throw new Error("A parameter outside its declaration");
    }
}

// The open record or union that a closed one comes from.
export function shapeOf(
    program: Program,
    definitions: Definitions,
    type: TypeId,
): origins<SharedShape | null, definitions> {
    return program.types.kind(type).same(kindRecord) ? definitions.record(type) : definitions.union(type);
}

export function argumentAt(program: Program, owner: Written, position: uint32): Written {
    const declared = owner.declared;
    // F<T> does not say how the arguments of Pair<string, int32> come from F and T.
    const written =
        declared !== null && program.types.open(declared) && !is<Application>(program.types.at(declared).shape);
    const open = written && declared !== null ? program.types.argument(declared, position) : null;
    return new Written(open, program.types.argument(owner.type, position), owner.scope);
}

export function shapeArgument(pattern: SharedShape, owner: Written, position: uint32): Written {
    const closed = pattern.argument(owner.type, position);
    if (closed === null) {
        throw new Error("Missing an argument of a shape");
    }
    const declared = owner.declared;
    return new Written(declared === null ? null : pattern.argument(declared, position), closed, owner.scope);
}
