"""Request and response schemas for BIM element predictions."""

from pydantic import BaseModel, ConfigDict, Field, model_validator

class BIMElement(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False, strict=True)
    BIM_EstimatedMass_t: float = Field(ge=0)
    IfcEntity: str | None = None
    WasteFraction: str | None = None
    EWCCode: str | None = None
    WASTEieObjectClass: str | None = None
    WASTEieClassCode: str | None = None
    ConnectionType: str | None = None
    ReusePotential: str | None = None
    RecyclingPotential: str | None = None
    CircularPotential: str | None = None
    CalculatedVolume_m3: float | None = Field(default=None, ge=0)
    Density_kg_m3: float | None = Field(default=None, gt=0)
    ExpectedServiceLife_years: float | None = Field(default=None, ge=0)
    IsRecyclable: float | None = Field(default=None, ge=0, le=1)

    @model_validator(mode="after")
    def validate_mass_consistency(self):
        if self.CalculatedVolume_m3 is not None and self.Density_kg_m3 is not None:
            implied_mass = self.CalculatedVolume_m3 * self.Density_kg_m3 / 1000.0
            tolerance = max(0.01, 0.05 * max(implied_mass, self.BIM_EstimatedMass_t))
            if abs(implied_mass - self.BIM_EstimatedMass_t) > tolerance:
                raise ValueError("Volume, densité et masse BIM incohérents (écart > tolérance 5 % / 0,01 t)")
        return self


class PredictionResponse(BaseModel):
    predicted_waste_mass_t: float
    unit: str = "tonnes"


class BatchRequest(BaseModel):
    elements: list[BIMElement] = Field(min_length=1)


class BatchResponse(BaseModel):
    predictions: list[dict]
    total_predicted_mass_t: float
    by_material: dict[str, float]
    by_ewc_code: dict[str, float]
    elements_analyzed: int
    unit: str = "tonnes"
