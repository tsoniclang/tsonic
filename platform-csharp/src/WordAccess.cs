using System.Runtime.CompilerServices;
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

    public static ulong ByteSize<T>() where T : unmanaged => (ulong)Unsafe.SizeOf<T>();
    public static ulong ByteAlignment<T>() where T : unmanaged =>
        (ulong)(Unsafe.SizeOf<Prefixed<T>>() - Unsafe.SizeOf<T>());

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

    public static void Barrier() => Thread.MemoryBarrier();
}
