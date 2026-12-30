import {
    Admitted,
    Check,
    Counter,
    ModuleId,
    ModuleKey,
    Problems,
    Reports,
    type SourceProject,
    addDriver,
    addModule,
    addRoot,
    admitLimits,
    budgetWork,
    createProject,
    limitAnalysis,
    limitEvaluation,
    limitSource,
    mapModule,
    nameModule,
    declareItem,
    declareMember,
    declareType,
    describeModule,
    omitItem,
    omittedInput,
    omittedKind,
    referTo,
    stateCalls,
    stateFact,
    stateNumber,
    stateRequires,
    stateText,
    stateThread,
    stateTruth,
    stateWrites,
} from "../owners/client.mjs";
import { type Limits, type ModuleText, limit, projectOf, root } from "../fixtures/project.ts";
import { test } from "node:test";
import assert from "node:assert/strict";

const encoder = new TextEncoder();
const main: ModuleText = { key: root(), bytes: "export function main(): void {}" };
const wrongNumbers = [-1, 1.1, Infinity, NaN, 0x100000000];

// One round from the beginning. The project itself does not change.
function admit(project: SourceProject, problems: Problems) {
    const limits = admitLimits(project.input, problems);
    if (limits === null) {
        return null;
    }
    const admitted = new Admitted();
    return admitted.admit(
        project.input,
        true,
        problems,
        new Reports(limits, new Counter(budgetWork, limits.analysis.work)),
    )
        ? admitted
        : null;
}

function accept(project: SourceProject) {
    const result = admit(project, new Problems());
    if (result === null) {
        throw new Error("admission failed");
    }
    return result.catalog;
}

function refused(project: SourceProject, problems = new Problems()) {
    assert.equal(admit(project, problems) === null, true);
    assert.equal(problems.stopped(), true);
    return problems;
}

function issueOf(project: SourceProject) {
    const { issue, limit } = refused(project).issue();
    if (issue === null || limit !== null) {
        assert.fail("the input is not invalid");
    }
    const check = Check.invalid(issue);
    assert.deepEqual([check.assembly, check.diagnostics.length, check.limit], [null, 0, null]);
    if (check.issue === null) {
        assert.fail("no issue");
    }
    return { ...check.issue };
}

function invalid(
    project: SourceProject,
    code: string,
    field: string,
    key: ModuleKey | null = null,
    path: string | null = null,
): void {
    assert.deepEqual(issueOf(project), {
        code,
        field,
        instance: key?.instance ?? null,
        module: key?.module ?? null,
        path,
        item: null,
        native: null,
        site: null,
        related: null,
    });
}

function limitOf(problems: Problems) {
    const { issue, limit } = problems.issue();
    if (limit === null || issue !== null) {
        assert.fail("no limit was reached");
    }
    const check = Check.limited(limit);
    assert.deepEqual([check.assembly, check.diagnostics.length, check.issue], [null, 0, null]);
    if (check.limit === null) {
        assert.fail("no limit");
    }
    return { ...check.limit, trail: check.limit.trail.map(row => ({ ...row })) };
}

// A JavaScript caller can pass anything.
function wrong<Value>(value: unknown): Value {
    return value as Value;
}

test("an application has one root, a library at least one, and the flag is a truth value", () => {
    invalid(createProject(true), "IN01", "root");
    invalid(createProject(false), "IN01", "root");
    const two = projectOf([root(), root()], [main]);
    invalid(two, "IN01", "root");
    const application = createProject(true);
    for (const _ of [0, 1]) {
        addRoot(application, "app", "entry");
    }
    invalid(application, "IN01", "root");
    invalid(projectOf(new ModuleKey("", "entry", 0), [main]), "IN01", "root");
    invalid(projectOf([root(), new ModuleKey("app", "\ud800", 0)], [main, main]), "IN01", "root");
    for (const flag of [0, 1, "", "false", null, {}]) {
        invalid(createProject(wrong(flag)), "IN01", "root");
    }
});

