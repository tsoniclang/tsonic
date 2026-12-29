# The native parts of the compiler platform. LLD 07 section 6.
from std.testing import assert_equal, assert_true

from ieee import doubleBits, doubleFrom, singleBits, singleFrom
from format import binaryDigits, integerDigits
from strings import findUnits, lastUnits, scalarAt, sliceUnits
from wide import (
    Wide, addWide, andWide, compareWide, highWord, invertWide, lowWord, multiplyWide, negateWide,
    orWide, quotientWide, remainderWide, shiftLeftWide, shiftRightWide, signedWide, subtractWide,
    truncateWide, unsignedWide, wideLength, wideWord, wideWords, xorWide,
)


def same(value: Wide, wanted: Wide) raises:
    assert_equal(compareWide(value, wanted), Int32(0))


def division() raises:
    var one = wideWord(1)
    var ten = wideWord(10)
    same(quotientWide(one, ten), wideWord(0))
    same(remainderWide(negateWide(ten), wideWord(3)), negateWide(one))
    try:
        _ = quotientWide(one, wideWord(0))
    except error:
        assert_equal(String(error), String("Division by zero"))
    else:
        raise Error("division by zero was accepted")

    # The estimate from the top two words is two. The low word forces a correction after subtraction.
    var by = Wide([0xFFFFFFFF, 0, 0x80000000], False)
    var twice = subtractWide(addWide(by, by), one)
    same(quotientWide(twice, by), one)
    same(remainderWide(twice, by), subtractWide(by, one))

    # A correction before subtraction, with the high quotient word just outside UInt32.
    var base = wideWords(1, 0)
    var divisor = wideWords(0x80000000, 0xFFFFFFFF)
    var product = subtractWide(multiplyWide(base, divisor), one)
    same(quotientWide(product, divisor), wideWord(0xFFFFFFFF))
    same(remainderWide(product, divisor), subtractWide(divisor, one))


def whole() raises:
    var zero = wideWord(0)
    var one = wideWord(1)
    var minus = negateWide(one)
    var large = shiftLeftWide(one, 96)
    same(addWide(one, large), addWide(large, one))
    same(truncateWide(79228162514264337593543950336.0).value(), large)
    same(truncateWide(-3.75).value(), negateWide(wideWord(3)))
    assert_true(not truncateWide(doubleFrom(0x7ff0000000000000)))
    same(andWide(minus, large), large)
    same(orWide(minus, one), minus)
    same(xorWide(minus, one), invertWide(one))
    same(shiftRightWide(large, 64), wideWords(1, 0))
    same(shiftRightWide(negateWide(wideWord(3)), 1), negateWide(wideWord(2)))
    same(unsignedWide(minus, 32), wideWord(0xFFFFFFFF))
    same(signedWide(minus, 0), zero)
    same(signedWide(one, 7), one)
    same(signedWide(wideWord(127), 7), minus)
    assert_equal(wideLength(zero), UInt32(0))
    assert_equal(lowWord(minus), UInt32(0xFFFFFFFF))
    assert_equal(highWord(minus), UInt32(0xFFFFFFFF))
    assert_true(compareWide(minus, zero) < 0 and compareWide(zero, minus) > 0)


def main() raises:
    division()
    whole()
    assert_equal(doubleBits(doubleFrom(0x8000000000000000)), UInt64(0x8000000000000000))
    assert_equal(singleBits(singleFrom(0x3DCCCCCD)), UInt32(0x3DCCCCCD))
    assert_equal(binaryDigits(0, 0x3DCCCCCD, True), String("0.10000000149011612"))
    assert_equal(binaryDigits(0x3FF00000, 0, False), String("1"))
    assert_equal(integerDigits(0xFFFFFFFF, 0xFFFFFFFF, True), String("-1"))
    assert_equal(integerDigits(0xFFFFFFFF, 0xFFFFFFFF, False), String("18446744073709551615"))
    var text = String("é!")
    assert_true(not scalarAt(text, 1))
    assert_true(not sliceUnits(text, 3, 2))
    assert_true(not sliceUnits(text, 0, 4))
    assert_true(not sliceUnits(text, 1, 2))
    assert_true(not sliceUnits(text, 0, 1))
    assert_true(not findUnits(text, "", 0))
    assert_true(not lastUnits(text, ""))
