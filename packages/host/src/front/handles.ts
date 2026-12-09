import type { CheckedSourceProgram, CompilerExtension, Node, ProviderDeclarationModel, SourceDeclarationProvider, SourceFile, SourceImportPreparation, SourceSemanticsModule } from "@tsonic/tsts";
import type { Diagnostic } from "../diag/contract.js";
import { throwInvariant } from "../diag/index.js";
import type { ModuleId, NodeId, PackageId } from "../ids/contract.js";
import type { ExcludedExpressionForm } from "../ir-hir/contract.js";
import type { PlatformLayout } from "../ir-types/contract.js";
import type { ExtensionReference, ExtensionReferenceEntry, NativeNominalHoldingOf, NativeResultLocationOf, PackageLibraryData, ProjectSnapshot, SourceDeclarationPolicy } from "../snapshot/contract.js";
import type { ProgramModule, ProgramModuleSet } from "./program-data.js";

export interface OpenedFile {
  readonly file: SourceFile;
  readonly origin: ProgramModule;
  readonly text: string;
  readonly displacement: number;
  readonly providerModel: ProviderDeclarationModel | null;
  readonly nominalHoldingOf?: NativeNominalHoldingOf | undefined;
  readonly resultLocationOf?: NativeResultLocationOf | undefined;
  readonly platformLayouts: ReadonlyMap<string, PlatformLayout> | null;
  readonly bundledLibrary: boolean;
}

/** One file's numbering: its nodes in identity order (preorder) and each node's identity. */
export interface FileNumbering {
  readonly nodes: readonly Node[];
  readonly ids: ReadonlyMap<Node, NodeId>;
  readonly parents: ReadonlyMap<Node, NodeId | null>;
  readonly excluded: ReadonlyMap<Node, ExcludedExpressionForm> | null;
}

/** A file's numbering, or the resource refusal that stopped it before any node was captured; the limits it was made under. */
export interface FileSyntaxEntry {
  readonly limits: { readonly maximumSyntaxDepth: number; readonly maximumCapturedNodesPerModule: number };
  readonly outcome: { readonly kind: "numbered"; readonly numbering: FileNumbering } | { readonly kind: "refused"; readonly diagnostic: Diagnostic };
}

export interface ProviderRegistration {
  readonly reference: ExtensionReference;
  readonly provider: SourceDeclarationProvider;
  readonly nominalHoldingOf: NativeNominalHoldingOf | undefined;
  readonly resultLocationOf: NativeResultLocationOf | undefined;
}

export interface SessionInputs {
  readonly currentDirectory: string;
  readonly useCaseSensitiveFileNames: boolean;
  readonly files: ReadonlyMap<string, string>;
  readonly rootFiles: readonly string[];
  readonly selectedLibraries: ReadonlyMap<string, string>;
  readonly installedDeclarations: SourceDeclarationPolicy["installedDeclarations"];
  readonly options: Readonly<Record<string, boolean | string | readonly string[]>>;
  readonly modules: ReadonlyMap<string, ModuleId>;
  readonly packageNames: ReadonlyMap<PackageId, string | null>;
}

interface PreparationState {
  readonly inputs: SessionInputs;
  readonly report: SourceImportPreparation;
}

export class CompilerPreparation {
  readonly #state: PreparationState;

  private constructor(state: PreparationState) { this.#state = state; }

  static issue(inputs: SessionInputs, report: SourceImportPreparation): CompilerPreparation {
    return new CompilerPreparation({ inputs, report });
  }

  static state(receipt: CompilerPreparation): PreparationState | null {
    return typeof receipt === "object" && receipt !== null && #state in receipt ? receipt.#state : null;
  }
}

/**
 * The ordered loaded registrations of one analysis, in the form a compiler session takes them, and the declaration
 * provider registrations indexed by provider identity for the join of a session document to its registration.
 */
export class ExtensionTable {
  private readonly entryRows: readonly ExtensionReferenceEntry[];
  private readonly sessionExtensions: readonly CompilerExtension[];
  private readonly providerRows: ReadonlyMap<string, ProviderRegistration>;
  private readonly semanticsRows: readonly SourceSemanticsModule[];

  private constructor(entries: readonly ExtensionReferenceEntry[], extensions: readonly CompilerExtension[],
    providers: ReadonlyMap<string, ProviderRegistration>, semantics: readonly SourceSemanticsModule[]) {
    this.entryRows = entries;
    this.sessionExtensions = extensions;
    this.providerRows = providers;
    this.semanticsRows = semantics;
  }

