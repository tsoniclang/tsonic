import { readFileSync } from "node:fs";
import { strict as assert } from "node:assert";
import * as api from "@tsonic/mojo";
import { caseApi, linkDriver } from "../driver.mjs";

const { limits } = await import(new URL("../test/cases/read.mjs", import.meta.resolve("@tsonic/host/build")));
const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const text = read("../../../design/hld/body-readings.md");
const examples = text.split(/^## \d+\. /m);
const source = n => examples[n].split("```ts\n")[1].split("\n```")[0];
const entry = n => source(n).replace(/^(async )?function/m, "export $1function");

const start = `
import { drop } from "lang:classes";
import { attr, native } from "lang:attributes";
attr(native({ fails: false, reenters: false, thread: "program", requires: "nothing" }), { items: native({ escapes: "no" }) });
declare function started(items: owned<Sequence<int32>>): Sequence<int32>;
function* pending(): Sequence<int32> {
    try { yield 1; } finally { throw new Error("close"); }
}
`;
const file = start + source(11);
const common = path => read("../../../../../libs/common/src/" + path + ".ts");
const sum = read("../../../../shared/design/hld/body-page.md")
    .split("## Sum the positive elements")[1]
    .split("```ts\n")[1]
    .split("\n```")[0];
const broker = common("executor/broker");
const retire = broker
    .slice(broker.indexOf("function retire(broker:"), broker.indexOf("function reserve(broker:"))
    .trimEnd();

// Keep the production body and the collection implementation. Supply a small synchronous
// book and driver so selecting retire does not pull in platform event or file-descriptor APIs.
const dependencies = `
import { Map } from "./collections";
import { replace } from "lang:storage";
import { drop } from "lang:classes";
type Resume = (error: owned<Error | null>) => void;
class Ticket {
    readonly resume: origins<Resume, resume>;
    constructor(resume: owned<Resume>) { this.resume=move(resume); }
}
class Book {
    tickets: Ticket[];
    notifications: Map<uint64, Resume>;
    budget: uint32;
    ended: boolean;
    armed: boolean;
    constructor() {
        this.tickets=[];
        this.notifications=new Map<uint64, Resume>();
        this.budget=0;
        this.ended=false;
        this.armed=false;
    }
}
class Guard {
    value: Book;
    constructor(){this.value=new Book();}
    @drop unlock(this: mut<Guard>): void { this.value.armed=false; }
}
class Gate { lock(): Guard {return new Guard();} }
class Posts { retire(ending: boolean): boolean | null {return ending;} }
class Broker {
    book: Gate;
    posts: Posts;
    driver: int32;
    constructor(){this.book=new Gate();this.posts=new Posts();this.driver=0;}
    retire(keepPair: boolean): void {if(keepPair){throw new Error("pair");}}
}
function ring(driver:int32):void {if(driver<0){throw new Error("ring");}}
`;

export const readings = [
    [1, "sum", sum],
    [
        2,
        "run",
        file +
            `
function load(a:int32): File {if(a<0){throw new Error("load");}return new File(a);}
function parse(b:int32):int32 {if(b<0){throw new Error("parse");}return b;}
function save(first:owned<File>,second:int32):int32{return first.n+second;}
` +
            entry(2),
    ],
    [
        3,
        "work",
        file +
            `
function open(path:string):File {if(path===""){throw new Error("open");}return new File(1);}
function read(file:File):void {if(file.n<0){throw new Error("read");}}
function check(file:File):void {if(file.n===0){throw new Error("check");}}
function write(file:mut<File>):void {file.n+=1;if(file.n===2){throw new Error("write");}}
` +
            entry(3),
    ],
    [4, "retire", dependencies + "export " + retire],
    [5, "advance", "function twice(f: mut<() => void>):void {f();f();}\n" + entry(5)],
    [6, "classify", entry(6)],
    [
        7,
        "score",
        "function sumItems(xs:int32[]):int32{let sum:int32=0;for(const n of xs){sum+=n;}return sum;}\n" + entry(7),
    ],
    [8, "surround", "function before():int32{return 0;} function after():int32{return 9;}\n" + entry(8)],
    [9, "collect", "async function readNext():Task<int32>{return 1;}\n" + entry(9)],
    [10, "down", entry(10)],
    [11, "useFile", file + "\nexport function useFile(n:int32):void{const f=new File(n);}"],
    [12, "change", file + "\nfunction acquire(n:int32):File{return new File(n);}\n" + entry(12)],
    [13, "readOrZero", 'function read():int32 {throw new Error("read");} function note():void{}\n' + entry(13)],
    [
        14,
        "f",
        file +
            `
async function open():Task<File>{return new File(1);}
async function read(file:File):Task<int32>{return file.n;}
` +
            entry(14),
    ],
];

// A function keeps its words and gets the style of Mojo: readOrZero is read_or_zero.
export function mojoName(name) {
    return name.replace(/[A-Z]/g, letter => "_" + letter.toLowerCase());
}

export function renderReading([number, name, code]) {
    const project = api.createProject(false);
    api.limitSource(project, limits.modules, limits.bytes, limits.nodes, limits.diagnostics);
    api.limitAnalysis(project, limits.depth, limits.work, limits.instances);
    api.limitEvaluation(project, limits.evaluationSteps, limits.evaluationFrames, limits.evaluationBytes);
    api.addModule(project, "app", "entry.ts", Buffer.from(code));
    if (number === 4) {
        for (const path of [
            "collections",
            "ownership",
            ...["buckets", "cursor", "hash", "mixer", "order", "rows", "seed"].map(n => "collections/" + n),
        ]) {
            api.addModule(project, "app", path + ".ts", Buffer.from(common(path)));
        }
    }
    api.addRoot(project, "app", "entry.ts");
    api.beginAutoImports(project, "app", "tsonic.json", 1, 11);
    api.useAmbient(project, "app", "lang:all", "tsonic.json", 1, 11);
    caseApi.installCaseDriver(project);
    const check = api.checkSource(project);
    if (check.assembly === null) {
        throw Error(JSON.stringify(check.issue ?? check.limit ?? check.diagnostics).slice(0, 1600));
    }
    const { assembly } = check;
    const { program } = assembly;
    const options = api.createOptions();
    const entries = api.programEntries(program);
    const selected = entries.findIndex(e => e.name === name);
    assert.notEqual(selected, -1, "Missing export " + name);
    api.selectEntry(options, selected);
    const linked = linkDriver(program, options);
    for (const site of api.externals(program)) {
        if (linked.has(site.id)) {
            continue;
        }
        assert.equal(site.name, "started");
        api.linkFunction(options, site.id, "boundary", "", "started");
        api.linkNeeds(options, site.fails);
    }
    const result = api.emitMojo(assembly, options);
    assert.equal(result.diagnostic, null, JSON.stringify(result.diagnostic));
    const files = result.project.files;
    const styled = mojoName(name);
    assert.ok(
        files.some(row => row.text.includes(styled + "(")),
        name + " was not written",
    );
    return files;
}
