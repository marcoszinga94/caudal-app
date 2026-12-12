// Canonicalización determinista del payload.
//
// La firma se calcula sobre este string, no sobre el JSON "bonito" que ve el
// usuario. Ordenar las claves recursivamente hace que el mismo objeto produzca
// siempre el mismo payload, sin importar cómo se serializó o se volvió a parsear.

const sortValue = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(sortValue);
  if (value !== null && typeof value === "object") {
    return Object.keys(value as Record<string, unknown>)
      .sort()
      .reduce<Record<string, unknown>>((sorted, key) => {
        const item = (value as Record<string, unknown>)[key];
        // `undefined` no forma parte de JSON: se omite para que el payload no
        // cambie según cómo se construyó el objeto.
        if (item !== undefined) sorted[key] = sortValue(item);
        return sorted;
      }, {});
  }
  if (typeof value === "number" && !Number.isFinite(value)) {
    throw new Error(`Non-finite number in passport payload: ${value}`);
  }
  return value;
};

/** JSON canónico: claves ordenadas, sin espacios, valores finitos. */
export const canonicalize = (value: unknown): string => JSON.stringify(sortValue(value));
