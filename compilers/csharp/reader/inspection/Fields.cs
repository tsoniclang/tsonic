// Command-only SDK reader. No provider assembly is emitted or loaded.
using System;
using System.IO;
using System.Text.Json;
using System.Collections.Generic;
using System.Linq;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

internal static class Fields
{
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
        if (paths is not ["--sources"])
        {
            throw new InvalidDataException("Unknown SDK inspection request");
        }
        Sources(Console.In.ReadToEnd().Split('\0'));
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
        Console.WriteLine(digest + "\t" + string.Join("\t", types.Select(type => PublicName(selected, type)).Where(name => name != null).Distinct()));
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

    // Reconstruct inside the already substituted parent, so outer type
    // parameters have the same positions as the closed metadata name.
    static INamedTypeSymbol Substitute(INamedTypeSymbol type, ITypeSymbol[] arguments, ref int at)
    {
        if (type.ContainingType != null)
        {
            var parent = Substitute(type.ContainingType, arguments, ref at);
            type = parent.GetTypeMembers(type.Name, type.Arity).Single();
        }
        if (type.Arity == 0)
        {
            return type;
        }
        var start = at;
        at += type.Arity;
        return type.Construct(arguments[start..at]);
    }

    static string Storage(CSharpCompilation program, INamedTypeSymbol type)
    {
        if (type.TypeKind != TypeKind.Struct || type.IsRefLikeType)
        {
            return "never";
        }
        if (!type.IsGenericType)
        {
            return type.IsUnmanagedType ? "" : "never";
        }
        var parameters = new List<ITypeParameterSymbol>();
        for (var part = type; part != null; part = part.ContainingType)
        {
            parameters.InsertRange(0, part.TypeParameters);
        }
        var scalar = program.GetSpecialType(SpecialType.System_Int32);
        var managed = program.GetSpecialType(SpecialType.System_String);
        var arguments = Enumerable.Repeat<ITypeSymbol>(scalar, parameters.Count).ToArray();
        int at = 0;
        if (!Substitute(type, arguments, ref at).IsUnmanagedType)
        {
            return "never";
        }
        var required = new List<int>();
        for (int i = 0; i < arguments.Length; i++)
        {
            if (parameters[i].HasUnmanagedTypeConstraint)
            {
                continue;
            }
            arguments[i] = managed;
            at = 0;
            if (!Substitute(type, arguments, ref at).IsUnmanagedType)
            {
                required.Add(i);
            }
            arguments[i] = scalar;
        }
        return string.Join(",", required);
    }

    static string PublicName(CSharpCompilation program, INamedTypeSymbol type)
    {
        var definition = type;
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
        return Storage(program, definition) + ":" + name;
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
}
