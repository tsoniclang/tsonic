using System.Threading;

namespace Tsonic.Platform;

public static class PointerWords
{
    public static unsafe byte* FromAddress(ulong address) => (byte*)(nuint)address;

    public static unsafe sbyte ReadInt8(sbyte* p) => Volatile.Read(ref *p);
    public static unsafe void WriteInt8(sbyte* p, sbyte value) => Volatile.Write(ref *p, value);
    public static unsafe byte ReadUInt8(byte* p) => Volatile.Read(ref *p);
    public static unsafe void WriteUInt8(byte* p, byte value) => Volatile.Write(ref *p, value);
    public static unsafe short ReadInt16(short* p) => Volatile.Read(ref *p);
    public static unsafe void WriteInt16(short* p, short value) => Volatile.Write(ref *p, value);
    public static unsafe ushort ReadUInt16(ushort* p) => Volatile.Read(ref *p);
    public static unsafe void WriteUInt16(ushort* p, ushort value) => Volatile.Write(ref *p, value);
    public static unsafe int ReadInt32(int* p) => Volatile.Read(ref *p);
    public static unsafe void WriteInt32(int* p, int value) => Volatile.Write(ref *p, value);
    public static unsafe uint ReadUInt32(uint* p) => Volatile.Read(ref *p);
    public static unsafe void WriteUInt32(uint* p, uint value) => Volatile.Write(ref *p, value);
    public static unsafe long ReadInt64(long* p) => Volatile.Read(ref *p);
    public static unsafe void WriteInt64(long* p, long value) => Volatile.Write(ref *p, value);
    public static unsafe ulong ReadUInt64(ulong* p) => Volatile.Read(ref *p);
    public static unsafe void WriteUInt64(ulong* p, ulong value) => Volatile.Write(ref *p, value);
}

// Only allocations of the native heap reach these operations. The
// binding keeps the grant live for either span, including its last use.
public static unsafe class Pointers
{
    public static T* allocate<T>(uint count) where T : unmanaged
    {
        nuint size = checked((nuint)count * (nuint)sizeof(T));
        return (T*)System.Runtime.InteropServices.NativeMemory.Alloc(size);
    }

    public static void free<T>(T* first, uint count) where T : unmanaged =>
        System.Runtime.InteropServices.NativeMemory.Free(first);

    public static System.ReadOnlySpan<T> view<T>(T* first, uint count) where T : unmanaged =>
        new(first, checked((int)count));

    public static System.Span<T> edit<T>(T* first, uint count) where T : unmanaged =>
        new(first, checked((int)count));
}
