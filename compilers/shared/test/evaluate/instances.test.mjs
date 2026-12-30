import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { before, test } from "node:test";
import ts from "typescript";
import { portable } from "../architecture/inventory.ts";
import { field, load, Program, shared, target } from "./build.mjs";

let client;
before(async () => {
    client = await load();
});

// Three classes: `age` is at another position in each of the first two, and the third one has a field of another type.
class Zoo {
    constructor() {
        const program = (this.program = new Program()),
            { int32, text } = program;
        this.shape = program.record("Shape", { age: int32 });
        this.cat = program.record("Cat", { age: int32, lives: int32 });
        this.person = program.record("Person", { name: text, age: int32 });
        this.stone = program.record("Stone", { age: text });
        this.open = program.open();
        const value = (type, ...parts) => [
            type,
            code => {
                const made = code.begin(code.temporary(type));
                parts.forEach((part, at) =>
                    typeof part === "number"
                        ? code.writeConstant([made, field(at, int32)], program.number(part))
                        : code.writeConstant([made, field(at, text)], program.textValue(part)),
                );
                code.complete(made);
                return made;
            },
        ];
        this.make = new Map([value(this.cat, 9, 7), value(this.person, "x", 40), value(this.stone, "x")]);
    }
    named(name) {
        return this[name] ?? this.program[name];
    }
    // A function that calls the instance with a value of this member, and gives its answer. The number is 3.
    answer(instance, type, member, content = "change") {
        const { program } = this,
            { int32 } = program,
            code = program.code(),
            out = code.output(int32),
            it = code.local(type);
        const value = member === int32 ? { constant: program.number(3) } : this.make.get(member)(code);
        if (type !== member) {
            code.write([it], code.widen(code.temporary(type), member, value));
        } else if (member === int32) {
            code.writeConstant([it], value.constant);
        } else {
            code.write([it], value);
        }
        code.leave(
            out,
            code.call(instance, [code.lend(code.temporary(type, content), [it], content)], code.temporary(int32)),
        );
        return program.value(code.done("answer", out));
    }
    // function older(value: mut<type>): int32 {
    //     if (has<{ age: int32 }>(value)) { value.age = value.age + 1; return value.age; }
    //     return -1;
    // }
    older(type, members, types) {
        const { program, shape } = this,
            { int32, truth } = program,
            code = program.code(),
            out = code.output(int32),
            it = code.input(type, "change");
        const whole = [it, target(type)],
            age = [...whole, shared("age", int32, members)],
            holds = code.testShape(code.temporary(truth), whole, shape);
        code.choose([holds], () => {
            code.write(age, code.compute(code.temporary(int32), "Add", age, 1));
            code.leave(out, code.copy(code.temporary(int32), age));
        });
        code.writeConstant([out], program.number(-1));
        code.end(out);
        return code.applied("older", out, types);
    }
}

test("one guarded function has instances with a class, with a union of which one member fits, and with a number", () => {
    for (const [members, member, expected] of [
        [["cat"], "cat", 10],
        [["person"], "person", 41],
        [["int32"], "int32", -1],
        [["stone"], "stone", -1],
        [["person", "int32"], "person", 41],
        [["person", "int32"], "int32", -1],
        [["cat", "person", "stone"], "cat", 10],
        [["cat", "person", "stone"], "person", 41],
        [["cat", "person", "stone"], "stone", -1],
    ]) {
        const zoo = new Zoo(),
            types = members.map(name => zoo.named(name)),
            closed = types.length === 1 ? types[0] : zoo.program.union(...types);
        const instance = zoo.older(zoo.open, [[zoo.open, null]], [[zoo.open, closed]]);
        assert.equal(zoo.answer(instance, closed, zoo.named(member)), expected, members + ": " + member);
    }
});

test("a member of a union that is known keeps its position beside an open one", () => {
    // T | Cat, with T as Person, as Cat and as a number.
    for (const [open, member, expected] of [
        ["person", "person", 41],
        ["person", "cat", 10],
        ["cat", "cat", 10],
        ["int32", "cat", 10],
        ["int32", "int32", -1],
    ]) {
        const zoo = new Zoo(),
            { program, cat } = zoo,
            union = program.union(zoo.open, cat),
            closed = open === "cat" ? cat : program.union(zoo.named(open), cat);
        const instance = zoo.older(
            union,
            [
                [zoo.open, null],
                [cat, 0],
            ],
            [
                [zoo.open, zoo.named(open)],
                [union, closed],
            ],
        );
        assert.equal(zoo.answer(instance, closed, zoo.named(member)), expected, open + ": " + member);
    }
});

