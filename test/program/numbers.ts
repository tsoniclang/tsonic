import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Convert } from "@core/operations/compute";
import type { Place } from "@core/storage/place";
import type { Slot } from "@core/storage/slot";
import type { Program } from "@program/rows/program";
import { modeChecked, modeWrapping, NumericConversion, NumericOperation } from "@types/domains/operators";
import { is, move, type mut } from "tsonic/core";
import { reference } from "../../src/emit/frame/expression.js";
import { FaultSite, Frame } from "../../src/emit/frame/frame.js";
import { Link } from "../../src/emit/frame/link.js";
import { arithmetic, convert, single } from "../../src/emit/values/number.js";
import { SuppliedLinks } from "../../src/selection/library.js";
import type { Links } from "../../src/selection/links.js";
import { printModule } from "../../src/printer/module.js";
import { Binding } from "../../src/tree/binding.js";
import { Export, FunctionItem } from "../../src/tree/module.js";
import { plainRoutine, Routine } from "../../src/tree/routine.js";
import { Return } from "../../src/tree/statement.js";
import { createBuilder, domain, functionResult, instance, nothing } from "./build.js";
import { createDraft, operator } from "./body.js";
import { program } from "./client.js";
import { connect } from "./links.js";

// A program without content. The functions of the test are added to its module.
class App {
    readonly program: Program;
    readonly links: Links;

    constructor() {
        let builder = createBuilder();
        const type = nothing(builder);
        instance(builder, createDraft(), "main", 0, functionResult(type, 2));
        this.program = program(move(builder));
        this.links = connect(this.program, new SuppliedLinks());
    }
}

export function createApp(): App { return new App(); }
export function createModule(app: App): Link { return new Link(app.program, app.links, 0); }

function publish(link: mut<Link>, name: string, body: Routine): void {
    const binding = link.tree.bindings.add(new Binding(name));
    link.item(new FunctionItem(binding, plainRoutine, body));
    link.item(new Export(binding, name));
}

// `mode` is wrapping, checked, or sure for a checked operation that cannot fail.
export function add(link: mut<Link>, name: string, operation: string, type: string, mode: string): void {
    const policy = mode === "wrapping" ? modeWrapping : modeChecked;
    publishNumber(link, name, new NumericOperation(operator(operation), domain(type), policy), operation, mode);
}

export function addConversion(link: mut<Link>, name: string, from: string, to: string, mode: string): void {
    const policy = mode === "wrapping" ? modeWrapping : modeChecked;
    publishNumber(link, name, new NumericConversion(domain(from), domain(to), policy), "Convert", mode);
}

function publishNumber(link: mut<Link>, name: string, rule: NumericOperation | NumericConversion, operation: string, mode: string): void {
    const left = link.tree.bindings.add(new Binding("a"));
    const right = link.tree.bindings.add(new Binding("b"));
    let inputs = new IdList<Binding>();
    inputs.append(left);
    inputs.append(right);
    const parameters = link.tree.bindings.run(inputs);
    let frame = new Frame(link, 0);
    frame.settle(left);
    frame.settle(right);
    const first = reference(frame.link.tree, left);
    const second = reference(frame.link.tree, right);
    const fault = mode === "sure" ? null : new FaultSite(operation, 3, 7);
    if (is<NumericConversion>(rule)) {
        const row = new Convert(new Id<Slot>(0), rule, new Id<Place>(0), mode !== "sure");
        const value = convert(frame, row, first, fault);
        frame.statement(new Return(value));
    } else {
        const one = operation === "Negate" || operation === "Complement";
        const value = one ? single(frame, rule, first, fault) : arithmetic(frame, rule, first, second, fault);
        frame.statement(new Return(value));
    }
    const body = frame.finish();
    publish(link, name, new Routine(parameters, body));
}

export function print(link: mut<Link>): string {
    link.finish();
    return printModule(link.tree).text;
}
