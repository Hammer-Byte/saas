/** Await every promise-valued property together, keeping key order. */
export async function resolveProps(props) {
    const values = await Promise.all(Object.values(props));
    return Object.fromEntries(Object.keys(props).map((key, index) => [key, values[index]]));
}
