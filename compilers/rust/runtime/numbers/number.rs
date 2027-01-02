#![forbid(unsafe_code)]

use crate::{BF16, F16, Failure, fault};

#[inline]
pub fn checked<T>(result: Option<T>) -> Result<T, Failure> {
    result.ok_or_else(|| fault::overflow())
}

#[inline]
pub fn convert<T, U: TryFrom<T>>(value: T) -> Result<U, Failure> {
    U::try_from(value).map_err(|_| fault::overflow())
}

#[inline]
pub fn shift(count: u32, width: u32) -> Result<u32, Failure> {
    if count >= width { Err(fault::shiftrange()) } else { Ok(count) }
}

// These operations have no standard trait with the source language's
// fault and rounding rules. The compiler supplies the native operands.
pub trait Quotient: Sized {
    fn divide(self, divisor: Self) -> Result<Self, Failure>;
    fn remainder(self, divisor: Self) -> Result<Self, Failure>;
}

pub trait Shift: Sized {
    fn left(self, count: u32) -> Result<Self, Failure>;
    fn right(self, count: u32) -> Result<Self, Failure>;
    fn unsigned_right(self, count: u32) -> Result<Self, Failure>;
}

pub trait Modular: Sized {
    fn add(self, other: Self) -> Self;
    fn subtract(self, other: Self) -> Self;
    fn multiply(self, other: Self) -> Self;
    fn power(self, exponent: u32) -> Self;
    fn negative(self) -> Self;
}

pub trait Power<E>: Sized {
    fn power(self, exponent: E) -> Self;
}

pub trait Negative: Sized {
    fn negative(self) -> Self;
}

// Each field is the direct encoding of the source token in its domain.
// Going through a binary64 intermediate would round a second time.
pub trait Literal: Sized {
    fn literal(whole: u128, half: u16, brain: u16, single: u32, double: u64) -> Self;
}

pub trait Convert<Dest> {
    fn into_number(self) -> Result<Dest, Failure>;
}

macro_rules! integer {
    ($ty:ident, $unsigned:ident) => {
        impl Quotient for $ty {
            #[inline]
            fn divide(self, other: Self) -> Result<Self, Failure> { $ty::divide::<false>(self, other) }
            #[inline]
            fn remainder(self, other: Self) -> Result<Self, Failure> { $ty::remainder(self, other) }
        }

        impl Shift for $ty {
            #[inline]
            fn left(self, n: u32) -> Result<Self, Failure> { $ty::left::<false>(self, n) }
            #[inline]
            fn right(self, n: u32) -> Result<Self, Failure> { $ty::right(self, n) }
            #[inline]
            fn unsigned_right(self, n: u32) -> Result<Self, Failure> { $ty::unsigned_right(self, n) }
        }

        impl Modular for $ty {
            #[inline]
            fn add(self, n: Self) -> Self { self.wrapping_add(n) }
            #[inline]
            fn subtract(self, n: Self) -> Self { self.wrapping_sub(n) }
            #[inline]
            fn multiply(self, n: Self) -> Self { self.wrapping_mul(n) }
            #[inline]
            fn power(self, n: u32) -> Self { self.wrapping_pow(n) }
            #[inline]
            fn negative(self) -> Self { self.wrapping_neg() }
        }

        impl Power<u32> for $ty {
            #[inline]
            fn power(self, n: u32) -> Self { self.pow(n) }
        }

        impl Negative for $ty {
            #[inline]
            fn negative(self) -> Self { 0 - self }
        }

        impl Literal for $ty {
            #[inline]
            fn literal(whole: u128, _: u16, _: u16, _: u32, _: u64) -> Self { whole as Self }
        }

        pub mod $ty {
            use super::*;

            #[inline]
            pub fn from_float(value: f64) -> Result<$ty, Failure> {
                let truncated = value.trunc();
                let low = $ty::MIN as f64;
                let high = ($ty::MAX as f64) + 1.0;
                if truncated >= low && truncated < high { Ok(truncated as $ty) }
                else { Err(fault::conversion()) }
            }

            #[inline]
            pub fn divide<const EXACT: bool>(a: $ty, b: $ty) -> Result<$ty, Failure> {
                if b == 0 { return Err(fault::divisor()); }
                if EXACT { checked(a.checked_div(b)) } else { Ok(a.wrapping_div(b)) }
            }

            #[inline]
            pub fn remainder(a: $ty, b: $ty) -> Result<$ty, Failure> {
                if b == 0 { return Err(fault::divisor()); }
                Ok(a.wrapping_rem(b))
            }

            #[inline]
            pub fn right(a: $ty, count: u32) -> Result<$ty, Failure> {
                Ok(a.wrapping_shr(shift(count, $ty::BITS)?))
            }

            #[inline]
            pub fn unsigned_right(a: $ty, count: u32) -> Result<$ty, Failure> {
                Ok((a as $unsigned).wrapping_shr(shift(count, $ty::BITS)?) as $ty)
            }

            #[inline]
            pub fn left<const EXACT: bool>(a: $ty, count: u32) -> Result<$ty, Failure> {
                let result = a.wrapping_shl(shift(count, $ty::BITS)?);
                if EXACT && result.wrapping_shr(count) != a { return Err(fault::overflow()); }
                Ok(result)
            }
        }
    };
}