test("a single root comes before the limits, several roots after them and after the number of modules", () => {
    const make = (keys: readonly ModuleKey[]) => {
        const project = createProject(false);
        for (const key of keys) {
            addRoot(project, key.instance, key.module);
        }
        addModule(project, "app", "entry", encoder.encode(""));
        return project;
    };
    const bad = new ModuleKey("", "entry", 0);
    invalid(make([bad]), "IN01", "root");
    const several = make([root(), bad]);
    invalid(several, "IN01", "limits");
    limit(several, { modules: wrong<number>("1") });
    invalid(several, "IN02", "modules");
    limit(several, { modules: 0 });
    assert.equal(limitOf(refused(several)).dimension, "modules");
    limit(several);
    invalid(several, "IN01", "root");
    addModule(several, "app", "other", encoder.encode(""));
    invalid(several, "IN01", "root");
    mapModule(several, "", "", "", "");
    invalid(several, "IN01", "root");
});

test("each group of limits is required and each limit is an unsigned number of 32 bits", () => {
    const make = () => {
        const project = createProject(true);
        addRoot(project, "app", "entry");
        return project;
    };
    const none = make();
    invalid(none, "IN01", "limits");
    limitSource(none, 1, 1, 1, 1);
    invalid(none, "IN01", "limits");
    limitAnalysis(none, 1, 1, 1);
    invalid(none, "IN01", "evaluation");
    limitEvaluation(none, 1, 1, 1);
    invalid(none, "IN06", "root", root());
    addModule(none, "app", "entry", encoder.encode(""));
    assert.equal(accept(none).count(), 1);
    const fields = {
        modules: "modules",
        bytes: "bytes",
        nodes: "nodes",
        diagnostics: "diagnostics",
        depth: "depth",
        work: "work",
        instances: "instances",
        steps: "evaluationSteps",
        frames: "evaluationFrames",
        allocated: "evaluationBytes",
    };
    for (const amount of [...wrongNumbers, "1", null, undefined]) {
        for (const [name, field] of Object.entries(fields)) {
            const project = make();
            const limits: Limits = { [name]: wrong<number>(amount ?? {}) };
            limit(project, limits);
            invalid(project, "IN02", field);
        }
    }
});

test("the number of modules is checked before the modules", () => {
    const problems = refused(
        projectOf(root(), [{ key: new ModuleKey("", "", 0), bytes: "" }], { modules: 0, bytes: 10 }),
    );
    assert.deepEqual(limitOf(problems), {
        kind: "budget",
        dimension: "modules",
        used: 0,
        requested: 1n,
        ceiling: 0,
        operation: "inventory",
        trail: [{ instance: null, module: null, start: null, end: null, text: null }],
    });
});

test("a wrong key of any module comes before a wrong path, and a path before the bytes", () => {
    const noKey = { ...main, key: new ModuleKey("", "entry", 0) };
    const noPath = { ...main, logical: "" };
    const noDisplay = { ...main, logical: "a.ts", diagnostic: wrong<string>(3) };
    const noPhysical = { ...main, logical: "a.ts", physical: "" };
    const noBytes = { ...main, bytes: wrong<string>([]) };
    invalid(projectOf(root(), [noBytes, noDisplay, noPath, noKey]), "IN03", "key");
    invalid(projectOf(root(), [noBytes, noDisplay, noPath]), "IN03", "logicalPath");
    invalid(projectOf(root(), [noBytes, noDisplay, noPhysical]), "IN03", "physicalPath");
    invalid(projectOf(root(), [noBytes, noDisplay]), "IN03", "diagnosticPath");
    invalid(projectOf(root(), [noBytes]), "IN03", "utf8");
});

