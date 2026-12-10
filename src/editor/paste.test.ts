import { describe, expect, it } from "vitest";
import { sanitizePastedHtml } from "./paste";

describe("nettoyage du collage", () => {
  it("garde le texte mis en forme et retire les scripts", () => {
    const html = sanitizePastedHtml("<p>Bonjour <strong>gras</strong></p><script>alert(1)</script>");
    expect(html).toContain("Bonjour");
    expect(html).toContain("<strong>gras</strong>");
    expect(html).not.toContain("script");
    expect(html).not.toContain("alert");
  });

  it("ne garde une image que si son adresse est http", () => {
    expect(sanitizePastedHtml('<img src="javascript:alert(1)" onerror="alert(1)">')).not.toContain("<img");
    const kept = sanitizePastedHtml('<img src="https://example.com/a.png" onerror="alert(1)">');
    expect(kept).toContain("https://example.com/a.png");
    expect(kept).not.toContain("onerror");
  });

  it("retire les ancres de commentaire et les liens dangereux", () => {
    expect(sanitizePastedHtml('<span data-comment-id="abc">note</span>')).not.toContain("data-comment-id");
    const link = sanitizePastedHtml('<a href="javascript:alert(1)" onclick="alert(1)">lien</a>');
    expect(link).toContain("lien");
    expect(link).not.toContain("href");
    expect(link).not.toContain("onclick");
  });

  it("ramène un titre de niveau 6 au niveau 5", () => {
    expect(sanitizePastedHtml("<h6>Bas</h6>")).toContain("<h5>Bas</h5>");
  });
});
