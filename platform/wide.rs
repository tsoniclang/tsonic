#![allow(non_snake_case)]
use std::cmp::Ordering;
use tsonic_runtime::{Failure, fault};

// Canonical signed magnitude, least significant word first. Zero has no words.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Wide {
    negative: bool,
    words: Vec<u32>,
}

fn normalized(negative: bool, mut words: Vec<u32>) -> Wide {
    while words.last() == Some(&0) { words.pop(); }
    Wide { negative: negative && !words.is_empty(), words }
}

pub fn wideWord(word: u32) -> Wide {
    Wide { negative: false, words: if word == 0 { Vec::new() } else { vec![word] } }
}

pub fn wideWords(high: u32, low: u32) -> Wide {
    if high == 0 { wideWord(low) } else { normalized(false, vec![low, high]) }
}

pub fn truncateWide(value: f64) -> Option<Wide> {
    if !value.is_finite() { return None; }
    if value.abs() < 1.0 { return Some(wideWord(0)); }
    let bits = value.to_bits();
    let shift = ((bits >> 52) & 2047) as i32 - 1023 - 52;
    let significand = bits & ((1 << 52) - 1) | (1 << 52);
    let integer = if shift < 0 { significand >> -shift } else { significand };
    let positive = wideWords((integer >> 32) as u32, integer as u32);
    Some(normalized(value < 0.0, left(&positive.words, shift.max(0) as u32)))
}

fn sum(a: &[u32], b: &[u32]) -> Vec<u32> {
    let mut words = Vec::with_capacity(a.len().max(b.len()) + 1);
    let mut carry = 0u64;
    for i in 0..a.len().max(b.len()) {
        carry += u64::from(*a.get(i).unwrap_or(&0)) + u64::from(*b.get(i).unwrap_or(&0));
        words.push(carry as u32);
        carry >>= 32;
    }
    if carry != 0 { words.push(carry as u32); }
    words
}

fn difference(a: &[u32], b: &[u32]) -> Vec<u32> {
    let mut words = Vec::with_capacity(a.len());
    let mut borrow = false;
    for (i, &word) in a.iter().enumerate() {
        let (x, first) = word.overflowing_sub(*b.get(i).unwrap_or(&0));
        let (y, second) = x.overflowing_sub(u32::from(borrow));
        words.push(y);
        borrow = first || second;
    }
    debug_assert!(!borrow);
    words
}

fn magnitude(a: &[u32], b: &[u32]) -> Ordering {
    a.len().cmp(&b.len()).then_with(|| a.iter().rev().cmp(b.iter().rev()))
}

fn combine(a: &Wide, b: &Wide, subtract: bool) -> Wide {
    if a.negative == (b.negative ^ subtract) {
        normalized(a.negative, sum(&a.words, &b.words))
    } else if magnitude(&a.words, &b.words).is_lt() {
        normalized(!a.negative, difference(&b.words, &a.words))
    } else {
        normalized(a.negative, difference(&a.words, &b.words))
    }
}

pub fn addWide(a: &Wide, b: &Wide) -> Wide { combine(a, b, false) }
pub fn subtractWide(a: &Wide, b: &Wide) -> Wide { combine(a, b, true) }
pub fn negateWide(value: &Wide) -> Wide { normalized(!value.negative, value.words.clone()) }
pub fn compareWide(a: &Wide, b: &Wide) -> i32 {
    let order = b.negative.cmp(&a.negative).then_with(|| magnitude(&a.words, &b.words));
    let sign = if a.negative && b.negative { order.reverse() } else { order };
    match sign { Ordering::Less => -1, Ordering::Equal => 0, Ordering::Greater => 1 }
}

pub fn appendDigit(target: &mut Wide, radix: u32, digit: u32) {
    if target.negative {
        *target = addWide(&multiplyWide(target, &wideWord(radix)), &wideWord(digit));
        return;
    }
    let mut carry = u64::from(digit);
    for word in &mut target.words {
        carry += u64::from(*word) * u64::from(radix);
        *word = carry as u32;
        carry >>= 32;
    }
    if carry != 0 { target.words.push(carry as u32); }
    while target.words.last() == Some(&0) { target.words.pop(); }
}

pub fn multiplyWide(a: &Wide, b: &Wide) -> Wide {
    if a.words.is_empty() || b.words.is_empty() { return wideWord(0); }
    let mut words = vec![0; a.words.len() + b.words.len()];
    for (i, &x) in a.words.iter().enumerate() {
        let mut carry = 0u64;
        for (j, &y) in b.words.iter().enumerate() {
            carry += u64::from(words[i+j]) + u64::from(x) * u64::from(y);
            words[i+j] = carry as u32;
            carry >>= 32;
        }
        words[i+b.words.len()] = carry as u32;
    }
    normalized(a.negative != b.negative, words)
}

fn left(source: &[u32], count: u32) -> Vec<u32> {
    if source.is_empty() { return Vec::new(); }
    let shift = count % 32;
    let mut words = vec![0; (count / 32) as usize];
    let mut carry = 0u64;
    for &word in source {
        carry |= u64::from(word) << shift;
        words.push(carry as u32);
        carry >>= 32;
    }
    if carry != 0 { words.push(carry as u32); }
    words
}

