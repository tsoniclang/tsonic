// The policies of generic classes that answer for an interface. Union<Q> has one policy for all its applications, with the
// parameters of the class: struct ItemsUnion<Q, QItems> : Items<Union<Q, QItems>>, MergeItems<Union<Q, QItems>, Region>.
import type { ImplicitlyCopyable } from "@platform/core";
import { Id } from "@base/identity/id";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import type { InstanceKey } from "@core/storage/key";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Host } from "@program/targets/control/bodies";
import type { Definitions } from "@program/targets/definitions";
import { routineSubject } from "@program/targets/parameters/subject";
import type { Selection } from "@program/targets/publication/select";
import { optionalPayload } from "@program/types/type-contents";
import { ClassType, type TypeId } from "@types/rows/type-rows";
import { formKey, generic } from "../application.js";
import { applied } from "../class.js";
import { type BoundArgument, boundArgument, type OpenCall } from "./contracts.js";

// One function of a class that answers for a member of the policies.
export class AppliedAnswer {
    // The class, and the number of the member.
    readonly form: uint32;
    readonly member: uint32;
    readonly method: Id<InstanceKey>;
    // What the class gives to the parameters of the interface. Null if the interface has none.
    readonly given: BoundArgument[] | null;

    constructor(form: uint32, member: uint32, method: Id<InstanceKey>, given: owned<BoundArgument[] | null>) {
        this.form = form;
        this.member = member;
        this.method = method;
        this.given = move(given);
    }
}

export class AppliedPolicies {
    answers: AppliedAnswer[];
    // By class: the classes whose policies keep closed types.
    private refused: Set<uint32>;
    private forms: Set<uint32>;

    constructor() {
        this.answers = [];
        this.refused = new Set<uint32>();
        this.forms = new Set<uint32>();
    }

    add(
        this: mut<AppliedPolicies>,
        program: Program,
        selected: Selection,
        source: Definitions,
        site: AnswerSite,
        call: OpenCall | null,
    ): void {
        const type = site.type;
        if (!generic(program, source, type) || !is<ClassType>(program.types.at(type).shape)) {
            return;
        }
        const form = formKey(program, source, type);
        this.forms.insert(form);
        const given = call === null ? null : solved(program, selected, source, call, site.method);
        if (call !== null && given === null) {
            this.refused.insert(form);
            return;
        }
        this.answers.push(new AppliedAnswer(form, site.member, site.method, move(given)));
    }

    // Whether the class has one policy for all its applications.
    has(form: uint32): boolean {
        return this.forms.contains(form) && !this.refused.contains(form);
    }

    // The same for a type with parameters in it, such as Union<Q>.
    open(program: Program, type: TypeId): boolean {
        const shape = program.types.at(type).shape;
        return is<ClassType>(shape) && this.has(program.types.nominalOwner(type).position);
    }

    // The policy names one body with parameters for each function. Whether a class is new among those that cannot.
    refuse(this: mut<AppliedPolicies>, closed: Uint32Vector): boolean {
        const before = this.refused.len();
        for (const row of this.answers) {
            if (closed.at(row.method.position) !== 0) {
                this.refused.insert(row.form);
            }
        }
        return this.refused.len() !== before;
    }

    answer(form: uint32, member: uint32): borrow<AppliedAnswer, this> {
        for (const row of this.answers) {
            if (row.form === form && row.member === member) {
                return row;
            }
        }
        throw new Error("Missing the function that answers for a class");
    }
}

// The closed type that answers, the member and the function.
export class AnswerSite implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly member: uint32;
    readonly method: Id<InstanceKey>;

    constructor(type: TypeId, member: uint32, method: Id<InstanceKey>) {
        this.type = type;
        this.member = member;
        this.method = method;
    }
}

// What stands in the function of the class at the places of the parameters of the interface: take(key: K, value: V) is
// answered by take(key: Name, value: Q). Null if the signature does not say it, or if it is a composed type.
function solved(
    program: Program,
    selected: Selection,
    source: Definitions,
    call: OpenCall,
    method: Id<InstanceKey>,
): BoundArgument[] | null {
    const subject = routineSubject(program, selected, method);
    const body = selected.body(method.position, new Host());
    let result: BoundArgument[] = [];
    for (const variable of call.variables) {
        let type: TypeId | null = null;
        for (let i: uint32 = 0; i < rowCount(body.signature.parameters) && type === null; i += 1) {
            const input = body.binding(rowAt(body.signature.parameters, i));
            type = at(program, program.types.parameterType(call.signature, i), input.declared ?? input.type, variable);
        }
        if (type === null) {
            const given = source.result(method) ?? body.signature.result.type;
            type = at(program, program.types.resultType(call.signature), given, variable);
        }
        const row = type === null ? null : boundArgument(program, subject, type);
        if (row === null) {
            return null;
        }
        result.push(row);
    }
    return move(result);
}

// The part of `given` at the place of the variable in `pattern`.
function at(program: Program, pattern: TypeId, given: TypeId, variable: TypeId): TypeId | null {
    if (pattern.same(variable)) {
        return given;
    }
    if (!program.types.open(pattern)) {
        return null;
    }
    const payload = optionalPayload(program, pattern);
    if (payload !== null) {
        const part = optionalPayload(program, given);
        return part === null ? null : at(program, payload, part, variable);
    }
    if (!applied(program, pattern) || !applied(program, given)) {
        return null;
    }
    const count = program.types.argumentCount(pattern);
    for (let i: uint32 = 0; i < count && program.types.argumentCount(given) === count; i += 1) {
        const part = at(program, program.types.argument(pattern, i), program.types.argument(given, i), variable);
        if (part !== null) {
            return part;
        }
    }
    return null;
}
