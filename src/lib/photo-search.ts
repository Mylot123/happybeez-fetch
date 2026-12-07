/** Only literal words enter PostgREST filters; punctuation cannot change the query. */
export function photoSearchWords(query: string): string[] {
  return [...new Set(query.toLocaleLowerCase("nl-NL").match(/[\p{L}\p{N}]+/gu) ?? [])]
    .filter((word) => word.length >= 2).slice(0, 10);
}

export function photoSearchFilter(words: string[], folderIds: string[] = []): string {
  const clauses = words.flatMap((word) => [
    `title.ilike.*${word}*`, `caption.ilike.*${word}*`, `storage_path.ilike.*${word}*`,
  ]);
  if (words.length) clauses.push(`tags.ov.{${words.join(",")}}`);
  if (folderIds.length) clauses.push(`folder_id.in.(${folderIds.join(",")})`);
  return clauses.join(",");
}