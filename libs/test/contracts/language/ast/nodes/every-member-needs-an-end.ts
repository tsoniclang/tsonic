import { ArrayType, BasicType, ClassType, FunctionAst, ListType, RecordType, TypeAst, TypeReference, UnionType } from "common:ast";
function name(type: TypeAst): string {
    switch (type) {
        case is<BasicType>: return "basic";
        case is<ListType>: return "list";
        case is<ArrayType>: return "array";
        case is<UnionType>: return "union";
        case is<RecordType>: return "record";
        case is<ClassType>: return "class";
    }
}