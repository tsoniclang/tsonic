#![forbid(unsafe_code)]

use crate::{Failure, fault, list};

#[inline]
pub fn check(index: u32, count: u32, place: &'static str) -> Result<(), Failure> {
    if index < count { Ok(()) } else { Err(fault::bounds(place)) }
}

#[inline]
pub fn split_check(index: u32, count: u32, place: &'static str) -> Result<(), Failure> {
    if index <= count { Ok(()) } else { Err(fault::bounds(place)) }
}

#[inline]
fn range(start: u32, end: u32, len: usize, place: &'static str) -> Result<std::ops::Range<usize>, Failure> {
    if start > end { return Err(fault::wrongorder(place)); }
    split_check(end, list::count(len), place)?;
    Ok(start as usize..end as usize)
}

// Empty<T> has no inline T. The result is tied to the corresponding loan.
#[inline]
pub fn empty<T>(_: &crate::Empty<T>) -> &[T] { &[] }

#[inline]
pub fn empty_mut<T>(_: &mut crate::Empty<T>) -> &mut [T] { &mut [] }

#[inline]
pub fn whole<T>(items: &[T]) -> &[T] { items }

#[inline]
pub fn whole_mut<T>(items: &mut [T]) -> &mut [T] { items }

#[inline]
pub fn part<'a, T>(items: &'a [T], start: u32, end: u32, place: &'static str) -> Result<&'a [T], Failure> {
    let bounds = range(start, end, items.len(), place)?;
    Ok(&items[bounds])
}

#[inline]
pub fn part_mut<'a, T>(items: &'a mut [T], start: u32, end: u32, place: &'static str) -> Result<&'a mut [T], Failure> {
    let bounds = range(start, end, items.len(), place)?;
    Ok(&mut items[bounds])
}

#[inline]
pub fn from<'a, T>(items: &'a [T], start: u32, place: &'static str) -> Result<&'a [T], Failure> {
    split_check(start, list::count(items.len()), place)?;
    Ok(&items[start as usize..])
}

#[inline]
pub fn from_mut<'a, T>(items: &'a mut [T], start: u32, place: &'static str) -> Result<&'a mut [T], Failure> {
    split_check(start, list::count(items.len()), place)?;
    Ok(&mut items[start as usize..])
}

#[inline]
pub fn split<'a, T>(items: &'a [T], at: u32, place: &'static str) -> Result<(&'a [T], &'a [T]), Failure> {
    split_check(at, list::count(items.len()), place)?;
    Ok(halves(items, at))
}

#[inline]
pub fn split_mut<'a, T>(items: &'a mut [T], at: u32, place: &'static str)
    -> Result<(&'a mut [T], &'a mut [T]), Failure> {
    split_check(at, list::count(items.len()), place)?;
    Ok(halves_mut(items, at))
}

#[inline]
pub fn halves<T>(items: &[T], at: u32) -> (&[T], &[T]) { items.split_at(at as usize) }

#[inline]
pub fn halves_mut<T>(items: &mut [T], at: u32) -> (&mut [T], &mut [T]) { items.split_at_mut(at as usize) }

// The private lane operations use the source's closed numeric type and extent.
pub type Packed<T, const N: usize> = [T; N];

#[inline]
pub fn load<T: Copy, const N: usize>(items: &[T], at: u32) -> Packed<T, N> {
    if N == 0 { return core::array::from_fn(|_| unreachable!()); }
    *items[at as usize..].first_chunk().expect("complete lane range")
}

#[inline]
pub fn store<T: Copy, const N: usize>(lanes: &Packed<T, N>, items: &mut [T], at: u32) {
    if N == 0 { return; }
    *items[at as usize..].first_chunk_mut().expect("complete lane range") = *lanes;
}

#[inline]
pub fn gather<T: Copy, const N: usize>(items: &[T], positions: &[u32; N]) -> Packed<T, N> {
    core::array::from_fn(|i| items[positions[i] as usize])
}

#[cfg(test)]
mod tests {
    #[test]
    fn numeric_lanes_keep_order_and_do_not_alias() {
        let mut values = [8_u16, 5, 3, 1, 0];
        let lanes = super::load::<_, 3>(&values, 1);
        super::store(&lanes, &mut values, 2);
        assert_eq!(values, [8, 5, 5, 3, 1]);
        assert_eq!(lanes, [5, 3, 1]);
        assert_eq!(super::gather(&values, &[4, 0, 4]), [1, 8, 1]);
        assert_eq!(super::load::<_, 0>(&values, u32::MAX), []);
        super::store(&[], &mut values, u32::MAX);
        assert_eq!(super::gather(&values, &[]), []);
        assert_eq!(std::mem::align_of::<super::Packed<u16, 3>>(), std::mem::align_of::<u16>());
    }

    use super::*;

    #[test]
    fn ordering_precedes_bounds() {
        assert_eq!(part(&[1][..], 3, 2, "p").unwrap_err().message().as_str(), "The end is before the start");
        assert!(part(&[1][..], 1, 1, "p").unwrap().is_empty());
        assert!(check(1, 1, "p").is_err());
        assert!(part(&[1][..], 0, 2, "p").is_err());
    }
}

#[cfg(test)]
mod views {
    use super::*;

    #[test]
    fn split_retains_two_disjoint_mutable_regions() {
        let mut source = [1, 2, 3];
        let (a, b) = split_mut(&mut source[..], 1, "p").unwrap();
        a[0] = 4;
        b[1] = 6;
        assert_eq!(source, [4, 2, 6]);
        assert!(split(&source[..], 3, "p").is_ok());
        assert!(split(&source[..], 4, "p").is_err());
    }
}
