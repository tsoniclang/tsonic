#nullable enable
using System;
using System.Collections.Generic;
using System.IO;
using System.Diagnostics;
using System.Linq;
using System.Security.Cryptography;
using System.Text.Json;

public static class backend_libraries_packages_assets
{
    public static byte[] image(string path, uint limit)
    {
        using var stream = File.OpenRead(path);
        if (stream.Length > limit) throw new IOException("Assembly exceeds byte budget: " + path);
        var bytes = new byte[checked((int)stream.Length)];
        stream.ReadExactly(bytes);
        if (stream.ReadByte() != -1) throw new IOException("Assembly changed during read: " + path);
        return bytes;
    }

    public static string digest(byte[] bytes) => Convert.ToHexStringLower(SHA256.HashData(bytes));

    public static string publicToken(string hex)
    {
        // CLI assembly reference token encoding.
        var hash = SHA1.HashData(Convert.FromHexString(hex));
        Array.Reverse(hash);
        return Convert.ToHexStringLower(hash.AsSpan(0, 8));
    }

    public static string[] evaluated(string project, string framework)
    {
        var start = new ProcessStartInfo("dotnet") {
            WorkingDirectory = Path.GetDirectoryName(project)!,
            UseShellExecute = false, RedirectStandardOutput = true, RedirectStandardError = true,
            ArgumentList = { "msbuild", Path.GetFullPath(project), "-nologo", "-m:1",
                "-getProperty:TargetFramework,NETCoreSdkVersion,NetCoreTargetingPackRoot,MSBuildToolsPath,AllowUnsafeBlocks,Features,DefineConstants,LangVersion,DisableTransitiveProjectReferences,TargetPath,MSBuildProjectFullPath,MSBuildAllProjects,RuntimeIdentifier",
                "-getItem:KnownFrameworkReference,Compile,Using,_MSBuildProjectReferenceExistent,PackageReference,PackageVersion",
                "-p:Configuration=Release", "-p:SkipResolvePackageAssets=true", "-target:PrepareProjectReferences,AddImplicitDefineConstants" }
        };
        if (framework.Length != 0) start.ArgumentList.Add("-p:TargetFramework=" + framework);
        start.Environment["DOTNET_NOLOGO"] = "1";
        using var child = Process.Start(start) ?? throw new IOException("Cannot start dotnet msbuild");
        var output = child.StandardOutput.ReadToEndAsync();
        var error = child.StandardError.ReadToEndAsync();
        if (!child.WaitForExit(30000))
        {
            child.Kill(entireProcessTree: true);
            throw new IOException("MSBuild project evaluation timed out");
        }
        var text = output.GetAwaiter().GetResult();
        if (child.ExitCode != 0) throw new IOException(error.GetAwaiter().GetResult() + text);
        using var document = JsonDocument.Parse(text);
        var data = document.RootElement;
        var properties = data.GetProperty("Properties");
        string target = Name(properties, "TargetFramework");
        string version = "";
        foreach (var row in data.GetProperty("Items").GetProperty("KnownFrameworkReference").EnumerateArray())
        {
            if (Name(row, "Identity") != "Microsoft.NETCore.App" || Name(row, "TargetFramework") != target ||
                Name(row, "TargetingPackName") != "Microsoft.NETCore.App.Ref") continue;
            version = Name(row, "TargetingPackVersion");
            break;
        }
        return [target, Name(properties, "NETCoreSdkVersion"), version, Name(properties, "NetCoreTargetingPackRoot"), Name(properties, "MSBuildToolsPath"),
            Name(properties, "AllowUnsafeBlocks"), Name(properties, "Features"), Path.Combine(Path.GetDirectoryName(Path.GetFullPath(project))!, "node_modules"), text, Name(properties, "RuntimeIdentifier"),
            ..data.GetProperty("Items").GetProperty("Compile").EnumerateArray().Select(row => Name(row, "FullPath")), "",
            ..data.GetProperty("Items").GetProperty("_MSBuildProjectReferenceExistent").EnumerateArray()
                .Where(row => !row.TryGetProperty("ReferenceOutputAssembly", out var flag) ||
                    !string.Equals(flag.GetString(), "false", StringComparison.OrdinalIgnoreCase))
                .SelectMany(row => new[] { Name(row, "FullPath"),
                    row.TryGetProperty("NearestTargetFramework", out var nearest) ? nearest.GetString() ?? "" : "" }), "",
            ..Name(properties, "MSBuildAllProjects").Split(';', StringSplitOptions.RemoveEmptyEntries)
                .Select(path => Path.GetFullPath(path, start.WorkingDirectory))];
    }

