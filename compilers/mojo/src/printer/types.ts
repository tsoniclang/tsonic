import { Id } from "@base/identity/id";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import { decimal } from "../platform/format.js";
import type { Binding } from "../tree/binding.js";
import { Intrinsic, NumberName } from "../tree/intrinsic.js";
import type { Run } from "../tree/run.js";
import type { Tree } from "../tree/tree.js";
import {
    LoanOrigin,
    OriginOf,
    OriginOfPlaces,
    ReadReference,
    OperationName,
    VariableName,
    InteriorOrigin,
    PlaceType,
    Associated,
    TraitPair,
    ComputedName,
    NamedArgument,
    type Convention,
    conventionEnd,
    CountName,
    MethodType,
    type OriginName,
    TextName,
    TruthName,
    type Type,
} from "../tree/type.js";
import { Names } from "./names.js";
import { identifier, quote } from "./words.js";
import { Writer } from "./writer.js";

// The text of a module while it grows, with the names in it. Types are printed here.
export class TypePrinter {
    readonly tree: borrow<Tree>;
    names: Names;
    out: Writer;

    constructor(tree: Tree) {
        this.tree = tree;
        this.names = new Names(tree.bindings);
        this.out = new Writer();
    }

    name(this: mut<TypePrinter>, binding: Id<Binding>): void {
        identifier(this.out, this.names.of(binding));
    }
    intrinsic(this: mut<TypePrinter>, name: string): void {
        this.out.text(this.names.intrinsic(name));
    }

    private origin(this: mut<TypePrinter>, name: OriginOf): void {
        if (name.immutable) {
            this.intrinsic("ImmOrigin");
            this.out.text("(");
        }
        this.intrinsic("origin_of");
        this.out.text("(");
        if (name.receiver) {
            this.out.text("self");
        }
        for (let i: uint32 = 0; i < name.inputs.count; i += 1) {
            if (name.receiver || i !== 0) {
                this.out.text(", ");
            }
            const input = this.tree.bindings.item(name.inputs, i);
            this.name(input);
        }
        this.out.text(name.immutable ? "))" : ")");
    }

    private places(this: mut<TypePrinter>, name: OriginOfPlaces): void {
        if (name.immutable) {
            this.intrinsic("ImmOrigin");
            this.out.text("(");
        }
        this.intrinsic("origin_of");
        this.out.text("(");
        for (let i: uint32 = 0; i < name.places.count; i += 1) {
            if (i !== 0) {
                this.out.text(", ");
            }
            const place = this.tree.types.item(name.places, i);
            this.type(place);
        }
        this.out.text(name.immutable ? "))" : ")");
    }

