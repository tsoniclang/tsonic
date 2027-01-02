import type { Parameter, TypeParameter } from "../tree/type.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import type { Binding } from "../tree/binding.js";
import type { Block } from "../tree/block.js";
import {
    Binary,
    Choice,
    type Expression,
    Invoke,
    ListLiteral,
    Load,
    Member,
    Subscript,
    Named,
    Receiver,
    Reference,
    Specialize,
    Take,
    TypeValue,
    Unary,
} from "../tree/expression.js";
import { Intrinsic, intrinsicBool } from "../tree/intrinsic.js";
import type { Method, StructForm, StructItem } from "../tree/item.js";
import { AbsentLiteral, FloatLiteral, IntegerLiteral, TextLiteral, TruthLiteral } from "../tree/literal.js";
import { accessStrength, choiceStrength, orStrength } from "../tree/precedence.js";
import { decimal } from "../platform/format.js";
import { type Deprecation, Routine } from "../tree/routine.js";
import type { Run } from "../tree/run.js";
import {
    Assign,
    Capturing,
    Destructure,
    Inferred,
    Evaluate,
    Stop,
    For,
    If,
    Match,
    Protect,
    Raise,
    Return,
    BeforeCall,
    Variable,
    While,
    type Statement,
} from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import { floatText, integerText } from "./numbers.js";
import { leftStrength, rightStrength, strength } from "./strength.js";
import { originParameters, structHead } from "./struct.js";
import { TypePrinter } from "./types.js";
import { identifier, quote, conventionWord } from "./words.js";

// Expressions, statements and functions contain each other, so one class prints them.
export class Code {
    private readonly tree: borrow<Tree>;
    text: TypePrinter;
    // The unfinished left operands of all open expressions, outermost first.
    private spine: IdList<Expression>;
    private wrapped: Uint32Vector;

    constructor(tree: Tree) {
        this.tree = tree;
        this.text = new TypePrinter(tree);
        this.spine = new IdList<Expression>();
        this.wrapped = new Uint32Vector(0xffff_ffff);
    }

    variables(this: mut<Code>, run: Run<TypeParameter> | null, form: StructForm | null): void {
        const parameters = form !== null && (form.readOrigins !== 0 || form.changes !== null);
        if ((run === null || run.count === 0) && !parameters) {
            return;
        }
        this.text.out.text("[");
        if (run !== null) {
            for (let i: uint32 = 0; i < run.count; i += 1) {
                if (i !== 0) {
                    this.text.out.text(", ");
                }
                const id = this.tree.typeParameters.item(run, i);
                const parameter = this.tree.typeParameters.at(id);
                const binding = parameter.binding;
                const constraint = parameter.constraint;
                this.declare(binding);
                this.name(binding);
                this.text.out.text(": ");
                this.text.type(constraint);
                if (parameter.usual !== null) {
                    this.text.out.text(" = ");
                    this.text.type(parameter.usual);
                }
            }
        }
        if (form !== null && parameters) {
            if (run !== null && run.count !== 0) {
                this.text.out.text(", ");
            }
            originParameters(this.text, form);
        }
        this.text.out.text("]");
    }
    declare(this: mut<Code>, binding: Id<Binding>): void {
        this.text.names.give(binding, this.tree);
    }
    name(this: mut<Code>, binding: Id<Binding>): void {
        this.text.name(binding);
    }

    // The operand that begins the text of an expression.
    private first(row: Expression): Id<Expression> | null {
        if (is<Binary>(row)) {
            return row.left;
        }
        if (is<Invoke>(row)) {
            return row.callee;
        }
        if (is<Take>(row)) {
            return row.place;
        }
        if (is<Member>(row)) {
            return row.value;
        }
        if (is<Subscript>(row)) {
            return row.value;
        }
        if (is<Load>(row)) {
            return row.pointer;
        }
        return is<Choice>(row) ? row.yes : null;
    }

    private firstStrength(row: Expression): uint32 {
        if (is<Binary>(row)) {
            return leftStrength(row);
        }
        return is<Choice>(row) ? orStrength : accessStrength;
    }

