import { it, expect } from "vitest";
import { parseCSV, template } from "../src/manual";
it("acepta la plantilla y columnas separadas por punto y coma", () => {
  expect(parseCSV(template)).toHaveLength(3);
  expect(parseCSV("\ufefffecha;metrica;valor\r\n2024-02-29;Clics;0")).toEqual([
    { date: "2024-02-29", metric: "clics", value: 0 },
  ]);
});
it.each([
  "2026-02-30,clics,1",
  "2026-02-28,email,1",
  "2026-02-28,clics,-1",
  "2026-02-28,clics,=A2",
  "2026-11-01,clics,2",
])("bloquea filas inválidas o repetidas %s", (row) => {
  expect(() => parseCSV(template + row)).toThrow();
});
