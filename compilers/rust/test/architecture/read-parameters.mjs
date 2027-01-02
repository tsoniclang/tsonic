import assert from "node:assert/strict";

// Read the generated declaration heads without counting a type appearing
// inside a bound, an actual argument, a lifetime or a function pointer.
function parameters(tokens, at) {
    const names = [];
    if (tokens[at] !== "<") {
        return { names, at };
    }
    let depth = 1;
    let first = true;
    for (at += 1; at < tokens.length; at += 1) {
        const word = tokens[at];
        if (word === ">") {
            depth -= 1;
            if (depth === 0) {
                return { names, at: at + 1 };
            }
        } else if (word === "<") {
            depth += 1;
        }
        if (depth !== 1 || word === "const") {
            continue;
        }
        if (first && /^\w+$/.test(word)) {
            names.push(word);
        }
        first = word === ",";
    }
    assert.fail("unclosed Rust parameter list");
}

function* declarations(code) {
    const tokens =
        code.match(/\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])'|'\w+|->|\w+|[^\s]/g) ?? [];
    const stack = [];
    let owner = null;
    let next = null;
    for (let i = 0; i < tokens.length; i += 1) {
        const kind = tokens[i];
        if (kind === "{") {
            stack.push(owner);
            owner = next;
            next = null;
        } else if (kind === "}") {
            owner = stack.pop() ?? null;
        } else if (kind === "impl") {
            const { names, at } = parameters(tokens, i + 1);
            next = { name: tokens[at], names };
            i = at - 1;
        } else if ((kind === "struct" || kind === "fn") && /^\w+$/.test(tokens[i + 1] ?? "")) {
            const { names, at } = parameters(tokens, i + 2);
            const name = (owner === null ? "" : owner.name + "::") + tokens[i + 1];
            yield { name, kind, names, outer: owner?.names ?? [] };
            i = at - 1;
        }
    }
}

// The source fixture supplies declaration identities and binder counts
// independently. A method may borrow a type declared on its receiver.
export function checkReadParameters(code, positions, bodies) {
    const expected = new Set(positions.map(([name, slot]) => name + "/" + slot));
    assert.equal(expected.size, positions.length, "duplicate owner position");
    const seen = new Set();
    const found = new Map();
    for (const { name, kind, names, outer } of declarations(code)) {
        const owners = [...outer];
        for (const binder of names) {
            const source = binder.match(/^Read([A-Z]|T\d+)$/)?.[1];
            if (source === undefined) {
                owners.push(binder);
                continue;
            }
            const slot = owners.indexOf(source);
            assert.notEqual(slot, -1, "read without its owner " + binder);
            const key = name + "/" + slot;
            assert.ok(!seen.has(key), "duplicate read parameter " + key);
            assert.ok(expected.has(key), "unclaimed read parameter " + key);
            seen.add(key);
        }
        if (bodies !== undefined && kind === "fn") {
            assert.ok(!found.has(name), "duplicate body " + name);
            found.set(name, owners.length - outer.length);
        }
    }
    assert.deepEqual(seen, expected, "missing read parameter");
    if (bodies !== undefined) {
        assert.deepEqual(found, new Map(Object.entries(bodies)), "source bodies or binder counts differ");
    }
}
