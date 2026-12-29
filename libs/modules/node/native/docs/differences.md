# Filesystem differences

## Moving an entry

C# checks whether the destination file exists. If it does, [File.Replace](https://learn.microsoft.com/en-us/dotnet/api/system.io.file.replace?view=net-11.0) requests replacement without a backup. Replacement fails across volumes. If the file is absent, [File.Move](https://learn.microsoft.com/en-us/dotnet/api/system.io.file.move?view=net-11.0) without overwrite may copy and remove the source across volumes. This move is not atomic. A copy can remain at the source when it is in use.

The existence check does not reserve either path. A new destination can cause the move to fail, and a destination that disappears can cause replacement to fail. A replacement affects the entry at the time of the operation. The library does not retry with overwrite. In particular, do not rely on a cross-volume file copy to preserve an existing destination on write failure.

For a directory, C# uses [Directory.Move](https://learn.microsoft.com/en-us/dotnet/api/system.io.directory.move?view=net-11.0). It refuses a destination directory that already exists, even when empty. It also refuses a move across volumes. The source can change between [Directory.Exists](https://learn.microsoft.com/en-us/dotnet/api/system.io.directory.exists?view=net-11.0) and the move. The selected operation determines the outcome.

On Linux and macOS, [Rust rename](https://doc.rust-lang.org/std/fs/fn.rename.html) can replace an empty directory with another directory. It fails across mount points. Mojo uses this same operation through the approved rename service.
