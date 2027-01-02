import { move, type owned } from "@platform/core";
import { concat, decimal } from "../platform/format.js";
import type { Id } from "@base/identity/id";
import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Binding } from "./binding.js";
import type { Intrinsic, NumberName } from "./intrinsic.js";
import type { BinaryOperator } from "./operator.js";
import type { Run } from "./run.js";

// A number as an input of a type, such as the count of an array.
export class CountName implements ImplicitlyCopyable {
    readonly value: uint32;

    constructor(value: uint32) {
        this.value = value;
    }
}

// A truth value as an input of a type, such as whether counts are atomic.
export class TruthName implements ImplicitlyCopyable {
    readonly value: boolean;

    constructor(value: boolean) {
        this.value = value;
    }
}

// A text as an input of a function that is computed when the program is built.
export class TextName implements ImplicitlyCopyable {
    readonly value: string;
    readonly prefix: Id<Binding> | null;

    constructor(value: string, prefix: Id<Binding> | null) {
        this.prefix = prefix;
        this.value = value;
    }
}

// A parameter of the struct in which the type stands, written `Self.r`.
class OriginName implements ImplicitlyCopyable {
    readonly name: string;
    // The trait of Mojo that it has.
    readonly bound: string;

    constructor(name: string, bound: string) {
        this.name = name;
        this.bound = bound;
    }
}

export type { OriginName };

export const originRead = new OriginName("origin_r", "ImmOrigin");

export function readOrigin(position: uint32): OriginName {
    if (position === 0) {
        return originRead;
    }
    return new OriginName(concat(originRead.name, decimal(position)), originRead.bound);
}

export function changeOrigin(name: string): OriginName {
    return new OriginName(name, "Origin");
}

export const originChange = new OriginName("origin_m", "MutOrigin");

// A named compile-time argument can bind an inferred parameter of a function used as a value.
export class NamedArgument implements ImplicitlyCopyable {
    readonly name: string;
    readonly value: Id<Type>;

    constructor(name: string, value: Id<Type>) {
        this.name = name;
        this.value = value;
    }
}

// A function that is computed from types when the program is built, such as the number of words of a union.
export class ComputedName implements ImplicitlyCopyable {
    readonly callee: Id<Binding>;

    constructor(callee: Id<Binding>) {
        this.callee = callee;
    }
}

// An input of a function type.
export class SignatureInput implements ImplicitlyCopyable {
    readonly convention: Convention;
    readonly type: Id<Type>;

    constructor(convention: Convention, type: Id<Type>) {
        this.convention = convention;
        this.type = type;
    }
}

// What a function gives: a value or nothing, and the type of the error if it can fail.
export class Outcome implements ImplicitlyCopyable {
    readonly value: Id<Type> | null;
    readonly error: Id<Type> | null;

    constructor(value: Id<Type> | null, error: Id<Type> | null) {
        this.value = value;
        this.error = error;
    }
}

export class TypeParameter implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;
    readonly constraint: Id<Type>;
    // The argument where a use names none, or null.
    readonly usual: Id<Type> | null;

    constructor(binding: Id<Binding>, constraint: Id<Type>, usual: Id<Type> | null) {
        this.binding = binding;
        this.constraint = constraint;
        this.usual = usual;
    }
}

export class Parameter implements ImplicitlyCopyable {
    referenceOrigin: Id<Type> | null;
    defaultNone: boolean;
    readonly convention: Convention;
    readonly binding: Id<Binding>;
    readonly type: Id<Type>;

    constructor(convention: Convention, binding: Id<Binding>, type: Id<Type>) {
        this.referenceOrigin = null;
        this.defaultNone = false;
        this.convention = convention;
        this.binding = binding;
        this.type = type;
    }
}

// A saved place supplies the exact type of a value or one of its fields.
export class PlaceType implements ImplicitlyCopyable {
    readonly owner: Id<Binding>;
    readonly field: string | null;

    readonly indirect: boolean;
    constructor(owner: Id<Binding>, field: string | null, indirect: boolean) {
        this.owner = owner;
        this.field = field;
        this.indirect = indirect;
    }
}

// A callable bound or a thin method address, with the leading argument separate.
export class MethodType implements ImplicitlyCopyable {
    readonly thin: boolean;
    readonly receiver: SignatureInput;
    readonly parameters: Run<Parameter>;
    readonly outcome: Outcome;

