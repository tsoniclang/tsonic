/** [lld] LoanOrigin projects the origin of a bound pointer, span, optional payload or a named origin parameter on a view. This projection evaluates no term. */
/** [lld] A formal that supplies a retained place holds the explicit native reference origin. Other parameters use their existing convention. */
/** [lld] OriginOf holds the native receiver and the exact allocated bindings whose places back this result. Narrow mutable access only at a read boundary. */
/** [lld] Use the origin of the bytes for a StringSpan arm of a read view. A pointer arm uses the origin of the stored place. */
import type { owned } from "@platform/core";
/** [lld] The type owns its incoming name and stores it once. */
/** [lld] Represent a declared type parameter by its binding in a local scope and its qualification by Self inside its owner. */
import { design } from "../../design.js";
import type { Id } from "@base/identity/id";
import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Binding } from "./binding.js";
import type { Intrinsic, NumberName } from "./intrinsic.js";
import type { Run } from "./run.js";

export class CountName implements ImplicitlyCopyable {
    readonly value: uint32;

    constructor(value: uint32) {
        design();
    }
}

export class TruthName implements ImplicitlyCopyable {
    readonly value: boolean;

    constructor(value: boolean) {
        design();
    }
}

export class TextName implements ImplicitlyCopyable {
    readonly value: string;
    readonly prefix: Id<Binding> | null;

    constructor(value: string, prefix: Id<Binding> | null) {
        design();
    }
}

class OriginName implements ImplicitlyCopyable {
    readonly name: string;
    readonly bound: string;

    constructor(name: string, bound: string) {
        this.name = name;
        this.bound = bound;
    }
}

export type { OriginName };

export const originRead = new OriginName("origin_r", "ImmOrigin");

export function readOrigin(position: uint32): OriginName {
    design();
}

/** [lld] A field with a mutable loan accepts its actual Origin in an owner and the immutable form of that origin in a shared view. Opaque mutable protocols retain MutOrigin. */
export function changeOrigin(name: string): OriginName {
    design();
}

export const originChange = new OriginName("origin_m", "MutOrigin");

/** [lld] The formal name and type of a named compile-time argument, including an inferred parameter supplied explicitly. */
export class NamedArgument implements ImplicitlyCopyable {
    readonly name: string;
    readonly value: Id<Type>;

    constructor(name: string, value: Id<Type>) {
        design();
    }
}

export class ComputedName implements ImplicitlyCopyable {
    readonly callee: Id<Binding>;

    constructor(callee: Id<Binding>) {
        design();
    }
}

export class SignatureInput implements ImplicitlyCopyable {
    readonly convention: Convention;
    readonly type: Id<Type>;

    constructor(convention: Convention, type: Id<Type>) {
        design();
    }
}

export class Outcome implements ImplicitlyCopyable {
    readonly value: Id<Type> | null;
    readonly error: Id<Type> | null;

    constructor(value: Id<Type> | null, error: Id<Type> | null) {
        design();
    }
}

/** [lld] Only a type parameter pairs a name with a required native constraint. A trait import remains a binding and a conjunction remains a type expression. */
export class TypeParameter implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;
    readonly constraint: Id<Type>;
    /** [lld] The argument where a use names none, such as `Never` in `release[E: Raised = Never]`. */
    readonly usual: Id<Type> | null;

    constructor(binding: Id<Binding>, constraint: Id<Type>, usual: Id<Type> | null) {
        design();
    }
}

export class Parameter implements ImplicitlyCopyable {
    referenceOrigin: Id<Type> | null;
    defaultNone: boolean;
    readonly convention: Convention;
    readonly binding: Id<Binding>;
    readonly type: Id<Type>;

    constructor(convention: Convention, binding: Id<Binding>, type: Id<Type>) {
        design();
    }
}

export class MethodType implements ImplicitlyCopyable {
    readonly thin: boolean;
    readonly receiver: SignatureInput;
    readonly parameters: Run<Parameter>;
    readonly outcome: Outcome;

    constructor(receiver: SignatureInput, parameters: Run<Parameter>, outcome: Outcome, thin: boolean) {
        design();
    }
}

export class Associated implements ImplicitlyCopyable {
    readonly owner: Id<Type>;
    readonly name: string;

    constructor(owner: Id<Type>, name: string) {
        design();
    }
}

export class TraitPair implements ImplicitlyCopyable {
    readonly first: Id<Type>;
    readonly second: Id<Type>;

    constructor(first: Id<Type>, second: Id<Type>) {
        design();
    }
}

export class LoanOrigin implements ImplicitlyCopyable {
    readonly source: Id<Binding>;
    readonly optional: boolean;
    readonly arm: OriginName | null;
    constructor(source: Id<Binding>, optional: boolean, arm: OriginName | null) {
        design();
    }
}

export class OriginOf implements ImplicitlyCopyable {
    readonly receiver: boolean;
    readonly inputs: Run<Binding>;
    readonly immutable: boolean;

    constructor(receiver: boolean, inputs: Run<Binding>, immutable: boolean) {
        design();
    }
}

/** [lld] The origin of a loan inside a body. Each place is a name or a field of a place. */
export class OriginOfPlaces implements ImplicitlyCopyable {
    readonly places: Run<Type>;
    readonly immutable: boolean;

    constructor(places: Run<Type>, immutable: boolean) {
        design();
    }
}

export class InteriorOrigin implements ImplicitlyCopyable {
    readonly span: boolean;
    readonly field: string;

    readonly indirect: boolean;
    readonly scheduled: boolean;

    readonly arm: Id<Type> | null;

    constructor(field: string, indirect: boolean, scheduled: boolean, arm: Id<Type> | null, span: boolean) {
        design();
    }
}

export class VariableName implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;
    readonly member: boolean;
    constructor(binding: Id<Binding>, member: boolean) {
        design();
    }
}

export class ReadReference implements ImplicitlyCopyable {
    readonly origin: Id<Type>;
    readonly target: Id<Type>;
    constructor(origin: Id<Type>, target: Id<Type>) {
        design();
    }
}

export type TypeName =
    | ReadReference
    | VariableName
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

export class Type implements ImplicitlyCopyable {
    readonly name: TypeName;
    readonly inputs: Run<Type>;

    constructor(name: owned<TypeName>, inputs: Run<Type>) {
        design();
    }
}

class Convention implements ImplicitlyCopyable {
    readonly text: string;

    constructor(text: string) {
        this.text = text;
    }
    same(other: Convention): boolean {
        design();
    }
}

export type { Convention };

export const conventionRead = new Convention("");
export const conventionChange = new Convention("mut ");
export const conventionOwn = new Convention("var ");
export const conventionMake = new Convention("out ");
export const conventionNamed = new Convention("*, ");
export const conventionEnd = new Convention("deinit ");
export const conventionPlace = new Convention("ref ");

/** [lld] type_of(row), or type_of(row.key) for a projected field. */
/** [lld] Select the pointee of a saved pointer only for the slots of the record behind it. */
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
