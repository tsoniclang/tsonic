// Observe the actual alternative and its named edges inside the checked client.
import { nodeKinds } from "./kinds.mjs";

const direct = new Set([
    "Module",
    "Block",
    "Call",
    "Index",
    "Member",
    "Arrow",
    "Conditional",
    "Return",
    "ModuleConstant",
    "TypeApplication",
    "FunctionType",
    "UnionType",
    "Branch",
    "ForLoop",
]);

const access = {
    nameId: "return nameId(view, node);",
    spelling: "return spelling(view, node);",
    definitionName: "return definitionName(view, node);",
    constraintHead: "return headOf(view, node);",
    body: 'const value = bodyOf(view, node); if (value === null) throw new Error("Expected body"); return value;',
    parameterCount:
        'const slots = parameters(view, node); if (slots === null) throw new Error("Expected parameters"); return slots.count;',
    parameter: `const slots = parameters(view, node);
        if (slots === null || index >= slots.count) invalidRange("Parameter index");
        return view.child(node, slots.first + index);`,
};

const observations = {
    role: `if (is<Routine>(row)) return row.modifiers.role.label;
        if (is<Identifier>(row)) return row.role.label;
        if (is<Contract>(row)) return row.role.label;
        if (is<Parameter>(row)) return row.role.label;
        if (is<TypeSequence>(row)) return row.role.label;
        if (is<Link>(row)) return row.role.label;`,
    operator: `if (is<Unary>(row)) return row.operator.label;
        if (is<Binary>(row)) return row.operator.label;
        if (is<Assignment>(row)) return row.operator.label;`,
    leaf: `if (is<Primitive>(row)) return row.label;
        if (is<SyntaxLiteral>(row)) return row.label;`,
    isExported: `if (is<ModuleConstant>(row) || is<Contract>(row) || is<Routine>(row) || is<TypeAlias>(row))
        return exported(view, node);`,
    result: `if (is<Routine>(row)) return row.written().of(node);
        if (is<FunctionType>(row)) return row.result.of(node);`,
    kind: nodeKinds
        .map(({ name, label }) => `if (is<Node${name}>(row)) return ${label === null ? `"${name}"` : "row." + label};`)
        .join("\n        "),
    arrowBody: "if (is<Arrow>(row)) return row.body.of(node);",
    constantValue: "if (is<ModuleConstant>(row)) return row.value.of(node);",
    readonlyField: "if (is<Field>(row)) return row.frozen;",
    argumentCount: "if (is<Call>(row)) return row.inputs.count;",
    argument: `if (is<Call>(row)) {
        if (index >= row.inputs.count) invalidRange("Argument index");
        return view.child(node, row.inputs.first + index);
    }`,
};

for (const [name, type, edge] of [
    ["receiver", "Routine", "parameters.receiver"],
    ["arrowResult", "Arrow", "annotation"],
    ["localType", "Parameter", "annotation"],
    ["typeArguments", "Call", "typeArguments"],
    ["implementations", "Contract", "header.implementations"],
]) {
    observations[name] = `if (is<${type}>(row)) {
        const edge = row.${edge};
        return edge === null ? null : edge.of(node);
    }`;
}

export function syntaxProbe(name) {
    if (Object.hasOwn(access, name)) {
        return access[name];
    }
    if (name.startsWith("is") && direct.has(name.slice(2))) {
        return `return is<${name.slice(2)}>(view.production(node));`;
    }
    if (!Object.hasOwn(observations, name)) {
        return null;
    }
    return `const row = view.production(node);
        ${observations[name]}
        throw new Error("Unexpected production for ${name}");`;
}