    public static string projectImage(string evaluation)
    {
        using var doc = JsonDocument.Parse(evaluation);
        var root = doc.RootElement;
        var props = root.GetProperty("Properties");
        string project = Name(props, "MSBuildProjectFullPath");
        string path = Name(props, "TargetPath");
        var inputs = Name(props, "MSBuildAllProjects").Split(';', StringSplitOptions.RemoveEmptyEntries)
            .Append(project).Concat(root.GetProperty("Items").GetProperty("Compile").EnumerateArray().Select(x => Name(x, "FullPath")));
        var image = new FileInfo(path);
        if (!image.Exists || inputs.Any(input => {
            var source = new FileInfo(Path.GetFullPath(input, Path.GetDirectoryName(project)!));
            return !source.Exists || source.LastWriteTimeUtc > image.LastWriteTimeUtc;
        })) throw new IOException("Missing or stale " + path + ". Run dotnet build '" + project.Replace("'", "'\\''") + "' -c Release");
        return path;
    }

    static string RunReader(string folder, IEnumerable<string> arguments, string input)
    {
        var start = new ProcessStartInfo("dotnet") {
            WorkingDirectory = folder, UseShellExecute = false,
            RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true
        };
        foreach (string arg in arguments) start.ArgumentList.Add(arg);
        using var child = Process.Start(start) ?? throw new IOException("Cannot start SDK field reader");
        var output = child.StandardOutput.ReadToEndAsync();
        var error = child.StandardError.ReadToEndAsync();
        var write = child.StandardInput.WriteAsync(input);
        if (write.Wait(30000)) child.StandardInput.Close();
        if (!write.IsCompleted || !child.WaitForExit(30000))
        {
            child.Kill(entireProcessTree: true);
            throw new IOException("SDK field reader timed out");
        }
        var text = output.GetAwaiter().GetResult();
        if (child.ExitCode != 0) throw new IOException(error.GetAwaiter().GetResult() + text);
        return text;
    }

    public static string[] inspectFields(string tools, string reference, string assembly, string[] paths, string[] rows)
    {
        var roslyn = Path.Combine(tools, "Roslyn", "bincore");
        string[] args = ["exec","--runtimeconfig",Path.Combine(roslyn,"csc.runtimeconfig.json"),
            "--depsfile",Path.Combine(roslyn,"csc.deps.json"),assembly,reference, ..paths];
        using var result = new StringReader(RunReader(Path.GetDirectoryName(assembly)!, args, string.Join("\n", rows)));
        var messages = new List<string>();
        while (result.ReadLine() is string line) messages.Add(line);
        return messages.ToArray();
    }

    public static string[] pack(string root, string version, string target)
    {
        var folder = Path.Join(root, "Microsoft.NETCore.App.Ref", version, "ref", target);
        if (!Directory.Exists(folder)) throw new DirectoryNotFoundException("Expected SDK reference pack at " + folder);
        return Directory.GetFiles(folder, "*.dll").Order(StringComparer.Ordinal).ToArray();
    }

    private static string Real(string name)
    {
        string path = Path.GetFullPath(name);
        string root = Path.GetPathRoot(path)!;
        foreach (string item in path[root.Length..].Split(Path.DirectorySeparatorChar, StringSplitOptions.RemoveEmptyEntries))
        {
            string part = Path.Join(root, item);
            FileSystemInfo info = Directory.Exists(part) ? new DirectoryInfo(part) : new FileInfo(part);
            if (!info.Exists) throw new FileNotFoundException("Missing build input " + part);
            root = info.ResolveLinkTarget(true)?.FullName ?? info.FullName;
        }
        return root;
    }

    private static string Inside(string root, string path)
    {
        var file = Real(Path.Combine(root, path));
        var tail = Path.GetRelativePath(Real(root), file);
        if (Path.IsPathRooted(tail) || tail == ".." || tail.StartsWith("../", StringComparison.Ordinal))
            throw new IOException("Asset outside package: " + path);
        return file;
    }

