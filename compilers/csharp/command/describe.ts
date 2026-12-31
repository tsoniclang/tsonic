import { assemblyInstance } from "../src/layout/platform";
import { quoted } from "@command/output/json";
import { Providers } from "./providers";
import { realpathSync } from "node:fs";
import { Answer } from "@command/project/answer";
import { Question, Use } from "@command/project/question";
import { Library, Reader } from "../reader/describe";
import { Inputs } from "../reader/packages/record";
import { projectPath, projectCode, projectIssue } from "./setup";
import { Sources, moduleKey } from "./source";
import { publish } from "./links";

// An SDK project has one restored assembly graph. Use all spellings in
// the saturated question before publishing the first module.
export class References {
    images: string[];
    modules: Library[];
    providers: Providers;
    sources: Sources;
    private reader: Reader;
    constructor() {
        this.sources = new Sources();
        this.reader = new Reader(536870912, 16777216);
        this.providers = new Providers();
        this.modules = [];
        this.images = [];
    }

    describe(this: mut<References>, question: Question, answer: mut<Answer>, classLibrary: boolean): void {
        for (const library of question.libraries) {
            this.providers.roots.push(realpathSync(library.folder));
        }
        if (question.uses.len() === 0 && !question.library) {
            return;
        }
        let path = "";
        try {
            path = projectPath(question.folder, question.library || classLibrary);
            const sdk = this.providers.select(path);
            if (question.uses.len() === 0) {
                return;
            }
            let inputs = new Inputs(sdk, path);
            this.sources.prepare(question);
            this.providers.imports(inputs);
            for (const use of question.uses) {
                const source = use.source;
                if (source !== null) {
                    this.providers.requireProject(source);
                }
            }
            this.read(inputs, question, answer);
        } catch (error) {
            answer.refuse(projectCode(error.message), (path.isEmpty() ? "" : path + " ") + projectIssue(error.message));
        }
    }

    private open(this: mut<References>, inputs: Inputs): void {
        const stamps = this.reader.open(inputs);
        for (const file of inputs.files) {
            const stamp = stamps[file.path];
            const row = `{"origin":${quoted(file.origin)},"role":${quoted(file.role)},"identity":${quoted(stamp.identity)},"digest":${quoted(stamp.digest)}}`;
            let at = this.images.len();
            this.images.push(row);
            while (at > 0 && this.images[at - 1].compare(row) > 0) {
                this.images[at] = this.images[at - 1];
                at -= 1;
            }
            this.images[at] = row;
        }
    }

    private read(this: mut<References>, inputs: Inputs, question: Question, answer: mut<Answer>): void {
        try {
            this.open(inputs);
            this.sources.open(question, inputs, this.providers, this.reader);
        } catch (error) {
            answer.refuse("CSHARP_METADATA", error.message);
            return;
        }
        let names = new Map<string, string[]>();
        let spaces: string[] = [];
        for (const use of question.uses) {
            const space = moduleKey(use);
            if (!names.containsKey(space)) {
                names.set(space, []);
                spaces.push(space);
            }
            for (const name of use.names) {
                if (!seen(names[space], name)) {
                    names[space].push(name);
                }
            }
        }
        let instances = new Map<string, string>();
        let missing = new Map<string, string>();
        for (const space of spaces) {
            let lib = this.reader.read(space, names[space], question.members);
            if (!lib.error.isEmpty()) {
                missing.set(space, lib.error);
                continue;
            }
            instances.set(space, assemblyInstance);
            this.modules.push(move(lib));
        }
        this.reader.dependencies(this.modules, question.members);
        if (this.modules.len() !== 0) {
            publish(this.modules, question.sourceType("Pointer"), answer);
        }
        for (let i: uint32 = 0; i < question.uses.len(); i += 1) {
            const use: borrow<Use> = question.uses[i];
            const space = moduleKey(use);
            if (instances.containsKey(space)) {
                answer.found(i, instances[space], space);
            } else {
                answer.missing(i, (use.folder === question.folder ? "" : use.instance + ": ") + missing[space]);
            }
        }
    }
}

function seen(names: string[], name: string): boolean {
    for (const value of names) {
        if (value === name) {
            return true;
        }
    }
    return false;
}
