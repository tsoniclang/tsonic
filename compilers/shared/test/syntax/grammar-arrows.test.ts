import { Catalog, Counter, Reports, budgetWork, parseModule } from "../owners/client.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { limitsOf } from "../fixtures/project.ts";

const good = "export function main(): void {}";
import { parsed } from "../fixtures/declarations.ts";
import { reportsFor, unitOf } from "../fixtures/unit.ts";

function expression(value: string) {
    const text = "function read():void{return " + value + ";}";
    const { syntax, reports } = parsed(text, 0);
    assert.equal(syntax.count(), reports.nodeCount());
    const body = syntax.body(syntax.definition(0));
    const root = syntax.child(syntax.child(body, 0), 0);
    const span = syntax.span(root);
    assert.equal(text.slice(span.start(), span.end()), value);
    return { syntax, root };
}

test("typed parameter and result sites are distinct from the callable's expression body", () => {
    const { syntax, root } = expression("(take:(item:int32)=>int32,value:int32,):int32=>\ntake<int32>(value)");
    assert.ok(syntax.isArrow(root));
    assert.equal(syntax.parameterCount(root), 2);
    const first = syntax.parameter(root, 0);
    assert.equal(syntax.role(first), "ArrowParameter");
    const callable = syntax.localType(first);
    assert.ok(callable);
    assert.ok(syntax.isFunctionType(callable));
    const second = syntax.localType(syntax.parameter(root, 1));
    const result = syntax.arrowResult(root);
    assert.ok(second && result);
    assert.equal(syntax.spelling(second), "int32");
    assert.equal(syntax.spelling(result), "int32");
    assert.notEqual(second.position, result.position);
    assert.throws(() => syntax.parameter(root, 2), RangeError);
    const application = syntax.arrowBody(root);
    assert.ok(syntax.isCall(application));
    assert.equal(syntax.spelling(syntax.argument(application, 0)), "value");
    assert.equal(syntax.subtreeEnd(root), syntax.count());
});

test("explicit callable arguments can contain nested and separated field origin maps", () => {
    const { syntax, root } = expression("accept<(a:A,b:A)=>origins<Pair,{left:a;right:{inner:b;}}>>(pair)");
    const list = syntax.typeArguments(root);
    assert.ok(list);
    const callable = syntax.child(list, 0);
    assert.ok(syntax.isFunctionType(callable));
    const result = syntax.child(callable, 2);
    assert.ok(syntax.isTypeApplication(result));
    const map = syntax.child(result, 2);
    assert.equal(syntax.role(map), "RecordType");
    assert.equal(syntax.childCount(map), 2);
    const right = syntax.child(map, 1);
    assert.equal(syntax.role(right), "RecordField");
    assert.equal(syntax.spelling(syntax.child(right, 0)), "right");
    const nested = syntax.child(right, 1);
    assert.equal(syntax.role(nested), "RecordType");
    assert.equal(syntax.spelling(syntax.child(syntax.child(nested, 0), 1)), "b");
    assert.equal(syntax.spelling(syntax.argument(root, 0)), "pair");
});

test("origin fields, declarations and uses share decoded key identity even for keywords", () => {
    const { syntax } = parsed(
        "class View{readonly default:int32;}" +
            "function locate(source:View):origins<View,{def\\u0061ult:source;default:source}>{return source.default;}",
        0,
    );
    const field = syntax.definitionName(syntax.definition(1));
    const definition = syntax.definition(2);
    const map = syntax.child(syntax.result(definition), 2);
    const selection = syntax.child(syntax.child(syntax.body(definition), 0), 0);
    assert.equal(syntax.childCount(map), 2);
    for (const key of [
        syntax.child(syntax.child(map, 0), 0),
        syntax.child(syntax.child(map, 1), 0),
        syntax.child(selection, 1),
    ]) {
        assert.equal(syntax.nameId(key).position, syntax.nameId(field).position);
        assert.equal(syntax.spelling(key), "default");
    }
});

