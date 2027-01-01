/** [lld] TraitItem carries a run of associated requirements in StructField rows. StructForm carries a separate run of associated definitions. Neither run occupies value storage. */
/** [lld] TraitItem binds a list of required methods. StructForm carries an optional run of static conformances, independent of frame and cleanup traits. */
/** [lld] Each generic declaration binds one consecutive run of local type parameters. */
import { design } from "../../design.js";
import type { Id } from "@base/identity/id";
import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Binding } from "./binding.js";
import type { Expression } from "./expression.js";
import type { Deprecation, Routine } from "./routine.js";
import type { Run } from "./run.js";
import type { Convention, Type, TypeParameter } from "./type.js";

export class Import implements ImplicitlyCopyable {
    readonly module: string;
    readonly name: string;
    readonly binding: Id<Binding>;

    constructor(module: string, name: string, binding: Id<Binding>) {
        design();
    }
}

export class FunctionItem implements ImplicitlyCopyable {
    variables: Run<TypeParameter> | null;
    readonly binding: Id<Binding>;
    readonly routine: Routine;

    constructor(binding: Id<Binding>, routine: Routine) {
        design();
    }
}

export class AliasItem implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;
    readonly target: Id<Binding>;

    constructor(binding: Id<Binding>, target: Id<Binding>) {
        design();
    }
}

export class ConstantItem implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;
    readonly type: Id<Type>;
    readonly value: Id<Expression>;

    constructor(binding: Id<Binding>, type: Id<Type>, value: Id<Expression>) {
        design();
    }
}

export class StructField implements ImplicitlyCopyable {
    readonly name: string;
    readonly type: Id<Type>;

    constructor(name: string, type: Id<Type>) {
        design();
    }
}

class CopyForm implements ImplicitlyCopyable {
    readonly trait: string | null;
    readonly bits: boolean;

    constructor(trait: string | null, bits: boolean) {
        this.trait = trait;
        this.bits = bits;
    }
}

export type { CopyForm };

export const copyNever = new CopyForm(null, false);
export const copyWritten = new CopyForm("Copyable", false);
export const copySilent = new CopyForm("ImplicitlyCopyable", false);
export const copyBits = new CopyForm("TrivialRegisterPassable", true);

export class StructEnd implements ImplicitlyCopyable {
    readonly trait: Id<Binding> | null;
    /** [lld] The trait of a union that knows an end without its planned arms, or null. */
    readonly leaves: Id<Binding> | null;
    /** [lld] The parameters whose arguments decide whether Mojo can release the values by itself. Null if it never can. */
    readonly given: Run<TypeParameter> | null;

    constructor(trait: Id<Binding> | null, leaves: Id<Binding> | null, given: Run<TypeParameter> | null) {
        design();
    }
}

export class ElementTrait implements ImplicitlyCopyable {
    readonly name: Id<Binding>;
    readonly element: Id<Type>;
    readonly associated: string;
    readonly executor: Id<Type> | null;

    constructor(name: Id<Binding>, element: Id<Type>, associated: string, executor: Id<Type> | null) {
        design();
    }
}

export class StructForm implements ImplicitlyCopyable {
    contracts: Run<Type> | null;
    associated: Run<StructField> | null;
    copied: Run<TypeParameter> | null;
    readOrigins: uint32;
    /** [lld] The complete ordered native origin parameters for change. Null when the header needs none. */
    readonly changes: Run<Type> | null;
    readonly copies: CopyForm;
    readonly end: StructEnd | null;
    readonly trait: Id<Binding> | ElementTrait | null;

    constructor(
        reads: boolean,
        changes: Run<Type> | null,
        copies: CopyForm,
        end: StructEnd | null,
        trait: Id<Binding> | ElementTrait | null,
    ) {
        design();
    }
}

export class Method implements ImplicitlyCopyable {
    /** [lld] Type parameters of its own, beside those of the struct. */
    variables: Run<TypeParameter> | null;
    /** [lld] The parameters of the struct that Mojo must be able to end: where conforms_to(Self.V, Deinitable). */
    conditions: Run<TypeParameter> | null;

    readonly name: string;
    readonly self: Convention;
    readonly type: Id<Type> | null;
    readonly routine: Routine;

    constructor(name: string, self: Convention, type: Id<Type> | null, routine: Routine) {
        design();
    }
}

export class StructLabels implements ImplicitlyCopyable {
    readonly alignment: uint32 | null;
    readonly message: string | null;
    readonly notes: Run<Deprecation>;

    constructor(alignment: uint32 | null, message: string | null, notes: Run<Deprecation>) {
        design();
    }
}

export class StructItem implements ImplicitlyCopyable {
    variables: Run<TypeParameter> | null;
    readonly binding: Id<Binding>;
    readonly form: StructForm;
    readonly fields: Run<StructField>;
    readonly methods: Run<Method>;
    readonly labels: StructLabels | null;

    constructor(
        binding: Id<Binding>,
        form: StructForm,
        fields: Run<StructField>,
        methods: Run<Method>,
        labels: StructLabels | null,
    ) {
        design();
    }
}

export class TraitItem implements ImplicitlyCopyable {
    readonly associated: Run<StructField>;
    readonly binding: Id<Binding>;
    readonly methods: Run<Method>;
    constructor(binding: Id<Binding>, methods: Run<Method>, associated: Run<StructField>) {
        design();
    }
}

export type Item = TraitItem | Import | Deprecation | FunctionItem | ConstantItem | AliasItem | StructItem;