test("bytes are a view of memory that belongs to one thread and still exists", () => {
    const detached = new Uint8Array(4);
    structuredClone(detached, { transfer: [detached.buffer] });
    for (const bytes of [detached, new Uint8Array(new SharedArrayBuffer(4)), new Int8Array(4), [], null]) {
        const project = projectOf(root(), []);
        addModule(project, "app", "entry", wrong(bytes));
        invalid(project, "IN03", "utf8");
    }
});

test("two modules with one key are refused before a text is decoded, whatever their order", () => {
    const duplicate = new ModuleKey("app", "dup", 0);
    const row = (key: ModuleKey, bytes: string | Uint8Array): ModuleText => ({ key, bytes });
    invalid(projectOf(root(), [row(duplicate, Uint8Array.of(0xff)), row(duplicate, "ok")]), "IN04", "key", duplicate);
    const other = new ModuleKey("b", "one", 0);
    const rows = [row(duplicate, "x"), row(other, "x"), row(other, "x"), row(duplicate, "x")];
    for (const order of [rows, [...rows].reverse()]) {
        const problems = refused(projectOf(root(), order, { modules: 4, bytes: 20 }));
        assert.equal(problems.remainingBytes(), 20);
        invalid(projectOf(root(), order), "IN04", "key", duplicate);
    }
});

test("a text that is not UTF-8 is refused after the modules before it were paid", () => {
    const rows: ModuleText[] = [
        { key: new ModuleKey("app", "a", 0), bytes: "ok" },
        { key: root(), bytes: Uint8Array.of(0xff), logical: "b.ts", diagnostic: "src/b.ts" },
    ];
    const ample = refused(projectOf(root(), rows, { modules: 2, bytes: 10 }));
    assert.equal(ample.remainingBytes(), 7);
    invalid(projectOf(root(), rows), "IN05", "utf8", root(), "src/b.ts");
    const cut = refused(projectOf(root(), rows, { modules: 2, bytes: 1 }));
    assert.equal(cut.remainingBytes(), 1);
    refused(projectOf(root(), rows, { modules: 2, bytes: 10 }), cut);
    assert.equal(cut.remainingBytes(), 1);
    assert.deepEqual(limitOf(cut), {
        kind: "budget",
        dimension: "bytes",
        used: 0,
        requested: 2n,
        ceiling: 1,
        operation: "decode",
        trail: [{ instance: "app", module: "a", start: null, end: null, text: null }],
    });
});

test("a mapping needs an owner, a specifier and a key, and all are counted before one is read", () => {
    const make = (owner: string, specifier: string, instance: string, limits: Limits = {}) => {
        const project = projectOf(root(), [main], limits);
        mapModule(project, owner, specifier, instance, "entry");
        return project;
    };
    invalid(make("", "name", "app"), "IN08", "mappings");
    invalid(make("app", "", "app"), "IN08", "mappings");
    invalid(make("app", "name", ""), "IN08", "mappings");
    invalid(make("app", "name", wrong(null)), "IN08", "mappings");
    assert.equal(accept(make("app", "name", "app")).count(), 1);
    const refusal = limitOf(refused(make("", "", "", { work: 0 })));
    assert.deepEqual([refusal.dimension, refusal.requested, refusal.operation], ["work", 1n, "inventory"]);
});

const twice = "export declare function use(value: string): void;\n";

const nativeKey = new ModuleKey("sys", "native", 0);

// Two declarations supplied by the reader.
function named(
    state: (project: SourceProject) => void = () => {},
    limits: Limits = {},
    key = nativeKey,
): SourceProject {
    const project = projectOf(root(), [main], limits);
    describeModule(project, key.instance, key.module, "native", "1");
    declareItem(project, "a", "use", "use", twice.trim());
    declareItem(project, "b", "end", "end", "export declare function end(): void;");
    state(project);
    return project;
}

