use crate::{Failure, fault, list};

pub fn check(index: u32, count: u32, place: &'static str) -> Result<(), Failure> {
    if index < count { Ok(()) } else { Err(fault::bounds(place)) }
}

pub fn split_check(index: u32, count: u32, place: &'static str) -> Result<(), Failure> {
    if index <= count { Ok(()) } else { Err(fault::bounds(place)) }
}

fn range(start: u32, end: u32, len: usize, place: &'static str) -> Result<std::ops::Range<usize>, Failure> {
    if start > end { return Err(fault::wrongorder(place)); }
    split_check(end, list::count(len), place)?;
    Ok(start as usize..end as usize)
}

pub fn part<'a, T>(items: &'a [T], start: u32, end: u32, place: &'static str) -> Result<&'a [T], Failure> {
    let bounds = range(start, end, items.len(), place)?;
    Ok(&items[bounds])
}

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
