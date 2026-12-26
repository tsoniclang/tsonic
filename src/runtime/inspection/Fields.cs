// Command-only SDK reader. No provider assembly is emitted or loaded.
using System;
using System.IO;
using System.Linq;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

internal static class Fields
{
    static void Main(string[] paths)
    {
        var inputs = paths.Skip(1).Select(p => CSharpSyntaxTree.ParseText(File.ReadAllText(p), path: p));
        var references = Directory.GetFiles(paths[0], "*.dll").Select(p => MetadataReference.CreateFromFile(p));
        var lines = Console.In.ReadToEnd().Split('\n', StringSplitOptions.RemoveEmptyEntries);
        var rows = lines.Select(row => row.Split('\t')).ToArray();
        // Bind both sides in one compilation, including constructed types and aliases.
        var requests = CSharpSyntaxTree.ParseText("internal class __TsonicFieldQueries {\n" +
            string.Join("\n", rows.Select((r, i) => $"{r[0]} owner{i}; {r[2]} expected{i};")) + "\n}");
        var program = CSharpCompilation.Create("Inspection", inputs.Append(requests), references);
        var model = program.GetSemanticModel(requests);
        var types = requests.GetRoot().DescendantNodes().OfType<FieldDeclarationSyntax>()
            .Select(field => model.GetTypeInfo(field.Declaration.Type).Type).ToArray();
        for (int i = 0; i < rows.Length; i++)
            Console.WriteLine(Compare(types[i * 2] as INamedTypeSymbol, rows[i], types[i * 2 + 1]));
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