function wrongItem(
    project: SourceProject,
    field: string,
    item: string | null,
    key: ModuleKey | null = nativeKey,
): void {
    assert.deepEqual(issueOf(project), {
        code: "IN10",
        field,
        instance: key?.instance ?? null,
        module: key?.module ?? null,
        path: null,
        item,
        native: null,
        site: null,
        related: null,
    });
}

test("the declarations of a reader have unique ids and nonempty names", () => {
    assert.equal(accept(named()).count(), 2);
    wrongItem(
        named(project => {
            declareItem(project, "a", "other", "other", twice);
        }),
        "id",
        "a",
    );
    wrongItem(
        named(project => {
            declareItem(project, "", "other", "other", twice);
        }),
        "id",
        null,
    );
    wrongItem(
        named(project => {
            declareItem(project, "c", "", "other", twice);
        }),
        "name",
        "c",
    );
    wrongItem(
        named(project => {
            referTo(project, "Other", "unknown");
        }),
        "reference",
        "unknown",
    );
    wrongItem(named(undefined, {}, new ModuleKey("", "entry", 0)), "key", null, new ModuleKey("", "entry", 0));
});

function invalidSubjects(): [string, (project: SourceProject) => void][] {
    return [
        [
            "fails",
            project => {
                stateFact(project, "a", "whole", 0, "fails", "maybe");
            },
        ],
        [
            "fails",
            project => {
                stateFact(project, "a", "input", 0, "fails", "no");
            },
        ],
        [
            "fails",
            project => {
                stateFact(project, "a", "body", 0, "fails", "no");
            },
        ],
        [
            "keeps",
            project => {
                stateFact(project, "a", "whole", 0, "keeps", "no");
            },
        ],
        [
            "accepts",
            project => {
                stateFact(project, "a", "input", 0, "accepts", "yes");
            },
        ],
        [
            "keeps",
            project => {
                stateFact(project, "a", "result", 0, "keeps", "no");
            },
        ],
        [
            "takes",
            project => {
                stateFact(project, "a", "input", 0, "takes", "any");
            },
        ],
        [
            "takes",
            project => {
                stateFact(project, "a", "type", 0, "takes", "none");
            },
        ],
        [
            "keeps",
            project => {
                stateFact(project, "a", "type", 0, "keeps", "no");
            },
        ],
        [
            "requires",
            project => {
                stateRequires(project, "a", "result", 0, "nothing", null);
            },
        ],
    ];
}

function invalidCalls(): [string, (project: SourceProject) => void][] {
    return [
        [
            "calls",
            project => {
                stateCalls(project, "a", "whole", 0, "during");
            },
        ],
        [
            "calls",
            project => {
                stateCalls(project, "a", "input", 0, "sometimes");
            },
        ],
        [
            "calls",
            project => {
                stateCalls(project, "a", "input", 0, "during");
                stateCalls(project, "a", "input", 0, "during");
            },
        ],
        [
            "calls",
            project => {
                stateCalls(project, "a", "input", 0, "never");
                stateCalls(project, "a", "input", 0, "never");
            },
        ],
        [
            "calls",
            project => {
                stateCalls(project, "a", "input", 0, "never");
                stateCalls(project, "a", "input", 0, "during");
            },
        ],
        [
            "calls",
            project => {
                stateCalls(project, "a", "input", 0, "during");
                stateCalls(project, "a", "input", 0, "never");
            },
        ],
    ];
}

