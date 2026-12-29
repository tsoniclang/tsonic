import { type borrow, move, type mut, type uint32 } from "@platform/core";
import { appendRow, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { ClassLayout } from "@core/storage/layout";
import { kindAbsence, kindInt32, kindString, kindUnion } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import type { Report } from "../selection/report.js";
import type { Layout } from "../layout/layout.js";
import { partName, unionName } from "../layout/union.js";
import { Fault, FaultCase } from "../tree/report.js";
import { concat } from "../platform/format.js";

// The source case identifies a semantic kind. Wire ordinals belong to the host.
function nativeKind(name: string): string {
    if (
        name === "NotFound" ||
        name === "PermissionDenied" ||
        name === "AlreadyExists" ||
        name === "DirectoryNotEmpty" ||
        name === "InvalidInput" ||
        name === "ReadOnlyFilesystem" ||
        name === "CrossesDevices" ||
        name === "TooManyLinks" ||
        name === "WouldBlock" ||
        name === "BrokenPipe" ||
        name === "OutOfMemory" ||
        name === "ConnectionRefused"
    ) {
        return name;
    }
    if (name === "NotDirectory") {
        return "NotADirectory";
    }
    if (name === "IsDirectory") {
        return "IsADirectory";
    }
    if (name === "Busy") {
        return "ResourceBusy";
    }
    if (name === "NameTooLong") {
        return "InvalidFilename";
    }
    if (name === "NoSpace") {
        return "StorageFull";
    }
    if (name === "AddressUnavailable") {
        return "AddrNotAvailable";
    }
    if (name === "TooManyOpenFiles") {
        return "libc::EMFILE";
    }
    if (name === "SystemFileLimit") {
        return "libc::ENFILE";
    }
    if (name === "NoBuffers") {
        return "libc::ENOBUFS";
    }
    if (name === "FamilyUnsupported") {
        return "libc::EAFNOSUPPORT";
    }
    if (name === "Other") {
        return "_";
    }
    return "";
}

function kinds(program: Program, layout: Layout, type: TypeId, out: mut<Fault>): boolean {
    if (!program.types.kind(type).same(kindUnion) || program.types.alternativeCount(type) !== 23) {
        return false;
    }
    for (let i: uint32 = 0; i < 23; i += 1) {
        const arm = program.types.alternative(type, i);
        const item: borrow<ClassLayout | null> = program.classLayout(arm);
        if (item === null || item.fields.count !== 0 || item.form.external !== null || item.form.reference) {
            return false;
        }
        if (!program.copies(arm) || layout.boxes.has(arm) || layout.ends(arm)) {
            return false;
        }
        const native = nativeKind(item.name);
        if (native === "") {
            return false;
        }
        for (let j: uint32 = 0; j < rowCount(out.cases); j += 1) {
            if (rowAt(out.cases, j).source === item.name) {
                return false;
            }
        }
        const tag = partName(program, layout.selection.names, arm);
        appendRow(out.cases, new FaultCase(layout.structs.name(arm), tag, native, item.name));
    }
    return true;
}

export function faultOf(program: Program, layout: Layout, report: Report): Fault | null {
    const fields = program.fieldsOf(report.detail);
    if (fields === null || fields.count !== 2 || layout.boxes.has(report.detail)) {
        return null;
    }
    const kind = program.field(program.at(fields, 0)).type;
    const code = program.field(program.at(fields, 1)).type;
    if (!program.types.kind(code).same(kindUnion) || program.types.memberCount(code) !== 3) {
        return null;
    }
    const item = layout.routines.at(report.factory);
    const factory = concat(concat(item.scope(), "::"), item.name);
    let out = new Fault(
        layout.structs.name(report.type),
        layout.structs.name(report.detail),
        unionName(kind),
        unionName(code),
        factory,
    );
    if (!kinds(program, layout, kind, out)) {
        return null;
    }
    let absent = false;
    for (let i: uint32 = 0; i < 3; i += 1) {
        const arm = program.types.member(code, i);
        const domain = program.types.kind(arm);
        if (domain.same(kindAbsence)) {
            absent = true;
        } else if (domain.same(kindInt32)) {
            out.integer = partName(program, layout.selection.names, arm);
        } else if (domain.same(kindString)) {
            out.text = partName(program, layout.selection.names, arm);
        } else {
            return null;
        }
    }
    if (!absent || out.integer === "" || out.text === "") {
        return null;
    }
    return move(out);
}
