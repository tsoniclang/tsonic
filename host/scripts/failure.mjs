export function failureLayout(shape) {
    if (shape === null) return null;
    const [kind, code] = shape.parts;
    if (shape.parts.length !== 2 || kind.name !== "kind" || code.name !== "nativeCode" ||
        kind.shape.family !== "union" || code.shape.family !== "union") throw Error("Invalid HostFailure fields");
    const names = kind.shape.parts.map(({ shape: choice }) => {
        if (choice.family !== "nominal" || choice.parts.length !== 0 || !/^[\p{ID_Start}_]\p{ID_Continue}*$/u.test(choice.label)) {
            throw Error("Invalid failure kind " + choice.label);
        }
        return choice.label;
    });
    if (new Set(names).size !== names.length) throw Error("Ambiguous failure kind");
    const cases = code.shape.parts.map(part => part.shape.family);
    if (cases.length !== 3 || !["int32", "string", "null"].every(family => cases.includes(family))) {
        throw Error("Incompatible native code domain");
    }
    return { names, absent: cases.indexOf("null"), text: cases.indexOf("string"), number: cases.indexOf("int32") };
}