    // Left operands are followed by a loop, so a long chain needs no stack.
    expression(this: mut<Code>, id: Id<Expression>, least: uint32): void {
        const mark = this.spine.count();
        let current = id;
        let needed = least;
        while (true) {
            const row = this.tree.expressions.at(current);
            const wrap = strength(row) < needed;
            if (wrap) {
                this.text.out.text("(");
            }
            const next = this.first(row);
            if (next === null) {
                this.leaf(row);
                if (wrap) {
                    this.text.out.text(")");
                }
                break;
            }
            this.spine.append(current);
            this.wrapped.append(wrap ? 1 : 0);
            needed = this.firstStrength(row);
            current = next;
        }
        while (this.spine.count() !== mark) {
            const row = this.tree.expressions.at(this.spine.pop());
            this.rest(row);
            if (this.wrapped.pop() !== 0) {
                this.text.out.text(")");
            }
        }
    }

    private rest(this: mut<Code>, row: Expression): void {
        if (is<Binary>(row)) {
            this.text.out.text(" ");
            this.text.out.text(row.operator.text);
            this.text.out.text(" ");
            return this.expression(row.right, rightStrength(row));
        }
        if (is<Invoke>(row)) {
            this.text.out.text("(");
            this.list(row.inputs);
            return this.text.out.text(")");
        }
        if (is<Take>(row)) {
            return this.text.out.text("^");
        }
        if (is<Load>(row)) {
            return this.text.out.text("[]");
        }
        if (is<Subscript>(row)) {
            this.text.out.text("[");
            this.expression(row.index, 0);
            return this.text.out.text("]");
        }
        if (is<Member>(row)) {
            this.text.out.text(".");
            identifier(this.text.out, row.name);
            if (row.inputs !== null) {
                this.text.types(row.inputs);
            }
            return;
        }
        if (is<Choice>(row)) {
            this.text.out.text(" if ");
            this.expression(row.test, orStrength);
            this.text.out.text(" else ");
            this.expression(row.no, choiceStrength);
        }
    }

    private list(this: mut<Code>, items: Run<Expression>): void {
        for (let position: uint32 = 0; position < items.count; position += 1) {
            if (position !== 0) {
                this.text.out.text(", ");
            }
            const item = this.tree.expressions.item(items, position);
            this.expression(item, choiceStrength);
        }
    }

    private leaf(this: mut<Code>, row: Expression): void {
        if (is<Reference>(row)) {
            return this.name(row.binding);
        }
        if (is<Intrinsic>(row)) {
            return this.text.intrinsic(row.name);
        }
        if (is<Receiver>(row)) {
            return this.text.out.text(row.text);
        }
        if (is<AbsentLiteral>(row)) {
            return this.text.out.text(row.text);
        }
        if (is<IntegerLiteral>(row)) {
            return this.text.out.text(integerText(row));
        }
        if (is<TextLiteral>(row)) {
            return quote(this.text.out, row.value);
        }
        if (is<TruthLiteral>(row)) {
            return this.text.out.text(row.value ? "True" : "False");
        }
        if (is<FloatLiteral>(row)) {
            return this.text.out.text(floatText(row));
        }
        if (is<Unary>(row)) {
            return this.unary(row);
        }
        if (is<TypeValue>(row)) {
            return this.text.type(row.type);
        }
        if (is<ListLiteral>(row)) {
            this.text.out.text("[");
            this.list(row.items);
            return this.text.out.text("]");
        }
        if (is<Named>(row)) {
            identifier(this.text.out, row.name);
            this.text.out.text("=");
            return this.expression(row.value, choiceStrength);
        }
        if (is<Specialize>(row)) {
            this.name(row.callee);
            this.text.types(row.inputs);
        }
    }

    private unary(this: mut<Code>, row: Unary): void {
        this.text.out.text(row.operator.text);
        this.expression(row.operand, row.operator.strength);
    }

    private parameter(this: mut<Code>, row: Parameter): void {
        // Mojo takes the word for a convention also in backticks, unless another convention stands before it.
        const origin = row.referenceOrigin;
        if (origin !== null) {
            this.text.out.text("ref[");
            this.text.type(origin);
            this.text.out.text("] ");
        } else {
            if (row.convention.text === "" && conventionWord(this.text.names.of(row.binding))) {
                this.text.out.text("imm ");
            }
            this.text.convention(row.convention);
        }
        this.name(row.binding);
        this.text.out.text(": ");
        this.text.type(row.type);
        if (row.defaultNone) {
            this.text.out.text(" = None");
        }
    }

