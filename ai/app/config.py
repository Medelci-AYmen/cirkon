"""Shared feature definitions and model configuration."""

TARGET = "Target_Synthetic_DemolitionWasteMass_t"
CATEGORICAL_FEATURES = [
    "IfcEntity", "WasteFraction", "EWCCode", "WASTEieObjectClass",
    "WASTEieClassCode", "ConnectionType", "ReusePotential",
    "RecyclingPotential", "CircularPotential",
]
NUMERIC_FEATURES = [
    "CalculatedVolume_m3", "Density_kg_m3", "BIM_EstimatedMass_t",
    "ExpectedServiceLife_years", "IsRecyclable",
]
FEATURES = CATEGORICAL_FEATURES + NUMERIC_FEATURES
UNIT = "tonnes"
