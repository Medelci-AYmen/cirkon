import json
from pathlib import Path

import ifcopenshell
import ifcopenshell.api.aggregate
import ifcopenshell.api.context
import ifcopenshell.api.geometry
import ifcopenshell.api.material
import ifcopenshell.api.project
import ifcopenshell.api.pset
import ifcopenshell.api.root
import ifcopenshell.api.unit
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.materials import classify
from app.waste_factors import FactorModel

client = TestClient(app)
FZK = Path(__file__).resolve().parents[1] / "data" / "ifc" / "AC20-FZK-Haus.ifc"


@pytest.fixture
def model():
    file = ifcopenshell.api.project.create_file()
    ifcopenshell.api.root.create_entity(file, ifc_class="IfcProject", name="Test")
    ifcopenshell.api.unit.assign_unit(file, length={"is_metric": True, "raw": "METERS"})
    return file


def add(file, ifc_class, volume, materials=(), thicknesses=None):
    element = ifcopenshell.api.root.create_entity(file, ifc_class=ifc_class)
    if volume:
        qto = ifcopenshell.api.pset.add_qto(file, product=element, name="Qto_Test")
        qto.Quantities = [file.create_entity("IfcQuantityVolume", Name="NetVolume", VolumeValue=float(volume))]
    entities = [ifcopenshell.api.material.add_material(file, name=name) for name in materials]
    if thicknesses:
        layers = ifcopenshell.api.material.add_material_set(file, set_type="IfcMaterialLayerSet")
        for entity, thickness in zip(entities, thicknesses):
            layer = ifcopenshell.api.material.add_layer(file, layer_set=layers, material=entity)
            layer.LayerThickness = thickness
        ifcopenshell.api.material.assign_material(file, products=[element], material=layers)
    elif len(entities) == 1:
        ifcopenshell.api.material.assign_material(file, products=[element], material=entities[0])
    elif entities:
        constituents = ifcopenshell.api.material.add_material_set(file, set_type="IfcMaterialConstituentSet")
        for entity in entities:
            ifcopenshell.api.material.add_constituent(file, constituent_set=constituents, material=entity)
        ifcopenshell.api.material.assign_material(file, products=[element], material=constituents)
    return element


def post(content, name="model.ifc", **data):
    return client.post("/predict/ifc", files={"file": (name, content)}, data=data)


def estimate(file, **data):
    response = post(file.to_string().encode(), **data)
    assert response.status_code == 200, response.text
    body = response.json()
    return body, {row["material_category"]: row for row in body["results"]}


@pytest.mark.parametrize("name,expected", [
    ("Stahlbeton 65690", "CONCRETE"), ("Leichtbeton 102890359", "LIGHT_CONCRETE"),
    ("Béton armé", "CONCRETE"), ("Masonry - Concrete Block", "BLOCK"), ("Brique creuse", "BRICK"),
    ("Laine de verre", "INSULATION"), ("Verre", "GLASS"), ("Metal - Steel - 345 MPa", "STEEL"),
    ("Ceiling Tile 600 x 600", None), ("<Unnamed>", None), ("Solid 397409098", None),
    ("Luftschicht", "IGNORE"), ("Misc. Air Layers - Air Space", "IGNORE"),
    ("Plaster", "GYPSUM"), ("03 mw-baksteen - bruin", "BRICK"), ("99 Isolatie - Glaswol 115mm", "INSULATION"), ("Plaque amiante-ciment", None), ("", None),
])
def test_classify(name, expected):
    assert classify(name) == expected


def test_mass_is_volume_times_density_times_factor(model):
    add(model, "IfcSlab", 100, ["Béton armé"])
    add(model, "IfcWall", 40, ["Brique"])
    body, rows = estimate(model)
    factor = FactorModel.load().factors["ReinforcedConcrete"]
    assert rows["CONCRETE"]["predicted_quantity"] == pytest.approx(230 * factor)
    assert rows["BRICK"]["predicted_quantity"] == pytest.approx(80)
    assert body["total_predicted_t"] == pytest.approx(230 * factor + 80)
    assert rows["BRICK"]["confidence_interval"] is None
    assert "non validée" in body["warnings"][0]


def test_layers_share_volume_by_thickness_and_ignore_air(model):
    add(model, "IfcWall", 10, ["Brique", "Air", "Plasterboard"], [0.2, 0.05, 0.0125 * 4])
    _, rows = estimate(model)
    assert rows["BRICK"]["volume_m3"] == pytest.approx(10 * 0.2 / 0.3)
    assert rows["GYPSUM"]["volume_m3"] == pytest.approx(10 * 0.05 / 0.3)


def test_parent_is_not_counted_with_its_parts(model):
    wall = add(model, "IfcWall", 10, ["Béton"])
    part = add(model, "IfcBuildingElementPart", 10, ["Béton"])
    ifcopenshell.api.aggregate.assign_object(model, products=[part], relating_object=wall)
    body, rows = estimate(model)
    assert rows["CONCRETE"]["volume_m3"] == pytest.approx(10)
    assert body["extraction"]["assemblies_replaced_by_parts"] == 1


