/** Three-way reconciliation of JSON. Lists with stable IDs can be edited independently. */
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const object = (a: unknown): a is Record<string, unknown> => !!a && typeof a === 'object' && !Array.isArray(a);
const keyed = (list: unknown): list is {id: string}[] =>
  Array.isArray(list) &&
  list.every((entry) => object(entry) && typeof entry.id === 'string') &&
  new Set(list.map((entry) => entry.id)).size === list.length;

export function mergeEdits<T>(base: T, local: T, remote: T) {
  const conflicts: string[] = [];
  function visit(a: unknown, b: unknown, c: unknown, path: string): unknown {
    if (same(a, b)) return c;
    if (same(a, c) || same(b, c)) return b;
    if (object(a) && object(b) && object(c)) {
      return Object.fromEntries(
        [...new Set([...Object.keys(b), ...Object.keys(c)])]
          .map((k) => [k, visit(a[k], b[k], c[k], path ? path + '.' + k : k)])
          .filter(([, v]) => v !== undefined),
      );
    }
    if (keyed(a) && keyed(b) && keyed(c)) {
      const ids = (rows: {id: string}[]) => rows.map((row) => row.id);
      const order = visit(ids(a), ids(b), ids(c), path + '.order') as string[];
      const left = new Map(b.map((r) => [r.id, r])),
        right = new Map(c.map((r) => [r.id, r])),
        prev = new Map(a.map((r) => [r.id, r]));
      return [...new Set([...order, ...ids(b), ...ids(c)])]
        .map((id) => visit(prev.get(id), left.get(id), right.get(id), path + '.' + id))
        .filter((v) => v !== undefined);
    }
    conflicts.push(path);
    return b;
  }
  return {value: visit(base, local, remote, '') as T, conflicts};
}