    private captures(this: mut<Code>, reads: Run<Binding> | null): void {
        if (reads === null) {
            return this.text.out.text(" {var}");
        }
        this.text.out.text(" {");
        for (let i: uint32 = 0; i < reads.count; i += 1) {
            const input = this.tree.bindings.item(reads, i);
            this.text.out.text("imm ");
            this.name(input);
            this.text.out.text(", ");
        }
        this.text.out.text("mut}");
    }

    // Everything of a function after its name. A function of a struct has `self` first.
    routine(
        this: mut<Code>,
        routine: Routine,
        method: Method | null,
        nested: Capturing | null,
        trailing: Id<Binding> | Id<Method> | null,
    ): void {
        const mark = this.text.names.enter();
        this.text.out.text("(");
        const receives = method !== null && !method.unbound;
        if (method !== null) {
            this.text.names.receiver(true);
        }
        if (method !== null && receives) {
            this.text.convention(method.self);
            this.text.out.text("self");
            const type = method.type;
            if (type !== null) {
                this.text.out.text(": ");
                this.text.type(type);
            }
        }
        for (let i: uint32 = 0; i < routine.parameters.count; i += 1) {
            const parameter = this.tree.parameters.at(this.tree.parameters.item(routine.parameters, i));
            this.text.names.plan(parameter.binding, this.tree.bindings);
        }
        this.text.names.allocate(this.tree);
        for (let position: uint32 = 0; position < routine.parameters.count; position += 1) {
            if (position !== 0 || receives) {
                this.text.out.text(", ");
            }
            const row = this.tree.parameters.at(this.tree.parameters.item(routine.parameters, position));
            this.parameter(row);
        }
        this.text.out.text(")");
        const labels = routine.labels;
        if (labels !== null && labels.symbol !== null) {
            this.text.out.text(" abi(.c)");
        }
        this.text.raises(routine.outcome.error);
        if (nested !== null) {
            this.captures(nested.reads);
        }
        const value = routine.outcome.value;
        if (value !== null) {
            this.text.out.text(" -> ");
            this.text.type(value);
        }
        this.text.out.text(":");
        if (trailing !== null) {
            if (is<Id<Method>>(trailing)) {
                this.text.out.after(this.tree.members.at(trailing, true));
            } else {
                this.text.out.after(this.tree.declarations.at(trailing, true));
            }
        }
        if (method !== null && trailing === null) {
            this.text.out.text(" ...");
        } else {
            this.block(routine.body);
        }
        this.text.names.leave(mark);
        if (method !== null) {
            this.text.names.receiver(false);
        }
    }

    // `@fieldwise_init` makes the constructor of a struct that has none.
    structure(this: mut<Code>, item: StructItem): void {
        const labels = item.labels;
        if (labels !== null) {
            if (labels.message !== null) {
                this.annotation("@deprecated(", labels.message);
            }
            if (labels.alignment !== null) {
                this.text.out.text("@align(");
                this.text.out.text(decimal(labels.alignment));
                this.text.out.text(")");
                this.text.out.line();
            }
        }
        let made = false;
        for (let position: uint32 = 0; position < item.methods.count; position += 1) {
            if (this.method(item, position).name === "__init__") {
                made = true;
            }
        }
        if (!made) {
            this.text.out.text("@fieldwise_init");
            this.text.out.line();
        }
        this.text.out.text("struct ");
        this.name(item.binding);
        this.variables(item.variables, item.form);
        structHead(this.text, item.form);
        this.text.out.after(this.tree.declarations.at(item.binding, true));
        this.text.out.depth += 1;
        const depth = item.form.depth;
        if (depth !== null) {
            this.text.out.line();
            this.text.out.text("comptime isdeep: ");
            this.text.intrinsic(intrinsicBool.name);
            this.text.out.text(" = ");
            this.expression(depth.value, choiceStrength);
        }
        this.fields(item);
        if (item.fields.count === 0 && item.methods.count === 0 && depth === null) {
            this.text.out.line();
            this.text.out.text("pass");
        }
        for (let position: uint32 = 0; position < item.methods.count; position += 1) {
            this.text.out.text("\n");
            this.text.out.line();
            const id = this.tree.methods.item(item.methods, position);
            const method = this.tree.methods.at(id);
            this.text.out.before(this.tree.members.at(id, false));
            this.labels(method.routine);
            if (method.unbound) {
                this.text.out.text("@staticmethod");
                this.text.out.line();
            }
            this.text.out.text("def ");
            identifier(this.text.out, method.name);
            const mark = this.text.names.enter();
            this.variables(method.variables, null);
            this.routine(method.routine, method, null, id);
            this.text.names.leave(mark);
        }
        this.text.out.depth -= 1;
    }