function invalidRequirementsAndValues(): [string, (project: SourceProject) => void][] {
    return [
        [
            "sleeps",
            project => {
                stateFact(project, "a", "whole", 0, "sleeps", "no");
            },
        ],
        [
            "writes",
            project => {
                stateWrites(project, "a", "input", 0, "all", "none");
            },
        ],
        [
            "writes",
            project => {
                stateWrites(project, "a", "whole", 0, "none", "none");
            },
        ],
        [
            "requires",
            project => {
                stateRequires(project, "a", "whole", 0, "text", null);
            },
        ],
        [
            "requires",
            project => {
                stateRequires(project, "a", "whole", 0, "text", "");
            },
        ],
        [
            "requires",
            project => {
                stateRequires(project, "a", "whole", 0, "nothing", "x");
            },
        ],
        [
            "thread",
            project => {
                stateThread(project, "a", "any", 1);
            },
        ],
        [
            "thread",
            project => {
                stateThread(project, "a", "some", 0);
            },
        ],
        [
            "values",
            project => {
                stateText(project, "a", 0, "x");
                stateText(project, "a", 0, "x");
            },
        ],
        [
            "fails",
            project => {
                stateFact(project, "a", "whole", 0, "fails", "no");
                stateFact(project, "a", "whole", 0, "fails", "yes");
            },
        ],
        [
            "thread",
            project => {
                stateThread(project, "a", "any", 0);
                stateThread(project, "a", "program", 0);
            },
        ],
    ];
}

test("each statement has a known name and value, and belongs to its subject", () => {
    const good: ((project: SourceProject) => void)[] = [
        ...["fails", "ends", "reenters"].flatMap(fact =>
            ["yes", "no"].map(value => (project: SourceProject) => {
                stateFact(project, "a", "whole", 0, fact, value);
            }),
        ),
        ...[
            ["keeps", "yes"],
            ["escapes", "no"],
            ["escapes", "result"],
            ["accepts", "native"],
            ["accepts", "passes"],
            ["accepts", "no"],
        ].map(([fact = "", value = ""]) => (project: SourceProject) => {
            stateFact(project, "a", "input", 0, fact, value);
        }),
        ...["none", "contents", "replace"].map(word => (project: SourceProject) => {
            stateWrites(project, "a", "input", 0, word, "none");
        }),
        ...["input", "result"].map(subject => (project: SourceProject) => {
            for (const how of ["during", "later", "repeated", "foreign", "overlapping"]) {
                stateCalls(project, "a", subject, 0, how);
            }
        }),
        project => {
            stateCalls(project, "a", "input", 0, "never");
            stateCalls(project, "a", "input", 1, "never");
            stateCalls(project, "a", "input", 2, "during");
        },
        project => {
            stateFact(project, "a", "result", 7, "accepts", "native");
        },
        ...["plain", "any"].map(value => (project: SourceProject) => {
            stateFact(project, "a", "type", 1, "takes", value);
        }),
        ...["nothing", "minimum"].map(word => (project: SourceProject) => {
            stateRequires(project, "a", "input", 0, word, null);
        }),
        project => {
            stateRequires(project, "a", "whole", 0, "text", "the file is open");
        },
        ...["any", "program"].map(place => (project: SourceProject) => {
            stateThread(project, "a", place, 0);
        }),
        project => {
            stateThread(project, "a", "input", 1);
        },
        project => {
            stateText(project, "a", 0, "x");
            stateText(project, "a", 0, "y");
        },
        project => {
            stateNumber(project, "a", 0, "1");
            stateNumber(project, "a", 0, "2");
        },
        project => {
            stateTruth(project, "a", 0, true);
            stateTruth(project, "a", 0, false);
        },
    ];
    for (const state of good) {
        assert.equal(accept(named(state)).count(), 2);
    }
    const bad = [...invalidSubjects(), ...invalidCalls(), ...invalidRequirementsAndValues()];
    for (const [field, state] of bad) {
        wrongItem(named(state), field, "a");
    }
    wrongItem(
        named(project => {
            stateFact(project, "c", "whole", 0, "fails", "no");
        }),
        "id",
        "c",
        null,
    );
});

