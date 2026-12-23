"""CO₂ évité quand un matériau est recyclé au lieu d'aller en décharge.

Source : US EPA, Waste Reduction Model (WARM) version 16, décembre 2023,
tableaux « Net Emissions ». Valeurs en t CO₂e par tonne courte (907,18474 kg).
https://www.epa.gov/waste-reduction-model/documentation-waste-reduction-model

Ces moyennes américaines donnent un ordre de grandeur pour l'Algérie, pas une mesure.
Un matériau sans facteur dans WARM (brique, parpaing, mortier...) n'est pas calculé.
"""

from dataclasses import dataclass

SHORT_TON_KG = 907.18474


@dataclass(frozen=True)
class Factor:
    recycling: float
    landfill: float
    exhibit: str

    @property
    def avoided_per_kg(self) -> float:
        """kg CO₂e évités par kg de matériau. Négatif si le recyclage émet plus."""
        return (self.landfill - self.recycling) * 1000 / SHORT_TON_KG


FACTORS = {
    "CONCRETE": Factor(-0.01, 0.02, "Béton concassé en granulats, tableau 5-3"),
    "STEEL": Factor(-1.93, 0.02, "Acier de structure, tableau 9-3"),
    "ALUMINIUM": Factor(-7.20, 0.02, "Lingot d’aluminium, tableau 2-7"),
    "COPPER": Factor(-4.49, 0.02, "Fil de cuivre, tableau 2-7"),
    "GLASS": Factor(-0.28, 0.02, "Verre d’emballage, tableau 1-4"),
    "GYPSUM": Factor(0.03, -0.06, "Plaque de plâtre, tableau 6-5"),
    # WARM ne recycle pas le bois de charpente, il le compte comme réemployé.
    "WOOD": Factor(-1.66, -0.92, "Bois de charpente réemployé, tableau 12-3"),
}


def avoided_kg(material_code: str, weight_kg: int) -> int | None:
    factor = FACTORS.get(material_code)
    return None if factor is None else round(weight_kg * factor.avoided_per_kg)
