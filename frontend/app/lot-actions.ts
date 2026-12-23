"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import type { Lot, LotRequest, Project } from "@/lib/lots";
import { type FormState, mutate } from "@/lib/session";

type EstimatedMaterial = {
  code: string;
  label: string;
  ewc_code: string;
  mass_kg: number;
};

export async function createProject(
  fileName: string,
  materials: EstimatedMaterial[],
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const { error, data } = await mutate<Project>("POST", "/projects", {
    name: form.get("name"),
    wilaya: form.get("wilaya"),
    file_name: fileName,
    status: form.get("status"),
    materials,
  });
  if (error || !data) return { error };
  redirect(`/constructeur/chantiers/${data.id}`);
}

export async function deleteProject(id: number): Promise<FormState> {
  const { error } = await mutate("DELETE", `/projects/${Number(id)}`);
  if (error) return { error };
  redirect("/constructeur/chantiers");
}

export async function publishLot(
  materialId: number,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const { error } = await mutate("POST", "/lots", {
    material_id: materialId,
    ...offerOf(form),
  });
  if (!error) refresh();
  return { error };
}

function offerOf(form: FormData) {
  return {
    quantity_kg: Math.round(Number(form.get("tonnes")) * 1000),
    price_da: Number(form.get("price")),
    note: form.get("note"),
  };
}

export async function setProjectStatus(
  id: number,
  status: Project["status"],
): Promise<FormState> {
  const { error } = await mutate("PATCH", `/projects/${Number(id)}`, { status });
  if (!error) refresh();
  return { error };
}

export async function publishSurplus(
  projectId: number,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const { error } = await mutate("POST", `/projects/${Number(projectId)}/surplus`, {
    material_code: form.get("material"),
    ...offerOf(form),
  });
  if (error) return { error };
  redirect("/constructeur/lots");
}

/** `sent` compte les ventes : le formulaire se vide après chaque succès. */
export async function publishRecycled(
  state: FormState & { sent: number },
  form: FormData,
): Promise<FormState & { sent: number }> {
  const { error } = await mutate("POST", "/lots/recycled", {
    material_code: form.get("material"),
    wilaya: form.get("wilaya"),
    ...offerOf(form),
  });
  if (error) return { error, sent: state.sent };
  refresh();
  return { error: "", sent: state.sent + 1 };
}

export async function changePrice(
  id: number,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const { error } = await mutate("PATCH", `/lots/${Number(id)}`, {
    price_da: Number(form.get("price")),
  });
  if (!error) refresh();
  return { error };
}

export async function withdrawLot(id: number): Promise<FormState> {
  const { error } = await mutate("DELETE", `/lots/${Number(id)}`);
  if (!error) refresh();
  return { error };
}

/** Achat ou transport. Un achat au prix affiché est conclu tout de suite. */
export async function requestLot(
  id: number,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const { error, data } = await mutate<LotRequest>("POST", `/lots/${Number(id)}/requests`, {
    price_da: Number(form.get("price")),
    destination: form.get("destination") || null,
  });
  if (error || !data) return { error };
  redirect(data.status === "acceptee" ? `/${data.role}/lots/${data.lot.id}` : `/${data.role}/demandes`);
}

export async function cancelRequest(id: number): Promise<FormState> {
  const { error } = await mutate("DELETE", `/requests/${Number(id)}`);
  if (!error) refresh();
  return { error };
}

export async function answerRequest(
  id: number,
  status: "acceptee" | "refusee",
  /** Le prix que l'on accepte : s'il a changé entre-temps, le backend refuse. */
  price: number | null,
): Promise<FormState> {
  const { error } = await mutate("PATCH", `/requests/${Number(id)}`, {
    status,
    price_da: price,
  });
  if (!error) refresh();
  return { error };
}

export async function counterOffer(
  id: number,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const { error } = await mutate("PATCH", `/requests/${Number(id)}`, {
    status: "en_attente",
    price_da: Number(form.get("price")),
  });
  if (!error) refresh();
  return { error };
}

export async function confirmLoad(
  code: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const { error, data } = await mutate<Lot>("POST", `/scan/${encodeURIComponent(code)}/load`, {
    truck_id: Number(form.get("truck")),
    load_kg: Math.round(Number(form.get("tonnes")) * 1000),
    is_last: form.get("last") === "on",
  });
  if (error || !data) return { error };
  redirect(`/collecteur/lots/${data.id}`);
}

export async function confirmDelivery(code: string): Promise<FormState> {
  const { error, data } = await mutate<Lot>(
    "POST",
    `/scan/${encodeURIComponent(code)}/delivery`,
  );
  if (error || !data) return { error };
  redirect(`/collecteur/lots/${data.id}`);
}

export async function weighLot(
  id: number,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const { error } = await mutate("POST", `/lots/${Number(id)}/weighing`, {
    weight_kg: Math.round(Number(form.get("tonnes")) * 1000),
  });
  if (!error) refresh();
  return { error };
}

export type TruckFormState = FormState & { name: string; tonnes: string };

/** Après un succès, le formulaire se vide. Après une erreur, il garde la saisie. */
export async function addTruck(_: TruckFormState, form: FormData): Promise<TruckFormState> {
  const name = String(form.get("name") ?? "");
  const tonnes = String(form.get("tonnes") ?? "");
  const { error } = await mutate("POST", "/trucks", {
    name,
    capacity_kg: Math.round(Number(tonnes) * 1000),
  });
  if (error) return { error, name, tonnes };
  refresh();
  return { error: "", name: "", tonnes: "" };
}

export async function deleteTruck(id: number): Promise<FormState> {
  const { error } = await mutate("DELETE", `/trucks/${Number(id)}`);
  if (!error) refresh();
  return { error };
}