test("what is left out has an id, a name and a reason, and an input has a type or kinds", () => {
    const left = (state: (project: SourceProject) => void, count: number | null = 1) =>
        named(project => {
            omitItem(project, "c", null, "use", count, "no form");
            state(project);
        });
    assert.equal(
        accept(
            left(project => {
                omittedKind(project, "c", 0, "text");
                omittedKind(project, "c", 0, "null");
            }),
        ).count(),
        2,
    );
    assert.equal(
        accept(
            left(project => {
                omittedKind(project, "c", 0, "text");
                stateText(project, "c", 0, "x");
            }),
        ).count(),
        2,
    );
    wrongItem(
        left(project => {
            omittedInput(project, "c", 0, "string");
            omittedKind(project, "c", 0, "text");
        }),
        "input",
        "c",
    );
    wrongItem(
        left(project => {
            omittedKind(project, "c", 0, "text");
            omittedKind(project, "c", 0, "text");
        }),
        "input",
        "c",
    );
    wrongItem(
        left(project => {
            omittedKind(project, "c", 0, "word");
        }),
        "input",
        "c",
    );
    wrongItem(
        left(project => {
            omittedKind(project, "c", 1, "text");
        }),
        "input",
        "c",
    );
    wrongItem(
        left(project => {
            omittedInput(project, "c", 0, "string");
        }, null),
        "input",
        "c",
    );
    wrongItem(
        left(project => {
            omittedInput(project, "d", 0, "string");
        }),
        "id",
        "d",
        null,
    );
    wrongItem(
        left(project => {
            stateText(project, "c", 0, "x");
        }),
        "values",
        "c",
    );
    wrongItem(
        left(project => {
            stateFact(project, "c", "whole", 0, "fails", "no");
        }),
        "fails",
        "c",
    );
    wrongItem(
        named(project => {
            omitItem(project, "a", null, "use", 1, "no form");
        }),
        "id",
        "a",
    );
    wrongItem(
        named(project => {
            omitItem(project, "c", "a", "use", 1, "no form");
        }),
        "owner",
        "c",
    );
    wrongItem(
        named(project => {
            omitItem(project, "c", null, "use", 1, "");
        }),
        "reason",
        "c",
    );
});

test("a described module is a source of the project and its text counts", () => {
    const key = new ModuleKey("sys", "files", 0);
    const project = (change: Partial<{ native: string; text: string; instance: string }> = {}, limits: Limits = {}) => {
        const { native, text, instance } = { native: "Files", text: twice.trim(), instance: "sys", ...change };
        const written = projectOf(root(), [main], limits);
        describeModule(written, instance, "files", native, "1");
        declareItem(written, "files.use", "use", "Use", text);
        return written;
    };
    const catalog = accept(project());
    assert.equal(catalog.count(), 2);
    const unit = catalog.unit(new ModuleId(1));
    assert.deepEqual([unit.key().compare(key), unit.diagnosticPath(), unit.text().content()], [0, "Files", twice]);
    wrongItem(project({ native: "" }), "module", null, key);
    wrongItem(project({ text: "\ud800" }), "text", null, key);
    assert.equal(limitOf(refused(project({}, { modules: 1 }))).dimension, "modules");
    assert.equal(
        limitOf(refused(project({}, { bytes: String(main.bytes).length + twice.length - 1 }))).dimension,
        "bytes",
    );
});

test("only a launch input creates a private module and only applications start through it", () => {
    const driver = new ModuleKey("lib", "driver", 0);
    for (const application of [true, false]) {
        for (const launch of [true, false]) {
            for (const jobs of [true, false]) {
                const project = projectOf(application ? root() : [root()], [main, { key: driver, bytes: "" }]);
                if (launch) {
                    addDriver(project, "launch", driver.instance, driver.module, "drive");
                }
                if (jobs) {
                    describeModule(project, "jobs", "work", "work", "1");
                    declareItem(
                        project,
                        "work",
                        "run",
                        "run",
                        "export declare function run(job:owned<once<()=>void> & Send>):void;",
                    );
                    stateFact(project, "work", "input", 0, "executor", "fresh");
                }
                const admitted = admit(project, new Problems());
                assert.ok(admitted);
                const source = admitted.wrappers;
                if (!launch) {
                    assert.equal(source, null);
                } else {
                    assert.equal(source?.registration.module, "driver");
                    assert.equal(source?.start, application);
                    assert.equal(source?.launch, "drive");
                }
            }
        }
    }
});

