import { connection } from "next/server";
import { callAiService } from "../ai-service";

export async function GET() {
  await connection();
  return callAiService("/materials");
}
