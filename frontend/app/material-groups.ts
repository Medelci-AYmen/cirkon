/** Familles affichées dans les couches, le résumé et la maquette 3D. `id` nomme la hachure. */
export const MAIN_MATERIALS = [
  { id: "beton", label: "Béton", color: "#a9aeb0", codes: ["CONCRETE", "LIGHT_CONCRETE"] },
  { id: "brique", label: "Brique et parpaing", color: "#a14a26", codes: ["BRICK", "BLOCK"] },
  { id: "acier", label: "Acier", color: "#2b5890", codes: ["STEEL"] },
  { id: "bois", label: "Bois", color: "#dc9a22", codes: ["WOOD"] },
  { id: "verre", label: "Verre", color: "#149480", codes: ["GLASS"] },
];
export const OTHER = { id: "autres", label: "Autres matériaux", color: "#3f3633" };
export const TO_CHECK = { id: "verifier", label: "À vérifier", color: "#dc2f63" };
export const NOT_COUNTED = { id: "exclu", label: "Non compté", color: "#c4c0b4" };

export function groupOf(code: string | undefined) {
  if (code === undefined || code === "IGNORE") return NOT_COUNTED;
  if (code === "UNRESOLVED") return TO_CHECK;
  return MAIN_MATERIALS.find(({ codes }) => codes.includes(code)) ?? OTHER;
}

/** Légende : seulement les familles présentes dans l'estimation. */
export function legendOf(elementMaterials: Record<string, string>) {
  const used = new Set(Object.values(elementMaterials).map(groupOf));
  return [...MAIN_MATERIALS, OTHER, TO_CHECK, NOT_COUNTED].filter(
    (group) => group === NOT_COUNTED || used.has(group),
  );
}