    constructor(receiver: SignatureInput, parameters: Run<Parameter>, outcome: Outcome, thin: boolean) {
        this.thin = thin;
        this.receiver = receiver;
        this.parameters = parameters;
        this.outcome = outcome;
    }
}

// A type supplied by another type, such as the device representation of a native value.
export class Associated implements ImplicitlyCopyable {
    readonly owner: Id<Type>;
    readonly name: string;

    constructor(owner: Id<Type>, name: string) {
        this.owner = owner;
        this.name = name;
    }
}

export class TraitPair implements ImplicitlyCopyable {
    readonly first: Id<Type>;
    readonly second: Id<Type>;

    constructor(first: Id<Type>, second: Id<Type>) {
        this.first = first;
        this.second = second;
    }
}

export class LoanOrigin implements ImplicitlyCopyable {
    readonly source: Id<Binding>;
    readonly optional: boolean;
    readonly arm: OriginName | null;
    constructor(source: Id<Binding>, optional: boolean, arm: OriginName | null) {
        this.source = source;
        this.optional = optional;
        this.arm = arm;
    }
}

export class OriginOf implements ImplicitlyCopyable {
    readonly receiver: boolean;
    readonly inputs: Run<Binding>;
    readonly immutable: boolean;

    constructor(receiver: boolean, inputs: Run<Binding>, immutable: boolean) {
        this.receiver = receiver;
        this.inputs = inputs;
        this.immutable = immutable;
    }
}

// origin_of(self.rows, spare). Each place is a name or a field of a place.
export class OriginOfPlaces implements ImplicitlyCopyable {
    readonly places: Run<Type>;
    readonly immutable: boolean;

    constructor(places: Run<Type>, immutable: boolean) {
        this.places = places;
        this.immutable = immutable;
    }
}

// The lifetime of an optional or variant payload inside the method receiver.
export class InteriorOrigin implements ImplicitlyCopyable {
    readonly span: boolean;
    readonly field: string;

    readonly indirect: boolean;
    readonly scheduled: boolean;

    readonly arm: Id<Type> | null;

    constructor(field: string, indirect: boolean, scheduled: boolean, arm: Id<Type> | null, span: boolean) {
        this.span = span;
        this.scheduled = scheduled;
        this.arm = arm;
        this.field = field;
        this.indirect = indirect;
    }
}

export class VariableName implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;
    readonly member: boolean;
    constructor(binding: Id<Binding>, member: boolean) {
        this.binding = binding;
        this.member = member;
    }
}

// N - 1, where a parameter of the function or struct is a number.
export class OperationName implements ImplicitlyCopyable {
    readonly operator: BinaryOperator;
    readonly left: Id<Type>;
    readonly right: Id<Type>;
    constructor(operator: BinaryOperator, left: Id<Type>, right: Id<Type>) {
        this.operator = operator;
        this.left = left;
        this.right = right;
    }
}

export class ReadReference implements ImplicitlyCopyable {
    readonly origin: Id<Type>;
    readonly target: Id<Type>;
    constructor(origin: Id<Type>, target: Id<Type>) {
        this.origin = origin;
        this.target = target;
    }
}

export type TypeName =
    | ReadReference
    | VariableName
    | OperationName
    | LoanOrigin
    | OriginOf
    | OriginOfPlaces
    | InteriorOrigin
    | PlaceType
    | TraitPair
    | Associated
    | MethodType
    | Intrinsic
    | NumberName
    | CountName
    | TruthName
    | TextName
    | OriginName
    | NamedArgument
    | ComputedName
    | Id<Binding>;

// A type of Mojo, such as `Int32` or `List[Int32]`. The inputs stand in brackets.
export class Type implements ImplicitlyCopyable {
    readonly name: TypeName;
    readonly inputs: Run<Type>;

    constructor(name: owned<TypeName>, inputs: Run<Type>) {
        this.name = move(name);
        this.inputs = inputs;
    }
}

class Convention implements ImplicitlyCopyable {
    readonly text: string;

    constructor(text: string) {
        this.text = text;
    }
    same(other: Convention): boolean {
        return this.text === other.text;
    }
}

export type { Convention };

export const conventionRead = new Convention("");
export const conventionChange = new Convention("mut ");
export const conventionOwn = new Convention("var ");
export const conventionMake = new Convention("out ");
// The caller names this input and all after it.
export const conventionNamed = new Convention("*, ");
export const conventionEnd = new Convention("deinit ");
// The actual argument supplies the origin of this address-preserving loan.
export const conventionPlace = new Convention("ref ");
