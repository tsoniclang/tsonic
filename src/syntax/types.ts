import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount } from "../platform/list.js";
import type { BuiltinForm, Completions } from "./events.js";
import { binding, failure, keyword, memberName, reserved, word } from "./grammar.js";
import type { Scanner } from "./scan.js";

export function builtin(scanner: Scanner): BuiltinForm | null {
    if (scanner.kind() === "Void") return "VoidType";
    if (scanner.kind() === "BooleanType") return "BooleanType";
    if (scanner.kind() !== "Word" || scanner.decodedName() !== null) return null;
    if (scanner.wordIs("this")) return "SelfType";
    if (scanner.wordIs("string")) return "StringType";
    if (scanner.wordIs("never")) return "NeverType";
    if (scanner.wordIs("null")) return "NullType";
    if (scanner.wordIs("undefined")) return "UndefinedType";
    return null;
}

type Container = "Top" | "Group" | "Input" | "Output" | "Argument" | "Field";

class TypeFrame {
    readonly first: uint32;
    readonly start: uint32;
    container: Container;
    typeFirst: uint32;
    typeStart: uint32;
    union: boolean;

    constructor(container: Container, first: uint32, start: uint32) {
        this.union = false;
        this.container = container;
        this.first = first;
        this.start = start;
        this.typeFirst = first;
        this.typeStart = start;
    }

    begin(this: mut<TypeFrame>, container: Container, events: Completions, scanner: Scanner): void {
        this.container = container;
        this.typeFirst = events.count();
        this.typeStart = scanner.start();
        this.union = false;
    }
}

function output(frame: mut<TypeFrame>, scanner: mut<Scanner>, events: Completions, reports: mut<Reports>): boolean {
    if (scanner.kind() !== "RParen") return failure(scanner, reports, "RParen", "Parameters", false);
    if (!scanner.scan(reports)) return false;
    if (scanner.kind() !== "Arrow") return failure(scanner, reports, "Arrow", "Result", false);
    if (!scanner.scan(reports)) return false;
    frame.begin("Output", events, scanner);
    return true;
}

function input(frame: mut<TypeFrame>, scanner: mut<Scanner>, events: Completions, reports: mut<Reports>): boolean {
    if (scanner.kind() !== "Colon") return failure(scanner, reports, "Colon", "Parameters", false);
    if (!scanner.scan(reports)) return false;
    frame.begin("Input", events, scanner);
    return true;
}

function field(frame: mut<TypeFrame>, scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): boolean {
    if (!reports.admitNodes("type", 3, scanner.span()) || !memberName(scanner, events, reports, "BindingName")) return false;
    if (scanner.kind() !== "Colon") return failure(scanner, reports, "Colon", "BindingName", false);
    if (!scanner.scan(reports)) return false;
    frame.begin("Field", events, scanner);
    return true;
}

export function typeParameters(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): boolean {
    const start = scanner.start();
    const first = events.count();
    if (!reports.enter("type", 0, scanner.span()) || !scanner.scan(reports)) return false;
    while (true) {
        const name = scanner.span();
        if (builtin(scanner) !== null) {
            if (reports.report(Finding.reserved(name, scanner.spelling()))) scanner.scan(reports);
            return false;
        }
        if (!reports.admitNodes("type", 2, name) || !binding(scanner, events, reports)) return false;
        const parameter = events.count() - 1;
        if (keyword(scanner, "extends")) {
            if (!scanner.scan(reports)) return false;
            if (scanner.kind() === "Amp" && !scanner.scan(reports)) return false;
            while (true) {
                if (scanner.kind() !== "Word" || reserved(scanner) || builtin(scanner) !== null) {
                    return failure(scanner, reports, "Type", "Constraint", false);
                }
                if (!reports.admitNodes("type", 1, scanner.span()) || !readType(scanner, events, reports, "Bound", 1)) return false;
                if (scanner.kind() !== "Amp") break;
                if (!scanner.scan(reports)) return false;
            }
        }
        const end = events.at(events.count() - 1).span.end();
        events.close("TypeParameter", scanner.range(name.start(), end), parameter);
        if (scanner.kind() !== "Comma") break;
        if (!scanner.scan(reports)) return false;
        if (scanner.kind() === "Greater") break;
    }
    if (scanner.kind() !== "Greater") return failure(scanner, reports, "Greater", "Parameters", false);
    events.close("TypeParameters", scanner.range(start, scanner.end()), first);
    return scanner.scan(reports);
}

