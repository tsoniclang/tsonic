public static class Address
{
    public static unsafe ulong Expose(byte* p) => (ulong)(nuint)p;
}
