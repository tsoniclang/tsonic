using System;
using System.Runtime.InteropServices;
using System.Threading;

namespace Tsonic.Platform;

public static class WordAccess
{
    [StructLayout(LayoutKind.Sequential)]
    private struct Prefixed<T> where T : unmanaged
    {
        public byte Prefix;
        public T Value;
    }

    public static ulong ByteSize<T>() where T : unmanaged
    {
        T value = default;
        return (ulong)MemoryMarshal.AsBytes(new ReadOnlySpan<T>(in value)).Length;
    }

    public static ulong ByteAlignment<T>() where T : unmanaged =>
        ByteSize<Prefixed<T>>() - ByteSize<T>();

    public static void Barrier() => Thread.MemoryBarrier();
}