def test_uncertain_volumes_are_reported_then_resolved_by_the_user(model):
    add(model, "IfcSlab", 5, ["Solid 397409098"])
    add(model, "IfcSlab", 3, ["Aluminium"])
    add(model, "IfcDoor", 1, ["Glass", "Wood"])
    add(model, "IfcColumn", 2)
    body, rows = estimate(model)
    assert rows == {} and body["identified_volume_share"] == 0
    assert {item["name"] for item in body["unresolved"]} == {
        "Solid", "Aluminium (bloc plein)", "Glass + Wood", "Matériau absent (IfcColumn)"}
    choices = {"Solid": "CONCRETE", "Aluminium (bloc plein)": "IGNORE",
               "Glass + Wood": "WOOD", "Matériau absent (IfcColumn)": "CONCRETE"}
    body, rows = estimate(model, material_overrides=json.dumps(choices))
    assert body["unresolved"] == []
    assert rows["CONCRETE"]["volume_m3"] == pytest.approx(7)
    assert rows["WOOD"]["volume_m3"] == pytest.approx(1)
    assert "ALUMINIUM" not in rows


def test_declared_volume_1000_times_too_large_is_corrected(model):
    slab = add(model, "IfcSlab", 6000, ["Béton"])
    context = ifcopenshell.api.context.add_context(model, context_type="Model")
    body_context = ifcopenshell.api.context.add_context(
        model, context_type="Model", context_identifier="Body", target_view="MODEL_VIEW", parent=context)
    shape = ifcopenshell.api.geometry.add_wall_representation(
        model, context=body_context, length=5, height=4, thickness=0.3)
    ifcopenshell.api.geometry.assign_representation(model, product=slab, representation=shape)
    body, rows = estimate(model)
    assert rows["CONCRETE"]["volume_m3"] == pytest.approx(6)
    assert body["extraction"]["declared_volumes_corrected"] == 1


def test_outcome_explains_why_there_is_no_total(model):
    add(model, "IfcPipeSegment", 1, ["Steel"])
    assert estimate(model)[0]["outcome"] == "NO_BUILDING_ELEMENTS"
    add(model, "IfcSlab", 1, ["Solid"])
    assert estimate(model)[0]["outcome"] == "MATERIALS_NEEDED"
    add(model, "IfcSlab", 1, ["Béton"])
    assert estimate(model)[0]["outcome"] == "ESTIMATED"


def test_each_element_gets_its_main_material(model):
    wall = add(model, "IfcWall", 10, ["Brique", "Plasterboard"], [0.2, 0.05])
    slab = add(model, "IfcSlab", 5, ["Solid"])
    furniture = add(model, "IfcFurniture", 1, ["Wood"])
    body, _ = estimate(model)
    assert body["element_materials"] == {wall.GlobalId: "BRICK", slab.GlobalId: "UNRESOLVED"}
    assert furniture.GlobalId not in body["element_materials"]
    body, _ = estimate(model, material_overrides='{"Solid": "CONCRETE"}')
    assert body["element_materials"][slab.GlobalId] == "CONCRETE"
    body, _ = estimate(model, material_overrides='{"Solid": "IGNORE"}')
    assert body["element_materials"][slab.GlobalId] == "IGNORE"


def test_sketch_masses_and_furniture_are_not_counted(model):
    add(model, "IfcBuildingElementProxy", 20000, ["Default Mass"])
    add(model, "IfcFurniture", 3, ["Wood"])
    body, rows = estimate(model)
    assert rows == {} and body["unresolved"] == []


def test_simulated_comparison_is_optional_and_labelled(model):
    add(model, "IfcSlab", 10, ["Béton"])
    assert estimate(model)[0]["simulated_comparison"] is None
    body, _ = estimate(model, building_type="RC_BRICK", gross_floor_area_m2="150")
    comparison = body["simulated_comparison"]
    assert comparison["simulated"] is True and "simulé" in comparison["warning"]
    assert comparison["total_t"] == pytest.approx(sum(comparison["by_material_t"].values()))
    assert 1200 < comparison["rate_kg_m2"] < 2200


def test_invalid_requests_are_rejected(model):
    content = model.to_string().encode()
    assert post(b"hello", "model.txt").status_code == 400
    assert post(b"hello").status_code == 400
    assert post(b"ISO-10303-21;\nbroken").status_code == 422
    assert post(content, material_overrides="{").status_code == 422
    assert post(content, material_overrides='{"Solid":"GOLD"}').status_code == 422
    assert post(content, gross_floor_area_m2="-1").status_code == 422
    assert post(content, building_type="CASTLE").status_code == 422


def test_small_elements_no_longer_predict_zero():
    response = client.post("/predict", json={"BIM_EstimatedMass_t": 0.00316, "WasteFraction": "StainlessSteel"})
    assert response.json()["predicted_waste_mass_t"] > 0.0029


@pytest.mark.skipif(not FZK.is_file(), reason="fichier IFC de démonstration absent")
def test_real_archicad_house():
    response = post(FZK.read_bytes(), FZK.name)
    assert response.status_code == 200
    body = response.json()
    rows = {row["material_category"]: row for row in body["results"]}
    assert rows["CONCRETE"]["volume_m3"] == pytest.approx(24.0, abs=0.1)
    assert rows["LIGHT_CONCRETE"]["volume_m3"] == pytest.approx(54.48, abs=0.1)
    assert body["unresolved"][0]["name"] == "Solid"
