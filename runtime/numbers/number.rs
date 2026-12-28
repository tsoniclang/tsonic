#![forbid(unsafe_code)]

use crate::{Failure, fault};

#[inline]
pub fn checked<T>(result: Option<T>, place: &'static str) -> Result<T, Failure> {
    result.ok_or_else(|| fault::overflow(place))
}

#[inline]
pub fn convert<T, U: TryFrom<T>>(value: T, place: &'static str) -> Result<U, Failure> {
    U::try_from(value).map_err(|_| fault::overflow(place))
}

#[inline]
pub fn shift(count: u32, width: u32, place: &'static str) -> Result<u32, Failure> {
    if count >= width { Err(fault::shiftrange(place)) } else { Ok(count) }
}

macro_rules! integer {
    ($ty:ident, $unsigned:ident) => {
        pub mod $ty {
            use super::*;

            #[inline]
            pub fn from_float(value: f64, place: &'static str) -> Result<$ty, Failure> {
                let truncated = value.trunc();
                let low = $ty::MIN as f64;
                let high = ($ty::MAX as f64) + 1.0;
                if truncated >= low && truncated < high { Ok(truncated as $ty) }
                else { Err(fault::conversion(place)) }
            }

            #[inline]
            pub fn divide<const EXACT: bool>(a: $ty, b: $ty, place: &'static str) -> Result<$ty, Failure> {
                if b == 0 { return Err(fault::divisor(place)); }
                if EXACT { checked(a.checked_div(b), place) } else { Ok(a.wrapping_div(b)) }
            }

            #[inline]
            pub fn remainder(a: $ty, b: $ty, place: &'static str) -> Result<$ty, Failure> {
                if b == 0 { return Err(fault::divisor(place)); }
                Ok(a.wrapping_rem(b))
            }

            #[inline]
            pub fn right(a: $ty, count: u32, place: &'static str) -> Result<$ty, Failure> {
                Ok(a.wrapping_shr(shift(count, $ty::BITS, place)?))
            }

            #[inline]
            pub fn unsigned_right(a: $ty, count: u32, place: &'static str) -> Result<$ty, Failure> {
                Ok((a as $unsigned).wrapping_shr(shift(count, $ty::BITS, place)?) as $ty)
            }

            #[inline]
            pub fn left<const EXACT: bool>(a: $ty, count: u32, place: &'static str) -> Result<$ty, Failure> {
                let result = a.wrapping_shl(shift(count, $ty::BITS, place)?);
                if EXACT && result.wrapping_shr(count) != a { return Err(fault::overflow(place)); }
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn integer_edges() {
        assert_eq!(i8::remainder(-128, -1, "").unwrap(), 0);
        assert_eq!(i8::divide::<false>(-128, -1, "").unwrap(), -128);
        assert!(i8::divide::<true>(-128, -1, "").is_err());
        assert!(i8::left::<true>(64, 1, "").is_err());
        assert_eq!(i8::left::<true>(-64, 1, "").unwrap(), -128);
        assert!(u8::left::<false>(0, 8, "").is_err());
        assert_eq!(i8::unsigned_right(-2, 1, "").unwrap(), 127);
        assert_eq!(i8::right(-2, 1, "").unwrap(), -1);
        assert!(i8::unsigned_right(1, 8, "").is_err());
        assert_eq!(u32::from_float(-0.5, "").unwrap(), 0);
        assert!(u64::from_float(18446744073709551616.0, "").is_err());
        assert!(i64::from_float(f64::NAN, "").is_err());
    }
}