integer!(u8, u8);
integer!(u16, u16);
integer!(u32, u32);
integer!(u64, u64);
integer!(u128, u128);
integer!(i8, u8);
integer!(i16, u16);
integer!(i32, u32);
integer!(i64, u64);
integer!(i128, u128);

macro_rules! real {
    ($ty:ty, $bits:tt) => {
        impl Literal for $ty {
            #[inline]
            fn literal(_: u128, h: u16, b: u16, s: u32, d: u64) -> Self {
                Self::from_bits((h, b, s, d).$bits)
            }
        }
        impl Quotient for $ty {
            #[inline]
            fn divide(self, other: Self) -> Result<Self, Failure> { Ok(self / other) }
            #[inline]
            fn remainder(self, other: Self) -> Result<Self, Failure> { Ok(self % other) }
        }
        impl Power<Self> for $ty {
            #[inline]
            fn power(self, n: Self) -> Self { self.powf(n) }
        }
        impl Negative for $ty {
            #[inline]
            fn negative(self) -> Self { -self }
        }
    };
}

real!(F16, 0);
real!(BF16, 1);
real!(f32, 2);
real!(f64, 3);

// Integer conversions retain the low destination bits. Floating inputs
// go through the same checked truncation as a closed conversion.
macro_rules! cast {
    ($source:ty, $($dest:ty),+) => {$(
        impl Convert<$dest> for $source {
            #[inline]
            fn into_number(self) -> Result<$dest, Failure> { Ok(self as $dest) }
        }
    )+};
}

macro_rules! integral_source {
    ($source:ty, $wide:ty) => {
        cast!($source, i8, i16, i32, i64, i128, u8, u16, u32, u64, u128, f32, f64);
        impl Convert<F16> for $source {
            #[inline]
            fn into_number(self) -> Result<F16, Failure> { Ok(F16::from(self as $wide)) }
        }
        impl Convert<BF16> for $source {
            #[inline]
            fn into_number(self) -> Result<BF16, Failure> { Ok(BF16::from(self as $wide)) }
        }
    };
}

integral_source!(i8, i128);
integral_source!(i16, i128);
integral_source!(i32, i128);
integral_source!(i64, i128);
integral_source!(i128, i128);
integral_source!(u8, u128);
integral_source!(u16, u128);
integral_source!(u32, u128);
integral_source!(u64, u128);
integral_source!(u128, u128);

macro_rules! truncate {
    ($source:ty, $widen:expr, $($dest:ident),+) => {$(
        impl Convert<$dest> for $source {
            #[inline]
            fn into_number(self) -> Result<$dest, Failure> { $dest::from_float(($widen)(self)) }
        }
    )+};
}

