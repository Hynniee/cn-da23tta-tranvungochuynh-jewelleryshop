export const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
function near(a: string, b: string) {
  if (a.length < 4 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length)
    return (
      a.slice(i + Number(a.length > b.length)) ===
      b.slice(i + Number(b.length > a.length))
    );
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] &&
      a[i + 1] === b[i] &&
      a.slice(i + 2) === b.slice(i + 2))
  );
}
export function matchesSearch(text: string, query: string) {
  const q = fold(query.slice(0, 200));
  if (!q) return true;
  const value = fold(text),
    words = value.split(" ");
  return (
    value.replace(/ /g, "").includes(q.replace(/ /g, "")) ||
    q
      .split(" ")
      .every(
        (part) =>
          value.includes(part) ||
          (!/\d/.test(part) && words.some((word) => near(part, word))),
      )
  );
}