    type(this: mut<TypePrinter>, id: Id<Type>): void {
        const row = this.tree.types.at(id);
        const name = row.name;
        if (is<Id<Binding>>(name)) {
            this.name(name);
        } else if (is<LoanOrigin>(name)) {
            this.intrinsic("type_of");
            this.out.text("(");
            this.name(name.source);
            if (name.optional) {
                this.out.text(".value()");
            }
            this.out.text(").");
            const arm = name.arm;
            this.out.text(arm === null ? "origin" : arm.name);
        } else if (is<OriginOf>(name)) {
            this.origin(name);
        } else if (is<OriginOfPlaces>(name)) {
            this.places(name);
        } else if (is<ReadReference>(name)) {
            this.out.text("ref[");
            this.type(name.origin);
            this.out.text("] ");
            this.type(name.target);
        } else if (is<PlaceType>(name)) {
            this.intrinsic("type_of");
            this.out.text("(");
            this.name(name.owner);
            const field = name.field;
            if (field !== null) {
                this.out.text(".");
                identifier(this.out, field);
            }
            if (name.indirect) {
                this.out.text("[]");
            }
            this.out.text(")");
        } else if (is<VariableName>(name)) {
            if (name.member) {
                this.out.text("Self.");
            }
            this.name(name.binding);
        } else if (is<OperationName>(name)) {
            this.operand(name.left);
            this.out.text(" ");
            this.out.text(name.operator.text);
            this.out.text(" ");
            this.operand(name.right);
        } else if (is<TraitPair>(name)) {
            this.type(name.first);
            this.out.text(" & ");
            this.type(name.second);
        } else if (is<Associated>(name)) {
            this.type(name.owner);
            this.out.text(".");
            identifier(this.out, name.name);
        } else if (is<InteriorOrigin>(name)) {
            this.intrinsic("type_of");
            this.out.text("(");
            this.intrinsic(name.span ? "StringSpan" : "Pointer");
            this.out.text(name.span ? "(self." : "(to=self.");
            identifier(this.out, name.field);
            const arm = name.arm;
            if (name.scheduled) {
                this.out.text(".value().at())).origin");
            } else if (arm === null) {
                this.out.text(name.indirect ? ".value()[])).origin" : ".value())).origin");
            } else {
                this.out.text("[");
                this.type(arm);
                this.out.text("])).origin");
            }
        } else if (is<NamedArgument>(name)) {
            identifier(this.out, name.name);
            this.out.text("=");
            this.type(name.value);
        } else if (is<ComputedName>(name)) {
            this.name(name.callee);
        } else if (is<CountName>(name)) {
            this.out.text(decimal(name.value));
        } else if (is<TruthName>(name)) {
            this.out.text(name.value ? "True" : "False");
        } else if (is<TextName>(name)) {
            const prefix = name.prefix;
            if (prefix !== null) {
                this.name(prefix);
                this.out.text(" + ");
            }
            quote(this.out, name.value);
        } else if (is<Intrinsic>(name)) {
            this.intrinsic(name.name);
        } else if (is<MethodType>(name)) {
            this.method(name);
        } else {
            this.word(name);
        }
        if (row.inputs.count !== 0) {
            this.types(row.inputs);
        }
        if (is<ComputedName>(name)) {
            this.out.text("()");
        }
    }

    private operand(this: mut<TypePrinter>, id: Id<Type>): void {
        const inside = is<OperationName>(this.tree.types.at(id).name);
        if (inside) {
            this.out.text("(");
        }
        this.type(id);
        if (inside) {
            this.out.text(")");
        }
    }

    // `deinit self` takes an owner. A thin function type spells this `var`.
    private method(this: mut<TypePrinter>, type: MethodType): void {
        this.out.text("def(");
        if (type.receiver.convention.same(conventionEnd)) {
            this.out.text("var ");
        } else {
            this.convention(type.receiver.convention);
        }
        this.type(type.receiver.type);
        const inputs = type.parameters;
        for (let i: uint32 = 0; i < inputs.count; i += 1) {
            this.out.text(", ");
            const input = this.tree.parameters.at(this.tree.parameters.item(inputs, i));
            this.convention(input.convention);
            this.type(input.type);
        }
        this.out.text(")");
        this.raises(type.outcome.error);
        this.out.text(type.thin ? " thin -> " : " -> ");
        const result = type.outcome.value;
        if (result === null) {
            this.out.text("None");
        } else {
            this.type(result);
        }
    }

    private word(this: mut<TypePrinter>, name: NumberName | OriginName): void {
        if (is<NumberName>(name)) {
            this.intrinsic("DType");
        } else {
            this.out.text("Self");
        }
        this.out.text(".");
        this.out.text(is<NumberName>(name) ? name.name : name.name);
    }

    types(this: mut<TypePrinter>, inputs: Run<Type>): void {
        this.out.text("[");
        for (let position: uint32 = 0; position < inputs.count; position += 1) {
            if (position !== 0) {
                this.out.text(", ");
            }
            const input = this.tree.types.item(inputs, position);
            this.type(input);
        }
        this.out.text("]");
    }

    convention(this: mut<TypePrinter>, convention: Convention): void {
        this.out.text(convention.text);
    }

    raises(this: mut<TypePrinter>, error: Id<Type> | null): void {
        if (error === null) {
            return;
        }
        this.out.text(" raises ");
        this.type(error);
    }
}