    notice(this: mut<Code>, note: Deprecation): void {
        this.text.out.text("# Deprecated ");
        quote(this.text.out, note.subject);
        this.text.out.text(" ");
        quote(this.text.out, note.message);
        this.text.out.line();
    }

    private annotation(this: mut<Code>, start: string, value: string): void {
        this.text.out.text(start);
        quote(this.text.out, value);
        this.text.out.text(")");
        this.text.out.line();
    }

    labels(this: mut<Code>, routine: Routine): void {
        const labels = routine.labels;
        if (labels !== null) {
            for (let i: uint32 = 0; i < labels.notes.count; i += 1) {
                const note = this.tree.notes.at(this.tree.notes.item(labels.notes, i));
                this.notice(note);
            }
            if (labels.message !== null) {
                this.annotation("@deprecated(", labels.message);
            }
            if (labels.symbol !== null) {
                this.annotation("@export(", labels.symbol);
            }
        }
        if (!routine.inlined) {
            return;
        }
        this.text.out.text("@always_inline");
        this.text.out.line();
    }

    private method(item: StructItem, position: uint32): Method {
        return this.tree.methods.at(this.tree.methods.item(item.methods, position));
    }

    private fields(this: mut<Code>, item: StructItem): void {
        const labels = item.labels;
        let next: uint32 = 0;
        for (let position: uint32 = 0; position < item.fields.count; position += 1) {
            this.text.out.line();
            if (labels !== null && next < labels.notes.count) {
                const note = this.tree.notes.at(this.tree.notes.item(labels.notes, next));
                if (note.position === position) {
                    this.notice(note);
                    next += 1;
                }
            }
            const id = this.tree.fields.item(item.fields, position);
            const field = this.tree.fields.at(id);
            this.text.out.before(this.tree.properties.at(id, false));
            this.text.out.text("var ");
            identifier(this.text.out, field.name);
            this.text.out.text(": ");
            this.text.type(field.type);
            this.text.out.after(this.tree.properties.at(id, true));
        }
    }

    // The statements below a line that ends with a colon.
    private block(this: mut<Code>, block: Block): void {
        this.text.out.depth += 1;
        const mark = this.text.names.enter();
        for (let position: uint32 = 0; position < block.count; position += 1) {
            const row = this.tree.statement(block, position);
            if (is<BeforeCall>(row) && this.tree.used(row.binding)) {
                this.text.names.plan(row.binding, this.tree.bindings);
            } else if (is<Variable>(row)) {
                if (this.tree.used(row.binding)) {
                    this.text.names.plan(row.binding, this.tree.bindings);
                }
            } else if (is<Capturing>(row)) {
                this.text.names.plan(row.binding, this.tree.bindings);
            } else if (is<Inferred>(row) && this.tree.used(row.binding)) {
                this.text.names.plan(row.binding, this.tree.bindings);
            } else if (is<Destructure>(row)) {
                for (let i: uint32 = 0; i < row.bindings.count; i += 1) {
                    const binding = this.tree.bindings.item(row.bindings, i);
                    if (this.tree.used(binding)) {
                        this.text.names.plan(binding, this.tree.bindings);
                    }
                }
            }
        }
        this.text.names.allocate(this.tree);
        let empty = true;
        for (let position: uint32 = 0; position < block.count; position += 1) {
            const row = this.tree.statement(block, position);
            // A local without a value that nothing names is no line.
            if (is<BeforeCall>(row) && !this.tree.used(row.binding)) {
                continue;
            }
            if (is<Variable>(row) && row.value === null && !this.tree.used(row.binding)) {
                continue;
            }
            const id = this.tree.statementId(block, position);
            if (!empty && this.tree.remarks.blank(id)) {
                this.text.out.text("\n");
            }
            empty = false;
            this.text.out.line();
            this.text.out.before(this.tree.remarks.at(id, false));
            this.statement(row);
            this.text.out.after(this.tree.remarks.at(id, true));
        }
        if (empty) {
            this.text.out.line();
            this.text.out.text("pass");
        }
        this.text.names.leave(mark);
        this.text.out.depth -= 1;
    }

