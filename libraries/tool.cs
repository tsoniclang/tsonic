using System;
using System.IO;

public static class backend_libraries_tool
{
    private static readonly string Folder = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "share", "tsonic-csharp"));

    public static string runtime()
    {
        var path = Path.Combine(Folder, "runtime");
        if (!Directory.Exists(path)) throw new DirectoryNotFoundException(path);
        return path;
    }

    public static string program() => "tsonic-csharp " + File.ReadAllText(Path.Combine(Folder, "version")).Trim();
}