    private static IEnumerable<string> Names(JsonElement value) =>
        value.EnumerateObject().Select(pair => pair.Name);

    private static string Name(JsonElement root, string field) =>
        root.GetProperty(field).GetString() ?? throw new InvalidDataException("Missing " + field);

    public static string[] assets(string project, string target, string evaluation)
    {
        string root = Path.GetDirectoryName(project)!;
        string file = Path.Join(root, "obj", "project.assets.json");
        string restore = file + ": Run dotnet restore '" + project.Replace("'", "'\\''") + "'";
        if (!File.Exists(file)) throw new FileNotFoundException(restore);
        using var source = File.OpenRead(file);
        using var document = JsonDocument.Parse(source);
        var data = document.RootElement;
        var info = data.GetProperty("project").GetProperty("restore");
        if (Real(Name(info, "projectPath")) != Real(project)) throw new InvalidDataException(restore);
        if (!data.GetProperty("targets").TryGetProperty(target, out var graph))
            throw new InvalidDataException("No restored " + target + ". " + restore);
        var result = new List<string> { file };
        using var query = JsonDocument.Parse(evaluation);
        var items = query.RootElement.GetProperty("Items");
        string rid = Name(query.RootElement.GetProperty("Properties"), "RuntimeIdentifier");
        string runtimeTarget = rid == "" ? target : target + "/" + rid;
        if (!data.GetProperty("targets").TryGetProperty(runtimeTarget, out var runtime))
            throw new InvalidDataException("No restored " + runtimeTarget + ". " + restore);
        static string Optional(JsonElement row, string key) => row.TryGetProperty(key, out var v) ? v.GetString() ?? "" : "";
        foreach (var row in items.GetProperty("PackageVersion").EnumerateArray())
            result.AddRange(["central", Name(row, "Identity"), Optional(row, "Version")]);
        foreach (var row in items.GetProperty("PackageReference").EnumerateArray())
        {
            if (Optional(row, "IsImplicitlyDefined").Equals("true", StringComparison.OrdinalIgnoreCase)) continue;
            var version = Optional(row, "VersionOverride");
            result.AddRange(["required", Name(row, "Identity"), version == "" ? Optional(row, "Version") : version]);
        }
        if (data.GetProperty("project").TryGetProperty("frameworks", out var frameworks) &&
            frameworks.TryGetProperty(target, out var selected) && selected.TryGetProperty("dependencies", out var dependencies))
            foreach (var row in dependencies.EnumerateObject())
                if (Name(row.Value, "target") == "Package" &&
                    !(row.Value.TryGetProperty("autoReferenced", out var flag) && flag.ValueKind == JsonValueKind.True))
                    result.AddRange(["restored", row.Name, Optional(row.Value, "version")]);
        foreach (string id in Names(graph).Union(Names(runtime)).Order(StringComparer.Ordinal))
        {
            if (!data.GetProperty("libraries").TryGetProperty(id, out var library))
                throw new InvalidDataException("Unresolved library " + id);
            if (Name(library, "type") == "project")
            {
                var path = library.TryGetProperty("msbuildProject", out var msbuild) ? msbuild.GetString() : null;
                if (string.IsNullOrEmpty(path)) path = Name(library, "path");
                result.AddRange(["project", id, Real(Path.Combine(root, path))]);
                continue;
            }
            string relative = Name(library, "path");
            var cache = Names(data.GetProperty("packageFolders")).FirstOrDefault(dir => Directory.Exists(Path.Combine(dir, relative)));
            if (cache == null) throw new DirectoryNotFoundException("Missing " + id + ". " + restore);
            string folder = Inside(cache, relative);
            foreach (string kind in new[] { "compile", "runtime" })
            {
                var assets = kind == "compile" ? graph : runtime;
                if (!assets.TryGetProperty(id, out var row) || !row.TryGetProperty(kind, out var inputs)) continue;
                foreach (string item in Names(inputs).Order(StringComparer.Ordinal))
                    if (item.EndsWith(".dll", StringComparison.Ordinal)) result.AddRange([kind, id, Inside(folder, item)]);
            }
        }
        return result.ToArray();
    }
}
