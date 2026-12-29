// A declaration of the test client as a call: its owner, name, inputs and result, and the source of the function that makes it.
import ts from "typescript";

export function operation(owner, member, tree) {
    const ctor = ts.isConstructorDeclaration(member);
    const factory = ctor || !!member.modifiers?.some(m => m.kind === ts.SyntaxKind.StaticKeyword);
    const name = ctor ? "create" : member.name.text;
    const args = member.parameters.map(p => ({
        id: p.name.text,
        type: p.type.getText(tree),
        optional: !!p.questionToken,
    }));
    const result = ctor ? owner : member.type.getText(tree);
    return { owner, name, factory, ctor, args, result };
}

export function body(method) {
    const { owner, name, args, result, ctor, factory } = method;
    const inputs = args.filter(p => p.id !== "this");
    const receiver = args.find(p => p.id === "this")?.type ?? owner;
    const params = inputs.map(p => p.id + ": " + p.type);
    if (!factory) {
        params.unshift("view: " + receiver);
    }
    const target = receiver.startsWith("owned<") ? "move(view)" : "view";
    const call = ctor ? "new " + owner : (factory ? owner : target) + "." + name;
    const actuals = inputs.map(p => (p.type.startsWith("owned<") ? "move(" + p.id + ")" : p.id));
    const output = result.replace(", this>", ", view>");
    const statement = output === "void" ? "" : "return ";
    return (
        "export function " +
        symbol(method) +
        "(" +
        params.join(", ") +
        "): " +
        output +
        " { " +
        statement +
        call +
        "(" +
        actuals.join(", ") +
        "); }"
    );
}

export function symbol(method) {
    return "read" + method.owner.replace(/[<>]/g, "") + "_" + method.name;
}