  static create(entries: readonly ExtensionReferenceEntry[], extensions: readonly CompilerExtension[],
    providers: ReadonlyMap<string, ProviderRegistration>, semantics: readonly SourceSemanticsModule[]): ExtensionTable {
    return new ExtensionTable(entries, extensions, providers, semantics);
  }
  /** The loaded semantics modules, in registration order: the selected module inventory of core markers. */
  static semantics(table: ExtensionTable): readonly SourceSemanticsModule[] { return table.semanticsRows; }
  static entries(table: ExtensionTable): readonly ExtensionReferenceEntry[] { return table.entryRows; }
  static extensions(table: ExtensionTable): readonly CompilerExtension[] { return table.sessionExtensions; }
  static providers(table: ExtensionTable): ReadonlyMap<string, ProviderRegistration> { return table.providerRows; }
}

/** One checked program of the SDK with what its capture reads from the snapshot it was opened on. */
export class OpenedProgram {
  private readonly checkedProgram: CheckedSourceProgram;
  private readonly extensionTable: ExtensionTable;
  private readonly fileByPath = new Map<string, OpenedFile>();
  private readonly fileByModule = new Map<ModuleId, OpenedFile>();
  private readonly moduleRows: ProgramModuleSet;
  private readonly roleRows: readonly PackageLibraryData[];
  private readonly contributionRows: ProjectSnapshot["contributions"];
  private readonly nativeArrayIteration: ProjectSnapshot["nativeFacts"]["arrayIteration"];
  private readonly nativeStringIteration: ProjectSnapshot["nativeFacts"]["stringIteration"];
  private readonly syntaxRows = new Map<string, FileSyntaxEntry>();

  private constructor(checked: CheckedSourceProgram, table: ExtensionTable, files: readonly Omit<OpenedFile, "displacement">[], libraryData: readonly PackageLibraryData[],
    contributions: ProjectSnapshot["contributions"], arrayIteration: ProjectSnapshot["nativeFacts"]["arrayIteration"],
    stringIteration: ProjectSnapshot["nativeFacts"]["stringIteration"]) {
    this.checkedProgram = checked;
    this.extensionTable = table;
    for (const entry of files) {
      const delivered = checked.ast.getSourceText(entry.file);
      const displacement = entry.text.length - delivered.length;
      if (displacement < 0 || entry.text.slice(displacement) !== delivered)
        throwInvariant({ owner: "front", query: null, origin: null, message: "The checker's text of a module does not join its captured text." });
      const admitted: OpenedFile = { ...entry, displacement };
      const module = entry.origin.kind === "snapshot" ? entry.origin.module : entry.origin.document.module;
      this.fileByPath.set(checked.ast.getFileName(entry.file), admitted);
      this.fileByModule.set(module, admitted);
    }
    this.moduleRows = { modules: files.map(entry => entry.origin) };
    this.roleRows = libraryData;
    this.contributionRows = contributions;
    this.nativeArrayIteration = arrayIteration;
    this.nativeStringIteration = stringIteration;
  }

  static create(checked: CheckedSourceProgram, table: ExtensionTable, files: readonly Omit<OpenedFile, "displacement">[], libraryData: readonly PackageLibraryData[],
    contributions: ProjectSnapshot["contributions"], arrayIteration: ProjectSnapshot["nativeFacts"]["arrayIteration"],
    stringIteration: ProjectSnapshot["nativeFacts"]["stringIteration"]): OpenedProgram {
    return new OpenedProgram(checked, table, files, libraryData, contributions, arrayIteration, stringIteration);
  }
  static arrayIteration(program: OpenedProgram): ProjectSnapshot["nativeFacts"]["arrayIteration"] { return program.nativeArrayIteration; }
  static stringIteration(program: OpenedProgram): ProjectSnapshot["nativeFacts"]["stringIteration"] { return program.nativeStringIteration; }
  /** The snapshot's library data: the closed inventory of library roles of the packages it captured. */
  static libraryData(program: OpenedProgram): readonly PackageLibraryData[] { return program.roleRows; }
  /** The snapshot's source contributions (safety providers, semantics modules, declaration providers). */
  static contributions(program: OpenedProgram): ProjectSnapshot["contributions"] { return program.contributionRows; }
  static checked(program: OpenedProgram): CheckedSourceProgram { return program.checkedProgram; }
  static table(program: OpenedProgram): ExtensionTable { return program.extensionTable; }
  static modules(program: OpenedProgram): ProgramModuleSet { return program.moduleRows; }
  static file(program: OpenedProgram, module: ModuleId): OpenedFile | undefined { return program.fileByModule.get(module); }
  static moduleAt(program: OpenedProgram, path: string): ModuleId | undefined {
    const entry = program.fileByPath.get(path);
    if (entry === undefined) return undefined;
    return entry.origin.kind === "snapshot" ? entry.origin.module : entry.origin.document.module;
  }
  /** The numbering of each file captured so far, by path: made once per file of this program and kept with it. */
  static syntax(program: OpenedProgram): Map<string, FileSyntaxEntry> { return program.syntaxRows; }
}
