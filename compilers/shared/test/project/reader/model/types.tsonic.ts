import { reference } from "lang:classes";
import { Copy } from "lang:capabilities";

export class TypeReference implements Copy {
    private readonly type: uint32;

    private constructor(type: uint32) {
        this.type = type;
    }

    same(other: TypeReference): boolean {
        return this.type === other.type;
    }
}

export type TypeAst = BasicType | RefinedType | ListType | ArrayType | UnionType | RecordType | ClassType | LaterType;

@reference
export class BasicType {
    readonly name: string;

    private constructor(name: string) {
        this.name = name;
    }
}

@reference
export class RefinedType {
    readonly base: TypeReference;

    private constructor(base: TypeReference) {
        this.base = base;
    }
}

@reference
export class ListType {
    readonly element: TypeReference;

    private constructor(element: TypeReference) {
        this.element = element;
    }
}

@reference
export class ArrayType {
    readonly element: TypeReference;
    readonly length: uint32;

    private constructor(element: TypeReference, length: uint32) {
        this.element = element;
        this.length = length;
    }
}

@reference
export class UnionType {
    readonly members: TypeReference[];
    readonly absent: boolean;

    private constructor(members: owned<TypeReference[]>, absent: boolean) {
        this.members = move(members);
        this.absent = absent;
    }
}

@reference
export class RecordType {
    readonly fields: FieldAst[];

    private constructor(fields: owned<FieldAst[]>) {
        this.fields = move(fields);
    }
}

@reference
export class ClassType {
    readonly fields: FieldAst[];
    readonly construction: ConstructorAst | null;
    readonly hidden: boolean;
    readonly drop: boolean;
    readonly finish: boolean;
    readonly arguments: (TypeReference | null)[];
    private readonly declaration: uint32;

    private constructor(
        fields: owned<FieldAst[]>,
        construction: owned<ConstructorAst | null>,
        hidden: boolean,
        drop: boolean,
        finish: boolean,
        args: owned<(TypeReference | null)[]>,
        declaration: uint32,
    ) {
        this.fields = move(fields);
        this.construction = move(construction);
        this.hidden = hidden;
        this.drop = drop;
        this.finish = finish;
        this.arguments = move(args);
        this.declaration = declaration;
    }

    sameDeclaration(other: ClassType): boolean {
        return this.declaration === other.declaration;
    }
}

@reference
class LaterType {
    private constructor() {}
}

@reference
export class FieldAst {
    readonly name: string;
    readonly type: TypeReference;

    private constructor(name: string, type: TypeReference) {
        this.name = name;
        this.type = type;
    }
}

@reference
export class ConstructorAst {
    readonly inputs: InputAst[];
    readonly missing: FieldAst[];

    private constructor(inputs: owned<InputAst[]>, missing: owned<FieldAst[]>) {
        this.inputs = move(inputs);
        this.missing = move(missing);
    }
}

@reference
export class InputAst {
    readonly name: string;
    readonly type: TypeReference;
    readonly owned: boolean;
    readonly rest: boolean;

    private constructor(name: string, type: TypeReference, owned: boolean, rest: boolean) {
        this.name = name;
        this.type = type;
        this.owned = owned;
        this.rest = rest;
    }
}