fn right(source: &[u32], count: u32) -> (Vec<u32>, bool) {
    let skip = ((count / 32) as usize).min(source.len());
    let shift = count % 32;
    let mut words = source[skip..].to_vec();
    let mut carry = 0;
    if shift != 0 {
        for word in words.iter_mut().rev() {
            let next = *word << (32 - shift);
            *word = (*word >> shift) | carry;
            carry = next;
        }
    }
    (words, carry != 0 || source[..skip].iter().any(|&x| x != 0))
}

pub fn shiftLeftWide(value: &Wide, count: u32) -> Wide {
    normalized(value.negative, left(&value.words, count))
}

pub fn shiftRightWide(value: &Wide, count: u32) -> Wide {
    let (mut words, fraction) = right(&value.words, count);
    if value.negative && fraction { words = sum(&words, &[1]); }
    normalized(value.negative, words)
}

// Algorithm D with base 2^32. Each normalized divisor has its top bit set.
fn divide_word(source: &[u32], by: u32) -> (Vec<u32>, Vec<u32>) {
    let mut quotient = source.to_vec();
    let mut remainder = 0u64;
    for word in quotient.iter_mut().rev() {
        let pair = (remainder << 32) | u64::from(*word);
        *word = (pair / u64::from(by)) as u32;
        remainder = pair % u64::from(by);
    }
    (quotient, vec![remainder as u32])
}

const BASE: u64 = 1 << 32;

fn estimate(window: &[u32], divisor: &[u32]) -> u32 {
    let n = divisor.len();
    let top = u64::from(divisor[n-1]);
    let pair = (u64::from(window[n]) << 32) | u64::from(window[n-1]);
    let mut digit = (pair / top).min(BASE - 1);
    let mut remainder = pair - digit * top;
    while remainder < BASE && digit * u64::from(divisor[n-2]) > (remainder << 32) + u64::from(window[n-2]) {
        digit -= 1;
        remainder += top;
    }
    digit as u32
}

fn subtract_product(window: &mut [u32], divisor: &[u32], digit: u32) -> bool {
    let mut borrow = 0u64;
    for (word, &factor) in window.iter_mut().zip(divisor) {
        let product = u64::from(factor) * u64::from(digit) + borrow;
        let (next, underflow) = word.overflowing_sub(product as u32);
        *word = next;
        borrow = (product >> 32) + u64::from(underflow);
    }
    let (last, underflow) = window[divisor.len()].overflowing_sub(borrow as u32);
    window[divisor.len()] = last;
    underflow
}

fn divide(source: &[u32], by: &[u32]) -> (Vec<u32>, Vec<u32>) {
    if magnitude(source, by).is_lt() { return (Vec::new(), source.to_vec()); }
    if by.len() == 1 { return divide_word(source, by[0]); }
    let n = by.len();
    let shift = by[n-1].leading_zeros();
    let divisor = left(by, shift);
    let mut dividend = left(source, shift);
    dividend.resize(source.len() + 1, 0);
    let mut quotient = vec![0; source.len() + 1 - n];
    for i in (0..quotient.len()).rev() {
        let window = &mut dividend[i..=i+n];
        let mut digit = estimate(window, &divisor);
        if subtract_product(window, &divisor, digit) {
            digit -= 1;
            let mut carry = 0u64;
            for j in 0..n {
                carry += u64::from(window[j]) + u64::from(divisor[j]);
                window[j] = carry as u32;
                carry >>= 32;
            }
            window[n] = window[n].wrapping_add(carry as u32);
        }
        quotient[i] = digit;
    }
    (quotient, right(&dividend[..n], shift).0)
}

pub fn quotientWide(a: &Wide, b: &Wide) -> Result<Wide, Failure> {
    if b.words.is_empty() { return Err(fault::divisor("quotientWide")); }
    Ok(normalized(a.negative != b.negative, divide(&a.words, &b.words).0))
}

pub fn remainderWide(a: &Wide, b: &Wide) -> Result<Wide, Failure> {
    if b.words.is_empty() { return Err(fault::divisor("remainderWide")); }
    Ok(normalized(a.negative, divide(&a.words, &b.words).1))
}

fn complement(words: &mut [u32]) {
    let mut carry = true;
    for word in words {
        (*word, carry) = (!*word).overflowing_add(u32::from(carry));
    }
}

fn encoded(value: &Wide, length: usize) -> Vec<u32> {
    let mut words = value.words[..length.min(value.words.len())].to_vec();
    words.resize(length, 0);
    if value.negative { complement(&mut words); }
    words
}

fn bitwise(a: &Wide, b: &Wide, op: fn(u32, u32) -> u32) -> Wide {
    let length = a.words.len().max(b.words.len()) + 1;
    let mut words = encoded(a, length);
    for (word, other) in words.iter_mut().zip(encoded(b, length)) { *word = op(*word, other); }
    let negative = words[length-1] != 0;
    if negative { complement(&mut words); }
    normalized(negative, words)
}

