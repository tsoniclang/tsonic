// Turns the plain objects of generate.mjs into a Tree of the compiler and prints it.
function lower(api) {
    const b = api.createBuilder(),
        bindings = new Map();
    const name = binding => {
        if (!bindings.has(binding)) {
            bindings.set(binding, api.nameBinding(b, binding.wanted));
        }
        return bindings.get(binding);
    };
    const maybe = row => (row === null ? null : expression(row));

    function expression(row) {
        switch (row.kind) {
            case "reference":
                return api.reference(b, name(row.binding));
            case "intrinsic":
                return api.intrinsic(b, row.name);
            case "text":
                return api.text(b, row.value);
            case "truth":
                return api.truth(b, row.value);
            case "integer":
                return api.integer(b, row.high, row.low, row.signed);
            case "float":
                return api.float(b, row.high, row.low, row.single);
            case "unary":
                return api.unary(b, row.operator, expression(row.operand));
            case "binary":
                return api.binary(b, row.operator, expression(row.left), expression(row.right));
            case "choice":
                return api.choice(b, expression(row.test), expression(row.yes), expression(row.no));
            case "invoke": {
                const callee = expression(row.callee);
                for (const id of row.inputs.map(expression)) {
                    api.gatherValue(b, id);
                }
                return api.invoke(b, callee);
            }
            default:
                throw Error("Unknown expression " + row.kind);
        }
    }

    function statement(row) {
        switch (row.kind) {
            case "evaluate":
                return api.evaluate(b, expression(row.value), row.used);
            case "variable":
                return api.variable(b, name(row.binding), row.type, maybe(row.value));
            case "assign":
                return api.assign(b, expression(row.target), expression(row.value));
            case "return":
                return api.giveBack(b, maybe(row.value));
            case "raise":
                return api.raise(b, expression(row.value));
            case "if":
                return api.branch(b, expression(row.test), block(row.yes), row.no === null ? null : block(row.no));
            case "while":
                return api.repeat(b, maybe(row.test), block(row.body));
            case "jump":
                return api.jump(b, row.out);
            case "protect":
                return api.protect(b, block(row.body), name(row.error), block(row.handler));
            default:
                throw Error("Unknown statement " + row.kind);
        }
    }

    function block(rows) {
        for (const id of rows.map(statement)) {
            api.gatherStatement(b, id);
        }
        return api.takeBlock(b);
    }

    return { b, block, expression, name };
}

export function print(api, items) {
    const { b, block, expression, name } = lower(api);
    for (const row of items) {
        switch (row.kind) {
            case "function": {
                const body = block(row.body);
                for (const { convention, binding, type } of row.parameters) {
                    api.gatherParameter(b, convention, name(binding), type);
                }
                api.functionItem(b, name(row.binding), row.result, row.error === null ? null : name(row.error), body);
                break;
            }
            case "constant":
                api.constantItem(b, name(row.binding), row.type, expression(row.value));
                break;
            case "import":
                api.importItem(b, row.module, row.name, name(row.binding));
                break;
            default:
                throw Error("Unknown item " + row.kind);
        }
    }
    return api.print(b);
}