test("an executor input needs a launch input in either order", () => {
    const key = root();
    for (const slots of [["executor"], ["executor", "launch"], ["launch", "executor"]]) {
        const project = projectOf(key, [main]);
        for (const slot of slots) {
            addDriver(project, slot, key.instance, key.module, slot);
        }
        if (slots.length === 1) {
            invalid(project, "IN10", "driver", key);
        } else {
            assert.equal(accept(project).count(), 2);
        }
    }
});

// Describes a class with its category.
function library(state: (project: SourceProject) => void): SourceProject {
    const project = projectOf(root(), [main], {});
    describeModule(project, "sys", "files", "Files", "1");
    declareType(project, "S", "S", "S", "export declare class S implements ImplicitlyCopyable");
    stateFact(project, "S", "whole", 0, "category", "handle");
    state(project);
    return project;
}

test("a member follows its class, and a class has facts of its own", () => {
    const files = new ModuleKey("sys", "files", 0),
        more = new ModuleKey("sys", "more", 0);
    const member = (project: SourceProject) => {
        declareMember(project, "S.m", "m", "m(): void;");
    };
    const another = (project: SourceProject) => {
        describeModule(project, "sys", "more", "More", "1");
    };
    const use = (project: SourceProject) => {
        declareItem(project, "use", "use", "use", twice.trim());
    };
    assert.equal(accept(library(member)).count(), 2);
    const bad: [string, string, (project: SourceProject) => void, ModuleKey?][] = [
        [
            "member",
            "S.m",
            project => {
                another(project);
                member(project);
            },
            more,
        ],
        [
            "member",
            "S.m",
            project => {
                use(project);
                member(project);
            },
        ],
        [
            "id",
            "S",
            project => {
                declareType(project, "S", "T", "T", "export declare class T");
            },
        ],
        [
            "id",
            "S",
            project => {
                another(project);
                declareType(project, "S", "S", "S", "export declare class S");
            },
            more,
        ],
        [
            "category",
            "S",
            project => {
                stateFact(project, "S", "whole", 0, "category", "thing");
            },
        ],
        [
            "category",
            "S",
            project => {
                stateFact(project, "S", "whole", 0, "category", "value");
            },
        ],
        [
            "category",
            "S",
            project => {
                stateFact(project, "S", "input", 0, "category", "handle");
            },
        ],
        [
            "category",
            "S",
            project => {
                stateFact(project, "S", "whole", 0, "category", "view");
            },
        ],
        [
            "release",
            "S",
            project => {
                stateFact(project, "S", "whole", 0, "release", "later");
            },
        ],
        [
            "identity",
            "S",
            project => {
                stateFact(project, "S", "whole", 0, "identity", "maybe");
            },
        ],
        [
            "owner",
            "o",
            project => {
                omitItem(project, "o", "T", "m", 1, "no form");
            },
        ],
    ];
    for (const [field, id, state, key] of bad) {
        wrongItem(library(state), field, id, key ?? files);
    }
    const first = projectOf(root(), [main], {});
    describeModule(first, "sys", "files", "Files", "1");
    member(first);
    wrongItem(first, "member", "S.m", files);
});

test("every row of an answer is paid before it is read", () => {
    const state = (project: SourceProject) => {
        stateFact(project, "a", "whole", 0, "fails", "maybe");
    };
    const enough = [0, 1, 2, 3, 4, 5, 6, 7, 8].find(work => refused(named(state, { work })).issue().limit === null);
    if (enough === undefined) {
        assert.fail("no limit is enough");
    }
    for (let work = 0; work < enough; work += 1) {
        assert.equal(limitOf(refused(named(state, { work }))).dimension, "work");
    }
    wrongItem(named(state, { work: enough }), "fails", "a");
});

