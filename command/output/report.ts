// The lines for what the frontend, the command and a target have found.
import { ActualText, ExpectedText } from "@platform/vocabulary";
import { List, rowAt, rowCount } from "@platform/list";
import { Check } from "@public/check";
import { DiagnosticRow, SiteRow } from "@public/diagnostic";
import { IssueRow } from "@public/issue";
import { LimitRow, TrailRow } from "@public/limit";
import { original } from "../package/files";
import { Libraries } from "../package/libraries";
import { joined } from "../settings/paths";
import { Finding } from "./finding";
import { sentenceOf } from "./messages";
import { Place, placeIn } from "./place";

function placed(path: string, place: Place | null): string {
    return place === null ? path : `${path}:${place.line + 1}:${place.column + 1}`;
}

export function findingLines(lines: mut<string[]>, finding: Finding): void {
    lines.add(`${placed(finding.path, finding.place)} ${finding.code} ${finding.sentence}`);
    const related = finding.related;
    if (related !== null) lines.add(`  related ${placed(finding.path, related)}`);
}

export function checkLines(lines: mut<string[]>, check: Check, libraries: Libraries): void {
    const issue: borrow<IssueRow | null> = check.issue;
    if (issue !== null) issueLines(lines, issue);
    const limit: borrow<LimitRow | null> = check.limit;
    if (limit !== null) limitLines(lines, limit);
    for (let position: uint32 = 0; position < rowCount(check.diagnostics); position += 1) {
        diagnosticLines(lines, rowAt(check.diagnostics, position), libraries);
    }
}

function issueLines(lines: mut<string[]>, issue: IssueRow): void {
    let parts = [issue.path ?? issue.module ?? "The project", issue.code, issue.field];
    let words: string[] = [];
    for (const part of parts) words.add(part);
    const item = issue.item;
    if (item !== null) words.add(item);
    words.add(sentenceOf(issue.code));
    lines.add(words.join(" "));
}

function limitLines(lines: mut<string[]>, limit: LimitRow): void {
    lines.add(`The ${limit.kind} for ${limit.dimension} is exceeded during ${limit.operation}: ${limit.used} used, ${limit.requested} requested, ${limit.ceiling} allowed.`);
    for (let position: uint32 = 0; position < rowCount(limit.trail); position += 1) {
        const row: borrow<TrailRow> = rowAt(limit.trail, position);
        const module = row.module;
        if (module !== null) lines.add(`  at ${module}`);
    }
}

// A place in the settings has no line, because the frontend does not have their text.
function siteText(site: SiteRow, libraries: Libraries): string {
    const line = site.line;
    const column = site.column;
    if (line !== null && column !== null) return placed(site.path, new Place(line, column));
    const owner = libraries.position(site.instance);
    if (owner === null) return site.path;
    return placed(site.path, placeIn(libraries.packages[owner].settings.file.text, site.start));
}

function expectedText(value: ExpectedText | uint32): string { return is<uint32>(value) ? `${value}` : value; }
function actualText(value: ActualText | uint32): string { return is<uint32>(value) ? `${value}` : value; }

function diagnosticLines(lines: mut<string[]>, row: DiagnosticRow, libraries: Libraries): void {
    let parts: string[] = [];
    parts.add(siteText(row.site, libraries));
    parts.add(row.code);
    const spelling = row.spelling;
    if (spelling !== null) parts.add(`"${spelling}"`);
    const production = row.production;
    if (production !== null) parts.add(`in ${production}`);
    const expected = row.expected;
    if (expected !== null) parts.add(`expected ${expectedText(expected)}`);
    const actual = row.actual;
    if (actual !== null) parts.add(`found ${actualText(actual)}`);
    parts.add(sentenceOf(row.code));
    const reason = row.reason;
    if (reason !== null) parts.add(reason);
    if (row.code === "LINK01" && spelling !== null) {
        const hint = hintFor(row.site, spelling, libraries);
        if (hint !== null) parts.add(hint);
    }
    lines.add(parts.join(" "));
    for (let position: uint32 = 0; position < rowCount(row.related); position += 1) {
        lines.add(`  related ${siteText(rowAt(row.related, position), libraries)}`);
    }
}

// What to write for a path that names the file of a target.
function hintFor(site: SiteRow, spelling: string, libraries: Libraries): string | null {
    const owner = libraries.position(site.instance);
    if (owner === null) return null;
    let folder = site.module.split("/");
    folder.pop();
    const local = resolved(folder, spelling);
    if (local === null) return null;
    const stand = original(libraries.packages[owner].settings, local);
    return stand === null ? null : `Write ${leading(folder, stand.module)}, which means the file for the target that is built.`;
}

// A relative path from a folder, or `null` if it leaves the package.
function resolved(folder: Slice<string>, path: string): string | null {
    let parts: string[] = [];
    for (const part of folder) parts.add(part);
    for (const part of path.split("/")) {
        if (part === "." || part.isEmpty) continue;
        if (part !== "..") parts.add(part);
        else if (parts.pop() === null) return null;
    }
    const whole = parts.join("/");
    if (whole.endsWith(".js")) return whole.slice(whole.start, whole.findLast(".js") ?? whole.end) + ".ts";
    return whole.endsWith(".ts") ? whole : whole + ".ts";
}

// The relative path from a folder to a module.
function leading(folder: Slice<string>, module: string): string {
    const parts = module.split("/");
    let same: uint32 = 0;
    while (same < folder.count && same + 1 < parts.count && folder[same] === parts[same]) same += 1;
    let path = "";
    for (let count = same; count < folder.count; count += 1) path = joined(path, "..");
    if (path.isEmpty) path = ".";
    for (let position = same; position < parts.count; position += 1) path = joined(path, parts[position]);
    return path;
}