test("code that control cannot reach in an instance does not have to give a value or to end its scope", () => {
    // let result: int32; if (has(value)) { const age = value.age; result = age; } else result = 5; return result;
    for (const [name, expected] of [
        ["cat", 9],
        ["int32", 5],
    ]) {
        const zoo = new Zoo(),
            { program, open, shape } = zoo,
            { int32, truth } = program,
            type = zoo.named(name);
        const code = program.code(),
            out = code.output(int32),
            it = code.input(open, "read"),
            whole = [it, target(open)],
            result = code.local(int32);
        const holds = code.testShape(code.temporary(truth), whole, shape);
        code.choose(
            [holds],
            () =>
                code.scope(() => {
                    const age = code.local(int32);
                    code.write(
                        [age],
                        code.copy(code.temporary(int32), [...whole, shared("age", int32, [[open, null]])]),
                    );
                    code.write([result], code.copy(code.temporary(int32), [age]));
                }),
            () => code.writeConstant([result], program.number(5)),
        );
        code.leave(out, code.copy(code.temporary(int32), [result]));
        assert.equal(zoo.answer(code.applied("reads", out, [[open, type]]), type, type, "read"), expected, name);
    }
});

test("the common field of a constant is read in place", () => {
    const { program, cat, person } = new Zoo(),
        { int32 } = program,
        either = program.union(cat, person);
    const inside = program.aggregate(person, [program.textValue("x"), program.number(40)]),
        row = program.constant("one", either, program.aggregate(either, [inside]));
    const code = program.code(),
        out = code.output(int32);
    code.leave(
        out,
        code.copy(
            code.temporary(int32),
            code.constantPlace(
                row,
                either,
                shared("age", int32, [
                    [cat, 0],
                    [person, 1],
                ]),
            ),
        ),
    );
    assert.equal(program.value(code.done("constant", out)), 40);
});

test("an instance has the closed one for each type of an operation", () => {
    // The fields with a type, their numbers in the instance, and whether the first one gets a layout. A number 9 is a type of the template.
    const types = {
        Begin: ["type", 1, true],
        ArrayBuild: ["type", 1, true],
        ArrayFill: ["type", 1, true],
        Widen: ["from to", 12, true],
        Write: ["view", 1, true],
        MachineTarget: ["type", 1, true],
        ReplaceValue: ["view", 21, true],
        ElementAccess: ["type", 1, true],
        Test: ["arms predicate view", 12, false],
        Borrow: ["view", 1, false],
        OpenCompute: ["operation", 1, true],
    };
    for (const [name, [, numbers, layout]] of Object.entries(types)) {
        assert.equal(client.closedTypes(name), numbers, name);
        assert.equal(client.hasLayout(name), layout, name);
    }
    // The arms are the members of the place that have the shape.
    assert.equal(client.closedTypes("Test with a shape"), 52);
    // `instances/activations` asks for the method of a constraint, with these types.
    // The type of an `ast` parameter is always `FunctionAst`, which no type argument changes.
    const known = {
        ...types,
        RequirementTarget: ["owner actuals head signature"],
        CopyTarget: ["type"],
        Quoted: ["type"],
    };
    const found = portable
        .filter(path => path.startsWith("core/operations/"))
        .flatMap(name => {
            const file = ts.createSourceFile(name, readFileSync(`src/${name}`, "utf8"), ts.ScriptTarget.Latest, true);
            return file.statements.filter(ts.isClassDeclaration).map(row => [
                row.name.text,
                row.members
                    .filter(ts.isPropertyDeclaration)
                    .filter(field => /Type(Id|Row|Range)|OpenOperation/.test(field.type.getText()))
                    .map(field => field.name.getText())
                    .join(" "),
            ]);
        })
        .filter(([, fields]) => fields !== "");
    assert.deepEqual(
        Object.fromEntries(found),
        Object.fromEntries(Object.entries(known).map(([name, [fields]]) => [name, fields])),
    );
});

test("a closed Bound at the length proves an insertion and refuses an element", () => {
    assert.equal(client.boundAtLength(true), true);
    assert.equal(client.boundAtLength(false), false);
});
