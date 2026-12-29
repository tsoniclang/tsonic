// Command-only SDK reader. No provider assembly is emitted or loaded.
using System;
using System.IO;
using System.Text.Json;
using System.Collections.Generic;
using System.Linq;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

internal sealed class Fields(SemanticModel model, int position)
{
    readonly List<(int Index, IMethodSymbol Method)> calls = new();

    static void Main(string[] paths)
    {
        if (paths is ["--identifiers"])
        {
            var chars = new char[char.MaxValue + 1];
            for (int i = 0; i < chars.Length; i++)
                chars[i] = SyntaxFacts.IsIdentifierStartCharacter((char)i) ? '1' :
                    SyntaxFacts.IsIdentifierPartCharacter((char)i) ? '2' : '0';
            Console.Write(chars);
            return;
        }
        var request = Console.In.ReadToEnd().Split('\0');
        if (paths is ["--sources"]) { Sources(request); return; }
        var projects = request[..^2].Select(text => new Scope(text)).ToArray();
        var references = Directory.GetFiles(paths[0], "*.dll")
            .Select(path => (MetadataReference)MetadataReference.CreateFromFile(path)).ToList();
        var app = projects[0];
        var owners = projects.SelectMany(scope => scope.Files.Select(path => (path, scope)))
            .ToLookup(pair => pair.path, pair => pair.scope, StringComparer.Ordinal);
        var inputs = paths.Skip(1).Select(path => {
            var source = File.ReadAllText(path);
            // A linked file is parsed once per project with that project's symbols.
            var trees = owners[path].DefaultIfEmpty(app).Select(owner => owner.Add(source, path)).ToArray();
            return trees[0];
        }).ToArray();
        app.Add(request[^2], "generated/Types0.cs");
        var query = app.Add("namespace Tsonic.Runtime; internal class __TsonicQueries { void Here() { } }", "");
        var program = app.Compile(projects.ToDictionary(scope => scope.Path), references);
        var site = query.GetRoot().DescendantNodes().OfType<BlockSyntax>().Single().OpenBraceToken.Span.End;
        var reader = new Fields(program.GetSemanticModel(query), site);
        var lines = request[^1].Split('\n', StringSplitOptions.RemoveEmptyEntries);
        var answers = new string[lines.Length];
        for (int i = 0; i < lines.Length; i++)
        {
            var row = lines[i].Split('\t');
            answers[i] = row[3] == "namespace" ? Namespace(inputs[int.Parse(row[0])], row[2]) : reader.Inspect(row, i);
        }
        reader.BindCalls(answers);
        foreach (var answer in answers) Console.WriteLine(answer);
    }

