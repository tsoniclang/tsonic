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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ordering_precedes_bounds() {
        assert_eq!(part(&[1], 3, 2, "p").unwrap_err().message().as_str(), "The end is before the start");
        assert!(part(&[1], 1, 1, "p").unwrap().is_empty());
        assert!(check(1, 1, "p").is_err());
        assert!(part(&[1], 0, 2, "p").is_err());
    }
}

#[inline]
pub fn length<T>(items: &[T]) -> u32 { list::count(items.len()) }
#[inline]
pub fn whole<T>(items: &[T]) -> *const [T] { items }
#[inline]
pub fn whole_mut<T>(items: &mut [T]) -> *mut [T] { items }

#[inline]
pub fn from<'a, T>(items: &'a [T], start: u32, place: &'static str) -> Result<&'a [T], Failure> {
    items.get(start as usize..).ok_or_else(|| fault::bounds(place))
}

#[inline]
pub fn from_mut<'a, T>(items: &'a mut [T], start: u32, place: &'static str) -> Result<&'a mut [T], Failure> {
    items.get_mut(start as usize..).ok_or_else(|| fault::bounds(place))
}

#[inline]
pub fn split<T>(items: &[T], at: u32, place: &'static str) -> Result<(*const [T], *const [T]), Failure> {
    split_check(at, length(items), place)?;
    Ok(halves(items, at))
}

#[inline]
pub fn split_mut<T>(items: &mut [T], at: u32, place: &'static str) -> Result<(*mut [T], *mut [T]), Failure> {
    split_check(at, length(items), place)?;
    Ok(halves_mut(items, at))
}

#[inline]
pub fn halves<T>(items: &[T], at: u32) -> (*const [T], *const [T]) {
    let (left, right) = items.split_at(at as usize);
    (left, right)
}

#[inline]
pub fn halves_mut<T>(items: &mut [T], at: u32) -> (*mut [T], *mut [T]) {
    let (left, right) = items.split_at_mut(at as usize);
    (left, right)
}

#[cfg(test)]
mod views {
    use super::*;

    #[test]
    fn split_retains_two_disjoint_mutable_regions() {
        let mut source = [1, 2, 3];
        let (a, b) = split_mut(&mut source, 1, "p").unwrap();
        // SAFETY: neither region overlaps the other and the array remains in place.
        unsafe {
            (&mut *a)[0] = 4;
            (&mut *b)[1] = 6;
        }
        assert_eq!(source, [4, 2, 6]);
        assert!(split(&source, 3, "p").is_ok());
        assert!(split(&source, 4, "p").is_err());
    }
}
