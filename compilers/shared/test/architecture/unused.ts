import ts from "typescript";

function isPrivate(member: ts.ClassElement): boolean {
    return (
        ts.canHaveModifiers(member) &&
        (ts.getModifiers(member) ?? []).some(row => row.kind === ts.SyntaxKind.PrivateKeyword)
    );
}

// The private members of a file that no `x.name` in it selects. TypeScript cannot answer this, because it does not know
// the type of a receiver `this: mut<A>`.
function members(tree: ts.SourceFile): ts.Identifier[] {
    const declared: ts.Identifier[] = [];
    const selected = new Set<string>();
    function visit(node: ts.Node): void {
        if (ts.isPropertyAccessExpression(node) && !assigned(node)) {
            selected.add(node.name.text);
        }
        if (ts.isClassElement(node) && isPrivate(node) && node.name && ts.isIdentifier(node.name)) {
            declared.push(node.name);
        }
        ts.forEachChild(node, visit);
    }
    visit(tree);
    return declared.filter(name => !selected.has(name.text));
}

// `this.x = value` alone does not use a field.
function assigned(node: ts.PropertyAccessExpression): boolean {
    const parent = node.parent;
    return (
        ts.isBinaryExpression(parent) && parent.left === node && parent.operatorToken.kind === ts.SyntaxKind.EqualsToken
    );
}

// Imports, locals and private members without a use: their file, line and name. Each file is read by itself.
// A parameter is not reported, because an interface can ask for it.
export function unused(files: ReadonlyMap<string, string>): string[] {
    const options: ts.CompilerOptions = {
        noLib: true,
        noResolve: true,
        noUnusedLocals: true,
        noEmit: true,
        types: [],
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ESNext,
    };
    const host: ts.CompilerHost = {
        getSourceFile: (name, target) => {
            const text = files.get(name);
            return text === undefined ? undefined : ts.createSourceFile(name, text, target, true);
        },
        getDefaultLibFileName: () => "",
        writeFile: () => {
            throw new Error("The check writes nothing");
        },
        getCurrentDirectory: () => "",
        getCanonicalFileName: name => name,
        useCaseSensitiveFileNames: () => true,
        getNewLine: () => "\n",
        fileExists: name => files.has(name),
        readFile: name => files.get(name),
    };
    const program = ts.createProgram([...files.keys()], options, host);
    const codes = new Set([6133, 6138, 6192, 6196, 6198, 6199]);
    const found: string[] = [];
    for (const tree of program.getSourceFiles()) {
        const add = (start: number, text: string): void => {
            found.push(tree.fileName + ":" + (tree.getLineAndCharacterOfPosition(start).line + 1) + " " + text);
        };
        const inside = new Set<number>();
        for (const statement of tree.statements) {
            if (!ts.isClassDeclaration(statement)) {
                continue;
            }
            for (const member of statement.members) {
                if (member.name) {
                    inside.add(member.name.getStart(tree));
                }
            }
        }
        for (const name of members(tree)) {
            add(name.getStart(tree), "'" + name.text + "' is a private member without a use");
        }
        for (const row of program.getSemanticDiagnostics(tree)) {
            if (!codes.has(row.code) || row.start === undefined || inside.has(row.start)) {
                continue;
            }
            add(row.start, ts.flattenDiagnosticMessageText(row.messageText, " "));
        }
    }
    return found;
}
