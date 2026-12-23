"""Catalogue des matériaux : reconnaissance des noms BIM, densités, codes EWC."""

import re
import unicodedata
from dataclasses import dataclass

STUDY = "Cha et al. 2017, tableau 2"
USUAL = "valeur courante, à vérifier"

IGNORED = "IGNORE"


@dataclass(frozen=True)
class Material:
    code: str
    label: str
    density_kg_m3: float
    density_source: str
    ewc_code: str
    pattern: str
    is_metal: bool = False
    training_fraction: str | None = None  # libellé WasteFraction dans train.csv


# L'ordre compte : la première expression trouvée l'emporte
# (« laine de verre » avant « verre », « concrete block » avant « concrete »).
MATERIALS = [
    Material("INSULATION", "Isolant", 40, USUAL, "17 06 04",
             r"insulation|isolant|isolati|glaswol|glass wool|dammung|warmedamm|mineralwolle|laine|\bwool|polystyr|\bxps\b|\beps\b|fiberglass"),
    Material("GYPSUM", "Plâtre", 900, USUAL, "17 08 02",
             r"plasterboard|\bplaster\b|gypsum|\bgips|platre|placo|drywall|\bba13\b"),
    Material("MEMBRANE", "Étanchéité / bitume", 1200, USUAL, "17 03 02",
             r"membrane|bitum|\bepdm\b|damp.?proof|etancheite|abdichtung|asphalt"),
    Material("BLOCK", "Parpaing / bloc", 1900, STUDY, "17 01 01",
             r"\bblocks?\b|parpaing|agglo|kalksandstein|kalkzandsteen|masonry units?|\bcmu\b"),
    Material("BRICK", "Brique", 2000, STUDY, "17 01 02", r"brick|brique|ziegel|klinker|baksteen"),
    Material("MORTAR", "Mortier / chape", 2000, STUDY, "17 01 07",
             r"mortar|mortier|\bgrout|dekvloer|screed|\bchape|estrich|\benduit|\bputz"),
    Material("LIGHT_CONCRETE", "Béton léger / cellulaire", 1200, USUAL, "17 01 01",
             r"leichtbeton|porenbeton|cellenbeton|lightweight concrete|aerated concrete|beton (leger|cellulaire)"),
    Material("CONCRETE", "Béton", 2300, STUDY, "17 01 01",
             r"concrete|beton", training_fraction="ReinforcedConcrete"),
    Material("ALUMINIUM", "Aluminium", 2700, "train.csv", "17 04 02", r"alumini?um",
             True, "Aluminium"),
    Material("COPPER", "Cuivre / bronze / laiton", 8800, USUAL, "17 04 01",
             r"copper|cuivre|kupfer|bronze|brass|laiton", True),
    Material("STEEL", "Acier", 7850, "train.csv", "17 04 05",
             r"steel|acier|stahl|rebar|\biron\b|metal deck|metal - decking|metal.*\bstud\b", True, "Steel"),
    Material("GLASS", "Verre", 2500, "train.csv", "17 02 02",
             r"glass|\bglas\b|\bverre|vitrage", training_fraction="Glass"),
    Material("WOOD", "Bois", 590, STUDY, "17 02 01",
             r"wood|\bbois\b|\bholz|\bholzdiel|\bhout\b|timber|lumber|plywood|\bpine\b|contreplaque"),
    Material("STONE", "Pierre naturelle", 2700, USUAL, "17 05 04",
             r"\bstone\b|\bpierre|granit|marble|marbre|naturstein"),
    Material("CERAMIC", "Céramique / carrelage", 2300, STUDY, "17 01 03",
             r"ceramic|ceramique|carrelage|keramik|fliese|porcelain|faience|(?<!ceiling )\btiles?\b|\btuile"),
    Material("PLASTIC", "Plastique", 1200, STUDY, "17 02 03",
             r"plastic|plastique|kunststoff|\bpvc\b|polyethyl"),
    Material("SOIL", "Terre / gravier / remblai", 1800, USUAL, "17 05 04",
             r"\bsoil|\bterre\b|rubble|remblai|gravel|gravier|\bsand\b|\bsable|\bkies\b|\bearth\b"),
]
BY_CODE = {material.code: material for material in MATERIALS}

_AIR = re.compile(r"^(luftschicht|leer|air|air gap|air layer|air space|(misc\. )?air layers - air space|lame d'air|void|vide)$")
_ASBESTOS = re.compile(r"asbest|amiante|fibro-?ciment|fibre cement")


def normalize(name: str) -> str:
    text = unicodedata.normalize("NFKD", name or "")
    text = "".join(char for char in text if not unicodedata.combining(char)).lower().strip()
    return re.sub(r"\s+", " ", text)


def clean_name(name: str) -> str:
    """Retire l'identifiant numérique qu'ArchiCAD ajoute (« Stahlbeton 65690 »)."""
    return re.sub(r"\s+\d{4,}$", "", (name or "").strip())


def may_contain_asbestos(name: str) -> bool:
    return bool(_ASBESTOS.search(normalize(name)))


def classify(name: str) -> str | None:
    """Code matériau, IGNORED pour une lame d'air, None si le nom n'est pas reconnu."""
    text = normalize(clean_name(name))
    if not text or may_contain_asbestos(text):
        return None
    if _AIR.match(text):
        return IGNORED
    for material in MATERIALS:
        if re.search(material.pattern, text):
            return material.code
    return None
