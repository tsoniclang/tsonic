// Command-only SDK reader. No provider assembly is emitted or loaded.
using System;
using System.IO;
using System.Linq;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

internal sealed class Fields(SemanticModel model, int position)
{
    static void Main(string[] paths)
    {
        var inputs = paths.Skip(1).Select(p => CSharpSyntaxTree.ParseText(File.ReadAllText(p), path: p)).ToArray();
        var references = Directory.GetFiles(paths[0], "*.dll").Select(p => MetadataReference.CreateFromFile(p));
        var request = Console.In.ReadToEnd().Split('\0', 2);
        var declarations = CSharpSyntaxTree.ParseText(request[0], path: "generated/Types0.cs");
        var query = CSharpSyntaxTree.ParseText("namespace Tsonic.Generated; internal class __TsonicQueries { void Here() { } }");
        var program = CSharpCompilation.Create("Inspection", inputs.Append(declarations).Append(query), references);
        var site = query.GetRoot().DescendantNodes().OfType<BlockSyntax>().Single().OpenBraceToken.Span.End;
        var reader = new Fields(program.GetSemanticModel(query), site);
        foreach (var line in request[1].Split('\n', StringSplitOptions.RemoveEmptyEntries))
        {
            var row = line.Split('\t');
            Console.WriteLine(row[3] == "namespace" ? Namespace(inputs[int.Parse(row[0])], row[2]) : reader.Inspect(row));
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

    string Inspect(string[] row)
    {
        if (row[3] is "static" or "instance" or "new") return Operation(row);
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

    string Operation(string[] row)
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
            if (cost == 0) return "";
            if (cost >= best) continue;
            best = cost;
            error = issue;
        }
        if (error != null) return error;
        // Other source files of a partial class can supply a member. The SDK
        // compiles those files together when building the provider project.
        if (owner.DeclaringSyntaxReferences.Any(r => r.GetSyntax() is TypeDeclarationSyntax declaration &&
            declaration.Modifiers.Any(SyntaxKind.PartialKeyword))) return "";
        return $"missing public {(shared ? "static" : "instance")} member {ownerText}.{name}";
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