    private statement(this: mut<Code>, row: Statement): void {
        if (is<Evaluate>(row)) {
            if (!row.used) {
                this.text.out.text("_ = ");
            }
            return this.expression(row.value, choiceStrength);
        }
        if (is<Stop>(row)) {
            return this.expression(row.value, choiceStrength);
        }
        if (is<Capturing>(row)) {
            this.text.out.text("def ");
            this.name(row.binding);
            return this.routine(row.routine, null, row, null);
        }
        if (is<Destructure>(row)) {
            this.text.out.text("var ");
            for (let i: uint32 = 0; i < row.bindings.count; i += 1) {
                if (i !== 0) {
                    this.text.out.text(", ");
                }
                const binding = this.tree.bindings.item(row.bindings, i);
                if (this.tree.used(binding)) {
                    this.name(binding);
                } else {
                    this.text.out.text("_");
                }
            }
            this.text.out.text(" = ");
            return this.expression(row.value, choiceStrength);
        }
        if (is<Inferred>(row)) {
            if (!this.tree.used(row.binding)) {
                this.text.out.text("_ = ");
                return this.expression(row.value, choiceStrength);
            }
            this.text.out.text(row.reference ? "ref " : "var ");
            this.name(row.binding);
            this.text.out.text(" = ");
            return this.expression(row.value, choiceStrength);
        }
        if (is<BeforeCall>(row)) {
            this.text.out.text("var ");
            this.name(row.binding);
            this.text.out.text(": ");
            this.text.intrinsic("type_of");
            this.text.out.text("(");
            this.expression(row.call, choiceStrength);
            this.text.out.text(")");
            return;
        }
        if (is<Variable>(row)) {
            return this.variable(row);
        }
        if (is<Assign>(row)) {
            return this.assign(row);
        }
        if (is<Match>(row)) {
            return this.cases(row);
        }
        if (is<If>(row)) {
            return this.branch(row);
        }
        if (is<For>(row)) {
            const mark = this.text.names.enter();
            const binding = row.binding;
            this.text.out.text("for ");
            if (binding === null || !this.tree.used(binding)) {
                this.text.out.text("_");
            } else {
                this.declare(binding);
                this.name(binding);
            }
            this.text.out.text(" in ");
            this.expression(row.view, choiceStrength);
            this.text.out.text(":");
            this.block(row.body);
            return this.text.names.leave(mark);
        }
        if (is<While>(row)) {
            return this.repeat(row);
        }
        if (is<Return>(row)) {
            const value = row.value;
            const result = value === null ? null : this.tree.withTarget(value);
            return this.simple("return", result);
        }
        if (is<Raise>(row)) {
            return this.simple("raise", row.value);
        }
        if (is<Protect>(row)) {
            return this.protect(row);
        }
        this.text.out.text(row.text);
    }

    private variable(this: mut<Code>, row: Variable): void {
        const given = row.value;
        if (given !== null && !this.tree.used(row.binding)) {
            this.text.out.text("_ = ");
            return this.expression(given, choiceStrength);
        }
        this.text.out.text("var ");
        this.name(row.binding);
        this.text.out.text(": ");
        this.text.type(row.type);
        const value = row.value;
        if (value === null) {
            return;
        }
        this.text.out.text(" = ");
        const expected = this.tree.types.at(row.type).name;
        const typed = this.tree.withTarget(value);
        const givenValue = is<Intrinsic>(expected) ? this.tree.contextual(typed, expected.name) : typed;
        this.expression(givenValue, choiceStrength);
    }