pub fn andWide(a: &Wide, b: &Wide) -> Wide { bitwise(a, b, |x, y| x & y) }
pub fn orWide(a: &Wide, b: &Wide) -> Wide { bitwise(a, b, |x, y| x | y) }
pub fn xorWide(a: &Wide, b: &Wide) -> Wide { bitwise(a, b, |x, y| x ^ y) }
pub fn invertWide(value: &Wide) -> Wide { subtractWide(&negateWide(value), &wideWord(1)) }

fn narrowed(value: &Wide, width: u32, signed: bool) -> Wide {
    if width == 0 { return wideWord(0); }
    let size = width.div_ceil(32) as usize;
    if size > value.words.len() && (signed || !value.negative) { return value.clone(); }
    let mut words = encoded(value, size);
    let last = &mut words[size-1];
    let bit = 1u32 << ((width - 1) % 32);
    let negative = signed && *last & bit != 0;
    let mask = bit | (bit - 1);
    if negative {
        *last |= !mask;
        complement(&mut words);
    } else {
        *last &= mask;
    }
    normalized(negative, words)
}

pub fn unsignedWide(value: &Wide, width: u32) -> Wide { narrowed(value, width, false) }
pub fn signedWide(value: &Wide, width: u32) -> Wide { narrowed(value, width, true) }

pub fn wideLength(value: &Wide) -> u32 {
    let Some(last) = value.words.last() else { return 0; };
    let bits = value.words.len() * 32 - last.leading_zeros() as usize;
    u32::try_from(bits).unwrap_or_else(|_| std::process::abort())
}

pub fn lowWord(value: &Wide) -> u32 {
    let low = value.words.first().copied().unwrap_or_default();
    if value.negative { low.wrapping_neg() } else { low }
}

pub fn highWord(value: &Wide) -> u32 {
    let high = value.words.get(1).copied().unwrap_or_default();
    if !value.negative { high } else { (!high).wrapping_add(u32::from(lowWord(value) == 0)) }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn from(value: i128) -> Wide {
        let bits = value.unsigned_abs();
        normalized(value < 0, (0..4).map(|i| (bits >> (32*i)) as u32).collect())
    }

    #[test]
    fn division_and_signed_words() {
        let values = [0, 1, -1, 1 << 32, -(1 << 64), (1 << 96) + 13, i128::MAX, -i128::MAX];
        for a in values {
            let x = from(a);
            assert_eq!(lowWord(&x), a as u32);
            assert_eq!(highWord(&x), (a >> 32) as u32);
            for b in values {
                let y = from(b);
                assert_eq!(andWide(&x, &y), from(a & b));
                assert_eq!(xorWide(&x, &y), from(a ^ b));
                assert_eq!(orWide(&x, &y), from(a | b));
                if b == 0 {
                    assert!(quotientWide(&x, &y).is_err());
                    assert!(remainderWide(&x, &y).is_err());
                } else {
                    assert_eq!(quotientWide(&x, &y).unwrap(), from(a / b));
                    assert_eq!(remainderWide(&x, &y).unwrap(), from(a % b));
                }
            }
        }
    }

    #[test]
    fn long_division_normalizes_and_corrects_the_estimate() {
        let mut seed = 27u64;
        let mut next = || {
            seed = seed.wrapping_mul(6364136223846793005).wrapping_add(1);
            (seed >> 32) as u32
        };
        for size in 2..24 {
            for k in 0..32 {
                let mut words: Vec<_> = (0..size).map(|_| next()).collect();
                words[size-1] = 1 | (words[size-1] >> k);
                let divisor = normalized(false, words);
                let q = normalized(false, (0..size).map(|_| next()).collect());
                let r = subtractWide(&divisor, &wideWord(1));
                let a = addWide(&multiplyWide(&q, &divisor), &r);
                assert_eq!(quotientWide(&a, &divisor).unwrap(), q);
                assert_eq!(remainderWide(&a, &divisor).unwrap(), r);
            }
        }
    }

    #[test]
    fn truncation_and_narrowing() {
        assert!(truncateWide(f64::NAN).is_none());
        assert_eq!(truncateWide(-1.99), Some(from(-1)));
        assert_eq!(wideLength(&truncateWide(f64::MAX).unwrap()), 1024);
        let mut value = wideWord(0);
        for byte in b"18446744073709551617" { appendDigit(&mut value, 10, u32::from(byte - b'0')); }
        assert_eq!(value, from((1 << 64) + 1));
        for n in [1, 7, 31, 32, 33, 64, 96, 127] {
            let minus = negateWide(&value);
            assert_eq!(signedWide(&minus, n), from((-((1i128 << 64) + 1) << (128-n)) >> (128-n)));
            assert_eq!(shiftRightWide(&minus, n), from(-((1i128 << 64) + 1) >> n));
            assert_eq!(unsignedWide(&from(-1), n), subtractWide(&shiftLeftWide(&wideWord(1), n), &wideWord(1)));
        }
    }
}
