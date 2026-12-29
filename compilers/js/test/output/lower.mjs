// Turns the plain objects of generate.mjs into a Tree of the compiler and prints it. The answer has the text and the mappings.
// An expression or a statement can have its place in the source as `mark: [line, column, optional path]`.
function once(map, key, make) {
    if (!map.has(key)) {
        map.set(key, make());
    }
    return map.get(key);
}

function name(state, binding) {
    return once(state.bindings, binding, () => state.api.nameBinding(state.b, binding.wanted));
}

function label(state, own) {
    return own === null ? null : once(state.labels, own, () => state.api.newLabel(state.b));
}

function maybe(state, row) {
    return row === null ? null : expression(state, row);
}

function values(state, rows) {
    for (const id of rows.map(row => expression(state, row))) {
        state.api.gatherValue(state.b, id);
    }
}

function routine(state, row) {
    const body = block(state, row.body);
    for (const binding of row.parameters) {
        state.api.gatherParameter(state.b, name(state, binding));
    }
    return body;
}

// Rows inside of others have marks of their own, so the one of this row counts again after them.
function within(state, row, add) {
    const before = state.current;
    state.current =
        row.mark === undefined ? 0 : state.api.mark(state.b, row.mark[0], row.mark[1], row.mark[2] ?? "main.ts");
    state.api.from(state.b, state.current);
    const id = add(state, row);
    state.current = before;
    state.api.from(state.b, state.current);
    return id;
}

function expression(state, row) {
    return within(state, row, addExpression);
}

function statement(state, row) {
    return within(state, row, addStatement);
}

function addExpression(state, row) {
    switch (row.kind) {
        case "reference":
            return state.api.reference(state.b, name(state, row.binding));
        case "imul":
            return state.api.imul(state.b);
        case "nothing":
            return state.api.nothing(state.b, row.empty);
        case "this":
            return state.api.self(state.b);
        case "text":
            return state.api.text(state.b, row.value);
        case "truth":
            return state.api.truth(state.b, row.value);
        case "integer":
            return state.api.integer(state.b, row.negative, row.magnitude);
        case "wide":
            return state.api.wide(state.b, row.high, row.low, row.signed);
        case "float":
            return state.api.float(state.b, row.high, row.low, row.single);
        case "member":
            return state.api.member(state.b, expression(state, row.object), row.name);
        case "element":
            return state.api.element(state.b, expression(state, row.object), expression(state, row.index));
        case "unary":
            return state.api.unary(state.b, row.operator, expression(state, row.operand));
        case "binary":
            return state.api.binary(state.b, row.operator, expression(state, row.left), expression(state, row.right));
        case "choice":
            return state.api.choice(
                state.b,
                expression(state, row.test),
                expression(state, row.yes),
                expression(state, row.no),
            );
        case "assign":
            return state.api.assign(state.b, expression(state, row.target), expression(state, row.value));
        case "yield":
            return state.api.suspend(state.b, maybe(state, row.value));
        case "invoke": {
            const callee = expression(state, row.callee);
            values(state, row.inputs);
            return state.api.invoke(state.b, callee);
        }
        case "create":
            values(state, row.inputs);
            return row.binding === null
                ? state.api.createArray(state.b)
                : state.api.create(state.b, name(state, row.binding));
        case "sequence":
            values(state, row.items);
            return state.api.sequence(state.b);
        case "array":
            values(state, row.items);
            return state.api.array(state.b);
        case "object": {
            const ids = row.fields.map(field => expression(state, field.value));
            row.fields.forEach((field, index) => state.api.gatherField(state.b, field.name, ids[index]));
            return state.api.object(state.b);
        }
        case "arrow":
            return state.api.arrow(state.b, routine(state, row));
        case "anonymous": {
            const body = routine(state, row);
            return state.api.anonymous(state.b, row.star, body);
        }
        default:
            throw Error("Unknown expression " + row.kind);
    }
}

function addStatement(state, row) {
    switch (row.kind) {
        case "evaluate":
            return state.api.evaluate(state.b, expression(state, row.value));
        case "constant":
            return state.api.constant(state.b, name(state, row.binding), expression(state, row.value));
        case "variable":
            return state.api.variable(state.b, name(state, row.binding), maybe(state, row.value));
        case "return":
            return state.api.giveBack(state.b, maybe(state, row.value));
        case "raise":
            return state.api.raise(state.b, expression(state, row.value));
        case "if":
            return state.api.branch(
                state.b,
                expression(state, row.test),
                block(state, row.yes),
                row.no === null ? null : block(state, row.no),
            );
        case "do":
            return state.api.doWhile(
                state.b,
                label(state, row.label),
                block(state, row.body),
                expression(state, row.test),
            );
        case "repeat":
            return state.api.repeat(
                state.b,
                label(state, row.label),
                maybe(state, row.test),
                maybe(state, row.step),
                block(state, row.body),
            );
        case "break":
            return state.api.leave(state.b, label(state, row.label));
        case "continue":
            return state.api.proceed(state.b, label(state, row.label));
        case "group":
            return state.api.group(state.b, label(state, row.label), block(state, row.body));
        case "tail":
            return once(state.tails, row, () => {
                const first = statement(state, row.statement);
                return state.api.tail(state.b, first, statement(state, row.rest));
            });
        case "protect":
            if (row.handler === null) {
                return state.api.finalized(state.b, block(state, row.body), block(state, row.finalizer));
            }
            return state.api.caught(
                state.b,
                block(state, row.body),
                row.binding === null ? null : name(state, row.binding),
                block(state, row.handler),
                row.finalizer === null ? null : block(state, row.finalizer),
            );
        default:
            throw Error("Unknown statement " + row.kind);
    }
}

function block(state, rows) {
    for (const id of rows.map(row => statement(state, row))) {
        state.api.gatherStatement(state.b, id);
    }
    return state.api.takeBlock(state.b);
}

export function printed(api, items) {
    const state = {
        api,
        b: api.createBuilder(),
        bindings: new Map(),
        labels: new Map(),
        tails: new Map(),
        current: 0,
    };
    for (const row of items) {
        switch (row.kind) {
            case "function": {
                const body = routine(state, row);
                state.api.functionItem(state.b, name(state, row.binding), row.star, body);
                break;
            }
            case "constant":
                state.api.constantItem(state.b, name(state, row.binding), expression(state, row.value));
                break;
            case "import":
                state.api.importItem(state.b, row.specifier, row.name, name(state, row.binding));
                break;
            case "export":
                state.api.exportItem(state.b, name(state, row.binding), row.name);
                break;
            case "reexport":
                state.api.reexportItem(state.b, row.specifier, row.name, row.exported);
                break;
            case "start":
                state.api.startItem(state.b, expression(state, row.value));
                break;
            default:
                throw Error("Unknown item " + row.kind);
        }
    }
    return state.api.print(state.b);
}

export function print(api, items) {
    return printed(api, items).text;
}