test("what adds to the last row throws without one", () => {
    const project = createProject(true);
    assert.throws(() => nameModule(project, "a", "a", "b"), /Nothing was added/);
    assert.throws(() => declareItem(project, "a", "a", "a", ""), /Cannot select the last row of an empty list/);
    assert.throws(() => declareType(project, "a", "a", "a", ""), /Cannot select the last row of an empty list/);
    assert.throws(() => declareMember(project, "a", "a", ""), /Cannot select the last row of an empty list/);
    assert.throws(() => omitItem(project, "a", null, "a", 1, "b"), /Cannot select the last row of an empty list/);
});

test("a part of a buffer is decoded exactly and is not needed afterwards", () => {
    const content = "\u03b1\r\n\0z";
    const encoded = encoder.encode(content);
    const backing = new Uint8Array(encoded.length + 4).fill(0x7e);
    backing.set(encoded, 2);
    const bytes = backing.subarray(2, 2 + encoded.length);
    const admitted = accept(
        projectOf(root(), [{ key: root(), bytes, logical: "src/entry.ts", diagnostic: "entry.ts" }]),
    );
    backing.fill(0x20);
    const stored = admitted.unit(new ModuleId(0));
    assert.equal(stored.key().compare(root()), 0);
    assert.deepEqual(
        [stored.logicalPath(), stored.diagnosticPath(), stored.text().content()],
        ["src/entry.ts", "entry.ts", content],
    );
});

test("modules have the order of their keys, and both texts of a key count", () => {
    const first = new ModuleKey("a", "bc", 0),
        last = new ModuleKey("ab", "c", 0);
    const catalog = accept(
        projectOf(first, [
            { key: last, bytes: "x" },
            { key: first, bytes: "x" },
        ]),
    );
    assert.equal(catalog.count(), 2);
    assert.deepEqual(
        [0, 1].map(position => catalog.key(new ModuleId(position)).compare(first)),
        [0, 1],
    );
    assert.equal(catalog.key(new ModuleId(1)).compare(last), 0);
});

test("a root is found at the first, a middle and the last place, and one that is missing or repeated is refused", () => {
    const keys = [
        ["a", "bc"],
        ["ab", "c"],
        ["b", "entry"],
        ["b", "z"],
        ["c", "entry"],
    ].map(([instance = "", module = ""]) => new ModuleKey(instance, module, 0));
    const rows = keys
        .map((key, position) => ({ key, bytes: position === 2 ? "export function main( {" : "" }))
        .reverse();
    for (const [position, key] of keys.entries()) {
        const admitted = admit(projectOf(key, rows), new Problems());
        assert.deepEqual([admitted?.roots.count(), admitted?.roots.at(0).position], [1, position]);
    }
    for (const missing of [new ModuleKey("a", "z", 0), new ModuleKey("a", "aa", 0), new ModuleKey("d", "entry", 0)]) {
        invalid(projectOf(missing, rows), "IN06", "root", missing);
    }
    invalid(projectOf(root(), []), "IN06", "root", root());
    const [first = root(), second = root()] = keys;
    invalid(projectOf([first, second, first], rows), "IN07", "root", first);
});

test("only the eight private driver slots can be registered and none can be repeated", () => {
    const key = root();
    for (const names of [
        ["install", "host", "claim", "executor", "launch", "worker", "frame", "report"],
        ["worker", "worker"],
        ["uncaught"],
        ["frame", "frame"],
        ["report", "report"],
        ["install", "install"],
    ]) {
        const project = projectOf(key, [main]);
        for (const name of names) {
            addDriver(project, name, key.instance, key.module, name);
        }
        if (names.length !== 8) {
            invalid(project, "IN03", "driver");
        } else {
            assert.equal(accept(project).count(), 2);
        }
    }
});