    // The value of `x = x + value`, or null.
    private update(row: Assign): Binary | null {
        const value = this.tree.expressions.at(row.value);
        if (!is<Binary>(value) || !value.operator.updates) {
            return null;
        }
        // The emitter shares one expression for the two occurrences of an already selected place.
        if (row.target.same(value.left)) {
            return value;
        }
        return null;
    }

    private assign(this: mut<Code>, row: Assign): void {
        this.expression(row.target, accessStrength);
        const update = this.update(row);
        this.text.out.text(" ");
        if (update !== null) {
            this.text.out.text(update.operator.text);
        }
        this.text.out.text("= ");
        const given = update === null ? this.tree.withTarget(row.value) : update.right;
        this.expression(given, choiceStrength);
    }

    private simple(this: mut<Code>, word: string, value: Id<Expression> | null): void {
        this.text.out.text(word);
        if (value === null) {
            return;
        }
        this.text.out.text(" ");
        this.expression(value, choiceStrength);
    }

    // An else that holds only another if continues the chain.
    private branch(this: mut<Code>, first: If): void {
        let row = first;
        // Only a test that always holds is written as a literal.
        this.text.out.text(
            first.compileTime || is<TruthLiteral>(this.tree.expressions.at(first.test)) ? "comptime if " : "if ",
        );
        while (true) {
            this.expression(row.test, choiceStrength);
            this.text.out.text(":");
            const no = row.no;
            if (no === null && row.yes.count === 1 && !this.tree.remarks.has(this.tree.statementId(row.yes, 0))) {
                const action = this.tree.statement(row.yes, 0);
                if (is<Return>(action) || is<Stop>(action) || (is<Evaluate>(action) && action.used)) {
                    this.text.out.text(" ");
                    return this.statement(action);
                }
            }
            this.block(row.yes);
            if (no === null) {
                return;
            }
            this.text.out.line();
            const only =
                no.count === 1 && !this.tree.remarks.has(this.tree.statementId(no, 0))
                    ? this.tree.statement(no, 0)
                    : null;
            if (only === null || !is<If>(only) || only.compileTime !== first.compileTime) {
                this.text.out.text("else:");
                return this.block(no);
            }
            this.text.out.text("elif ");
            row = only;
        }
    }

    private cases(this: mut<Code>, cases: Match): void {
        this.text.out.text("match ");
        this.expression(cases.subject, choiceStrength);
        this.text.out.text(":");
        this.text.out.depth += 1;
        for (let i: uint32 = 0; i < cases.cases.count; i += 1) {
            const item = this.tree.cases.at(this.tree.cases.item(cases.cases, i));
            this.text.out.line();
            this.text.out.text("case ");
            this.expression(item.key, choiceStrength);
            this.text.out.text(":");
            this.block(item.body);
        }
        this.text.out.line();
        this.text.out.text("case _:");
        this.block(cases.otherwise);
        this.text.out.depth -= 1;
    }

    private protect(this: mut<Code>, row: Protect): void {
        this.text.out.text("try:");
        this.block(row.body);
        const handler = row.handler;
        if (handler !== null) {
            this.text.out.line();
            this.text.out.text("except");
            const mark = this.text.names.enter();
            const error = handler.error;
            if (error !== null && this.tree.used(error)) {
                this.text.out.text(" ");
                this.declare(error);
                this.name(error);
            }
            this.text.out.text(":");
            this.block(handler.body);
            this.text.names.leave(mark);
        }
        const finalizer = row.finalizer;
        if (finalizer === null) {
            return;
        }
        this.text.out.line();
        this.text.out.text("finally:");
        this.block(finalizer);
    }

    private repeat(this: mut<Code>, row: While): void {
        const test = row.test;
        this.text.out.text("while ");
        if (test === null) {
            this.text.out.text("True");
        } else {
            this.expression(test, choiceStrength);
        }
        this.text.out.text(":");
        this.block(row.body);
    }
}
