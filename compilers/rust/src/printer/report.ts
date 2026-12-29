import { type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { startsAt } from "@platform/strings";
import type { Fault } from "../tree/report.js";
import { Writer } from "./writer.js";
import { quote } from "./words.js";

function types(out: mut<Writer>, row: Fault): void {
    out.text("#![forbid(unsafe_code)]\nuse crate::Text;\nuse std::fmt;\n");
    for (let i: uint32 = 0; i < rowCount(row.cases); i += 1) {
        out.text("#[derive(Debug, Clone, Copy)] pub struct ");
        out.text(rowAt(row.cases, i).type);
        out.text(";\n");
    }
    out.text("#[allow(non_camel_case_types)]\n#[derive(Debug, Clone, Copy)] pub enum ");
    out.text(row.kinds);
    out.text(" {\n");
    for (let i: uint32 = 0; i < rowCount(row.cases); i += 1) {
        const arm = rowAt(row.cases, i);
        out.text("    ");
        out.text(arm.arm);
        out.text("(");
        out.text(arm.type);
        out.text("),\n");
    }
    out.text("}\n#[allow(non_camel_case_types)]\n#[derive(Debug, Clone)] pub enum ");
    out.text(row.codes);
    out.text(" { ");
    out.text(row.integer);
    out.text("(i32), ");
    out.text(row.text);
    out.text("(Text) }\n#[derive(Debug, Clone)] pub struct ");
    out.text(row.detail);
    out.text(" { pub field0: ");
    out.text(row.kinds);
    out.text(", pub field1: Option<");
    out.text(row.codes);
    out.text("> }\n#[derive(Debug, Clone)] pub struct ");
    out.text(row.report);
    out.text(" { pub field0: Text, pub field1: Text, pub offered: bool, pub field3: Option<");
    out.text(row.detail);
    out.text("> }\npub use ");
    out.text(row.report);
    out.text(" as Failure;\n");
}

function io(out: mut<Writer>, row: Fault): void {
    out.text("pub fn io_detail(error: &std::io::Error) -> ");
    out.text(row.detail);
    out.text(" {\n    let raw = error.raw_os_error();\n    let kind = match (error.kind(), raw) {\n");
    for (let pass: uint32 = 0; pass < 3; pass += 1) {
        for (let i: uint32 = 0; i < rowCount(row.cases); i += 1) {
            const arm = rowAt(row.cases, i);
            const group: uint32 = arm.native === "_" ? 2 : startsAt(arm.native, 0, "libc::") ? 0 : 1;
            if (pass !== group) {
                continue;
            }
            out.text("        ");
            if (pass === 2) {
                out.text("_");
            } else {
                out.text(pass === 0 ? "(_, Some(" : "(std::io::ErrorKind::");
                out.text(arm.native);
                out.text(pass === 0 ? "))" : ", _)");
            }
            out.text(" => ");
            out.text(row.kinds);
            out.text("::");
            out.text(arm.arm);
            out.text("(");
            out.text(arm.type);
            out.text("),\n");
        }
    }
    out.text("    };\n    let code = raw.map(");
    out.text(row.codes);
    out.text("::");
    out.text(row.integer);
    out.text(");\n    ");
    out.text(row.detail);
    out.text(" { field0: kind, field1: code }\n}\n");
    out.text("pub fn host_failure(error: &Failure) -> Option<");
    out.text(row.detail);
    out.text("> { error.field3.clone() }\n");
}

function accessor(out: mut<Writer>, row: Fault): void {
    out.text("#[derive(Debug, Clone, Copy, PartialEq, Eq)]\n");
    out.text("pub enum NativeCode<'a> { Absent, Number(i32), Text(&'a str) }\n");
    out.text("impl Failure {\n");
    out.text("    pub fn host_failure(&self) -> Option<(&'static str, NativeCode<'_>)> {\n");
    out.text("        let detail = self.field3.as_ref()?;\n        let kind = match &detail.field0 {\n");
    for (let i: uint32 = 0; i < rowCount(row.cases); i += 1) {
        const arm = rowAt(row.cases, i);
        out.text("            ");
        out.text(row.kinds);
        out.text("::");
        out.text(arm.arm);
        out.text("(_) => ");
        quote(out, arm.source);
        out.text(",\n");
    }
    out.text(
        "        };\n        let code = match &detail.field1 {\n            None => NativeCode::Absent,\n            Some(",
    );
    out.text(row.codes);
    out.text("::");
    out.text(row.integer);
    out.text("(value)) => NativeCode::Number(*value),\n            Some(");
    out.text(row.codes);
    out.text("::");
    out.text(row.text);
    out.text("(value)) => NativeCode::Text(value.as_str()),\n        };\n        Some((kind, code))\n    }\n}\n");
}

function operations(out: mut<Writer>): void {
    out.text("impl Failure {\n");
    out.text("    pub fn new(message: Text, place: &'static str) -> Self {\n");
    out.text("        Self { field0: message, field1: Text::literal(place), offered: false, field3: None }\n");
    out.text("    }\n    pub fn message(&self) -> Text { self.field0.clone() }\n");
    out.text("    pub fn place(&self) -> &str { self.field1.as_str() }\n}\n");
    out.text("impl fmt::Display for Failure {\n");
    out.text("    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {\n");
    out.text('        write!(f, "Error: {}\\n    at {}", self.field0, self.field1)\n    }\n}\n');
    out.text("impl std::error::Error for Failure {}\n");
    out.text("pub fn from_native(error: impl fmt::Display, place: &'static str) -> Failure {\n");
    out.text("    Failure::new(Text::from(error.to_string().as_str()), place)\n}\n");
    out.text("#[macro_export]\nmacro_rules! literal_failure {\n");
    out.text("    ($message:expr, $place:expr) => { $crate::Failure::new($message, $place) };\n}\n");
}

function builtin(out: mut<Writer>, name: string, message: string): void {
    out.text("pub fn ");
    out.text(name);
    out.text("(place: &'static str) -> Failure { Failure::new(Text::literal(");
    quote(out, message);
    out.text("), place) }\n");
}

export function printFault(row: Fault): string {
    let out = new Writer();
    types(out, row);
    operations(out);
    io(out, row);
    accessor(out, row);
    builtin(out, "divisor", "Division by zero");
    builtin(out, "overflow", "The result does not fit the type");
    builtin(out, "shiftrange", "The shift count is out of range");
    builtin(out, "conversion", "The value does not fit the type");
    builtin(out, "bounds", "The index is out of range");
    builtin(out, "missingkey", "The key is not in the map");
    builtin(out, "foreignplace", "The position belongs to another text");
    builtin(out, "wrongorder", "The end is before the start");
    builtin(out, "emptyseparator", "The separator is empty");
    builtin(out, "reentry", "The lock is already held");
    builtin(out, "missinggroup", "The pattern has no such group");
    return out.finish();
}

export function ioFactory(row: Fault): string {
    let out = new Writer();
    out.text("\nfn ts0_io(error: std::io::Error, place: &'static str) -> tsonic_runtime::Failure {\n");
    out.text("    let detail = tsonic_runtime::fault::io_detail(&error);\n");
    out.text("    let text = tsonic_runtime::Text::from(error.to_string().as_str());\n    crate::");
    out.text(row.factory);
    out.text("(&text, &tsonic_runtime::Text::literal(place), Some(core::ptr::NonNull::from(&detail)))\n}\n");
    return out.finish();
}
