import { move, type owned } from "@platform/core";
import { appendRow, createList, type List, replaceRow, rowAt } from "@platform/list";
import { Comments } from "./comments.js";
import { PairIndex } from "@base/identity/pair-index";
import { Id } from "@base/identity/id";
import { is, type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import { IntegerLiteral, FloatLiteral, TruthLiteral, TextLiteral } from "./literal.js";
import { Intrinsic } from "./intrinsic.js";
import { Choice, Invoke, Load, Member, Receiver, Reference, ListLiteral, type Expression } from "./expression.js";
import type { IdList } from "@base/identity/list";
import type { Binding } from "./binding.js";
import { Block } from "./block.js";
import type { Item, Method, StructField } from "./item.js";
import { Rows } from "./rows.js";
import type { Deprecation } from "./routine.js";
import { Run } from "./run.js";
import type { MatchCase, Statement } from "./statement.js";
import type { Parameter, Type, TypeParameter } from "./type.js";

export class PlaceForm implements ImplicitlyCopyable {
    readonly followed: boolean;
    // A name bound with `ref`, or a field behind one. Mojo moves nothing out of it.
    readonly lent: boolean;
    readonly projection: Load | null;
    constructor(followed: boolean, lent: boolean, projection: Load | null) {
        this.followed = followed;
        this.lent = lent;
        this.projection = projection;
    }
}

export class NativeForm implements ImplicitlyCopyable {
    readonly literal: boolean;
    readonly contextual: boolean;
    readonly staticText: boolean;
    readonly textSpan: boolean;
    // How Mojo reaches the place that the expression names.
    readonly place: PlaceForm;
    constructor(literal: boolean, contextual: boolean, staticText: boolean, textSpan: boolean, place: PlaceForm) {
        this.literal = literal;
        this.contextual = contextual;
        this.staticText = staticText;
        this.textSpan = textSpan;
        this.place = place;
    }
}

// One output module. Its items are printed in the order in which they were added.
export class Tree {
    declarations: Comments<Binding>;
    members: Comments<Method>;
    properties: Comments<StructField>;
    remarks: Comments<Statement>;
    bindings: Rows<Binding>;
    alternatives: List<string>;
    expressions: Rows<Expression>;
    private forms: List<NativeForm>;
    private texts: PairIndex;
    private lent: PairIndex;
    private erased: PairIndex;
    private views: PairIndex;
    private exact: PairIndex;
    // The Keep behind an expression that shows its content.
    private keeps: PairIndex;
    private typed: PairIndex;
    private passing: PairIndex;
    // By binding and by expression: the parameter K of a read loan ReadOf[K, o].
    private lentNames: PairIndex;
    private loans: PairIndex;
    // The names that an expression uses.
    private uses: PairIndex;
    parameters: Rows<Parameter>;
    fields: Rows<StructField>;
    methods: Rows<Method>;
    cases: Rows<MatchCase>;
    types: Rows<Type>;
    typeParameters: Rows<TypeParameter>;
    private statements: Rows<Statement>;
    /** True as soon as an emitted import requests the project identity. */
    usesIdentity: boolean;
    items: Rows<Item>;
    notes: Rows<Deprecation>;

    constructor() {
        this.usesIdentity = false;
        this.declarations = new Comments<Binding>();
        this.members = new Comments<Method>();
        this.properties = new Comments<StructField>();
        this.remarks = new Comments<Statement>();
        this.bindings = new Rows<Binding>();
        this.alternatives = createList<string>();
        this.expressions = new Rows<Expression>();
        this.forms = createList<NativeForm>();
        this.texts = new PairIndex();
        this.lent = new PairIndex();
        this.erased = new PairIndex();
        this.views = new PairIndex();
        this.exact = new PairIndex();
        this.keeps = new PairIndex();
        this.typed = new PairIndex();
        this.passing = new PairIndex();
        this.lentNames = new PairIndex();
        this.loans = new PairIndex();
        this.uses = new PairIndex();
        this.parameters = new Rows<Parameter>();
        this.fields = new Rows<StructField>();
        this.methods = new Rows<Method>();
        this.cases = new Rows<MatchCase>();
        this.types = new Rows<Type>();
        this.typeParameters = new Rows<TypeParameter>();
        this.statements = new Rows<Statement>();
        this.items = new Rows<Item>();
        this.notes = new Rows<Deprecation>();
    }

    used(binding: Id<Binding>): boolean {
        return this.uses.lookup(binding.position, 0) !== null;
    }
    markText(this: mut<Tree>, binding: Id<Binding>, span: boolean): void {
        this.texts.insert(binding.position, 0, span ? 2 : 1);
    }
    markLent(this: mut<Tree>, binding: Id<Binding>): void {
        this.lent.insert(binding.position, 0, 1);
    }
    markErased(this: mut<Tree>, binding: Id<Binding>): void {
        this.erased.insert(binding.position, 0, 1);
    }
    markView(this: mut<Tree>, binding: Id<Binding>, count: uint32): void {
        this.views.insert(binding.position, 0, count);
    }
    // How many origins for reading the view of a union has. Zero for any other struct.
    viewOrigins(binding: Id<Binding>): uint32 {
        return this.views.lookup(binding.position, 0) ?? 0;
    }
    // Whether the struct always gets MutUnsafeAnyOrigin for its loans for change.
    erasesChanges(binding: Id<Binding>): boolean {
        return this.erased.lookup(binding.position, 0) !== null;
    }
    // The declared type of a variable that Mojo does not convert other origins to.
    markExact(this: mut<Tree>, binding: Id<Binding>, type: Id<Type>): void {
        this.exact.insert(binding.position, 0, type.position);
    }
    exactType(binding: Id<Binding>): Id<Type> | null {
        const type = this.exact.lookup(binding.position, 0);
        return type === null ? null : new Id<Type>(type);
    }
    markKept(this: mut<Tree>, content: Id<Expression>, home: Id<Expression>): void {
        this.keeps.insert(content.position, 0, home.position);
    }
    keptIn(content: Id<Expression>): Id<Expression> | null {
        const home = this.keeps.lookup(content.position, 0);
        return home === null ? null : new Id<Expression>(home);
    }
    // A variable whose type is a parameter. It only moves, also where the body was selected for a number.
    markPassing(this: mut<Tree>, binding: Id<Binding>): void {
        this.passing.insert(binding.position, 0, 1);
    }
    passes(value: Id<Expression>): boolean {
        const row = this.expressions.at(value);
        return is<Reference>(row) && this.passing.lookup(row.binding.position, 0) !== null;
    }
    // The read loan of a value whose type is a parameter: a StringSpan, a number or a pointer.
    markLoan(this: mut<Tree>, binding: Id<Binding>, type: Id<Type>): void {
        this.lentNames.insert(binding.position, 0, type.position);
    }
    asLoan(this: mut<Tree>, value: Id<Expression>, type: Id<Type>): Id<Expression> {
        this.loans.insert(value.position, 0, type.position);
        return value;
    }
    // The parameter whose value the loan shows. Null for any other value.
    loanOf(value: Id<Expression>): Id<Type> | null {
        const row = this.expressions.at(value);
        const named = is<Reference>(row) ? this.lentNames.lookup(row.binding.position, 0) : null;
        const type = named ?? this.loans.lookup(value.position, 0);
        return type === null ? null : new Id<Type>(type);
    }
    markTyped(this: mut<Tree>, value: Id<Expression>, short: Id<Expression>): void {
        this.typed.insert(value.position, 0, short.position);
    }
    withTarget(value: Id<Expression>): Id<Expression> {
        const short = this.typed.lookup(value.position, 0);
        return short === null ? value : new Id<Expression>(short);
    }
    // Unwrap only the literal constructor for a type already fixed by its context.
    contextual(id: Id<Expression>, expected: string): Id<Expression> {
        const call = this.expressions.at(id);
        if (!is<Invoke>(call) || call.inputs.count !== 1) {
            return id;
        }
        const callee = this.expressions.at(call.callee);
        if (!is<Intrinsic>(callee) || callee.name !== expected) {
            return id;
        }
        const argument = this.expressions.item(call.inputs, 0);
        const literal = this.expressions.at(argument);
        return is<IntegerLiteral | FloatLiteral>(literal) ? argument : id;
    }

    form(id: Id<Expression>): NativeForm {
        return rowAt(this.forms, id.position);
    }
    asSpan(this: mut<Tree>, id: Id<Expression>): Id<Expression> {
        const form = this.form(id);
        if (!form.textSpan) {
            const span = new NativeForm(form.literal, form.contextual, false, true, form.place);
            replaceRow(this.forms, id.position, span);
        }
        return id;
    }

    addExpression(this: mut<Tree>, row: owned<Expression>): Id<Expression> {
        const literal =
            is<IntegerLiteral>(row) || is<FloatLiteral>(row) || is<TextLiteral>(row) || is<TruthLiteral>(row);
        let text = is<TextLiteral>(row);
        let span = false;
        let followed = is<Reference>(row) || is<Receiver>(row);
        let lent = false;
        let projection: Load | null = null;
        if (is<Reference>(row)) {
            const form = this.texts.lookup(row.binding.position, 0) ?? 0;
            span = form === 2;
            text = form === 1;
            this.uses.insert(row.binding.position, 0, 1);
            lent = this.lent.lookup(row.binding.position, 0) !== null;
        } else if (is<Choice>(row)) {
            text = this.form(row.yes).staticText && this.form(row.no).staticText;
        } else if (is<Member>(row)) {
            const owner = this.form(row.value).place;
            followed = owner.followed;
            lent = owner.lent;
        } else if (is<Load>(row)) {
            projection = row;
        }
        const contextual = literal || is<ListLiteral>(row) || text;
        appendRow(
            this.forms,
            new NativeForm(literal, contextual, text, span, new PlaceForm(followed, lent, projection)),
        );
        return this.expressions.add(move(row));
    }
    addStatement(this: mut<Tree>, statement: owned<Statement>): Id<Statement> {
        return this.statements.add(move(statement));
    }

    statementAt(id: Id<Statement>): Statement {
        return this.statements.at(id);
    }

    block(this: mut<Tree>, statements: IdList<Statement>): Block {
        const run = this.statements.run(statements);
        return new Block(run.first, run.count);
    }

    statementId(block: Block, position: uint32): Id<Statement> {
        return this.statements.item(new Run<Statement>(block.first, block.count), position);
    }
    statement(block: Block, position: uint32): Statement {
        return this.statements.at(this.statementId(block, position));
    }
}
