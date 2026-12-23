"""Du fichier IFC aux tonnes de déchets par matériau."""

from datetime import datetime, timezone

from app import simulated_model
from app.ifc_extraction import extract
from app.materials import BY_CODE, clean_name
from app.waste_factors import FactorModel

GENERAL_WARNING = "Estimation expérimentale, non validée sur des déchets réels."
MIN_COVERAGE_FOR_CHECK = 0.9


def predict_ifc(path: str, overrides=None, gross_floor_area_m2=None, building_type=None) -> dict:
    extraction = extract(path, {clean_name(key): code for key, code in (overrides or {}).items()})
    model = FactorModel.load()
    results = []
    for code, volume in extraction.volumes.items():
        material = BY_CODE[code]
        mass = volume * material.density_kg_m3 / 1000
        factor, factor_source = model.factor_for(material.training_fraction)
        results.append({
            "material_category": code,
            "label": material.label,
            "ewc_code": material.ewc_code,
            "volume_m3": volume,
            "density_kg_m3": material.density_kg_m3,
            "bim_mass_t": mass,
            "waste_factor": factor,
            "predicted_quantity": mass * factor,
            "unit": "tonne",
            "confidence_interval": None,
            "confidence_score": None,
            "element_count": len(extraction.elements[code]),
            "bim_material_names": sorted(extraction.names[code]),
            "assumptions": [f"Densité : {material.density_source}", f"Facteur : {factor_source}"],
            "warnings": [],
        })
    results.sort(key=lambda row: row["predicted_quantity"], reverse=True)

    unresolved = sorted(
        ({"name": name, "reason": item["reason"], "volume_m3": item["volume_m3"],
          "element_count": len(item["elements"]), "ifc_classes": sorted(item["classes"])}
         for name, item in extraction.unresolved.items()),
        key=lambda item: item["volume_m3"], reverse=True)
    identified_volume = sum(extraction.volumes.values())
    all_volume = identified_volume + sum(item["volume_m3"] for item in unresolved)
    coverage = identified_volume / all_volume if all_volume else None
    total = sum(row["predicted_quantity"] for row in results)

    warnings = [GENERAL_WARNING]
    if results:
        outcome = "ESTIMATED"
    elif unresolved:
        outcome = "MATERIALS_NEEDED"
    else:
        outcome = "NO_BUILDING_ELEMENTS"
    if extraction.volume_corrected:
        warnings.append(f"{extraction.volume_corrected} volume(s) faux dans le fichier IFC, recalculé(s) depuis la géométrie 3D.")
    if unresolved:
        warnings.append("Le total est incomplet : des volumes n’ont pas de matériau fiable. "
                        "Choisissez leur matériau pour les ajouter.")
    if extraction.without_volume:
        warnings.append(f"{extraction.without_volume} élément(s) sans volume ne sont pas comptés.")
    if extraction.unidentified_proxies:
        warnings.append(f"{extraction.unidentified_proxies} objet(s) générique(s) sans matériau reconnu ne sont pas comptés.")

    area_from_ifc = gross_floor_area_m2 is None and extraction.gross_floor_area_m2 is not None
    area = gross_floor_area_m2 or extraction.gross_floor_area_m2
    low, high = simulated_model.STUDY_RANGE_KG_M2
    rate = total * 1000 / area if area else None
    return {
        "status": "SUCCEEDED",
        "outcome": outcome,
        "model": {"name": model.metadata["model_name"], "version": model.metadata["model_version"]},
        "analysis_type": "DEMOLITION_WASTE_ESTIMATION",
        "project_name": extraction.project_name,
        "ifc_schema": extraction.schema,
        "results": results,
        "total_predicted_t": total,
        "unit": "tonne",
        "unresolved": unresolved,
        # Matériau principal (plus grand volume) de chaque élément, par GlobalId.
        "element_materials": {guid: max(volumes, key=volumes.get)
                              for guid, volumes in extraction.by_element.items()},
        "identified_volume_share": coverage,
        "extraction": {
            "volumes_from_ifc": extraction.volume_from_ifc,
            "volumes_from_geometry": extraction.volume_from_geometry,
            "declared_volumes_corrected": extraction.volume_corrected,
            "elements_without_volume": extraction.without_volume,
            "assemblies_replaced_by_parts": extraction.skipped_parents,
            "elements_out_of_scope": extraction.out_of_scope,
        },
        "floor_area_check": {
            "gross_floor_area_m2": area,
            "from_ifc": area_from_ifc,
            "rate_kg_m2": rate,
            "study_range_kg_m2": [low, high],
            # Un total incomplet ne peut pas être comparé honnêtement à l'étude.
            "within_study_range": low <= rate <= high if rate and coverage >= MIN_COVERAGE_FOR_CHECK else None,
        },
        "simulated_comparison": simulated_model.predict(building_type, area) if building_type and area else None,
        "warnings": warnings,
        "processed_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }
