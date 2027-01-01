// The lines for what the frontend, the command and a target have found.
import { ActualText, ExpectedText } from "@platform/vocabulary";
import { List, rowAt, rowCount } from "@platform/list";
import { width16 } from "@platform/text";
import { Check } from "@public/check";
import { ApplicationRow, DiagnosticRow, SiteRow, TextRow } from "@public/diagnostic";
import { IssueRow, IssueSiteRow } from "@public/issue";
import { LimitRow, TrailRow } from "@public/limit";
import { readFileSync } from "node:fs";
import { join as joinPath } from "node:path";
import { Package, locate, original, withoutEnding } from "../package/files";
import { Libraries } from "../package/libraries";
import { isFile, shown } from "../package/sources";
import { Collecting } from "../project/collect";
import { joined } from "../settings/paths";
import { FileText, Finding } from "./finding";
import { sentenceOf } from "@public/messages";
import { Place, placeIn } from "./place";

function placed(path: string, place: Place | null): string {
    return place === null ? path : `${path}:${place.line + 1}:${place.column + 1}`;
}

export function findingLines(lines: mut<string[]>, finding: Finding): void {
    lines.push(`${placed(finding.path, finding.place)} ${finding.code} ${finding.sentence}`);
    const related = finding.related;
    if (related !== null) {
        lines.push(`  related ${placed(related.path, related.place)}`);
    }
}

export function checkLines(lines: mut<string[]>, check: Check, collecting: Collecting, target: string): void {
    const libraries: borrow<Libraries> = collecting.libraries;
    const issue: borrow<IssueRow | null> = check.issue;
    if (issue !== null) {
        issueLines(lines, issue, libraries);
    }
    const limit: borrow<LimitRow | null> = check.limit;
    if (limit !== null) {
        limitLines(lines, limit, libraries, target);
    }
    for (let position: uint32 = 0; position < rowCount(check.diagnostics); position += 1) {
        diagnosticLines(lines, rowAt(check.diagnostics, position), libraries);
    }
}

function issueSite(lines: mut<string[]>, label: string, row: IssueSiteRow, libraries: Libraries): void {
    const place = siteText(row.site, libraries);
    const value = row.value;
    lines.push(value === null || value === "" ? `  ${label} ${place}` : `  ${label} ${place} ${value}`);
}

function issueLines(lines: mut<string[]>, issue: IssueRow, libraries: Libraries): void {
    const item = issue.item;
    let parts = [issue.path ?? issue.module ?? "The project", issue.code, issue.field];
    let words: string[] = [];
    for (const part of parts) {
        words.push(part);
    }
    const native = issue.native;
    if (native !== null) {
        words.push(`"${native}"`);
    }
    if (item !== null) {
        words.push(item);
    }
    words.push(sentenceOf(issue.code));
    lines.push(words.join(" "));
    const site: borrow<IssueSiteRow | null> = issue.site;
    if (site !== null) {
        issueSite(lines, "at", site, libraries);
    }
    const related: borrow<IssueSiteRow | null> = issue.related;
    if (related !== null) {
        issueSite(lines, "related", related, libraries);
    }
}

// The first place is the one where the limit was reached, and the next ones led there. A recursion gives the same place many times.
function limitLines(lines: mut<string[]>, limit: LimitRow, libraries: Libraries, target: string): void {
    lines.push(
        `The ${limit.kind} for ${limit.dimension} is exceeded during ${limit.operation}: ${limit.used} used, ${limit.requested} requested, ${limit.ceiling} allowed.`,
    );
    let trail = new Trail();
    let last = new Stop("", "");
    let times: uint32 = 0;
    for (let position: uint32 = 0; position < rowCount(limit.trail); position += 1) {
        const row = rowAt(limit.trail, position);
        const line = trail.line(row, libraries, target);
        if (line === null) {
            continue;
        }
        let below: string[] = [];
        textLines(below, row.text, "    ");
        const stop = new Stop(line, below.join("\n"));
        if (stop.line === last.line && stop.below === last.below) {
            times += 1;
            continue;
        }
        stopLines(lines, last, times);
        last = stop;
        times = 1;
    }
    stopLines(lines, last, times);
}

// A place of the trail as it is shown. `below` is empty for a place in a source, and has the piece of the text for one in a text of `code`.
class Stop implements Copy {
    readonly line: string;
    readonly below: string;

    constructor(line: owned<string>, below: owned<string>) {
        this.line = line;
        this.below = below;
    }
}

function stopLines(lines: mut<string[]>, stop: Stop, times: uint32): void {
    if (times === 0) {
        return;
    }
    lines.push(times === 1 ? stop.line : `${stop.line}, ${times} times`);
    if (!stop.below.isEmpty()) {
        lines.push(stop.below);
    }
}

// A file of the trail. `text` is `null` if there is none to count the lines in.
class TrailFile {
    readonly path: string;
    readonly text: string | null;

    constructor(path: owned<string>, text: owned<string | null>) {
        this.path = path;
        this.text = text;
    }
}

// The frontend gives an offset here, so the line is counted in the file. Only a limit needs the text of a source again. Each file
// is read once and each place is counted once, because a trail can have hundreds of rows with the same ones.
class Trail {
    files: Map<string, TrailFile>;
    lines: Map<string, string>;

    constructor() {
        this.files = new Map<string, TrailFile>();
        this.lines = new Map<string, string>();
    }

    line(this: mut<Trail>, row: TrailRow, libraries: Libraries, target: string): string | null {
        const instance = row.instance;
        const module = row.module;
        if (instance === null || module === null) {
            return null;
        }
        const start = row.start;
        const home = `${instance}\n${module}`;
        const place = start === null ? home : `${home}\n${start}`;
        if (!this.lines.containsKey(place)) {
            if (!this.files.containsKey(home)) {
                this.files.set(home, trailFile(instance, module, libraries, target));
            }
            this.lines.set(place, lineOf(this.files[home], start));
        }
        return this.lines[place];
    }
}

function lineOf(file: TrailFile, start: uint32 | null): string {
    const text = file.text;
    return `  at ${placed(file.path, start === null || text === null ? null : placeIn(text, start))}`;
}

function trailFile(instance: string, module: string, libraries: Libraries, target: string): TrailFile {
    const owner = libraries.position(instance);
    if (owner === null) {
        return new TrailFile(module, null);
    }
    const file = locate(libraries.packages[owner], module, target);
    return file === null
        ? new TrailFile(module, null)
        : new TrailFile(shown(file.path), fromBytes(readFileSync(file.path)));
}

// A place in the settings has no line, because the frontend does not have their text.
function siteText(site: SiteRow, libraries: Libraries): string {
    const line = site.line;
    const column = site.column;
    if (line !== null && column !== null) {
        return placed(site.path, new Place(line, column));
    }
    const owner = libraries.position(site.instance);
    if (owner === null) {
        return site.path;
    }
    const file: borrow<FileText> = libraries.packages[owner].settings.file;
    return placed(file.path, placeIn(file.text, site.start));
}

function expectedText(value: ExpectedText | uint32): string {
    return is<uint32>(value) ? `${value}` : value;
}
function actualText(value: ActualText | uint32): string {
    return is<uint32>(value) ? `${value}` : value;
}

const alike = "Both are written like this, but they are two types, for example from two modules.";

function diagnosticLines(lines: mut<string[]>, row: DiagnosticRow, libraries: Libraries): void {
    let parts: string[] = [];
    parts.push(siteText(row.site, libraries));
    parts.push(row.code);
    const spelling = row.spelling;
    if (spelling !== null) {
        parts.push(`"${spelling}"`);
    }
    const production = row.production;
    if (production !== null) {
        parts.push(`in ${production}`);
    }
    const wanted = row.expectedSource;
    const given = row.actualSource;
    const expected = row.expected;
    if (expected !== null) {
        parts.push(`expected ${wanted ?? expectedText(expected)}`);
    }
    const actual = row.actual;
    if (actual !== null) {
        parts.push(`found ${given ?? actualText(actual)}`);
    }
    parts.push(sentenceOf(row.code));
    const reason = row.reason;
    if (reason !== null) {
        parts.push(shownMessage(reason));
    }
    if (wanted !== null && given !== null && wanted === given) {
        parts.push(alike);
    }
    if (row.code === "LINK01" && spelling !== null) {
        const hint = hintFor(row.site, spelling, libraries);
        if (hint !== null) {
            parts.push(hint);
        }
    }
    lines.push(parts.join(" "));
    textLines(lines, row.site.text, "  ");
    for (let position: uint32 = 0; position < rowCount(row.related); position += 1) {
        const site = rowAt(row.related, position);
        lines.push(`  related ${siteText(site, libraries)}`);
        textLines(lines, site.text, "    ");
    }
    applicationLines(lines, row.applications, libraries);
}

// A line of a text has at most this many characters around the place.
const widest: uint32 = 120;
// The types of a function that are shown.
const longest: uint32 = 80;

// A message of the program or the condition of a library occupies one line, even if it contains a line break.
function shownMessage(message: string): string {
    if (message.isEmpty()) {
        return '""';
    }
    let parts: string[] = [];
    for (const character of message) {
        parts.push(shownCode(character.code));
    }
    return parts.join("");
}

// A character of a text as it is shown.
function shownCode(code: uint32): string {
    if (code === 10) {
        return "\\n";
    }
    if (code === 13) {
        return "\\r";
    }
    if (code === 9) {
        return "\\t";
    }
    const hidden = code < 32 || (code > 126 && code < 160) || code === 0x2028 || code === 0x2029;
    return hidden ? `\\u{${hexadecimal(code)}}` : (fromCode(code) ?? "");
}

function hexadecimal(value: uint32): string {
    let left = value;
    let text = "";
    while (text.isEmpty() || left !== 0) {
        const digit = left % 16;
        text = `${fromCode(digit < 10 ? digit + 48 : digit + 87) ?? ""}${text}`;
        left = (left - (left % 16)) / 16;
    }
    return text;
}

// The line of a text with a place in it, and the lines behind it if the place goes on there. The place is from `first` to `last`.
class Excerpt {
    codes: uint32[];
    first: uint32;
    last: uint32;

    constructor(row: TextRow) {
        this.codes = [];
        this.first = 0;
        this.last = 0;
        let units: uint32 = 0;
        for (const character of row.text) {
            const code = character.code;
            const ends = code === 10 || code === 13;
            if (ends && units >= row.end) {
                break;
            }
            if (units < row.start) {
                this.first += 1;
            }
            if (units < row.end) {
                this.last += 1;
            }
            this.codes.push(code);
            units += width16(code);
            if (!ends || units > row.start) {
                continue;
            }
            this.codes = [];
            this.first = 0;
            this.last = 0;
        }
    }

    // Where the part begins that is shown. The place is in the middle, if there is enough on both sides.
    begin(): uint32 {
        const count = this.codes.len();
        if (count <= widest) {
            return 0;
        }
        const length = this.last - this.first;
        const room: uint32 = length < widest ? widest - length : 0;
        const before = (room - (room % 2)) / 2;
        const from: uint32 = this.first > before ? this.first - before : 0;
        return length >= widest || from + widest <= count ? from : count - widest;
    }
}

// The place in the text of a `code`, if this is one, with a mark below it.
function textLines(lines: mut<string[]>, row: TextRow | null, space: string): void {
    if (row === null) {
        return;
    }
    const excerpt = new Excerpt(row);
    const begin = excerpt.begin();
    let shown: string[] = [];
    let marks: string[] = [];
    if (begin > 0) {
        shown.push("…");
        marks.push(" ");
    }
    let end = begin;
    while (end < excerpt.codes.len() && end - begin < widest) {
        const part = shownCode(excerpt.codes[end]);
        shown.push(part);
        const mark = end < excerpt.first ? " " : "^";
        for (const _ of part) {
            if (end <= excerpt.first || end < excerpt.last) {
                marks.push(mark);
            }
        }
        end += 1;
    }
    if (end < excerpt.codes.len()) {
        shown.push("…");
    }
    // The end of the text.
    else if (excerpt.first === end) {
        marks.push("^");
    }
    lines.push(`${space}in the text of this \`code\`, at ${row.start}:`);
    lines.push(`${space}| ${shown.join("")}`);
    lines.push(`${space}| ${marks.join("")}`);
}

// A function with its types. Of long ones there is only the beginning.
function shownName(name: string): string {
    const list = name.find("<");
    if (list === null) {
        return name;
    }
    let parts: string[] = [name.slice(name.start(), list)];
    let count: uint32 = 0;
    for (const character of name.slice(list)) {
        const code = character.code;
        if (count > longest) {
            parts.push("…");
            break;
        }
        parts.push(fromCode(code) ?? "");
        count += 1;
    }
    return parts.join("");
}

function applicationLines(lines: mut<string[]>, rows: List<ApplicationRow>, libraries: Libraries): void {
    const count = rowCount(rows);
    for (let position: uint32 = 0; position < count; position += 1) {
        if (count > 5 && position >= 3 && position < count - 2) {
            if (position === 3) {
                lines.push(`  … and ${count - 5} more`);
            }
            continue;
        }
        const row = rowAt(rows, position);
        lines.push(`  ${shownName(row.name)} · ${siteText(row.site, libraries)}`);
    }
}

// What to write for a path that names the file of a target or a folder with an `index.ts`.
function hintFor(site: SiteRow, spelling: string, libraries: Libraries): string | null {
    const owner = libraries.position(site.instance);
    if (owner === null) {
        return null;
    }
    const named: borrow<Package> = libraries.packages[owner];
    let folder = named.physical(site.path).split("/");
    folder.pop();
    const local = resolved(folder, spelling);
    if (local === null) {
        return null;
    }
    const inside = `${withoutEnding(local)}/index.ts`;
    if (isFile(joinPath(named.sources(), inside))) {
        return `A folder is no module. Write ${leading(folder, inside)}.`;
    }
    const stand = original(named.settings, local);
    return stand === null
        ? null
        : `Write ${leading(folder, stand.module)}, which means the file for the target that is built.`;
}

// A relative path from a folder, or `null` if it leaves the package.
function resolved(folder: Slice<string>, path: string): string | null {
    let parts: string[] = [];
    for (const part of folder) {
        parts.push(part);
    }
    for (const part of path.split("/")) {
        if (part === "." || part.isEmpty()) {
            continue;
        }
        if (part !== "..") {
            parts.push(part);
        } else if (parts.pop() === null) {
            return null;
        }
    }
    const whole = parts.join("/");
    if (whole.endsWith(".js")) {
        return whole.slice(whole.start(), whole.findLast(".js") ?? whole.end()) + ".ts";
    }
    return whole.endsWith(".ts") ? whole : whole + ".ts";
}

// The relative path from a folder to a module.
function leading(folder: Slice<string>, module: string): string {
    const parts = module.split("/");
    let same: uint32 = 0;
    while (same < folder.len() && same + 1 < parts.len() && folder[same] === parts[same]) {
        same += 1;
    }
    let path = "";
    for (let count = same; count < folder.len(); count += 1) {
        path = joined(path, "..");
    }
    if (path.isEmpty()) {
        path = ".";
    }
    for (let position = same; position < parts.len(); position += 1) {
        path = joined(path, parts[position]);
    }
    return path;
}
