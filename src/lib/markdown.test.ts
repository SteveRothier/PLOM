import { describe, expect, it } from "vitest";
import { markdownToContent } from "./markdown";

describe("niveaux Markdown", () => {
  it("conserve les cinq niveaux de titre", () => {
    const blocks = markdownToContent("# Un\n## Deux\n### Trois\n#### Quatre\n##### Cinq");
    expect(blocks.map((block) => block.attrs?.level)).toEqual([1, 2, 3, 4, 5]);
  });
});
