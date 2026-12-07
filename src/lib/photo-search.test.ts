import { describe, expect, it } from "vitest";
import { photoSearchFilter, photoSearchWords } from "./photo-search";

describe("photo search", () => {
  it("supports bee names, nests and short species names", () => {
    expect(photoSearchWords("Metselbij nest Osmia BI")).toEqual(["metselbij", "nest", "osmia", "bi"]);
  });
  it("treats punctuation as text instead of query operators", () => {
    expect(photoSearchWords('nest*,title.eq.(test)')).toEqual(["nest", "title", "eq", "test"]);
  });
  it("searches filenames, tags and folders", () => {
    const filter = photoSearchFilter(["nest"], ["123e4567-e89b-12d3-a456-426614174000"]);
    expect(filter).toContain("title.ilike.*nest*");
    expect(filter).toContain("storage_path.ilike.*nest*");
    expect(filter).toContain("tags.ov.{nest}");
    expect(filter).toContain("folder_id.in.(123e4567-e89b-12d3-a456-426614174000)");
  });
});