# Self build

The compiler and the JavaScript backend are ets projects. The compiler checks and emits its own sources, and the result does the same again. This file says which steps there are, what is compared, and what is measured. Commands are in the rebuild guides of [the frontend](../../../docs/guide/rebuild.md) and of the backend.

## 1. Files

No stage of the compiler knows about the self build. There is no option and no branch for it.

| File | Owns | Does not |
| --- | --- | --- |
| `scripts/frontend-project.mjs` | writes the project of the frontend: sources, contracts of the platform modules | compile |
| `scripts/verify-platform.mjs` in `tsonic-javascript` | compares the platform files with their reviewed digests and exported names | build a project |
| `scripts/build-frontend.mjs`, `scripts/check-frontend.mjs` in `tsonic-javascript` | one step: a given compiler checks a project and writes it | compare generations |
| `test/projects/catalog.mjs` | the two projects `compilers/frontend` and `compilers/backend` of the comparison ([cases](12-cases.md), section 6) | have a list of files of its own |

## 2. Generations

| Generation | Written by | Equal to |
| --- | --- | --- |
| 0 | the released compiler, from the current sources | nothing: another compiler wrote the text |
| 1 | generation 0 | nothing: it is the first text of the current compiler |
| 2 | generation 1 | generation 1, in each byte |
| 3 | generation 2 | generation 2, in each byte |

Each step runs in a new process and writes a new folder. Generation 1 shows that the current compiler accepts its sources. Generation 2 shows that the code it emitted works: it did a complete check and emission. Generation 3 shows that the text no longer changes.

Equal generations do not prove that the output is right. A fault that both the compiler and its output have is not visible in the bytes. So generation 1 also runs the client of the catalog and the case corpus, with the outcomes of [cases](12-cases.md).

## 3. Rules

- A source of the compiler is not changed to avoid a defect of the compiler. A source that a language rule refuses is changed, and the commit names the rule.
- A cause that the self build finds gets a case in the corpus, with a source of a few lines, before or with its correction. The self build is too large to show a cause.
- The released compiler is used for generation 0 only. When a release is made from generation 2, it takes this place.

## 4. Measurement

`test/projects/run.mjs time` measures check and emission of `compilers/backend` with the released and the current compiler, each in a process of its own, and `scale` measures how the time grows with the size. Peak memory is the largest resident size of the process. Numbers belong into the report of a run with its commit and machine. The design has no numbers.

The current compiler may not need more time or memory than the released one for the same project. A difference has a named stage and a reason before a release.

## 5. Order

The self build starts when `compilers/backend` is accepted. Until then the comparison lists the findings. A check that stops early hides later causes, because `verify` runs only for a program without findings of typing. A stand-in for the missing part, outside the product folders, can show the later causes earlier. Its result is evidence about the later stages, and not a self build.
