import type { Program } from "@program/rows/program";
import type { OutputNames } from "../src/selection/names";
import { Refusal } from "@program/targets/refusal";
import { bindRequests } from "./module-requests";
import { assemblyInstance } from "../src/layout/platform";
import { quoted } from "@command/output/json";
import { Providers } from "./providers";
import { realpathSync } from "node:fs";
import { Answer } from "@command/project/answer";
import { Question, Use } from "@command/project/question";
import { Library, Reader } from "../libraries/describe";
import { Inputs } from "../libraries/packages/record";
import { projectPath, projectCode, projectIssue } from "./setup";
import { publish } from "./links";

// An SDK project has one restored assembly graph. Use all spellings in
// the saturated question before publishing the first module.
export class References {
    images: string[];
    modules: Library[];
    providers: Providers;
    private reader: Reader;
    constructor() { this.reader = new Reader(536870912, 16777216); this.providers = new Providers(); this.modules = []; this.images = []; }

    describe(this: mut<References>, question: Question, answer: mut<Answer>, classLibrary: boolean): void {
        for (const folder of question.libraries) this.providers.roots.add(realpathSync(folder));
        if (question.uses.count === 0 && !question.library) return;
        let path = "";
        try {
            path = projectPath(question.folder, question.library || classLibrary);
            const sdk = this.providers.select(path);
            if (question.uses.count === 0) return;
            let inputs = new Inputs(sdk, path);
            this.providers.imports(inputs);
            this.read(inputs, question, answer);
            this.providers.record(move(inputs));
        } catch (error) {
            answer.refuse(projectCode(error.message), (path.isEmpty ? "" : path + " ") + projectIssue(error.message));
        }
    }

    requests(this: mut<References>, program: Program, folder: string, library: boolean, names: mut<OutputNames>): Refusal | null {
        if (program.moduleRequests() === 0) return null;
        try {
            if (this.images.count === 0) {
                const path = projectPath(folder, library);
                const sdk = this.providers.select(path);
                let inputs = new Inputs(sdk, path);
                this.providers.imports(inputs);
                this.open(inputs);
                this.providers.record(move(inputs));
            }
            return bindRequests(program, this.reader, names);
        } catch (error) { return new Refusal("CSHARP_METADATA", error.message, null); }
    }

    private open(this: mut<References>, inputs: Inputs): void {
        const stamps = this.reader.open(inputs);
        for (const file of inputs.files) {
            const stamp = stamps[file.path];
            const row = `{"origin":${quoted(file.origin)},"role":${quoted(file.role)},"identity":${quoted(stamp.identity)},"digest":${quoted(stamp.digest)}}`;
            let at = this.images.count;
            this.images.add(row);
            while (at > 0 && this.images[at - 1].compare(row) > 0) {
                this.images[at] = this.images[at - 1];
                at -= 1;
            }
            this.images[at] = row;
        }
    }

    private read(this: mut<References>, inputs: Inputs, question: Question, answer: mut<Answer>): void {
        try { this.open(inputs); }
        catch (error) { answer.refuse("CSHARP_METADATA", error.message); return; }
        let names = new Map<string, string[]>();
        let spaces: string[] = [];
        for (const use of question.uses) {
            if (!names.has(use.specifier)) {
                names.set(use.specifier, []);
                spaces.add(use.specifier);
            }
            for (const name of use.names) {
                if (!seen(names[use.specifier], name)) names[use.specifier].add(name);
            }
        }
        let instances = new Map<string, string>();
        let missing = new Map<string, string>();
        for (const space of spaces) {
            let lib = this.reader.read(space, names[space], question.members);
            if (!lib.error.isEmpty) {
                missing.set(space, lib.error);
                continue;
            }
            instances.set(space, assemblyInstance);
            this.modules.add(move(lib));
        }
        this.reader.dependencies(this.modules, question.members);
        publish(this.modules, answer);
        for (let i: uint32 = 0; i < question.uses.count; i += 1) {
            const use: borrow<Use> = question.uses[i];
            const space = use.specifier;
            if (instances.has(space)) answer.found(i, instances[space], space);
            else answer.missing(i, (use.folder === question.folder ? "" : use.instance + ": ") + missing[space]);
        }
    }
}

function seen(names: string[], name: string): boolean {
    for (const value of names) if (value === name) return true;
    return false;
}
