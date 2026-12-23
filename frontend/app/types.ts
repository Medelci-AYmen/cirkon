export type MaterialOption = { code: string; label: string };

export type MaterialResult = {
  material_category: string;
  label: string;
  ewc_code: string;
  volume_m3: number;
  density_kg_m3: number;
  bim_mass_t: number;
  waste_factor: number;
  predicted_quantity: number;
  element_count: number;
  bim_material_names: string[];
  assumptions: string[];
};

export type UnresolvedItem = {
  name: string;
  reason: string;
  volume_m3: number;
  element_count: number;
};

export type Estimate = {
  outcome: "ESTIMATED" | "MATERIALS_NEEDED" | "NO_BUILDING_ELEMENTS";
  model: { name: string; version: string };
  project_name: string | null;
  results: MaterialResult[];
  total_predicted_t: number;
  unresolved: UnresolvedItem[];
  element_materials: Record<string, string>;
  identified_volume_share: number | null;
  floor_area_check: {
    gross_floor_area_m2: number | null;
    rate_kg_m2: number | null;
    study_range_kg_m2: [number, number];
    within_study_range: boolean | null;
  };
  warnings: string[];
};