export function readType(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>,
    production: "Bound" | "Constraint" | "Local" | "Parameters" | "Result" | "TypeAlias" | "Class" | "Expression", depth: uint32): boolean {
    let parents = createList<TypeFrame>();
    let frame = new TypeFrame("Top", events.count(), scanner.start());
    let needAtom = true;
    while (true) {
        if (needAtom) {
            if (!frame.union && scanner.kind() === "Pipe") {
                if (!reports.admitNodes("type", 1, scanner.span()) || !scanner.scan(reports)) return false;
                frame.union = true;
            }
            if (scanner.kind() === "LBrace") {
                if (!reports.enter("type", depth + rowCount(parents), scanner.span())) return false;
                const map = new TypeFrame("Field", events.count(), scanner.start());
                if (!scanner.scan(reports)) return false;
                if (scanner.kind() === "RBrace") {
                    events.close("OriginMap", scanner.range(map.start, scanner.end()), map.first);
                    if (!scanner.scan(reports)) return false;
                    needAtom = false;
                } else {
                    appendRow(parents, frame);
                    frame = map;
                    if (!field(frame, scanner, events, reports)) return false;
                }
                continue;
            }
            if (scanner.kind() === "LParen") {
                if (!reports.enter("type", depth + rowCount(parents), scanner.span())) return false;
                appendRow(parents, frame);
                frame = new TypeFrame("Group", events.count(), scanner.start());
                if (!scanner.scan(reports)) return false;
                frame.begin("Group", events, scanner);
                if (scanner.kind() === "RParen" && !output(frame, scanner, events, reports)) return false;
                continue;
            }
            const argument = frame.container === "Argument" || (frame.container === "Top" && production === "Expression");
            const form = argument && scanner.kind() === "Minus" ? "NegativeArgument"
                : argument && scanner.kind() === "Integer" ? "IntegerArgument"
                : argument && keyword(scanner, "true") ? "TrueArgument"
                : argument && keyword(scanner, "false") ? "FalseArgument" : builtin(scanner);
            const span = scanner.span();
            const decoded = scanner.decodedName();
            if (frame.container === "Group" && !frame.union && frame.first === events.count() && word(scanner.kind())) {
                const illegal = reserved(scanner) ? scanner.spelling() : null;
                const kind = scanner.kind();
                if (!scanner.scan(reports)) return false;
                if (scanner.kind() === "Colon") {
                    if (!reports.admitNodes("parameter", 3, span)) return false;
                    if (illegal !== null) {
                        reports.report(Finding.reserved(span, illegal));
                        return false;
                    }
                    events.text("BindingName", span, decoded);
                    if (!input(frame, scanner, events, reports)) return false;
                    continue;
                }
                if (form === null && illegal !== null) {
                    reports.report(Finding.unsupported(span, production, kind));
                    return false;
                }
            } else {
                if (form === null && (scanner.kind() !== "Word" || reserved(scanner))) {
                    return failure(scanner, reports, production === "Result" ? "Result" : "Type", production, word(scanner.kind()));
                }
                if (form === "NegativeArgument" && !reports.admitNodes("type", 1, span)) return false;
                if (!scanner.scan(reports)) return false;
            }
            if (form === "NegativeArgument") {
                if (scanner.kind() !== "Integer") return failure(scanner, reports, "Type", production, false);
                events.leaf("Magnitude", scanner.span());
                events.close(form, scanner.range(span.start(), scanner.end()), events.count() - 1);
                if (!scanner.scan(reports)) return false;
            } else if (form !== null) events.leaf(form, span);
            else if (scanner.kind() === "Less" && !scanner.lineBefore()) {
                if (!reports.enter("type", depth + rowCount(parents), scanner.span())) return false;
                appendRow(parents, frame);
                frame = new TypeFrame("Argument", events.count(), span.start());
                events.text("TypeHead", span, decoded);
                if (!scanner.scan(reports) || !reports.admitNodes("type", 1, scanner.span())) return false;
                frame.begin("Argument", events, scanner);
                continue;
            } else events.text((production === "Bound" || production === "Constraint") && frame.container === "Top" ? "TypeHead" : "TypeName", span, decoded);
        }
        if ((production === "Bound" || production === "Constraint") && frame.container === "Top") return true;
        if (scanner.kind() === "Pipe") {
            if (!reports.admitNodes("type", frame.union ? 1 : 2, scanner.span())) return false;
            frame.union = true;
            if (!scanner.scan(reports)) return false;
            needAtom = true;
            continue;
        }
        const end = events.at(events.count() - 1).span.end();
        if (frame.union) events.close("UnionType", scanner.range(frame.typeStart, end), frame.typeFirst);
        if (frame.container === "Top") return true;
        if (frame.container === "Input") {
            const first = frame.typeFirst - 1;
            events.close("SignatureInput", scanner.range(events.at(first).span.start(), end), first);
            if (scanner.kind() === "Comma") {
                if (!scanner.scan(reports)) return false;
                if (scanner.kind() !== "RParen") {
                    if (!reports.admitNodes("parameter", 3, scanner.span())) return false;
                    if (!binding(scanner, events, reports) || !input(frame, scanner, events, reports)) return false;
                    needAtom = true;
                    continue;
                }
            }
            if (!output(frame, scanner, events, reports)) return false;
            needAtom = true;
            continue;
        }
        if (frame.container === "Field") {
            const first = frame.typeFirst - 1;
            events.close("OriginField", scanner.range(events.at(first).span.start(), end), first);
            if (scanner.kind() === "Comma" || scanner.kind() === "Semicolon") {
                if (!scanner.scan(reports)) return false;
            } else if (scanner.kind() !== "RBrace" && !scanner.lineBefore()) {
                return failure(scanner, reports, "RBrace", production, false);
            }
            if (scanner.kind() !== "RBrace") {
                if (!field(frame, scanner, events, reports)) return false;
                needAtom = true;
                continue;
            }
            events.close("OriginMap", scanner.range(frame.start, scanner.end()), frame.first);
            if (!scanner.scan(reports)) return false;
        } else if (frame.container === "Argument") {
            if (scanner.kind() === "Comma") {
                if (!scanner.scan(reports)) return false;
                if (scanner.kind() !== "Greater") {
                    if (!reports.admitNodes("type", 1, scanner.span())) return false;
                    frame.begin("Argument", events, scanner);
                    needAtom = true;
                    continue;
                }
            }
            if (scanner.kind() !== "Greater") return failure(scanner, reports, "Greater", production, false);
            events.close("TypeApplication", scanner.range(frame.start, scanner.end()), frame.first);
            if (!scanner.scan(reports)) return false;
        } else if (frame.container === "Group") {
            if (scanner.kind() !== "RParen") return failure(scanner, reports, "RParen", production, false);
            const inside = events.at(frame.first).form;
            events.close("GroupedType", scanner.range(frame.start, scanner.end()), frame.first);
            if (!scanner.scan(reports)) return false;
            if (scanner.kind() === "Arrow" && events.count() - frame.first === 2
                && inside !== "VoidType" && inside !== "NullType") {
                return failure(scanner, reports, "Colon", "Parameters", false);
            }
        } else {
            if (rowAt(parents, rowCount(parents) - 1).union) {
                reports.report(Finding.token(scanner.range(frame.start, frame.start + 1), "Type", "LParen"));
                return false;
            }
            events.close("FunctionType", scanner.range(frame.start, end), frame.first);
        }
        frame = popRow(parents);
        needAtom = false;
    }
}