    static void Sources(string[] request)
    {
        using var graph = JsonDocument.Parse(request[0]);
        var projects = graph.RootElement.EnumerateArray().Select(p => new Scope(p.GetRawText())).ToArray();
        var scopes = projects.ToDictionary(p => p.Path);
        var app = projects[0];
        var imports = JsonSerializer.Deserialize<string[]>(request[1]).ToHashSet(StringComparer.Ordinal);
        var trees = new List<SyntaxTree>();
        var raw = new Dictionary<SyntaxTree, string>();
        foreach (var path in app.Files)
        {
            var bytes = File.ReadAllBytes(path);
            using var text = new StreamReader(new MemoryStream(bytes));
            var tree = app.Add(text.ReadToEnd(), path);
            trees.Add(tree);
            if (imports.Contains(path) && tree.GetRoot().DescendantTokens().Any(t => t.IsKind(SyntaxKind.UnsafeKeyword)))
                raw.Add(tree, Convert.ToHexStringLower(System.Security.Cryptography.SHA256.HashData(bytes)));
        }
        var refs = request.Skip(2).Select(path => (MetadataReference)MetadataReference.CreateFromFile(path)).ToList();
        var linked = new List<(Scope Owner, SyntaxTree Tree)>();
        foreach (var project in projects.Skip(1))
        {
            foreach (var path in project.Files)
            {
                linked.Add((project, project.Add(File.ReadAllText(path), path)));
            }
        }
        var program = app.Compile(scopes, refs);
        program = program.WithOptions(program.Options.WithDeterministic(true));
        CSharpCompilation isolated = null;
        string rawImage = "";
        string usings = "";
        if (raw.Count != 0)
        {
            isolated = program.WithReferences(refs).RemoveSyntaxTrees(trees.Where(t => !raw.ContainsKey(t)))
                .WithOptions(program.Options.WithAllowUnsafe(true));
            // The ordinary project still checks every SDK using. A directive that
            // needs an application type cannot be part of its own prerequisite.
            var model = isolated.GetSemanticModel(app.Usings);
            usings = string.Join("\n", app.Usings.GetCompilationUnitRoot().Usings
                .Where(u => model.GetSymbolInfo(u.NamespaceOrType).Symbol is INamespaceOrTypeSymbol and not IErrorTypeSymbol)
                .Select(u => u.ToString()));
            var hashes = raw.Values.ToList();
            if (usings.Length != 0)
                hashes.Add(Convert.ToHexStringLower(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(usings))));
            var stamp = System.Text.Encoding.UTF8.GetBytes(string.Join("\n", hashes));
            var name = "Tsonic.Raw." + Convert.ToHexStringLower(System.Security.Cryptography.SHA256.HashData(stamp));
            var directives = CSharpSyntaxTree.ParseText(usings, (CSharpParseOptions)app.Usings.Options, app.Usings.FilePath);
            isolated = isolated.ReplaceSyntaxTree(app.Usings, directives).WithAssemblyName(name);
            rawImage = Image(isolated, true);
            if (rawImage == null) return;
            program = program.RemoveSyntaxTrees(raw.Keys).AddReferences(isolated.ToMetadataReference());
        }
        var image = Image(program, false);
        if (image == null) return;
        var images = new List<string> { image };
        foreach (var project in projects.Skip(1))
        {
            var compilation = project.Compile(scopes, refs);
            var provider = Image(compilation.WithOptions(compilation.Options.WithDeterministic(true)), false);
            if (provider == null) return;
            images.Add(provider);
        }
        foreach (var entry in images) { Console.WriteLine(entry); }
        Console.WriteLine(rawImage);
        Console.WriteLine(JsonSerializer.Serialize(new { usings }));
        foreach (var tree in trees)
        {
            var selected = raw.TryGetValue(tree, out var digest) ? isolated : program;
            Exports(selected, tree, digest);
        }
        foreach (var (owner, tree) in linked)
        {
            Exports(owner.Compile(scopes, refs), tree, "");
        }
    }

    static void Exports(CSharpCompilation selected, SyntaxTree tree, string digest)
    {
        var model = selected.GetSemanticModel(tree);
        var types = tree.GetRoot().DescendantNodes(n => n is CompilationUnitSyntax or BaseNamespaceDeclarationSyntax or TypeDeclarationSyntax)
            .Where(n => n is BaseTypeDeclarationSyntax or DelegateDeclarationSyntax)
            .Select(node => model.GetDeclaredSymbol(node)).OfType<INamedTypeSymbol>();
        Console.WriteLine(digest + "\t" + string.Join("\t", types.Select(PublicName).Where(name => name != null).Distinct()));
    }

    static string Image(CSharpCompilation program, bool raw)
    {
        using var image = new MemoryStream();
        var result = program.Emit(Stream.Null, metadataPEStream: image,
            options: new Microsoft.CodeAnalysis.Emit.EmitOptions(includePrivateMembers: false));
        if (result.Success) return Convert.ToHexString(image.ToArray());
        Console.WriteLine("error");
        if (raw) Console.WriteLine("An isolated raw source cannot depend on types from the consuming application.");
        foreach (var error in result.Diagnostics.Where(d => d.Severity == DiagnosticSeverity.Error))
            Console.WriteLine(error);
        return null;
    }

    static string PublicName(INamedTypeSymbol type)
    {
        string name = type.MetadataName;
        while (true)
        {
            if (type.DeclaredAccessibility != Accessibility.Public) return null;
            if (type.ContainingType == null) break;
            type = type.ContainingType;
            name = type.MetadataName + "+" + name;
        }
        for (var ns = type.ContainingNamespace; !ns.IsGlobalNamespace; ns = ns.ContainingNamespace)
            name = ns.MetadataName + "." + name;
        return name;
    }

    sealed class Scope
    {
        readonly CSharpParseOptions options;
        readonly NullableContextOptions nullable;
        readonly bool overflow;
        readonly List<SyntaxTree> trees = new();
        public readonly string Path;
        readonly string assemblyName;
        public readonly string[] Files;
        public readonly SyntaxTree Usings;
        readonly string[] dependencies;
        readonly bool transitive;
        readonly HashSet<MetadataReference> closure = new();
        CSharpCompilation result;
        MetadataReference reference;
        bool active;

        public Scope(string evaluation)
        {
            using var document = JsonDocument.Parse(evaluation);
            var root = document.RootElement;
            var sdk = root.GetProperty("sdk");
            var properties = sdk.GetProperty("Properties");
            Enum.TryParse(Value(properties, "Nullable"), true, out nullable);
            bool.TryParse(Value(properties, "CheckForOverflowUnderflow"), out overflow);
            var items = sdk.GetProperty("Items");
            Path = root.GetProperty("path").GetString();
            var target = Value(properties, "TargetPath");
            assemblyName = System.IO.Path.GetFileNameWithoutExtension(string.IsNullOrEmpty(target) ? Path : target);
            Files = root.GetProperty("files").EnumerateArray().Select(x => x.GetString()).Distinct().ToArray();
            dependencies = root.GetProperty("references").EnumerateArray().Select(x => x.GetString()).ToArray();
            transitive = !Value(properties, "DisableTransitiveProjectReferences").Equals("true", StringComparison.OrdinalIgnoreCase);
            var flags = properties.GetProperty("DefineConstants").GetString()
                .Split(new[] { ';', ',', ' ', '\t', '\r', '\n' }, StringSplitOptions.RemoveEmptyEntries);
            var version = properties.GetProperty("LangVersion").GetString();
            if (!LanguageVersionFacts.TryParse(version, out var language))
                throw new InvalidDataException("Unknown C# language version " + version);
            options = new CSharpParseOptions(language, preprocessorSymbols: flags);
            var imports = items.GetProperty("Using").EnumerateArray()
                .OrderBy(row => IsStatic(row)).ThenBy(row => Value(row, "Alias")).ThenBy(row => Value(row, "Identity"))
                .Select(Import).Distinct();
            Usings = Add(string.Join("\n", imports), "GlobalUsings.g.cs");
        }

        static string Value(JsonElement row, string key) =>
            row.TryGetProperty(key, out var value) ? value.GetString() : "";

        static bool IsStatic(JsonElement row) =>
            Value(row, "Static").Equals("true", StringComparison.OrdinalIgnoreCase);

        static string Import(JsonElement row)
        {
            var name = Value(row, "Identity");
            var alias = Value(row, "Alias");
            var prefix = IsStatic(row) ? "static " : "";
            if (alias.Length != 0) prefix += alias + " = ";
            if (!name.Contains("::", StringComparison.Ordinal)) name = "global::" + name;
            return $"global using {prefix}{name};";
        }

        public SyntaxTree Add(string source, string path)
        {
            var tree = CSharpSyntaxTree.ParseText(source, options, path: path);
            trees.Add(tree);
            return tree;
        }

        public CSharpCompilation Compile(Dictionary<string, Scope> projects, List<MetadataReference> framework)
        {
            if (result != null) return result;
            if (active) throw new InvalidDataException("Circular ProjectReference at " + Path);
            active = true;
            foreach (var path in dependencies)
            {
                var dependency = projects[path];
                dependency.Compile(projects, framework);
                closure.Add(dependency.reference);
                if (transitive) closure.UnionWith(dependency.closure);
            }
            result = CSharpCompilation.Create(assemblyName, trees, framework.Concat(closure),
                new CSharpCompilationOptions(OutputKind.DynamicallyLinkedLibrary, checkOverflow: overflow, nullableContextOptions: nullable));
            reference = result.ToMetadataReference();
            active = false;
            return result;
        }
    }

    static string Namespace(SyntaxTree tree, string expected)
    {
        static string Spelling(NameSyntax name) => string.Concat(name.DescendantTokens().Select(t => t.ValueText));
        var root = tree.GetCompilationUnitRoot();
        if (root.Members.Count == 1 && root.Members[0] is FileScopedNamespaceDeclarationSyntax scope &&
            !scope.Name.ContainsDiagnostics && !scope.SemicolonToken.IsMissing &&
            Spelling(scope.Name) == Spelling(SyntaxFactory.ParseName(expected))) return "";
        return $"Use the file-scoped declaration namespace {expected}; before the provider types.";
    }

    ITypeSymbol Bind(string text)
    {
        if (text == "System.Void" || text == "void") return model.Compilation.GetSpecialType(SpecialType.System_Void);
        var syntax = SyntaxFactory.ParseTypeName(text.Replace("`1<", "<"));
        return model.GetSpeculativeTypeInfo(position, syntax, SpeculativeBindingOption.BindAsTypeOrNamespace).Type;
    }

    string Inspect(string[] row, int index)
    {
        if (row[3] is "static" or "instance" or "new") return Operation(row, index);
        return Compare(Bind(row[0]) as INamedTypeSymbol, row, Bind(row[2]));
    }

    static string Show(ITypeSymbol type)
    {
        if (type == null) return "unresolved type";
        var name = type.ToDisplayString(SymbolDisplayFormat.CSharpErrorMessageFormat);
        if (type.TypeKind == TypeKind.Error) return name + " (unresolved in " + type.ContainingNamespace + ")";
        return type.ContainingModule is { } module ? name + " [" + module.Name + "]" : name;
    }

    static bool Same(ITypeSymbol x, ITypeSymbol y)
    {
        if (x == null || y == null || x.TypeKind == TypeKind.Error || y.TypeKind == TypeKind.Error) return false;
        if (x is INamedTypeSymbol left && y is INamedTypeSymbol right && left.IsTupleType && right.IsTupleType)
            return left.TupleElements.Length == right.TupleElements.Length &&
                left.TupleElements.Zip(right.TupleElements).All(pair => Same(pair.First.Type, pair.Second.Type));
        return SymbolEqualityComparer.Default.Equals(x,y);
    }

    string Operation(string[] row, int index)
    {
        var create = row[3] == "new";
        var shared = row[3] == "static";
        var path = create ? null : SyntaxFactory.ParseName(row[1]);
        var ownerText = path is QualifiedNameSyntax qualified ? qualified.Left.ToString() : row[0];
        var owner = Bind(ownerText) as INamedTypeSymbol;
        if (owner == null || owner.TypeKind == TypeKind.Error) return "missing provider type " + ownerText;
        var method = path is QualifiedNameSyntax member ? member.Right : path as SimpleNameSyntax;
        var name = create ? ".ctor" : method.Identifier.ValueText;
        var arguments = method is GenericNameSyntax generic ?
            generic.TypeArgumentList.Arguments.Select(a => Bind(a.ToString())).ToArray() : Array.Empty<ITypeSymbol>();
        var candidates = create ? owner.InstanceConstructors : owner.GetMembers(name).OfType<IMethodSymbol>();
        int best = int.MaxValue;
        string error = null;
        foreach (var symbol in candidates)
        {
            if (symbol.IsStatic != shared || symbol.Arity != arguments.Length || symbol.DeclaredAccessibility != Accessibility.Public) continue;
            var selected = arguments.Length == 0 ? symbol : symbol.Construct(arguments);
            var (cost, issue) = Check(selected, row);
            if (cost == 0)
            {
                if (selected.IsGenericMethod || owner.IsGenericType) calls.Add((index, selected));
                return "";
            }
            if (cost >= best) continue;
            best = cost;
            error = issue;
        }
        if (error != null) return error;
        return $"missing public {(shared ? "static" : "instance")} member {ownerText}.{name}";
    }

    // Construct substitutes type arguments without testing the constraints.
    // Bind the selected calls together in one syntax tree. Never emit or run it.
    static string Call(IMethodSymbol method, int index)
    {
        static string Type(ITypeSymbol type) => type.ToDisplayString(SymbolDisplayFormat.FullyQualifiedFormat);
        var owner = Type(method.ContainingType);
        var inputs = method.Parameters.Select(p => $"{Type(p.Type)} p{p.Ordinal}");
        var values = method.Parameters.Select(p => (p.RefKind == RefKind.Ref ? "ref " : "") + $"p{p.Ordinal}");
        var generic = method.IsGenericMethod ? "<" + string.Join(",", method.TypeArguments.Select(Type)) + ">" : "";
        var target = method.MethodKind == MethodKind.Constructor ? "new " + owner :
            (method.IsStatic ? owner : $"default({owner})") + ".@" + method.Name + generic;
        return $"static void C{index}({string.Join(",",inputs)}) {{ {target}({string.Join(",",values)}); }}";
    }

    void BindCalls(string[] answers)
    {
        if (calls.Count == 0) return;
        var body = string.Join("\n", calls.Select(c => Call(c.Method, c.Index)));
        var source = $"namespace Tsonic.Runtime; internal class __TsonicQueries {{\n{body}\n}}";
        var tree = CSharpSyntaxTree.ParseText(source, (CSharpParseOptions)model.SyntaxTree.Options);
        var program = ((CSharpCompilation)model.Compilation).ReplaceSyntaxTree(model.SyntaxTree, tree);
        var result = program.GetSemanticModel(tree);
        foreach (var issue in result.GetDiagnostics())
        {
            if (issue.Severity != DiagnosticSeverity.Error) continue;
            int line = issue.Location.GetLineSpan().StartLinePosition.Line;
            if (line < 1 || line > calls.Count) throw new InvalidDataException(issue.ToString());
            int index = calls[line - 1].Index;
            if (answers[index].Length == 0) answers[index] = issue.Id + " " + issue.GetMessage().ReplaceLineEndings(" ");
        }
        var statements = tree.GetRoot().DescendantNodes().OfType<ExpressionStatementSyntax>().ToArray();
        if (statements.Length != calls.Count) throw new InvalidDataException("Incomplete closed call query");
        foreach (var (call, statement) in calls.Zip(statements))
        {
            if (answers[call.Index].Length != 0) continue;
            var bound = result.GetSymbolInfo(statement.Expression).Symbol;
            if (bound?.OriginalDefinition.ToDisplayString() != call.Method.OriginalDefinition.ToDisplayString())
                answers[call.Index] = "closed call does not bind to " + call.Method.ToDisplayString();
        }
    }

    (int, string) Check(IMethodSymbol method, string[] row)
    {
        int count = row.Length - 4;
        if (method.Parameters.Length != count)
            return (100000 + Math.Abs(method.Parameters.Length - count),
                $"expected {count} inputs, found {method.Parameters.Length}");
        int errors = 0;
        string issue = null;
        for (int i = 0; i < count; i++)
        {
            var input = method.Parameters[i];
            var expected = row[i + 4];
            var writable = expected.StartsWith("&", StringComparison.Ordinal);
            var mode = writable ? input.RefKind == RefKind.Ref : input.RefKind is RefKind.None or RefKind.In;
            if (expected == "function-pointer" && input.Type.TypeKind == TypeKind.FunctionPointer && mode) continue;
            var types = expected.TrimStart('&').Split('|').Select(Bind).ToArray();
            if (mode && types.Any(t => Same(t, input.Type))) continue;
            string need = string.Join(" or ", types.Select(Show));
            var prefix = input.RefKind switch { RefKind.Ref => "ref ", RefKind.Out => "out ", _ => "" };
            issue ??= $"input {i + 1} ({input.Name}) expected {(writable ? "ref " : "")}{need}, found {prefix}{Show(input.Type)}";
            errors++;
        }
        var result = row[3] == "new" ? method.ContainingType : method.ReturnType;
        var target = Bind(row[2]);
        if (!Same(target, result) || method.ReturnsByRef || method.ReturnsByRefReadonly)
        {
            string prefix = method.ReturnsByRef ? "ref " : method.ReturnsByRefReadonly ? "ref readonly " : "";
            issue ??= $"result expected {Show(target)}, found {prefix}{Show(result)}";
            errors++;
        }
        return (errors, issue);
    }

    static string Compare(INamedTypeSymbol owner, string[] row, ITypeSymbol expected)
    {
        // A value transported exclusively by position may have no named CLR counterpart.
        if (owner == null || owner.TypeKind == TypeKind.Error)
            return row[3] == "tuple" ? "" : "missing type " + row[0];
        if (row[3] == "value")
            return owner.TypeKind == TypeKind.Struct && owner.IsUnmanagedType && !owner.IsRefLikeType &&
                owner.DeclaredAccessibility == Accessibility.Public ? "" : "expected public unmanaged struct " + row[0];
        var name = row[1];
        for (var current = owner; current != null; current = current.BaseType)
        {
            var members = current.GetMembers(name);
            if (members.Length == 0) continue;
            foreach (var member in members)
            {
                if (member.IsStatic || member.DeclaredAccessibility != Accessibility.Public) continue;
                var type = member switch {
                    IFieldSymbol f => f.Type,
                    IPropertySymbol { GetMethod.DeclaredAccessibility: Accessibility.Public, IsIndexer: false } p => p.Type,
                    _ => null
                };
                if (type == null) continue;
                if (expected != null && expected.TypeKind != TypeKind.Error &&
                    SymbolEqualityComparer.Default.Equals(type, expected)) return "";
                return "expected " + row[2] + ", found " + type.ToDisplayString();
            }
            break;
        }
        return "missing public instance field";
    }
}