test("single inputs associate right; groups, contextual heads and conditional colons remain distinct", () => {
    const { syntax, root } = expression(
        "choose(flag ? (value) : alternate, left=>right=>left<right ? left : right, (item):T=>item)",
    );
    const condition = syntax.argument(root, 0);
    assert.equal(syntax.operator(syntax.child(condition, 1)), "GroupedExpression");
    const first = syntax.argument(root, 1);
    const second = syntax.arrowBody(first);
    for (const arrow of [first, second]) {
        assert.equal(syntax.parameterCount(arrow), 1);
        assert.equal(syntax.arrowResult(arrow), null);
        assert.equal(syntax.localType(syntax.parameter(arrow, 0)), null);
    }
    const body = syntax.arrowBody(second);
    assert.ok(syntax.isConditional(body));
    assert.equal(syntax.operator(syntax.child(body, 0)), "Less");
    assert.ok(syntax.arrowResult(syntax.argument(root, 2)));
    for (const [input, expected] of [
        ["flag ? (input):Pair<T,U>=>call<T,U>(input) : fallback", "Arrow"],
        ["flag ? (input) : other=>other", "GroupedExpression"],
        ["flag ? (input) : (other):T=>other", "GroupedExpression"],
        ["flag ? (input) : other=>(item:T):T=>item", "GroupedExpression"],
    ] as const) {
        const result = expression(input);
        const value = result.syntax.child(result.root, 1);
        if (expected === "Arrow") {
            assert.ok(result.syntax.isArrow(value), input);
        } else {
            assert.equal(result.syntax.operator(value), expected, input);
        }
    }
});

test("a comparison comma and a later arrow cannot be borrowed as a conditional return annotation", () => {
    const { syntax, root } = expression("apply(flag ? (left) : next=>next<bound, other=>other, (last):T=>last)");
    assert.equal(syntax.argumentCount(root), 3);
    const conditional = syntax.argument(root, 0);
    assert.equal(syntax.operator(syntax.child(conditional, 1)), "GroupedExpression");
    const alternate = syntax.child(conditional, 2);
    assert.equal(syntax.operator(syntax.arrowBody(alternate)), "Less");
});

test("a block returns to the exact enclosing call, grouping and statement", () => {
    const { root, syntax } = expression("accept(() => {return first;}, (()=>{return other;})())");
    const first = syntax.arrowBody(syntax.argument(root, 0));
    const second = syntax.argument(root, 1);
    assert.ok(syntax.isBlock(first));
    assert.ok(syntax.isReturn(syntax.child(first, 0)));
    assert.ok(syntax.isCall(second));
    assert.equal(syntax.operator(syntax.child(second, 0)), "GroupedExpression");
    const loop = "for(let run=()=>{return 1;};test(()=>{return true;});run=()=>{return 2;}){}";
    const result = parsed("function outer():void{" + loop + "return;}", 0);
    const body = result.syntax.body(result.syntax.definition(0));
    assert.equal(result.syntax.childCount(body), 2);
    assert.ok(result.syntax.isForLoop(result.syntax.child(body, 0)));
    assert.ok(result.syntax.isReturn(result.syntax.child(body, 1)));
});

test("restricted breaks, missing bodies and chained operations fail without consuming the next declaration", () => {
    for (const item of [
        "item\n=>item",
        "(item)/*\r*/=>item",
        "(item:T):T\n=>item",
        "()=>{}()",
        "()=>{}+1",
        "()=>",
        "(item:T)=>{return +;}",
        "(item):(T)=>item",
        "sum+item=>item",
        "sum+(item)=>item",
    ]) {
        const { reports, syntax } = parsed("const bad=" + item + ";" + good);
        assert.equal(reports.hasErrors(), true, item);
        assert.equal(syntax.definitionCount(), 1, item);
        assert.equal(syntax.spelling(syntax.definitionName(syntax.definition(0))), "main", item);
    }
});

test("contextual declaration heads respect line boundaries without capturing the following declaration", () => {
    for (const newline of ["\n", "/*\r*/", "\u2028", "\u2029"]) {
        for (const [keyword, tail] of [
            ["type", "Thing=int32;"],
            ["interface", "Thing{}"],
            ["async", "function read():void{}"],
            ["declare", "function read():void;"],
        ] as const) {
            for (const prefix of ["", "export "]) {
                const { reports, syntax } = parsed(prefix + keyword + newline + tail + good);
                assert.equal(reports.hasErrors(), true, keyword);
                assert.equal(
                    syntax.spelling(syntax.definitionName(syntax.definition(syntax.definitionCount() - 1))),
                    "main",
                );
            }
        }
        parsed("class" + newline + "Shape{}function" + newline + "run():void{}", 0);
    }
});

