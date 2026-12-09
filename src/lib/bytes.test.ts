import { describe, expect, it } from "vitest";
import { base64ToBytes, bytesToBase64, bytesToHex, hexToBytes } from "./bytes";

describe("octets", () => {
  it("fait l’aller-retour hexadécimal et base64", () => {
    const bytes = new Uint8Array([0, 15, 255, 16]);
    expect(hexToBytes(bytesToHex(bytes))).toEqual(bytes);
    expect(base64ToBytes(bytesToBase64(bytes))).toEqual(bytes);
  });
});
