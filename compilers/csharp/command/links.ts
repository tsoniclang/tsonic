import type { SourceType } from "@command/project/question";
import { assemblyInstance } from "../src/layout/platform";
import { Answer, OmittedInput, OmittedType } from "@command/project/answer";
import { Library } from "../reader/describe";
import { Item } from "../reader/links";

function facts(row: Item, answer: mut<Answer>): void {
    for (const fact of row.facts) {
        if (fact.name === "thread") {
            answer.thread(row.id, fact.value, fact.position);
        } else if (fact.name === "requires") {
            answer.requires(row.id, fact.subject, fact.position, fact.value, fact.other.isEmpty() ? null : fact.other);
        } else if (fact.name === "writes") {
            answer.writes(row.id, fact.subject, fact.position, fact.value, fact.other);
        } else if (fact.name === "calls") {
            answer.calls(row.id, fact.subject, fact.position, fact.value);
        } else {
            answer.fact(row.id, fact.subject, fact.position, fact.name, fact.value);
        }
    }
}

function item(row: Item, answer: mut<Answer>): void {
    if (row.type) {
        answer.type(row.id, row.name, row.link.owner, row.text);
    } else if (row.owner.isEmpty()) {
        answer.item(row.id, row.name, row.link.name, row.text);
    } else {
        answer.member(row.id, row.link.name, row.text);
    }
    facts(row, answer);
}

// Each reference-only head is described just once. Its own module keeps
// equal simple names from different namespaces out of one declaration scope.
function references(lib: Library, declared: mut<Set<string>>, answer: mut<Answer>): void {
    let writing = false;
    for (const row of lib.references) {
        if (row.type) {
            writing = declared.insert(row.id);
            if (writing) {
                answer.module(assemblyInstance, "reference/" + row.id, row.link.owner, lib.content);
            }
        }
        if (writing) {
            item(row, answer);
        }
    }
}

function pointerType(lib: Library, pointer: SourceType, answer: mut<Answer>): void {
    for (const row of lib.items) {
        let needed = row.link.result === "Pointer";
        for (const part of row.link.conversions) {
            if (part === "Pointer") {
                needed = true;
            }
        }
        if (needed) {
            answer.referSource("Pointer", pointer.instance, pointer.module, pointer.exported);
            return;
        }
    }
}

export function publish(modules: Library[], pointer: SourceType, answer: mut<Answer>): void {
    let declared = new Set<string>();
    for (const lib of modules) {
        for (const row of lib.items) {
            if (row.type) {
                declared.insert(row.id);
            }
        }
    }
    for (const lib of modules) {
        references(lib, declared, answer);
    }
    let published = new Set<string>();
    for (const lib of modules) {
        answer.module(assemblyInstance, lib.module, lib.module, lib.content);
        for (const binding of lib.bindings) {
            answer.binding(binding.id, binding.owner, binding.name, binding.form, binding.arity);
        }
        pointerType(lib, pointer, answer);
        for (const row of lib.references) {
            if (row.type) {
                answer.refer(row.name, row.id);
            }
        }
        let writing = true;
        for (const row of lib.items) {
            if (row.type) {
                writing = published.insert(row.id);
                if (!writing) {
                    answer.pass(row.name, row.id);
                }
            }
            if (writing || (row.owner.isEmpty() && !row.type)) {
                item(row, answer);
            }
        }
        for (const absent of lib.omissions) {
            const owner = absent.owner;
            if (!owner.isEmpty() && !declared.contains(owner)) {
                continue;
            }
            if (!published.insert(absent.id)) {
                continue;
            }
            const forms: borrow<string[] | null> = absent.forms;
            if (forms === null) {
                answer.omit(absent.id, owner.isEmpty() ? null : owner, absent.name, absent.reason);
            } else {
                let inputs: OmittedInput[] = [];
                for (const form of forms) {
                    if (form.isEmpty()) {
                        inputs.push(new OmittedInput([new OmittedType(null, [], [])]));
                    } else if (form === "#object") {
                        inputs.push(new OmittedInput([new OmittedType(null, [], ["object"])]));
                    } else {
                        inputs.push(new OmittedInput([new OmittedType(form, [], [])]));
                    }
                }
                answer.omitCall(absent.id, owner.isEmpty() ? null : owner, absent.name, inputs, absent.reason);
            }
        }
    }
}
