import { denyUnless } from "@/lib/session";
import { callAiService } from "../ai-service";

export async function POST(request: Request) {
  const denied = await denyUnless("constructeur");
  if (denied) return denied;
  // Le fichier est transmis en flux, sans être chargé en mémoire ici.
  return callAiService("/predict/ifc", {
    method: "POST",
    body: request.body,
    headers: { "content-type": request.headers.get("content-type") ?? "" },
    duplex: "half",
  } as RequestInit);
}
