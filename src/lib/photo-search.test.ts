import { test } from "node:test";
import assert from "node:assert/strict";
import { photoSearchFilter, photoSearchWords } from "./photo-search";

  test("supports bee names, nests and short species names", () => {
    assert.deepEqual(photoSearchWords("Metselbij nest Osmia BI"), ["metselbij", "nest", "osmia", "bi"]);
  });
  test("treats punctuation as text instead of query operators", () => {
    assert.deepEqual(photoSearchWords('nest*,title.eq.(test)'), ["nest", "title", "eq", "test"]);
  });
  test("searches filenames, tags and folders", () => {
    const filter = photoSearchFilter(["nest"], ["123e4567-e89b-12d3-a456-426614174000"]);
    assert.ok(filter.includes("title.ilike.*nest*"));
    assert.ok(filter.includes("storage_path.ilike.*nest*"));
    assert.ok(filter.includes("tags.ov.{nest}"));
    assert.ok(filter.includes("folder_id.in.(123e4567-e89b-12d3-a456-426614174000)"));
  });