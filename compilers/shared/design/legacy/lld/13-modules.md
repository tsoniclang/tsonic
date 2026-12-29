# 13. Modules, libraries and targets

[Design index](README.md) · [Compiler stages](../../HLD.md) · [Language](../../../../../docs/language/LANGUAGE.md) · [External declarations](../../../../../docs/language/BOUNDARIES.md)

Modules, libraries and target packages share the rules below. See [target coverage](../../../../../docs/handbook/reference/targets.md#which-features-can-i-use) for platform support.

How an import finds its module, and how one program has different files for different targets. What a target tells the checker about a library is in [part 14](14-descriptions.md). The rules hold for every target and every library. No library and no target has a rule of its own.

## 1. Terms

| Term | Meaning |
| --- | --- |
| package | a folder with Tsonic sources and a `tsonic.json`. The project that is compiled is a package. A library written in Tsonic is a package. Both have the same form. |
| target | what a backend produces code for. It has a short name, for example `js` or `csharp`. |
| module | one source, identified by (package, logical path) |
| logical path | the path of a file below `src` without the name of a target, for example `text/render.ts` |
| library name | the text of an import that does not start with `./` or `../` |
| described module | a module without a file. A target describes it in memory from the library of the platform. |
| native file | a file in a platform language imported by its explicit relative path |

## 2. Principles

1. **The compiler knows no single library.** One rule says which names a library covers (section 6). It is the same for every library, and no name has a meaning beyond it. The language itself has no module.
2. **The checker knows one kind of input:** Tsonic source with rules for its external declarations. It cannot see whether a module is a file or was described.
3. **A library adapts to Tsonic.** What has no form in Tsonic is left out of a description, with a reason. The language gets no feature for a library.
4. **A target finds and describes. It does not check, and it does not change a rule.**
5. **Every question has one answer.** Two possible answers are an error. There is no order of preference between them and no second attempt.
6. **A backend needs only its own toolchain.** Node and npm install and select the compilers at build time. Native applications have no dependency on Node. Each platform manages its own libraries.
7. **Nothing is generated into a project.** A description exists while the compiler runs. A cache is not part of the project and can be deleted at any time.

## 3. Form of a package

All languages share one folder. The files of a target stand beside the files that they belong to, not in a folder of their own.

    tsonic.json                 the settings of Tsonic, for every target
    package.json                npm dependencies for every target
    app.csproj                  only for .NET
    pixi.toml                   only for Mojo
    Cargo.toml                  only for Rust
    src/
        main.ts
        text/
            shared.ts           for all targets
            markdown.ts         what every target offers
            markdown.js.ts      the code for JavaScript
            markdown.csharp.ts     the code for .NET
            render.ts           the common form
            render.js.ts        imports ./renderer.js
            renderer.js         JavaScript implementation
            renderer.d.ts       its TypeScript declarations
            render.csharp.ts    imports ./native/Tools.cs
            native/Tools.cs     C# implementation
    out/<target>/               the output of a build, never edited

    { "main": "src/main.ts", "targets": ["js", "csharp"] }         tsonic.json

| Rule | |
| --- | --- |
| P1 | `targets` lists the targets that the package is made for. It is checked for these and can be used for these only. |
| P2 | `main` is the module with the function `main`. A library has no `main`. Section 6 says which name its modules have. |
| P3 | Tsonic package versions belong in `package.json` for every target. Platform dependencies belong in `package.json`, `.csproj`, `pixi.toml` or `Cargo.toml` as appropriate. Keep versions out of source files and `tsonic.json`. |
| P4 | `name.<target>.ts` belongs to a target if `<target>` is in the list. Any other name with a point, such as `name.test.ts`, is an ordinary module. |
| P5 | The project files of the platforms stand in the root of the package, and each tool reads its own. `tsonic build` writes its generated files only in the selected output directory. The user owns every platform project file. |
| P6 | Applications and libraries use the same file selection for each listed target (§4). A library for several targets may supply a file for one of them. Its exports must match the shared form where present (LINK08). The same restrictions on imports of a target-only module apply (LINK09). A target file can implement a shared declaration by importing a native file. Check that file at the import, including for a library. |

**Configuration.** `tsonic.json` in the root of the package. Everything has a default, and the project can change it:

| Field | Default | Meaning |
| --- | --- | --- |
| `name` | none: it cannot be imported by name | the name under which a library is imported. An installed library must have it. A library that is only checked in its own folder needs none, unless it has `internal`. Section 6 says what a name covers. |
| `main` | none: a library | the module with the function `main` |
| `targets` | required | a list of names, or an object with settings for each target |
| `source` | `src` | the folder with the sources |
| `files` | `{path}.{target}` | where the file of a target for a module is. Another choice is `{target}/{path}`: `src/csharp/text/markdown.ts`. |
| `output` | `out/{target}` | where a build writes |
| `autoImport` | `["lang:defaults"]` | modules whose exports are in scope ([part 16](16-our-libraries.md), section 3) |
| `slash` | omitted | [literal factory](26-public-contracts.md#package-profile-and-slash-literals) of this package |
| `internal` | none | modules that only the package itself can import |

    {
        "main": "src/main.ts",
        "targets": { "js": {}, "csharp": { "project": "app.csproj", "output": "build/dotnet" } }
    }

- `output` can also be set for one target. What else a target accepts, such as `project`, belongs to its backend.
- The `files` pattern selects the Tsonic implementation. A native import names its file directly. There is no search by module name.
- A field or a placeholder that is not known is an error.
- A relative import always counts from the place where the file is, for every pattern. So Node, TypeScript and Tsonic find the same file.
- Two paths that lead to files of the same module are the same module: from `src/csharp/text/markdown.ts` the import `../../text/shared.ts` is `text/shared.ts`.
- P4 speaks of the default pattern. For another pattern the same rule holds for the names that this pattern makes.

**Reason for one folder.** Every tool finds a relative path from the place of the file. With a separate folder `compilers/js`, the import `./shared.ts` in a file of the target points to a file that is not there: Node reports ERR_MODULE_NOT_FOUND and TypeScript TS2307. Beside each other the same import works in Node, in an editor and in the compiler, without a setting. Tried with TypeScript 6.0, Node, .NET 11, Mojo 1.0 and Rust 1.98 in one folder.

## 4. The file of a module

For the target `t` and the logical path `p.ts`:

| Files | Module in force | Condition |
| --- | --- | --- |
| only `p.ts` | `p.ts` | |
| `p.ts` and `p.t.ts` | `p.t.ts` | it fits the form of `p.ts`, see below |
| only `p.t.ts` | `p.t.ts` | only modules for `t` import it (LINK09) |
| none | | LINK01 |

The identity of the module is `p.ts` in all cases. An import always writes `./p.ts`. An import of `./p.t.ts` is LINK01 with the name to write instead.

**Form.** The exported names of `p.ts` with their kinds, types and rules. `p.t.ts` must have the same exports with the same types, parameter by parameter, including access, origins and bounds. It may not have more or fewer exports. A difference is LINK08 at the export in the file of the target, or at the public member of a class, related to the one in `p.ts`. An export that is missing has its finding at the end of the file of the target.

Only the headers of `p.ts` are used:

| Rule | |
| --- | --- |
| F1 | A body is passed over and not read, so a mistake in it is found by a build that uses it. The initializer of a constant is part of the header. |
| F2 | An import counts if a header uses its name. Other imports are not followed and not asked for, and neither is a name that no header uses. `export { a } from` always counts. |
| F3 | The declarations of `p.ts` stand for those of `p.t.ts`. A type of `p.ts` is the same as the exported type with this name in the file of the target. A type that is not exported and that an exported type mentions corresponds to the type with its name and is compared too. All other types have to be the same declaration. |
| F4 | `p.ts` is no module of the program: nobody can import it, a backend does not see it, and its constants are not in the output. Its bytes, nodes and work count for the limits. |
| F5 | LINK08 is looked for when the headers of all files are without a finding. All differences are then reported at once: first those of the headers, then the values of the constants whose types agree. What uses a declaration with a difference is not checked ([part 7](07-evaluation.md), intact declarations), so nothing is reported that only follows from it. |
| F6 | The file of a target is for this target only, so it can import modules for this target. `p.ts` cannot (LINK09). |

**Public forms of multi-target libraries.** Check every exported type and value of a public shared module, even when no target file replaces it. The boundary can carry language types and the library's own common types, including other libraries’ portable forms. No platform-described type may escape the implementation. Follow aliases, re-exports, signatures, results, public fields, constructors, methods, interface requirements, type arguments, defaults and bounds. A private field or a local variable can use a platform type. A public opaque handle such as Endpoint can have a different representation on each target. Its public surface must still be common. A constructor or projection exposing a native payload belongs inside the platform implementation.

The command marks the public shared sources of libraries listing more than one target. Skip internal modules and target-only files as roots. Follow types reached through them from a public export. At signature comparison walk resolved declarations and types once with the ordinary analysis limits. Report LINK08 at an offending export and point to the native declaration. Apply the same test to a paired common file even if both sides use the same platform type. Do not restrict single-target libraries or application functions. Check explicit and inferred public results at the point the header is complete.

What is compared:

| Export | Has to be the same |
| --- | --- |
| function | the number of functions with the name. For each: type parameters with their kinds and bounds, inputs with their access, whether the last one takes the [remaining arguments](17-arrays.md#10-an-input-for-the-remaining-arguments), result with its origins. Names of inputs can differ. |
| class | the declaration itself, see below; type parameters, also whether an argument can be `void`, and their [defaults](../../../../../docs/language/GENERICS.md#default-types); public fields in their order, with type, access and `readonly`; public methods, static functions and operators, each like a function; whether and how a program can construct it: its public constructors like the functions of one name, in any order, and the names of their inputs; `@reference`; copying; the interfaces that it implements; the loans that a value has inside, by the names of the fields that hold them; `@drop` and `@finish`; for which type arguments a value can go to another thread or be read there |
| interface | type parameters with their defaults, and requirements |
| alias | type parameters with their defaults, and the type |
| constant | the type and the value. The same for a public constant of a class that is exported |
| something passed on from another module | the declaration |

- **A class declared in `p.ts`** keeps its declared name. The selected file can declare it or export the class of another module by name, directly or through a local import. Resolve both facets to that one class. Compare the full form above, also for a re-export. Aliases neither create classes nor change their names. Two distinct declarations of the common form cannot correspond to one target declaration, or one to two. If `p.ts` itself passes on a class, the last row applies. An unexported class mentioned by the public form must still be declared in the selected file.
- **The order of the public fields and the names of the inputs of each public constructor** are in the AST of a class ([part 22](22-ast.md#2-the-classes)), so a text that a library writes from it depends on them. The order counts without the private fields between them. A difference is LINK08 at the first public field of the file of the target that is not in its place, or at the first input with another name, related to the one that `p.ts` has there. The inputs of functions and methods can have other names, because nothing shows them.
- **Identity and order.** Record the correspondence once after binding exports, then pair the remaining local types. Use the resolved class declaration everywhere, including through a direct import from its defining module. For [AST ordering](22-ast.md#5-the-order) use the location of its common declaration when paired. Otherwise moving an implementation between modules could change generated code. The field order and constructor input names also affect what a program writes and reads.
- **Thread capabilities.** Compare transfer and shared access separately by the requirements left on legal arguments. Inference, a checked claim and an author's promise are interchangeable when those requirements agree. An unconditional promise cannot replace a conditional or absent capability, or vice versa (LINK08). See [part 9](09-concurrency.md#class-claims).
- **Private members can differ**, except for what the table says about loans, `@drop`, `@finish` and threads, because a user can rely on these. So `hidden` in the AST of a class is what the file in force says.
- What is said here about a class holds also for one that is not exported and stands for one of `p.ts` (F3).
- **Opaque declarations.** A portable header owns the conditions for Send
  and Sync independently, including the absence of either guarantee.
  Compare the normalized requirements under its declared bounds. Prove
  every promised case against each selected realization using its private
  fields, native declarations, pending work, methods and releases. A field
  with no native proof cannot justify a positive result. Propagate through
  wrappers and aliases. An internal stronger proof must not change the
  portable public contract. Use the public conditions for downstream
  derivation. Compare supported equality by the same public rule. Refuse
  LINK08 at the differing declaration with the corresponding header and
  first incompatible member. Keep implementation details such as native
  symbol spelling local. Run the comparison for all shipped systems before
  accepting the package.
- **What only a body shows**, such as that a function cannot fail, is no promise of the module for all targets, because the body of a file that is not in force is not read.
- **Value of a constant.** Only exported constants are computed, and what they need. A function of `p.ts` cannot run, because its body is not read. An exported constant that calls one is LINK08 at the call in `p.ts`. The function then belongs into a module of its own, which both files import. **Reason:** a program can use the value in a type, so a value that nobody has compared would be a promise without a check.

**Native sources.** In the selected module import a native file by its relative path including the extension. For example, `abc.csharp.ts` can implement `abc.ts` with

```ts
import { Tools } from "./native/somewhere.cs";
export function measure(text: string): int32 { return Tools.Measure(text); }
```

The C# file can contain just `public static class Tools { public static int Measure(string text) => text.Length; }`. Its name and declarations follow C#. No companion is inferred from the name of the importing module. Use the [ordinary reader](14-descriptions.md#native-source-imports) for both files and installed modules. A finished [archive symbol](14-descriptions.md#linking-a-symbol-from-an-archive) has no source to read and needs a declaration and rules.

| Case | for all | for one target |
| --- | --- | --- |
| same code everywhere | `path.ts` | |
| own code on one target | `sort.ts` | `sort.csharp.ts` |
| own code on every target | `markdown.ts` with declarations | `markdown.js.ts`, `markdown.csharp.ts` |
| native code on every target | `render.ts` with declarations | `render.js.ts` imports `./renderer.js`, `render.csharp.ts` imports `./native/Tools.cs` |

Select the module before resolving the implementations of its declarations. A project file supplies no list of source replacements.

**Package archives.** Declare the archive paths once in the library's own `tsonic.json`. Use a package-local key so two libraries can each call their own archive `math`, and one library can bind more than one archive without merging them. No caller repeats the table.

```json
{
    "targets": ["rust", "csharp", "mojo"],
    "archives": {
        "math": {"linux": "lib/linux/libmath.a", "macos": "lib/macos/libmath.a"}
    }
}
```

Only an operation of the declaring package can reference that table. Require a nonempty key and at least one supported system with a package-relative path for each entry. An active use requires the selected system and architecture. Resolve against the actual installed package instance. The [shared command](../../../../../cli/command/design/21-command.md#6-collecting) checks the selected file.

**Editors and tools of the platforms:**

| Tool | What it needs |
| --- | --- |
| TypeScript, VS Code | `"moduleSuffixes": [".js", ""]` in `tsconfig.json`: the editor opens the file of that target. One further `tsconfig.<target>.json` for each other target. |
| .NET, C# in an editor | one SDK project includes local and generated C# and excludes `node_modules/**/*.cs` |
| Mojo | `src` as a folder for imports |
| Rust | the output in `out/rust` refers to native files of the package with `#[path]`. Native files of a dependency are modules of its own crate |

The user creates the platform project. `tsonic new` writes only `tsonic.json`, the starter source and `tsconfig.json` as in [part 21](../../../../../cli/command/design/21-command.md#8-new). Additional editor configurations belong to the user. TypeScript does not know the rules of Tsonic nor a name such as `"System.IO"`. An editor shows these correctly only with a language server for Tsonic. Such a server uses the stage of section 7.

## 5. Imports

| Rule | |
| --- | --- |
| N1 | A path starts with `./` or `../`. An explicit path with the selected target's native extension requests that file. For JavaScript, report LINK02 naming both paths if a written `./a.js` has both a native file and a Tsonic module `a.ts`. If the native file is absent, apply the source rule. Under that rule `./a/b.ts`, `./a/b.js` and `./a/b` mean the same module, the file `b.ts` in `a`. An ending `.ts` or `.js` is taken off, and anything else belongs to the name. A path to a folder is LINK01; no `index.ts` is looked for. If there is one, the command says to write its path. The output always has the form that its platform needs. Our own code writes `.js`. |
| N2 | A path stays inside its package. |
| N3 | Only the language supplies `lang:` modules. Ordinary explicit and automatic imports select the names in scope (section 6). |
| N4 | Every other text is a library name, also `a/b` without `./`. Apart from the names reserved by the language in section 6, it can have any form on every target, for example `x/y`, `@x/y` or `x:y`, because an installed library can have a name of any form (section 6). What no library has is passed on unchanged. A target accepts every form that is natural on its platform and decides alone what it means: `"fs"` and `"@scope/name/part"` on JavaScript, `"System.IO"` on .NET, `"std.os.path"` on Mojo, `"std::fs"` on Rust. The compiler prescribes or forbids no platform form. |
| N5 | `import { a }`, `import { a as b }`, `import type`, `export { a } from` and `import * as n` work for paths and for library names. A named type-only import or re-export of a name that supplies only a value gives LINK05 at the requested name. There is no `import a from`. If a library exports something without a name, as a module of JavaScript with a default export, its target gives it a name ([part 14](14-descriptions.md), section 7). |
| N5a | `export * from "./a.ts"` passes on all names, see [below](#passing-on-all-names). |
| N6 | `import * as n` makes `n` a name for a module, not a value. It can stand only before a point: `n.read()`, `n.File`. It has no type and cannot be passed on, also not with `export { n }` (BODY05). A local name `n` hides it in expressions, but not in the place of a type. `import type * as n` gives only types. It costs nothing when the program runs. |
| N7 | An import of a Tsonic module runs nothing. `import "x"` does not exist. |

### Passing on all names

    export * from "./shapes.ts";
    export * from "./colours.ts";
    export type * from "acme/types";
    export { Point } from "./own-point.ts";     // wins over a `Point` of the others

- Every name that the other module exports is an export of this one, with its type and its value. With `export type *` only the types, and this holds along the whole way: if `b` has `export type * from "./a.ts"` and `c` has `export * from "./b.ts"`, a class of `a` is only a type in `c`, and `new C()` is LINK06 there. A function or a constant is left out by it without a finding. What the other module itself has from a `*` belongs to it. A `*` gives no name to the file in which it stands, as `export { a } from` does not.
- **A name that the file exports itself wins** over one from a `*`, with its type and its value together. This is what JavaScript and TypeScript do, and it is the way to replace one name.
- **Two `*` with the same name** are BIND01 at the second statement, with the first one as the related place and the name in the text, unless both lead to the same declaration. Only the file with these two statements has the finding. One that passes the name on with a single `*` has none, and neither has a use of the name. The declaration decides, and not the file or the name on the way: if `b` and `c` both have `export { C as X } from "./a.ts"`, a `*` for each gives one `X`, and if they give two declarations of `a` the name `X`, that is BIND01. JavaScript leaves such a name out without a word.
- If two ways lead to one declaration and one of them gives only the type, the name has what both give together.
- Modules can pass on each other's names in a circle. A name goes from one file to another at most once as a type only, and once with everything.
- The other module is one of Tsonic: a path, or an installed Tsonic package. For a module that a target describes it is LINK11 at the statement, because a target is asked only for names that a program uses, and `"System.IO"` has no list that would be complete. `export { File } from "System.IO"` stays.
- `export * as n from` stays refused, because a module is no value (N6). If a `*` has a finding, a name that is missing in its file or in one that passes this on has none.
- In a file for all targets the names count as exports of the module (F2, section 4), so a `*` is always followed.

**How it is made.** A `*` becomes edges of `names/modules/links`, so nothing after it knows about it: entries, the comparison of the forms of a module, descriptions and backends.

1. `ModuleList` gets the mark `whole` for exports. It has a path and no `Link`.
2. When discovery has all files and before their names get their final numbers, `names/modules/stars` collects the candidates. It starts with the names that each file exports itself, by a declaration or in a list. A name goes from a file to those that have a `*` for it, and from there on, until nothing new comes. It ends at a file that exports the name itself, and it remembers whether one of the statements was an `export type *`. So each file has each pair of a name and its source at most twice, and a circle ends by itself. The result is a row `Passed { word, source, site, typeOnly }` for a file: `source` is the file that exports the name itself, and `site` the statement of this file that gives it on the shortest way, the first one if there are several. So the way behind a statement always gets shorter, and of two sources behind one statement a file on this way has them behind two. The word is added to the words of the file, if it does not have it. Several rows for one name stay, because here nobody knows what a name means. `names/bindings/closure` keeps the rows.
3. `names/modules/links` reads these rows as edges beside those of the written links, and resolves each of them as it resolves `export { name } from`. The edges of one name that come from a `*` then have to lead to one declaration. Their sides, type and value, are put together. BIND01 and LINK11 stand at the statement, and BIND01 once for a statement and a name. Two edges with the same statement give none, because the file behind it has the finding. Where another finding names the place of the export, it is the name in `source`.

The work is one unit for each name that goes from one file to another. A file without a `*` costs nothing.

| File | Owns | Excludes |
| --- | --- | --- |
| names/modules/stars | the candidates that a `*` passes on, with the restriction to types, and LINK11 | what a name means, and whether two of them are the same. Both are in `names/modules/links` |

**Proof:** types, values and functions with several declarations; a `*` behind a `*`; an `export type *` at the beginning, in the middle and at the end of a way, and `new` behind it; two ways to the same declaration, also if one gives only the type, and in the other order; one declaration renamed twice to the same name, and two declarations renamed to one; a circle of three files; a name of the file that wins, also if only its type has the name; two libraries; a module of a target; a file for all targets with a `*` and its file for one target; a root of a library that consists only of `*`; the same project with the files in another order.

### Constants of a class

    export class Math {
        static readonly PI: float64 = 3.141592653589793;
        static readonly TAU = Math.PI * 2;
        private static readonly steps: uint32 = 64;
    }
    const area = Math.PI * r * r;

- **A constant independent of the class arguments is a module constant with a name inside the class.** What holds for a `const` of a module holds for it: which types it can have, that the compiler works out the value, that the type can be left out, that the order of the declarations does not matter, CONST01 and CONST02 for a circle, and that nobody can write to it. There is no second rule for any of this.
- **Form.** `static readonly name: T = value;` or without `: T`. `private` or `public` can stand before it, and the two words have this order, as in TypeScript. The value is always there. A static field without `readonly` or without a value stays refused (SYN03): the language has no variables of a module, and a class is no way around this. An interface has none, and a decorator cannot stand before one.
- **Access** is `Math.PI`, also inside of the class, as for a static function. The name alone is BIND04, `value.PI` and `this.PI` are FIELD04. A `private` one is FIELD02 outside of the class.
- **Names.** Constants and static functions share the names of a class: a second one is BIND01. A field or a method can have the same name, because it is reached through a value.
- **Behind a module** it is `n.Math.PI`, if `n` is `import * as n`.
- **Where a constant of a module can stand,** it can too: in `comptime`, as the case of a `switch`, and as a static argument. In the place of a type it is written with the same point: `uint8[Packet.size]`. A longer path such as `uint8[page.metrics.width]` or `size<n.Packet.size>()` selects successive members of the same value or namespace, as in an expression. A local value with the name of the class does not hide it there, as it does not hide a type.
- **Parameters.** A class constant can read a static parameter of its class, also through another class constant. A constant with such a dependency is associated with the class application. A constant without one is shared by all applications and retains its ordinary module value. An ordinary type parameter alone supplies no value. Static functions keep their existing scope.
- **Where the application comes from.** In an `implements` clause, field, constructor, instance method or another associated constant, `Ring.size` uses that application of `Ring`. This includes a written parameter or result type. In an unrelated declaration or a static function there is no current application. Report CONST03 at the use of a dependent constant and relate its declaration. Check access first. A closed receiver supplies the application for a call of an instance method. No new syntax for a qualified value is implied.
- **Export.** It is seen with the class and has no export of its own. If the class is exported, a public one counts as an exported constant in a file for all targets (F1 to F5).
- **A class without a body** (`declare class`) has no Tsonic constant. The reader may describe a [fixed native value](14-descriptions.md#fixed-native-values) such as `FileMode.Create`. This is a read of a runtime value. A platform property can run code and retains its method form.
- **The AST of a class** ([part 22](22-ast.md)) does not show it, as it does not show static functions.

**How it is made.** The grammar gives a `ModuleConstant` as a member of the class, with the mark `restricted` for `private`. It is a declaration whose parent is the class. `names/bindings/members` puts it with the static functions. `names` reads `Math.PI` as it reads `n.read` behind an `import * as`: a member whose base is the name of a class and whose name is a constant of it is one name with a point, and `Bindings` answers for it with a `ConstantValue`. A local with the name of the class hides it, as before. For a dependent constant, retain the declaration and its owning application as [a static input](05-generics.md#class-sizes). Only the independent case gets a module slot. In `Program.constants()` it has its module, its class and the name `PI`. For a constant that stands in the module itself the class is null. So a target can give it a name that people recognise, such as `Math_PI`, and two constants of one module with the same name stay apart.

| File | Owns | Excludes |
| --- | --- | --- |
| `syntax/declarations/members` | the form, and what is refused in it | what a value can be |
| names/resolution/class-constants | a name with a point that leads to a constant of a class, in an expression and in the place of a type, and FIELD02 for it | values |

**Proof:** a number, a text, an array, an object of the class itself; without a written type; from another constant of the class, of another class and of the module, before and after it; both circles; `private` from inside, from outside and from another class of the module; a static function, a field and a method with the same name; a local that hides the class; in `comptime`, as a size, as a static argument, as a case; through `import`, `import * as`, `export { } from` and a library; a class with type parameters, and a constant that names one; two classes with the same name for a constant; a write, `mut` and `move`; a file for all targets with another value; each refused form.

## 6. Finding a library name

The answer depends on (package that asks, name, target). It is asked for once and holds for the whole compilation. Two packages can get different answers for the same name, for example two versions.

| Step | The import | Goes to | Same for all targets |
| --- | --- | --- | --- |
| 1 | starts with `./` or `../` | the package itself | yes |
| 2 | is covered by the name of an installed Tsonic package | that package | yes |
| 3 | anything else | the target | no |

This is the common mechanism, and it is in the compiler. No target has to know a common name, and two targets do not have to agree on one.

**What a name covers.** A library has one name, and the name says which file an import means:

| `name` | Import | Module |
| --- | --- | --- |
| `acme` | `acme` | `index.ts` |
| `acme` | `acme/files`, `acme/net/http` | `files.ts`, `net/http.ts` |
| `node:` | `node:fs`, `node:fs/promises` | `fs.ts`, `fs/promises.ts` |

- A name that ends with `:` covers everything that begins with it. Another name covers itself and what begins with it and `/`. This is the only thing that the compiler reads in a name, and it is the same for every library. An ending such as `.ts` is not taken off.
- `node:` alone, an empty part, `.` and `..` in a name are LINK07.
- A module in `internal` belongs to the library, but another package cannot import it: that is LINK07, and the target is not asked, also from another version of the same package. The entry is written like the name behind that of the library, `fs/stats` for `node:fs/stats`. Inside of the package nothing changes, and a module that can be imported can pass on what a private one declares. What it does not pass on is like a declaration without `export`: its values can be used, its name cannot.
- A name that begins like a path is refused. `tsonic`, and everything that begins with `tsonic/` or `tsonic:`, cannot be the name of a library, so none can look like a part of the language. An import of it is LINK07 and is not passed on. When `names/modules/paths` first records a library name, it supplies the final refusal for a reserved name. Discovery never opens a request for it. The finding at the name has the reason given by `source/project`, also for an ambient module. Other imports are still asked for. A relative path names a file of the package, so this rule does not apply to it.
- **Two owners.** Count direct dependencies that cover the name and list the selected target. Two such libraries give LINK02 before looking for a module, even when one name is longer. If only libraries for other targets cover the name, report LINK07 with that reason. Never retry the platform lookup. An application can install two providers of `node:` when one covers JavaScript and the other Mojo. Two packages in one program can use different versions of a library.
- **After the owner is found, it stays.** If it does not have the module, is not made for the target or lacks the export, that is the error. The target is not asked then.
- The rule is the same for all targets. The answer can differ, because the installed libraries differ. **One name has one meaning:** a target says which names are its own, and none of them belongs to a library of ours. For every other name the import is LINK07 with what has to be installed. So `node:fs` is the library that covers `node:` on every target, JavaScript included, and `"fs"` is Node's own module, on JavaScript only.

**The language.** [LANGUAGE.md](../../../../../docs/language/LANGUAGE.md#names-of-the-language) defines the home of each name and the two re-export lists. Only the compiler can supply a `lang:` module. Resolve the exact specifier in the language catalog before asking for a library. An unknown `lang:` module gives LINK07 at the request. Reject a package claim, route or outside description for this prefix. Never ask the filesystem, the package manager or a target to satisfy it.

- Treat the catalog as modules of exported bindings. The entry for a name points to the existing core identity or to the public primitive or syntax contract it denotes. Resolve explicit imports, type-only imports, aliases, namespace members, re-exports and [automatic imports](16-our-libraries.md#3-ambient-modules) through the same links as for other modules. A re-export preserves the type and value facets supplied by the edge. A package cannot alter the catalog.
- Establish the complete catalog once, independently of which names a file can see. A written name has no fallback to the catalog. Bind by identity in every position, including decorators, directives, access modes, capability bounds and generated text. A type-only link cannot grant a value operation. The private source resolves its own dependencies independently of the consumer's settings.
- Build one export list per requested language module in the order of the specifiers. Its key has an empty instance and the specifier as module. These internal lists follow the forms, before the private definitions. They enter ordinary link and star resolution, with no runtime module, charged user source or filesystem request. Each listed name resolves to its catalog identity. An omitted package list supplies one edge to `lang:defaults`. Explicit lists including empty ones replace it.
- A file may use `import { Task as LanguageTask } from "lang:basics"` alongside a class `Task` of its own. Both names keep their own meanings.
- Syntax leads to the roles of the language directly, and a written name goes the ordinary way. In a file with a class `int32`, the brackets in `int32[3]` still make an array, and its elements are the class of the file. A message says "built-in `Task`" where a file has its own.

An import without an owner is LINK07 with the reason, for example "no installed library has `node:fs`".

**One name, several libraries.** Everyone can publish a library with any name, also with one that another library has. The project decides by installing one of them. So a library for .NET and one for Mojo can both be `acme`, and somebody else can replace either. The code that imports `acme` does not change.

**Where Tsonic packages come from.** On every target install Tsonic packages with npm. They carry `package.json`, `tsonic.json`, the sources, rules and native files, and the project files of the platforms they use. One archive covers every target listed in its settings. The real folder, npm name and version identify the installation. Native dependencies remain in the platform manifests. The `name` in `tsonic.json` determines which imports it covers.

**Installed packages on C#.** Resolve Tsonic sources before CLR namespace lookup. Verify current compile inputs and their separate runtime identities. The C# writer defines project references and lookup of restored assets.

**Installed packages on Rust.** For a native crate in an npm package, the caller adds its local path to `Cargo.toml`. The native library names `src/native.rs` as its crate root. Read names, versions, features and paths with locked offline `cargo metadata` when needed. Pure Tsonic sources need no crate or Rustdoc.

**Direct dependencies.** The shared command reads `dependencies`, `optionalDependencies` and `peerDependencies` of the requesting package, plus `devDependencies` for the project itself. For each name, take its first installation under `node_modules` in that folder or its ancestors. Use the real folder and its package name and version. A hoisted library still needs a direct dependency. A package without `tsonic.json` supplies no Tsonic modules.

**Installed packages on Mojo.** Pixi supplies Mojo and its native libraries. A Tsonic library names its native dependencies in its own `pixi.toml`. The target checks the installed versions in the application environment for all reached libraries and reports missing or incompatible packages together, with one `pixi add` command. Mojo reads the native files in their installed npm folders through the relative links of [part 21](../../../../../cli/command/design/21-command.md#5-what-a-target-gives). Read an imported platform module’s types with `mojo doc`.

**Installed packages on JavaScript.** The JavaScript backend reads the types of an installed npm package. A program can import the package directly. It can use every declaration that the reader can express in Tsonic. At the use of a declaration it cannot express, the compiler reports `LINK10` with the reason. A native file can wrap that operation. The name `fs` asks for the platform module. The name `node:fs` asks for a Tsonic library that supplies `node:`, normally `@tsonic/node-js`. The same distinction holds for all `node:` names.

No particular package is promised to work. What a package does when loaded or called is outside the guarantees of the language ([part 14, section 12](14-descriptions.md#12-loading-errors-and-measurements)).

**No library is special.** Those that we write follow the same rules and have no other rights. A target contains no library of its own ([part 16](16-our-libraries.md)). Declare Tsonic dependencies in `package.json`.

## 7. Collecting

**Relative native imports.** Normalize the explicit path against the directory of the physical importer inside the same source root. Reject a path leaving that root, including through a link. Key the request by installation and normalized root-relative path with its extension. Different spellings of the same path share one request. The same relative spelling in two directories can denote two files. Complete source selection and the system choice below before opening any requested native file. An unused import under a fixed system choice cannot require the file, its declarations or its tools. Report a missing active file at the import. A present JavaScript file without its declarations cannot fall back to Tsonic source.

**System choice.** A library may give an ordinary zero-input Boolean declaration the [runtime role](16-our-libraries.md#5-common-source) `target.linux`. Import it by the ordinary rules. For a system-specific build the constant is true for Linux and false for macOS. Use the selected target system, never the operating system of the compiling process. Check the declaration before relying on its result. No identifier is reserved.

For an `if` with a known system condition, determine active uses before asking for target names and members. A named import alone does not ask the target for the named operation. Resolve every active use, including an explicit re-export, normally. Keep source module discovery and syntax checking. A local function with the same spelling and a runtime condition receive the ordinary checks of both arms.

Portable output supports both systems. Check each arm for its applicable systems and retain the runtime system decision. Prevent eager loading of a missing native symbol on an inapplicable system. A compile-time use with different answers requires separate specialization for the two cases. If the target cannot represent both, diagnose the affected use instead of choosing the build machine's answer.

**The last question before native descriptions.** Collect the source
graph, including all named imports, re-exports and inline directives.
Make a single prebinding pass over the resolved source headers, before
opening the first native file. Bind the canonical directive and admit
the selected-system contract by the same validator used by part 14.
Use a supplied native fact only if already available and consistent.
Never request an inactive symbol to establish the condition. Retain the
admitted declaration id and system mask for final binding. Refuse a
later inconsistent description. A source-only directive works without a
reader having guessed its role. Unknown edges remain active.

`activeModules(project, linux)` returns the remaining `wantedModules`
with the union of actual requests for the selected system. Apply its
mask to namespace members, individual exports and branches inside
unused functions. A name used only on an excluded path needs no native
description. A genuinely unused native import with no restricting
path is still checked. A second active use, re-export, type dependency
or request from another module wins over a discarded use. A missing
active file or symbol gives the ordinary diagnostic before selection.

Resolve the role by its named item in the actual source instance and the declaration it identifies. A direct call must have no explicit type arguments or inputs and denote the unique declared Boolean operation. Follow named imports with their local aliases and respect shadowing. Do not specialize a competing or unresolved binding. Still check the declaration and its complete rules through part 14. Every selected occurrence has the same Boolean value for this program. For a direct test, including logical negation, keep the chosen statement in its scope. Keep the original diagnostic spans and all syntax findings. Exclude the other arm from use, member and binding requests together. Keep ordinary Tsonic imports and every explicit re-export. Rebuild the outstanding name and member sets once from the selected program. An import needed by more than one file remains active if any file needs it.

Apply the same system choice to a native source import. For example, an import of `kevent` used only by a Darwin branch does not open the Darwin file on Linux. Keep an explicit re-export or another active use. Collect the active names of one file together.

For `if (thread && !linux()) darwin()`, Linux must still evaluate the left operand once and then skip the body. The same holds for a left operand with a call, move or failure. Short-circuit from a fixed left test before requesting any names used only on the right. Preserve an unknown test when a fixed right operand determines the arm. Only a selected unconditional return or throw can discard the remaining statements of its block by this rule. For example, `if (linux()) throw new Error("Darwin only")` leaves the subsequent Darwin call out of a Linux build. Do not drop the guard or change how surrounding cleanup runs.

A stage before the check. The compiler says what it needs, and the caller supplies it.

    1. sources -> wanted -> files, Tsonic packages -> wanted -> ... until only names of the target are left
    2. all of these at once -> the target -> descriptions
    3. check

    export class WantedRow {
        readonly instance: string;      // the package that asks
        readonly module: string;        // the first module that asks
        readonly start: uint32;         // the import in it
        readonly end: uint32;
        readonly specifier: string;
        readonly path: string | null;   // the logical path, or null for a library name
        readonly names: List<string>;   // the exports that are used, sorted
    }

    export class Wanted { readonly state: CollectingState; readonly rows: List<WantedRow>; }

    export function wantedModules(project: mut<SourceProject>): Wanted;
    export function spelledMembers(project: mut<SourceProject>): List<string>;
    export function answerMissing(project: mut<SourceProject>, instance: string, path: string): void;
    export function answerUnknown(project: mut<SourceProject>, instance: string, specifier: string, reason: string): void;
    export function answerSeveral(project: mut<SourceProject>, instance: string, specifier: string, reason: string): void;

- `wantedModules` parses only modules that were added since the last call and keeps the result for the check. No source is parsed twice.
- A path is one row for its package and its logical path, wherever it is imported. The rows have the order of the modules and of the imports in them. The same project gives the same rows.
- For `import * as n` the names are those that stand behind `n.`. The names of all modules that use a library are put together, also through re-exports, until nothing is added. Every place of use is kept for messages.
- `spelledMembers` gives every name that stands behind a point anywhere in the sources, once and sorted. A member that is not in this list cannot be used by the program. So a target describes only members with these names, and a type with 700 members becomes one with a few. The list is known when step 1 ends, so one question to the target is enough. What is described without being spelled is in part 14, section 2.
- The caller answers with `addModule`, `mapModule` and the functions of part 14, with `answerMissing` for a path or with `answerUnknown` or `answerSeveral` for a library name. The keys, the states and the order are in [the interface](11-interface.md). The compiler reads no file and calls no function of the caller.
- The [first description](11-interface.md#with-parts-13-and-14) closes collection of source files. An open path at that boundary is IN10. A path explicitly answered as missing before that boundary remains LINK01.
- Before that boundary, `checkSource` on a project with open requests reports them as LINK01 or LINK07, unless a source has a finding of its own. Then the caller could not answer everything, and only the finding of the source is reported. What the caller has answered with `answerMissing`, `answerUnknown` or `answerSeveral` is always reported.
- **Names of a request are not findings.** They can contain more than the program uses: a name behind a local `n` that hides a module, or a candidate for an ambient module. The compiler keeps for itself why each name was asked for. The check decides from the sources: a name in an import that the module does not have is LINK03, also if an ambient module has it; a candidate that no ambient module has is reported once, at its use, as an unknown name; a candidate alone loads nothing.

**Inside.** One stage does this for every project, also if the caller never asks for `wantedModules`:

1. *Admission* checks new rows of the caller and adds them to the catalog, the paths and the answers. A row is checked once. After the first `wantedModules`, roots and limits are fixed.
2. *Closure* parses what is reached and not parsed yet, and connects each import with its module. An import without an answer stays open and is tried again after the next admission.
3. At the end the files are put in the order of their keys, and files for all targets that are not in force stand behind all others. So the modules of the program, their declarations and their constants have the numbers that they would have without them. So nothing after this stage depends on the order of the answers. Totals of work and nodes do not depend on it either. If a limit is exhausted, the place that is named follows the order in which the sources came.

## 8. Building

The user installs Tsonic packages through npm and prepares the platform dependencies below. Under the [second condition](../../HLD.md#second-condition-the-tools-of-the-platform-build), `tsonic build` writes files and prints the next command. The user invokes the platform tool independently.

| Target | Before: install libraries | 1. `tsonic-<target> build` writes | 2. The tool of the platform |
| --- | --- | --- | --- |
| js | `npm install` | modules in `out/js` | none, Node runs them |
| csharp | `npm install` and `dotnet restore` | C# source files in `out/csharp` | `dotnet publish` with NativeAOT for an application or `dotnet build` for a managed library |
| mojo | `npm install` and `pixi install` | Mojo modules in `out/mojo` | `mojo build` |
| rust | `npm install` and `cargo fetch` | modules in `out/rust` named as the program or library by the root `Cargo.toml` | `cargo build` |
| Rule | |
| --- | --- |
| B1 | No Tsonic command emits a platform project file. No Tsonic command initializes, restores, builds, publishes or runs a platform project or forwards options to its tools. Both `check` and `build` inspect installed dependencies and imported declarations. Inspect imported native source declarations during collection. Link reached implementations in `emit`. A library without entries skips `emit`. Type inspection alone may use the C# compiler, `mojo doc`, locked offline `cargo metadata` or `rustdoc` under [part 14](14-descriptions.md). |
| B2 | Native files stay in place for step 2 and any inspection under B1. They are not copied or changed. The output refers to them. |
| B3 | Settings of a platform stay in its project file. There is no field in `tsonic.json` for them. |
| B4 | The output is complete: step 2 needs no part of Tsonic except the runtime that the output refers to. |
| B5 | What the check accepted, step 2 has to accept, if the native files of the project are correct and step 2 uses the libraries and options of step 1. Otherwise an error in a file of the output is a defect of the backend or of a description. |
| B6 | For JavaScript, `package.json` and `node_modules` stand in the root beside `tsonic.json`. The output in `out/js` and the native files belong to that one package, so an import of a library is found from there. No folder below the root has a `package.json`. |
| B7 | A build for one target reads no project file of another target and needs none of its tools. It checks the package for this target only. Whether all targets of P1 fit is the result of one build for each. |
| B8 | The user supplies the SDK project and restored dependencies. Inspect current metadata of imported assemblies. Compile local C# and generated sources together without requiring a prebuilt local assembly. Diagnose missing restore data and missing or stale assemblies with the affected input and corrective command specified by the C# writer in chapter 07. The manifest records the identity and digest of every checked reference. |
| B9 | For JavaScript, the output imports a native file of the package itself by its path from the output. A native file of an installed library is imported by the name of its npm package and its path in it: `@tsonic/node-js/src/process.js`. So the output finds it wherever npm has put the library, also when the program is installed as a package of its own. The build asks Node for exactly this text from the folder of the output, with the lookup of an `import` and its default conditions, and compares the real paths. Types beside the file and the options of the process that builds have no influence, and no code of a package runs. If Node finds another file or none, because the library lies inside of another library or its `exports` leave the file out or lead elsewhere, the path is used. Such an output works where it was built. |

**The compiler on each platform.** Each backend combines the same frontend and commands with one code generator and a reader for its platform. A build for several targets invokes the backends separately. The [npm installation section](../../../../../cli/command/design/21-command.md#12-installation-with-npm) defines package names, platform selection, the order of calls and error handling. `tsonic build` takes its targets from the project.

For .NET the user creates the application or library project and includes the generated `.cs` files. Local native files belong to the same project. The user adds references to native package projects by path. Tsonic emits no SDK files.

## 9. Files

**compilers/shared/src**, relative to `src`:

| File | Owns | Excludes |
| --- | --- | --- |
| project/project | the project of a caller: its rows and the state of collecting | checking a row |
| project/collection | the stage: admission, closure, state, the outcome that it ends with | the names of a request |
| project/system | select the checked source query and active conditional uses before native descriptions | reading the host OS or describing a native member |
| project/wanted | requests: modules that are missing, with the names used; candidates for ambient modules; spelled members | finding them |
| project/places | the place of a finding, in a source or in the settings of a package | the text of the settings |
| names/modules/namespaces | `import * as`: names behind a point, and what is wrong with one that the module does not give | a value for a module |
| names/bindings/ambient | the ambient modules of each package, and what one can offer for a name | looking into a module |
| names/modules/ambient-names | a name that a file and its explicit imports do not explain | the order of the look-up |
| names/declarations/outline | which imports of a file for all targets a header uses | resolving a name |
| signatures/relations/portable | Check every common export for a portable signature | Choosing replacements |
| signatures/relations/form | compares a file of a target with the file for all targets | choosing the file, values |
| signatures/relations/counterpart | compare types using the binding correspondence | pairing names |
| program/evaluation/fixed-values | whether two computed constants are the same | computing them |

In the tree `n.File` in the place of a type or after `new` is one name with a point, because nothing else can stand there. `n.read` in an expression stays a member, because a local `n` can hide the module. `names` decides and records at the member which declaration it denotes. The later stages ask one function of `Bindings` whether a node is a name, and do not look at the form.

`names/modules/relative` takes paths with both endings and without one. `project/input` admits rows in several steps, and `source/catalog` finds a module by its key without a sorted list. `names/modules/paths` has an address for each path and library name, with its answer. `names/modules/discovery` finds the reached modules and can go on after new ones. `names/bindings/closure` holds only its result.

Every key of an external declaration contains the package, because two packages can have a module of the same name.

**cli/command/src.** The command line of every backend, written in Tsonic. It uses our libraries `node:` and `js:` and nothing else, so it can be compiled for every platform that has them. Nothing in `src` imports it.

The files stand in the folder `command`, beside `src` and not in it. [Part 21](../../../../../cli/command/design/21-command.md) has their list, the commands `new`, `help`, `check` and `build`, the interface of a target, exit codes and messages.

What stays in a backend: its settings, reading its libraries, the runtime, what its output has to fulfil, and starting it. For JavaScript a small entry gives `command` the arguments and the files of the computer. There is one way through `command` and no second search for modules.

**compilers/shared/src/platform**: the frontend needs a few things that a language of a platform has to supply: lists, text, UTF-8, wide numbers and the bits of a float. `platform/catalog` has the declarations of these 11 modules with all their rules in one list in Tsonic. The code for a target is in the repository of its backend. The build of that backend puts the list and the code together into one private part of the compiler, with the place where each file came from. This part needs no library, no command line and no finished compiler. It is not found by name and no program can import it. The list with its loans and owners is the first test that a native file can say everything that the compiler relies on. The released compiler that builds the first generation keeps its own form of input.

**tsonic/launcher.** [Part 21](../../../../../cli/command/design/21-command.md#12-installation-with-npm) specifies command selection, packaging and local installation.

| File | Owns | Excludes |
| --- | --- | --- |
| `cli/launcher/src/start.mjs` | help, version and target selection for `new`, `help`, `check` and `build` | package search |
| `cli/launcher/src/settings.mjs` | bounded reader for the target names, order and positions in `tsonic.json` | checking backend settings |
| `cli/launcher/src/program.mjs` | the target and platform tables, installed packages, executable selection, child process, signals and exit status | target settings |
| `tools/release/src/release.mjs` | prepare backend and binary manifests, pack local test packages, include and verify runtime libraries and notices | publication |
| `tools/release/src/archives.mjs` | stage native installations and library sources, run editor declaration generation, verify local archives against npm inventories and combine matching host sets | building compilers and publishing packages |
| `tests/release/starter.mjs` | install local archives offline, verify host selection and installed files, check the new project and its setup instructions | platform build and publication |
| `cli/launcher/test/launcher.test.mjs` | Check installed selection, settings and release packages | Publishing |
| `cli/launcher/types/index.d.ts` | language declarations for editors | executing the compiler |
| `cli/launcher/package.json`, `cli/launcher/README.md`, `cli/launcher/LICENSE` | the package | |
| `cli/launcher/readmes/javascript/backend.md`, `cli/launcher/readmes/mojo/backend.md` | installation and use of the JavaScript and Mojo packages | |
| `cli/launcher/readmes/csharp/backend.md`, `cli/launcher/readmes/rust/backend.md` | installation and use of the C# and Rust packages | |
| `cli/launcher/readmes/csharp/linux-x64.md`, `cli/launcher/readmes/csharp/darwin-arm64.md` | C# command packages | |
| `cli/launcher/readmes/rust/linux-x64.md`, `cli/launcher/readmes/rust/darwin-arm64.md` | Rust command packages | |
| `cli/launcher/readmes/javascript/linux-x64.md`, `cli/launcher/readmes/javascript/darwin-arm64.md` | JavaScript command packages and notices | |
| `cli/launcher/readmes/mojo/linux-x64.md`, `cli/launcher/readmes/mojo/darwin-arm64.md` | Mojo command packages and notices | |

`cli/launcher/test/launcher.test.mjs` packs the launcher and installs local backend and executable packages. It exercises both forms of settings, ordering, detection of absent or mismatched packages before the first command starts, forwarding of arguments, environment, streams, signals and exit status, and host selection.

**A backend** adds a folder `libraries` beside `src`: `describe` and the readers for its platform. It imports nothing from `src`, and `src` nothing from it. A reader runs on its own platform and may use its tools: the reader for npm uses the compiler of TypeScript. That part is a native file in the sense of section 4. The reader for .NET reads the metadata itself and is written in Tsonic, so that one program runs on Node and as a native program. What it finds becomes a description in Tsonic code: `packages` finds a library, `forms` translates, `links` makes the links.

**Tests that keep it generic:**
1. `compilers/shared/src` and `cli/command/src` make no decision by the name of a library, the prefix of a platform or a target, and import only from a list of allowed modules. The architecture test checks imports and comparisons.
2. The tests of this part and of part 14 use an invented target and invented libraries. They run without a backend.
3. A project with only `tsonic.json` and an invented target is built, with a computer that records every file and program that is asked for: two versions of a library, two names for one, and a message with characters outside ASCII. Nothing of Node is asked for. When a native version exists, the same test runs without Node on the computer.
4. Two invented libraries for two targets with the same name `x:` are used by one program, and each can be replaced by a third one without a change in the program.

## 10. Codes and choices

| Code | Rule |
| --- | --- |
| LINK07 | no package and no library of the target has this name |
| LINK08 | the file of the target does not have the form of the module for all targets |
| LINK09 | a module for one target is imported by a module for all targets |

**Tried with prototypes:** a project and a library with files for two targets; the layout of section 3 with five tools; library names of npm, .NET, Rust and Mojo as texts; described modules in memory with classes, methods and constructors; a handle held by two library objects and one object of the program; C# and CIL in one NativeAOT program. The second target was a stand-in that ran on JavaScript.

**Choices:** one compiler per target, with a common launcher and separate tools for building the generated code; files of a target beside each other is the default and can be changed; a build has two compiles, and Tsonic does only the first.

The settings are in `tsonic.json`; Tsonic packages come from npm on every target; a program can import a platform library or package directly and use a native wrapper where needed. What either does while loaded or called is outside the promises of the language ([part 14](14-descriptions.md), section 12); language names have homes in `lang:` modules; there is no standard library, only `node:` and `js:` as ordinary libraries; each package chooses its automatic imports; a closed type for unknown values ([part 15](15-iteration-and-async.md), section 6).

A target accepts every form of name that is natural on its platform (N4), except those of [section 6](#6-finding-a-library-name) that a library of ours covers.

The three steps of section 6 are the common mechanism, and every target accepts names such as `x:y` beside its own forms; a shared library can implement its declarations in each native language; our libraries are ordinary ones that anybody can replace; `./a/b` without an ending.

A package can vary a Tsonic implementation per target while keeping one checked module identity and public form. A selected implementation may import a native file under P6.

## 11. The first build

The compiler 0.2.0 that is released builds the first generation, and it does not know the new form. So the source of the frontend and of the backend keeps to what both compilers read, until the next release takes the place of 0.2.0:

1. The self-building subset takes its names through `platform/core` so the seed and the compiler can resolve the same source.
2. For 0.2.0, `platform/core` passes on the modules that 0.2.0 has for them. For the new compiler it is a module that passes the names on. Both come from one list. There is no rule for it in the compiler.
3. What 0.2.0 does not compile can use everything at once: the command line, our libraries, the reader for npm and Tsumo.
4. The old compiler builds the frontend and the backend without the command line. These build the command line. The result builds everything again, and the last two results must be equal. No step needs a part that is built later. This is done at every checkpoint, not only at the end.
