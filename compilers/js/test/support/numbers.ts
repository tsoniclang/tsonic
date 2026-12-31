import { IdList } from "@base/identity/list";
import { SourceSite } from "@program/rows/program";
import { Homes } from "../../src/emit/frame/bindings.js";
import { nativeLimits } from "../../src/emit/cleanup/ordered.js";
import { routineSource } from "../../src/emit/module.js";
import { Layout } from "../../src/layout/layout.js";
import {
    domainInt8,
    domainInt16,
    domainInt32,
    domainInt64,
    domainUInt8,
    domainUInt16,
    domainUInt32,
    domainUInt64,
    domainFloat32,
    domainFloat64,
    type NumericDomain,
} from "@names/declarations/standard";
import {
    type NumericOperator,
    opAdd,
    opBitAnd,
    opBitOr,
    opBitXor,
    opComplement,
    opDivide,
    opMultiply,
    opNegate,
    opRemainder,
    opShiftLeft,
    opShiftRight,
    opSubtract,
} from "@syntax/tokens/operators";
import { convertingTo, NumericConversion, NumericOperation } from "@types/domains/operators";
import { Error, is, move, type mut, type origins } from "@platform/core";
import { reference } from "../../src/emit/frame/expression.js";
import { FaultSite, Frame } from "../../src/emit/frame/frame.js";
import { Link } from "../../src/emit/frame/link.js";
import { arithmetic, convert, single } from "../../src/emit/values/number.js";
import { Shapes } from "../../src/layout/model/shape.js";
import { FunctionLinks, SuppliedLinks } from "../../src/selection/library.js";
import { Links } from "../../src/selection/links.js";
import { printModule } from "../../src/printer/module.js";
import { Binding } from "../../src/tree/binding.js";
import { Export, FunctionItem } from "../../src/tree/module.js";
import { plainRoutine, Routine } from "../../src/tree/routine.js";
import { Return } from "../../src/tree/statement.js";
import { OutputModules } from "../../src/selection/modules.js";
import type { JavaScriptRequest } from "../../src/selection/request.js";

// The module comes from an accepted source. Exercise the three expression emitters
// directly so that provision of a fault site is independent of range analysis.
export function links(request: JavaScriptRequest): Links {
    const modules = new OutputModules(request.program, request.selection);
    const functions = new FunctionLinks(
        request.program,
        request.selection,
        new Shapes(request.program),
        new SuppliedLinks(),
    );
    const layout = new Layout(request.program, request.selection, false, false);
    return new Links(request.program, request, layout, move(modules), move(functions));
}

export function createModule(request: JavaScriptRequest, linked: Links): origins<Link, linked | request> {
    return new Link(request.program, linked, 0, request.selection.facts.names);
}

export function numericFrame(request: JavaScriptRequest, link: mut<Link>): origins<Frame, link> {
    const layout = new Layout(request.program, request.selection, false, false);
    const source = routineSource(request.program, layout, request.bodies.at(0));
    const homes = new Homes(link, source);
    return new Frame(link, move(homes), nativeLimits(source), source.body.emission(source.cleanup));
}

function domain(name: string): NumericDomain {
    if (name === "int8") {
        return domainInt8;
    }
    if (name === "int16") {
        return domainInt16;
    }
    if (name === "int32") {
        return domainInt32;
    }
    if (name === "int64") {
        return domainInt64;
    }
    if (name === "uint8") {
        return domainUInt8;
    }
    if (name === "uint16") {
        return domainUInt16;
    }
    if (name === "uint32") {
        return domainUInt32;
    }
    if (name === "uint64") {
        return domainUInt64;
    }
    if (name === "float32") {
        return domainFloat32;
    }
    if (name === "float64") {
        return domainFloat64;
    }
    throw new Error("Unknown domain");
}

function operator(name: string): NumericOperator {
    if (name === "Add") {
        return opAdd;
    }
    if (name === "Subtract") {
        return opSubtract;
    }
    if (name === "Multiply") {
        return opMultiply;
    }
    if (name === "Divide") {
        return opDivide;
    }
    if (name === "Remainder") {
        return opRemainder;
    }
    if (name === "BitAnd") {
        return opBitAnd;
    }
    if (name === "BitOr") {
        return opBitOr;
    }
    if (name === "BitXor") {
        return opBitXor;
    }
    if (name === "ShiftLeft") {
        return opShiftLeft;
    }
    if (name === "ShiftRight") {
        return opShiftRight;
    }
    if (name === "Negate") {
        return opNegate;
    }
    if (name === "Complement") {
        return opComplement;
    }
    throw new Error("Unknown operator");
}

function publish(link: mut<Link>, name: string, body: Routine): void {
    const binding = link.tree.bindings.add(new Binding(name, null));
    link.item(new FunctionItem(binding, plainRoutine, body));
    link.item(new Export(binding, name));
}

// Use the selected arithmetic rule. A proof of safety removes the failure edge.
export function add(frame: mut<Frame>, name: string, operation: string, type: string, mode: string): void {
    publishNumber(frame, name, NumericOperation.select(operator(operation), domain(type)), operation, mode);
}

export function addConversion(frame: mut<Frame>, name: string, from: string, to: string, mode: string): void {
    publishNumber(frame, name, convertingTo(domain(from), domain(to)), "Convert", mode);
}

function publishNumber(
    frame: mut<Frame>,
    name: string,
    rule: NumericOperation | NumericConversion,
    operation: string,
    mode: string,
): void {
    const left = frame.link.tree.bindings.add(new Binding("a", 1));
    const right = frame.link.tree.bindings.add(new Binding("b", 1));
    let inputs = new IdList<Binding>();
    inputs.append(left);
    inputs.append(right);
    const parameters = frame.link.tree.bindings.run(inputs);
    frame.link.tree.settle(left);
    frame.link.tree.settle(right);
    const first = reference(frame.link.tree, left);
    const second = reference(frame.link.tree, right);
    const site = new SourceSite("app", "src/main.ts", 3, 7);
    const fault = mode === "sure" ? null : new FaultSite(operation, site);
    if (is<NumericConversion>(rule)) {
        const value = convert(frame, rule, first, fault);
        frame.statement(new Return(value));
    } else {
        const one = operation === "Negate" || operation === "Complement";
        const value = one ? single(frame, rule, first) : arithmetic(frame, rule, first, second, fault);
        frame.statement(new Return(value));
    }
    const body = frame.finish();
    publish(frame.link, name, new Routine(parameters, body));
}

export function print(link: mut<Link>): string {
    link.finish();
    return printModule(link.tree).text;
}
