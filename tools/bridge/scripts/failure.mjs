// Compiler selection owns the ordered vocabulary. Check that the detached ids
// address that exact graph before using the plan to encode or restore a failure.
export function failureLayout(selected) {
    if (selected === null) {
        return null;
    }
    const { plan, report, detail } = selected;
    if (
        !Number.isSafeInteger(plan.factory) ||
        plan.factory < 0 ||
        !report.parts.some(part => part.type === detail.id && part.name === "detail")
    ) {
        throw Error("Failure plan and report refer to different graphs");
    }
    const contents = detail.parts.filter(part => part.shape.family !== "null");
    if (detail.family !== "union" || detail.parts.length !== 2 || contents.length !== 1) {
        throw Error("Expected the checked optional failure detail");
    }
    const [kind, code] = contents[0].shape.parts;
    const members = kind?.shape.family === "union" ? kind.shape.parts.map(part => part.shape) : [kind?.shape];
    if (!Array.isArray(plan.kinds) || !plan.kinds.length || members.length !== plan.kinds.length) {
        throw Error("Missing checked failure alternatives");
    }
    const names = plan.kinds.map((item, i) => {
        if (
            members[i]?.id !== item.id ||
            members[i].family !== "nominal" ||
            typeof item.name !== "string" ||
            !/^[\p{ID_Start}_]\p{ID_Continue}*$/u.test(item.name)
        ) {
            throw Error("Inconsistent failure alternative " + i);
        }
        return item.name;
    });
    if (new Set(names).size !== names.length) {
        throw Error("Ambiguous failure kind");
    }
    const cases = code?.shape.parts.map(part => part.shape.family) ?? [];
    if (cases.length !== 3 || !["int32", "string", "null"].every(family => cases.includes(family))) {
        throw Error("Incompatible native code domain");
    }
    return { names, absent: cases.indexOf("null"), text: cases.indexOf("string"), number: cases.indexOf("int32") };
}
