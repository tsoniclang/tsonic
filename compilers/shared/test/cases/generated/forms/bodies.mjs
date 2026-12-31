// Random bodies of generic functions. A body is a list of texts, of tests `{ test, on, yes, no }` that the type argument
// answers, and of calls `{ call, arg }` of an earlier function. In the texts ⟨T⟩ is the type of the values and ⟨U⟩ the
// type argument, which differ if the values are lists.
export class Random {
    constructor(seed) {
        this.state = seed;
    }

    below(limit) {
        this.state = (Math.imul(this.state, 1103515245) + 12345) >>> 0;
        return (this.state >>> 8) % limit;
    }

    of(list) {
        return list[this.below(list.length)];
    }
}

// The variables that a statement can use: those that it can write, all that it can read, and those of this block.
class Block {
    constructor(depth, loop, writes, reads, finalizer = false) {
        this.depth = depth;
        this.loop = loop;
        this.writes = [...writes];
        this.reads = [...reads];
        this.finalizer = finalizer;
        this.here = [];
        this.parts = [];
    }

    add(...parts) {
        this.parts.push(...parts);
    }

    forget(name) {
        for (const list of [this.writes, this.reads, this.here]) {
            if (list.includes(name)) {
                list.splice(list.indexOf(name), 1);
            }
        }
    }
}

// A row makes a statement for the numbers from `first` to `last` if the block allows it. The first row that fits is taken.
const rows = [
    [0, 2, () => true, "constant"],
    [3, 4, () => true, "variable"],
    [5, 7, block => block.writes.length > 0, "write"],
    [8, 8, () => true, "append"],
    [9, 9, () => true, "clear"],
    [10, 10, () => true, "remove"],
    [11, 11, () => true, "replace"],
    [12, 12, block => block.here.length > 0, "give"],
    [13, 13, () => true, "optional"],
    [14, 14, () => true, "map"],
    [0, 17, block => block.depth < 4, "protected"],
    [18, 18, block => block.depth < 4, "branch"],
    [19, 19, block => block.depth < 3, "loop"],
    [20, 20, block => block.loop && block.depth > 0, "jump"],
    [21, 21, block => block.depth > 0, "leave"],
    [22, 22, block => block.depth > 0, "throw"],
    [0, 24, block => block.reads.length > 0, "ask"],
    [0, 26, (block, bodies) => bodies.index > 0, "call"],
    [27, 27, () => true, "closures"],
    [28, 28, () => true, "closure"],
    [29, 29, () => true, "pattern"],
    [30, 30, (block, bodies) => bodies.copyable, "box"],
    [31, 31, () => true, "later"],
    [32, 32, block => block.writes.length > 1, "exchange"],
    [0, 33, () => true, "other"],
];

export class Body {
    // `index` is the number of the function, `kind` is "plain", "async" or "sequence".
    constructor(random, index, copyable, kind, fixture) {
        this.fixture = fixture;
        this.random = random;
        this.index = index;
        this.copyable = copyable;
        this.kind = kind;
        this.names = 0;
        this.budget = 5 + random.below(9);
    }

    name() {
        return "a" + (this.names += 1);
    }

    parts() {
        const parts = this.block(new Block(0, false, [], []));
        const opening = this.kind === "plain" ? "" : "let x = move(xs); ";
        return [
            "{ GUARD ",
            opening,
            ...parts,
            this.kind === "sequence" ? " yield 1; }" : ` return ${this.random.below(9)}; }`,
        ];
    }

    block(block) {
        const count = 1 + this.random.below(4);
        for (let i = 0; i < count && this.budget > 0; i += 1) {
            this.budget -= 1;
            const kind = this.random.below(34),
                number = this.random.below(90) + 10;
            const [, , , form] = rows.find(([first, last, fits]) => first <= kind && kind <= last && fits(block, this));
            if (this[form](block, number) === "ends") {
                break;
            }
        }
        return block.parts;
    }

    inner(block, { loop = block.loop, without = null, finalizer = block.finalizer } = {}) {
        const others = list => list.filter(name => name !== without);
        return this.block(new Block(block.depth + 1, loop, others(block.writes), others(block.reads), finalizer));
    }

    perhaps(block, options) {
        return this.random.below(2) ? this.inner(block, options) : [];
    }

    constant(block) {
        const name = this.name();
        block.add(`const ${name} = make();`);
        block.reads.push(name);
        block.here.push(name);
    }