test("module recovery preserves contextual and decorated declaration starts", () => {
    for (const tail of ["declare function read():void;", "@reference class Ref{}", "async function read():void{}"]) {
        const prefix = "function missing():void ";
        const { reports, syntax } = parsed(prefix + tail);
        assert.equal(reports.errorCount(), 1, tail);
        assert.equal(syntax.definitionCount(), 1, tail);
        const site = syntax.span(syntax.definition(0));
        assert.equal(site.start(), prefix.length, tail);
        assert.equal(site.end(), prefix.length + tail.length, tail);
    }
});

test("leading delimiters retain ordered obligations and exact paid union spans", () => {
    const text = "type Alias<T extends & A & B> = | (| T) | ((n:| T)=>| boolean);";
    const { syntax, reports } = parsed(text, 0);
    const alias = syntax.definition(0);
    const binder = syntax.child(syntax.child(alias, 1), 0);
    assert.equal(syntax.childCount(binder), 2);
    const constraint = syntax.child(binder, 1);
    assert.equal(syntax.childCount(constraint), 2);
    assert.equal(text[syntax.span(constraint).start()], "&");
    assert.equal(syntax.spelling(syntax.child(constraint, 0)), "A");
    assert.equal(syntax.spelling(syntax.child(constraint, 1)), "B");
    const union = syntax.child(alias, 2);
    const nested = syntax.child(syntax.child(union, 0), 0);
    const signature = syntax.child(syntax.child(union, 1), 0);
    const parameter = syntax.child(syntax.parameter(signature, 0), 1);
    const result = syntax.result(signature);
    for (const member of [union, nested, parameter, result]) {
        assert.ok(syntax.isUnionType(member));
        assert.equal(text[syntax.span(member).start()], "|");
        assert.equal(syntax.childCount(member), member === union ? 2 : 1);
    }
    assert.equal(syntax.count(), reports.nodeCount());
    const unit = unitOf(text);
    const limited = reportsFor(unit, syntax.count() - 1);
    assert.equal(parseModule(unit, limited) === null, true);
    assert.equal(limited.limit(new Catalog()).usage.dimension.name, "nodes");
    const call = expression("read<| Box<| A | B> | null>(item)");
    const inputs = call.syntax.typeArguments(call.root);
    assert.ok(inputs);
    assert.ok(call.syntax.isUnionType(call.syntax.child(inputs, 0)));
});

test("leading separators do not create empty types or unnamed parameters", () => {
    for (const valid of ["type X=A & B;", "type X=& A;", "type X=A & null;", "type X=Container<&A>;"]) {
        parsed(valid, 0);
    }
    for (const invalid of [
        "type X=|;",
        "type X=| |A;",
        "type X=|A|;",
        "type X=| (x:A)=>A;",
        "type X=(| x:A)=>A;",
        "type X=A & ;",
        "type X=A & 4;",
        "type X<T extends &> = T;",
        "type X<T extends & & A>=T;",
        "type X<T extends |A | |B>=T;",
        "type X<T extends A |>=T;",
        "type X<T extends A & |B>=T;",
        "class X implements & A{}",
    ]) {
        assert.equal(parsed(invalid).reports.hasErrors(), true, invalid);
    }
});

test("a bound can be a union, with a separator in front as in a type", () => {
    for (const valid of ["type X<T extends A | B>=T;", "type X<T extends |A | B>=T;"]) {
        assert.equal(parsed(valid).reports.hasErrors(), false, valid);
    }
});

test("expression and block arrows keep outer depth active to the last level", () => {
    for (const block of [true, false]) {
        const levels = block ? 64 : 128;
        const start = block ? "value=>{return " : "value=>";
        const end = block ? ";}" : "";
        const input = start.repeat(levels) + "value" + end.repeat(levels);
        const unit = unitOf("function make():void{return " + input + ";}");
        const depth = levels * (block ? 2 : 1);
        const nodes = 7 + levels * (block ? 5 : 3);
        const parse = (limit: number, size: number) => {
            const reports = new Reports(
                limitsOf({ modules: 1, bytes: unit.text().byteLength, nodes: size, diagnostics: 0, depth: limit }),
                new Counter(budgetWork, 0xffff_ffff),
            );
            const file = parseModule(unit, reports);
            assert.equal(file === null, reports.stopped());
            return reports;
        };
        const valid = parse(depth, nodes);
        assert.equal(valid.stopped(), false);
        assert.equal(valid.nodeCount(), nodes);
        assert.equal(parse(depth - 1, nodes).limit(new Catalog()).usage.dimension.name, "depth");
        assert.equal(parse(depth, nodes - 1).limit(new Catalog()).usage.dimension.name, "nodes");
    }
});
