# SHA-256 (FIPS 180-4), for the content of packages in the manifest. Mojo's own library has none.
from std.bit import rotate_bits_right


def rounds() -> List[UInt32]:
    return [
        0x428A2F98, 0x71374491, 0xB5C0FBCF, 0xE9B5DBA5, 0x3956C25B, 0x59F111F1, 0x923F82A4, 0xAB1C5ED5,
        0xD807AA98, 0x12835B01, 0x243185BE, 0x550C7DC3, 0x72BE5D74, 0x80DEB1FE, 0x9BDC06A7, 0xC19BF174,
        0xE49B69C1, 0xEFBE4786, 0x0FC19DC6, 0x240CA1CC, 0x2DE92C6F, 0x4A7484AA, 0x5CB0A9DC, 0x76F988DA,
        0x983E5152, 0xA831C66D, 0xB00327C8, 0xBF597FC7, 0xC6E00BF3, 0xD5A79147, 0x06CA6351, 0x14292967,
        0x27B70A85, 0x2E1B2138, 0x4D2C6DFC, 0x53380D13, 0x650A7354, 0x766A0ABB, 0x81C2C92E, 0x92722C85,
        0xA2BFE8A1, 0xA81A664B, 0xC24B8B70, 0xC76C51A3, 0xD192E819, 0xD6990624, 0xF40E3585, 0x106AA070,
        0x19A4C116, 0x1E376C08, 0x2748774C, 0x34B0BCB5, 0x391C0CB3, 0x4ED8AA4A, 0x5B9CCA4F, 0x682E6FF3,
        0x748F82EE, 0x78A5636F, 0x84C87814, 0x8CC70208, 0x90BEFFFA, 0xA4506CEB, 0xBEF9A3F7, 0xC67178F2,
    ]


struct Digest(Movable):
    var state: List[UInt32]
    var waiting: List[UInt8]
    var count: UInt64
    var factors: List[UInt32]

    def __init__(out self):
        self.state = [
            0x6A09E667, 0xBB67AE85, 0x3C6EF372, 0xA54FF53A, 0x510E527F, 0x9B05688C, 0x1F83D9AB, 0x5BE0CD19,
        ]
        self.waiting = []
        self.count = 0
        self.factors = rounds()

    def update(mut self, bytes: Span[UInt8, _]):
        self.count += UInt64(len(bytes))
        for i in range(len(bytes)):
            self.waiting.append(bytes[i])
            if len(self.waiting) == 64:
                self.block()

    def block(mut self):
        var words = List[UInt32](capacity=64)
        for i in range(16):
            var word = UInt32(0)
            for j in range(4):
                word = (word << 8) | UInt32(self.waiting[i * 4 + j])
            words.append(word)
        for i in range(16, 64):
            var a = words[i - 15]
            var b = words[i - 2]
            var low = rotate_bits_right[7](a) ^ rotate_bits_right[18](a) ^ (a >> 3)
            var high = rotate_bits_right[17](b) ^ rotate_bits_right[19](b) ^ (b >> 10)
            words.append(words[i - 16] + low + words[i - 7] + high)
        var row = self.state.copy()
        for i in range(64):
            var e = row[4]
            var a = row[0]
            var first = rotate_bits_right[6](e) ^ rotate_bits_right[11](e) ^ rotate_bits_right[25](e)
            first += row[7] + ((e & row[5]) ^ (~e & row[6])) + self.factors[i] + words[i]
            var second = rotate_bits_right[2](a) ^ rotate_bits_right[13](a) ^ rotate_bits_right[22](a)
            second += (a & row[1]) ^ (a & row[2]) ^ (row[1] & row[2])
            for j in range(7, 0, -1):
                row[j] = row[j - 1]
            row[4] += first
            row[0] = first + second
        for i in range(8):
            self.state[i] += row[i]
        self.waiting.clear()

    # The digest as 64 digits.
    def finish(mut self) raises -> String:
        var bits = self.count * 8
        self.update([0x80])
        while len(self.waiting) != 56:
            self.update([0])
        for i in range(7, -1, -1):
            self.update([UInt8((bits >> UInt64(i * 8)) & 0xFF)])
        var digits = "0123456789abcdef".as_bytes()
        var text = List[UInt8](capacity=64)
        for word in self.state:
            for i in range(7, -1, -1):
                text.append(digits[Int((word >> UInt32(i * 4)) & 15)])
        # The digest alphabet contains only ASCII bytes.
        return String(from_utf8=Span(text))