    variable(block) {
        const name = this.name();
        block.add(`let ${name}: ⟨T⟩ = make();`);
        for (const list of [block.reads, block.writes, block.here]) {
            list.push(name);
        }
    }

    write(block) {
        block.add(`${this.random.of(block.writes)} = make();`);
    }

    append(block) {
        block.add("x.push(make());");
    }

    clear(block) {
        block.add("x.clear();");
    }

    remove(block) {
        // The open type may contain null. In the other family every element is itself a list.
        const last = this.copyable ? "if (x.len() > 0) x.remove(x.len() - 1);" : "x.pop();";
        block.add(this.random.below(2) ? "x.remove(0);" : last);
    }

    replace(block) {
        block.add(this.random.below(2) ? "x[0] = make();" : "if (x.len() > 0) x[0] = make();");
    }

    give(block) {
        const name = this.random.of(block.here);
        block.add(this.random.below(2) ? `sink<⟨T⟩>(move(${name}));` : `keep<⟨T⟩>(move(${name}));`);
        block.forget(name);
    }

    optional(block, number) {
        const name = this.name();
        const change = this.random.of([
            `${name} = null;`,
            `${name} = make();`,
            `if (${name} === null) note(3);`,
            `if (flip()) ${name} = null; else ${name} = make();`,
        ]);
        block.add(`let ${name}: ⟨T⟩ | null = make(); note(${number}); ${change}`);
    }

    map(block) {
        const name = this.name(),
            change = this.random.of([`${name}.set(0, make());`, `${name}.clear();`, `${name}.remove(0);`, ""]);
        block.add(`let ${name} = new Items<⟨T⟩>(); ${name}.push(make()); ${name}.push(make()); ${change}`);
    }

    protected(block, number) {
        const name = this.name(),
            form = this.random.below(4);
        block.add("try {", ...this.inner(block), "}");
        if (form !== 3) {
            block.add(`catch (${name}) { note(${number});`, ...this.perhaps(block), "}");
        }
        if (form >= 2) {
            block.add(`finally { note(${number + 1});`, ...this.perhaps(block, { loop: false, finalizer: true }), "}");
        }
    }

    branch(block) {
        block.add("if (flip()) {", ...this.inner(block), "}");
        if (this.random.below(2)) {
            block.add("else {", ...this.inner(block), "}");
        }
    }

    loop(block) {
        const name = this.name();
        block.add(
            `for (let ${name}: int32 = 0; ${name} < 2; ${name} += 1) {`,
            ...this.inner(block, { loop: true }),
            "}",
        );
    }

    jump(block) {
        block.add(this.random.of(["break;", "continue;"]));
        return "ends";
    }

    leave(block, number) {
        if (block.finalizer) {
            block.add(`note(${number});`);
            return "ends";
        }
        block.add(this.kind === "sequence" ? "return;" : `return ${number};`);
        return "ends";
    }

    throw(block) {
        block.add('throw new Error("t");');
        return "ends";
    }

    ask(block, number) {
        const on = this.random.of(block.reads);
        if (!this.copyable) {
            return block.add(`if (${on}.len() > 0) probe<⟨T⟩>(${on}[0]);`);
        }
        const id = this.random.below(2) === 1,
            without = { without: on };
        const yes = [id ? `note(${on}.id);` : "note(44);", ...this.perhaps(block, without)];
        const no = this.random.below(2) ? this.inner(block, without) : id ? [`note(${number});`] : [];
        block.add({ test: id ? "id" : "bad", on, yes, no });
    }

    // A call of an earlier function with the same type argument, or with one that is built from it.
    call(block) {
        const callee = this.random.below(this.index),
            way = this.random.below(3),
            name = this.name();
        const [arg, value] =
            way === 0
                ? ["⟨U⟩", "make()"]
                : !this.copyable
                  ? ["⟨T⟩", "[make()]"]
                  : way === 1
                    ? ["(⟨T⟩ | null)", "make()"]
                    : ["Box<⟨T⟩>", "new Box<⟨T⟩>(make())"];
        const type = way === 0 ? "⟨T⟩" : this.copyable ? arg : `${arg}[]`;
        if (this.kind !== "plain") {
            return this.handOver(block, name, { call: callee, arg }, type, value, way);
        }
        if (way === 0) {
            block.add("note(", { call: callee, arg }, "(x, make));");
        } else {
            block.add(
                `let ${name}: ${type}[] = [${value}]; note(`,
                { call: callee, arg },
                `(${name}, (): origins<${type}, never> => ${value}));`,
            );
        }
    }

