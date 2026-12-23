"""Lecture d'un fichier IFC : volumes par matériau, sans double comptage.

Un volume qui ne peut pas être attribué de façon fiable n'est jamais deviné : il est
retourné dans ``unresolved`` pour que l'utilisateur choisisse le matériau.
"""

from collections import defaultdict
from dataclasses import dataclass, field

import ifcopenshell
import ifcopenshell.geom
import ifcopenshell.util.element as element_util
import ifcopenshell.util.shape as shape_util
import ifcopenshell.util.unit as unit_util

from app.materials import BY_CODE, IGNORED, classify, clean_name, may_contain_asbestos

BUILDING_CLASSES = (
    "IfcWall", "IfcSlab", "IfcBeam", "IfcColumn", "IfcMember", "IfcPlate", "IfcRoof",
    "IfcCovering", "IfcStair", "IfcStairFlight", "IfcRamp", "IfcRampFlight", "IfcRailing",
    "IfcFooting", "IfcPile", "IfcDoor", "IfcWindow", "IfcCurtainWall", "IfcChimney",
    "IfcShadingDevice", "IfcBuildingElementPart", "IfcBuildingElementProxy",
    "IfcReinforcingBar", "IfcReinforcingMesh",
)
SURFACE_CLASSES = ("IfcWall", "IfcSlab", "IfcRoof", "IfcCovering")
# Une tôle ou une ossature dessinée comme une couche pleine donnerait des tonnages absurdes.
MAX_SOLID_METAL_THICKNESS_M = 0.01
# Certains exports déclarent des volumes 1 000 fois trop grands : au-delà de ce seuil,
# le volume déclaré est comparé à la géométrie 3D, qui l'emporte si l'écart dépasse x2.
CHECK_DECLARED_ABOVE_M3 = 20

UNRESOLVED = "UNRESOLVED"
NO_MATERIAL = "Matériau absent"
SPLIT_UNKNOWN = "Répartition entre matériaux inconnue"
UNKNOWN_NAME = "Nom de matériau non reconnu"
SOLID_METAL = "Métal modélisé comme un bloc plein"
ASBESTOS = "Amiante possible : diagnostic obligatoire"


class InvalidIfcError(ValueError):
    """Le fichier n'est pas un IFC exploitable."""


@dataclass
class Extraction:
    schema: str
    project_name: str | None
    gross_floor_area_m2: float | None
    volumes: dict = field(default_factory=lambda: defaultdict(float))
    elements: dict = field(default_factory=lambda: defaultdict(set))
    names: dict = field(default_factory=lambda: defaultdict(set))
    unresolved: dict = field(default_factory=dict)
    # GlobalId -> {code matériau, IGNORED ou UNRESOLVED: volume}, pour colorer la vue 3D.
    by_element: dict = field(default_factory=lambda: defaultdict(lambda: defaultdict(float)))
    volume_from_ifc: int = 0
    volume_from_geometry: int = 0
    volume_corrected: int = 0
    without_volume: int = 0
    skipped_parents: int = 0
    out_of_scope: int = 0
    unidentified_proxies: int = 0


def _open(path: str):
    try:
        model = ifcopenshell.open(path)
    except Exception as exc:
        raise InvalidIfcError("Fichier IFC illisible ou endommagé") from exc
    if not model.by_type("IfcProject"):
        raise InvalidIfcError("Le fichier IFC ne contient aucun projet")
    return model


def _quantities(element, volume_scale: float, length_scale: float):
    """Volume net déclaré, surface et épaisseur de chaque couche (exports Revit)."""
    net = gross = None
    layer_widths: dict[str, float] = {}
    for relation in getattr(element, "IsDefinedBy", None) or []:
        if not relation.is_a("IfcRelDefinesByProperties"):
            continue
        definition = relation.RelatingPropertyDefinition
        if not definition.is_a("IfcElementQuantity"):
            continue
        for quantity in definition.Quantities or []:
            if quantity.is_a("IfcQuantityVolume") and quantity.VolumeValue > 0:
                if quantity.Name == "NetVolume":
                    net = quantity.VolumeValue * volume_scale
                elif quantity.Name == "GrossVolume":
                    gross = quantity.VolumeValue * volume_scale
            elif quantity.is_a("IfcPhysicalComplexQuantity"):
                for sub in quantity.HasQuantities:
                    if sub.is_a("IfcQuantityLength") and sub.Name == "Width":
                        layer_widths[quantity.Name] = sub.LengthValue * length_scale
    return net or gross, layer_widths


def _geometry_volumes(model, elements) -> dict[int, float]:
    if not elements:
        return {}
    volumes = {}
    iterator = ifcopenshell.geom.iterator(ifcopenshell.geom.settings(), model, 2, include=elements)
    if not iterator.initialize():
        return volumes
    while True:
        shape = iterator.get()
        volume = abs(shape_util.get_volume(shape.geometry))
        if volume > 0:
            volumes[shape.id] = float(volume)
        if not iterator.next():
            return volumes


