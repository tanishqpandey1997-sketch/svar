"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth";
import { getConversation, setNeedsHuman } from "@/lib/db";

/** Flip a conversation between "needs a person" and "handled". */
export async function toggleNeedsHuman(conversationId: string) {
  const { business } = await requireOwner();
  const c = await getConversation(conversationId);
  if (!c || c.businessId !== business.id) return;
  await setNeedsHuman(conversationId, !c.needsHuman);
  revalidatePath(`/dashboard/conversations/${conversationId}`);
}
