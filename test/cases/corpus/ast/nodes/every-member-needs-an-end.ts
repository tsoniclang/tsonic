function name(type: TypeAst): string {
    switch (type) {
        case is<BasicType>: return "basic";
        case is<ListType>: return "list";
        case is<ArrayType>: return "array";
        case is<MapType>: return "map";
        case is<UnionType>: return "union";
        case is<RecordType>: return "record";
        case is<ClassType>: return "class";
    }
}