def _shares(element, layer_widths, length_scale):
    """[(nom, part du volume ou None, épaisseur ou None)] pour un élément."""
    material = element_util.get_material(element, should_skip_usage=True)
    if material is None:
        return []
    layers = None
    if material.is_a("IfcMaterialLayerSet"):
        layers = [(layer.Material.Name if layer.Material else "", layer.LayerThickness * length_scale)
                  for layer in material.MaterialLayers]
    elif material.is_a("IfcMaterialConstituentSet"):
        parts = [(part.Material.Name, part.Name, part.Fraction) for part in material.MaterialConstituents or []]
        if parts and all(fraction for _, _, fraction in parts):
            return [(name, fraction, None) for name, _, fraction in parts]
        widths = [(name, layer_widths.get(label or name) or layer_widths.get(name)) for name, label, _ in parts]
        if parts and all(width for _, width in widths):
            layers = widths
    if layers:
        total = sum(width for _, width in layers)
        if total > 0:
            return [(name, width / total, width) for name, width in layers if width > 0]
    names = list(dict.fromkeys(item.Name or "" for item in element_util.get_materials(element)))
    if len(names) == 1:
        return [(names[0], 1.0, None)]
    codes = {classify(name) for name in names} - {IGNORED}
    if len(codes) == 1 and None not in codes:
        return [(names[0], 1.0, None)]
    return [(name, None, None) for name in names]


def _floor_area(model, area_scale: float) -> float | None:
    total = 0.0
    for storey in model.by_type("IfcBuildingStorey"):
        for quantities in element_util.get_psets(storey, qtos_only=True).values():
            area = quantities.get("GrossFloorArea")
            if isinstance(area, (int, float)) and area > 0:
                total += area * area_scale
                break
    return total or None


def extract(path: str, overrides: dict[str, str] | None = None) -> Extraction:
    overrides = overrides or {}
    model = _open(path)
    volume_scale = unit_util.calculate_unit_scale(model, "VOLUMEUNIT")
    length_scale = unit_util.calculate_unit_scale(model, "LENGTHUNIT")
    result = Extraction(
        schema=model.schema,
        project_name=model.by_type("IfcProject")[0].Name or None,
        gross_floor_area_m2=_floor_area(model, unit_util.calculate_unit_scale(model, "AREAUNIT")),
    )

    kept, declared, needs_geometry = [], {}, []
    for element in model.by_type("IfcElement"):
        if element.is_a("IfcFeatureElement") or element.is_a("IfcVirtualElement"):
            continue
        parts = element_util.get_parts(element)
        if any(part.is_a("IfcElement") for part in parts):
            result.skipped_parents += 1  # ses parties sont comptées à sa place
            continue
        if not any(element.is_a(name) for name in BUILDING_CLASSES):
            result.out_of_scope += 1
            continue
        kept.append(element)
        declared[element.id()] = _quantities(element, volume_scale, length_scale)
        stated = declared[element.id()][0]
        if (stated is None or stated > CHECK_DECLARED_ABOVE_M3) and element.Representation:
            needs_geometry.append(element)

    measured = _geometry_volumes(model, needs_geometry)

    def leave_unresolved(key, reason, volume, element):
        item = result.unresolved.setdefault(
            key, {"reason": reason, "volume_m3": 0.0, "elements": set(), "classes": set()})
        item["volume_m3"] += volume
        item["elements"].add(element.id())
        item["classes"].add(element.is_a())

    for element in kept:
        volume, layer_widths = declared[element.id()]
        real = measured.get(element.id())
        corrected = bool(volume and real and not 0.5 <= volume / real <= 2)
        from_ifc = volume is not None and not corrected
        if not from_ifc:
            volume = real
        if not volume:
            result.without_volume += 1
            continue
        shares = _shares(element, layer_widths, length_scale)
        if not shares and element.is_a("IfcReinforcingElement"):
            shares = [("Acier d'armature", 1.0, None)]
        is_proxy = element.is_a("IfcBuildingElementProxy")
        codes = [overrides.get(clean_name(name)) or classify(name) for name, _, _ in shares]
        if is_proxy and not any(codes):
            # Volumes d'esquisse, places de parking, etc. : pas des matériaux à démolir.
            result.unidentified_proxies += 1
            continue
        result.volume_corrected += corrected
        if from_ifc:
            result.volume_from_ifc += 1
        else:
            result.volume_from_geometry += 1

        def assign(key, reason, amount):
            """Applique le choix de l'utilisateur, sinon laisse le volume à vérifier."""
            choice = overrides.get(key)
            result.by_element[element.GlobalId][choice or UNRESOLVED] += amount
            if choice is None:
                leave_unresolved(key, reason, amount, element)
            elif choice != IGNORED:
                add(choice, amount, key)

        def add(code, amount, name):
            result.volumes[code] += amount
            result.elements[code].add(element.id())
            result.names[code].add(name)

        if not shares:
            assign(f"{NO_MATERIAL} ({element.is_a()})", NO_MATERIAL, volume)
            continue
        if any(share is None for _, share, _ in shares):
            label = " + ".join(sorted({clean_name(name) or "?" for name, _, _ in shares}))
            assign(label, SPLIT_UNKNOWN, volume)
            continue
        for (name, share, thickness), code in zip(shares, codes):
            amount, label = volume * share, clean_name(name) or "?"
            if code == IGNORED:
                # Volume nul : tout autre matériau de l'élément reste le principal.
                result.by_element[element.GlobalId][IGNORED] += 0
                continue
            if code is None:
                assign(label, ASBESTOS if may_contain_asbestos(name) else UNKNOWN_NAME, amount)
                continue
            surface = any(element.is_a(item) for item in SURFACE_CLASSES)
            thin = thickness is not None and thickness <= MAX_SOLID_METAL_THICKNESS_M
            if BY_CODE[code].is_metal and surface and not thin:
                assign(f"{label} (bloc plein)", SOLID_METAL, amount)
                continue
            result.by_element[element.GlobalId][code] += amount
            add(code, amount, label)
    return result