    // The same for a task or a sequence, which owns its inputs.
    handOver(block, name, callee, type, value, way) {
        const made = this.name(),
            maker = this.name(),
            inputs = `([${value}], move(${maker}))`;
        const owner = `new Owner<MakerView<${type}>>`;
        if (this.fixture.handles) {
            const invoke = `produce<⟨T⟩>(${made})`;
            const body = `move((): origins<${type}, never> => ${value.replace("make()", invoke)})`;
            block.add(`{ const ${made} = mk.clone(); const ${maker} = ${owner}(new MakerView<${type}>(${body}));`);
        } else {
            const adapter = !this.copyable ? "ListMaker" : way === 1 ? "OptionalMaker" : "BoxMaker";
            const inner = "mk.share().fresh()";
            const producer = way === 0 ? inner : `new ${adapter}<⟨T⟩>(${inner})`;
            block.add(`{ const ${maker} = ${owner}(${producer});`);
        }
        if (this.kind === "sequence") {
            const chosen = this.random.of(["if (flip()) break;", "", `yield ${name};`, "break;"]);
            const use = block.finalizer && chosen.includes("yield") ? "" : chosen;
            block.add(`for (const ${name} of `, callee, `${inputs}) { note(${name}); ${use} } }`);
        } else if (this.random.below(4)) {
            block.add(`const ${name} = await `, callee, `${inputs}; note(${name}); }`);
        } else {
            block.add(
                `const ${name} = `,
                callee,
                `${inputs}; ${this.random.of(["await none();", "", "await none(); await none();"])}${this.fixture.await(name)} }`,
            );
        }
    }

    closures(block, number) {
        const name = this.name(),
            read = block.reads.length > 0 ? `look<⟨T⟩>(${this.random.of(block.reads)});` : "";
        const text = `const ${name} = (): void => { ${read} const inner = make(); const deep = (): void => { const more = make(); note(${number}); }; deep(); }; ${name}();`;
        block.add(this.kind === "plain" ? text : `{ ${text} }`);
    }

    closure(block) {
        const value = this.name(),
            name = this.name();
        block.add(`const ${value} = make(); const ${name} = move((): void => { look<⟨T⟩>(${value}); });`);
    }

    pattern(block) {
        const first = this.name(),
            second = this.name();
        block.add(
            this.random.of([
                `const { p: ${first}, q: ${second} } = { p: make(), q: make() };`,
                `const ${first} = [make(), make()]; const ${second} = 1;`,
                `const { p: ${first} } = { p: make(), q: make() };`,
            ]),
        );
    }

    box(block) {
        const name = this.name();
        block.add(
            this.random.of([
                `let ${name} = new Box<⟨T⟩>(make()); ${name}.v = make();`,
                `const ${name} = new Owner<Box<⟨T⟩>>(new Box<⟨T⟩>(make()));`,
                `let ${name} = new Cell<⟨T⟩>(make()); ${name}.v = make();`,
            ]),
        );
    }

    later(block) {
        const leave = this.kind === "sequence" ? "if (flip()) return;" : "if (flip()) return 3;";
        const chosen = this.random.of(["break;", "", leave, "continue;"]),
            use = block.finalizer && chosen === leave ? "" : chosen,
            name = this.name();
        const started =
            this.fixture.boundary && this.kind !== "async"
                ? `const ${name} = started(parts<⟨T⟩>(make()));`
                : `const ${name} = later<⟨T⟩>(make());${this.fixture.await(name)}`;
        block.add(this.random.of([started, `for (const one of parts<⟨T⟩>(make())) { note(one); ${use} }`]));
    }

    exchange(block) {
        const [first, second] = block.writes.slice(-2);
        block.add(`[${first}, ${second}] = [move(${second}), move(${first})];`);
    }

    other(block, number) {
        const suspends = this.kind !== "plain" && this.random.below(3) > 0;
        if (!suspends) {
            block.add(`note(${number});`);
        } else if (this.kind === "sequence") {
            block.add(block.finalizer ? `note(${number});` : `yield ${number};`);
        } else {
            block.add(this.random.below(4) ? "await none();" : "try { await fails(flip()); } catch (e) { note(21); }");
        }
    }
}
