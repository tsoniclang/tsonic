// The reference's reserved words plus the additional tokens and argument conventions
// of the pinned compiler. This fixture includes words Tsonic cannot declare directly.
export const keywordNames = `
    False None Self True and as assert break comptime continue def elif else except
    finally for from if import in is not or pass raise ref return struct trait try type_of var while with
    abi alias async await case class del enum extension fn global guard lambda let match
    conforms_to nonlocal origin_of owned raises thin union unified where yield
    deinit imm mut out read self _
`
    .trim()
    .split(/\s+/);

export function keywordProgram(api, write) {
    const main = api.createBuilder();
    const functions = api.createBuilder();
    const parameters = api.createBuilder();
    const print = api.nameBinding(main, "show");
    api.importItem(main, "std.prelude", "print", print);
    const calls = [];
    const invoke = (name, argument) => {
        api.gatherValue(main, argument);
        return api.invoke(main, api.reference(main, name));
    };
    for (const [i, word] of keywordNames.entries()) {
        const type = api.createBuilder();
        api.primitiveField(type, word, "Int32");
        api.structItem(type, api.nameBinding(type, word));
        write(word + ".mojo", api.print(type));

        const value = api.integer(functions, 0, i + 1, true);
        api.gatherStatement(functions, api.giveBack(functions, value));
        api.functionItem(functions, api.nameBinding(functions, word), "Int32", null, api.takeBlock(functions));

        const arg = api.nameBinding(parameters, word);
        api.gatherParameter(parameters, "", arg, "Int32");
        api.gatherStatement(parameters, api.giveBack(parameters, api.reference(parameters, arg)));
        const pass = api.nameBinding(parameters, "pass" + i);
        api.functionItem(parameters, pass, "Int32", null, api.takeBlock(parameters));
        const forward = api.nameBinding(main, "forward" + i);
        api.importItem(main, "arguments", "pass" + i, forward);

        const make = api.nameBinding(main, "Type" + i);
        const call = api.nameBinding(main, "call" + i);
        api.importItem(main, word, word, make);
        api.importItem(main, "functions", word, call);
        const local = api.nameBinding(main, word);
        const result = api.invoke(main, api.reference(main, call));
        const field = api.fieldRead(main, invoke(make, invoke(forward, result)), word);
        calls.push(api.variable(main, local, "Int32", field));
        calls.push(api.evaluate(main, invoke(print, api.reference(main, local)), true));
    }
    write("arguments.mojo", api.print(parameters));
    write("functions.mojo", api.print(functions));
    for (const statement of calls) {
        api.gatherStatement(main, statement);
    }
    api.functionItem(main, api.nameBinding(main, "main"), null, null, api.takeBlock(main));
    write("main.mojo", api.print(main));
    return keywordNames.map((_, i) => i + 1 + "\n").join("");
}