macro_rules! real_source {
    ($ty:ty, $widen:expr) => {
        truncate!($ty, $widen, i8, i16, i32, i64, i128, u8, u16, u32, u64, u128);
        impl Convert<f32> for $ty {
            #[inline]
            fn into_number(self) -> Result<f32, Failure> { Ok(($widen)(self) as f32) }
        }
        impl Convert<f64> for $ty {
            #[inline]
            fn into_number(self) -> Result<f64, Failure> { Ok(($widen)(self)) }
        }
    };
}

real_source!(F16, F16::to_f64);
real_source!(BF16, BF16::to_f64);
cast!(f32, f32, f64);
truncate!(f32, f64::from, i8, i16, i32, i64, i128, u8, u16, u32, u64, u128);
real_source!(f64, std::convert::identity);

macro_rules! small_dest {
    ($ty:ty, $half:expr, $brain:expr) => {
        impl Convert<F16> for $ty {
            #[inline]
            fn into_number(self) -> Result<F16, Failure> { Ok(($half)(self)) }
        }
        impl Convert<BF16> for $ty {
            #[inline]
            fn into_number(self) -> Result<BF16, Failure> { Ok(($brain)(self)) }
        }
    };
}

small_dest!(F16, std::convert::identity, |x: F16| BF16::from(x.to_f64()));
small_dest!(BF16, |x: BF16| F16::from(x.to_f64()), std::convert::identity);
small_dest!(f32, F16::from, BF16::from);
small_dest!(f64, F16::from, BF16::from);

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn generic_operands() {
        assert_eq!(Modular::add(std::primitive::u8::MAX, 1), 0);
        assert_eq!(Modular::negative(1u16), std::primitive::u16::MAX);
        assert_eq!(Quotient::divide(std::primitive::i8::MIN, -1).unwrap(), std::primitive::i8::MIN);
        assert!(Quotient::remainder(4u8, 0).is_err());
        assert!(Quotient::divide(0f32, 0.0).unwrap().is_nan());
        assert_eq!(Shift::unsigned_right(-2i16, 1).unwrap(), std::primitive::i16::MAX);
        assert!(Shift::left(1u32, 32).is_err());
        assert_eq!(Power::power(2u16, 3u32), 8);
        assert_eq!(Power::power(4f32, 0.5f32), 2.0);
        assert_eq!(Convert::<u8>::into_number(-1i32).unwrap(), 255);
        assert!(Convert::<u64>::into_number(f64::NAN).is_err());
        assert!(Convert::<i8>::into_number(F16::from(128f64)).is_err());
        assert_eq!(Convert::<u8>::into_number(-0.9f32).unwrap(), 0);
        assert_eq!(Convert::<F16>::into_number(1u128).unwrap().to_bits(), 0x3c00);
        let n: BF16 = Literal::literal(0, 0, 0x8000, 0, 0);
        assert_eq!(n.to_bits(), 0x8000);
        assert_eq!(<i8 as Literal>::literal(std::primitive::u128::MAX, 0, 0, 0, 0), -1);
    }

    #[test]
    fn integer_edges() {
        assert_eq!(i8::remainder(-128, -1).unwrap(), 0);
        assert_eq!(i8::divide::<false>(-128, -1).unwrap(), -128);
        assert!(i8::divide::<true>(-128, -1).is_err());
        assert!(i8::left::<true>(64, 1).is_err());
        assert_eq!(i8::left::<true>(-64, 1).unwrap(), -128);
        assert!(u8::left::<false>(0, 8).is_err());
        assert_eq!(i8::unsigned_right(-2, 1).unwrap(), 127);
        assert_eq!(i8::right(-2, 1).unwrap(), -1);
        assert!(i8::unsigned_right(1, 8).is_err());
        assert_eq!(u32::from_float(-0.5).unwrap(), 0);
        assert!(u64::from_float(18446744073709551616.0).is_err());
        assert!(i64::from_float(f64::NAN).is_err());
    }
}
