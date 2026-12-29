def main() raises:
    for x in [Float64(0.1), 1e21, 1e20, 123456789012345680000.0, 1e-7, 1e-6, 5e-324, 1.7976931348623157e308, -0.0, 100.0, 1.5]: print(x, end=" ")
    print()
    print(Float64(0.0) / 0.0, Float64(1.0) / 0.0, Float32(0.1), Float32(16777216), Float32(3.4028235e38))
    print(Int64.min, UInt64.max, String("ß").upper(), String("Σας").lower(), String("İ").lower().byte_length())
    print("a😀b".find("b").value(), String("é") == String("é"), "é" < "z", "\U0001F600" < "\uFFFD")
    print(atol("  12 ") , atof("1e3"))
