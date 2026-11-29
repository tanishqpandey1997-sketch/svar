import { notFound } from "next/navigation";
import { getBusinessBySlug } from "@/lib/db";
import ChatWindow from "@/components/ChatWindow";

export const dynamic = "force-dynamic";

export default async function ChatPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ embed?: string }> }) {
  const { slug } = await params;
  const { embed } = await searchParams;
  const business = await getBusinessBySlug(slug);
  if (!business) notFound();
  return (
    <main className={embed ? "chat-embed" : "chat-standalone"}>
      <ChatWindow slug={business.slug} name={business.name} greeting={business.greeting} />
    </main>
  );
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const business = await getBusinessBySlug(slug);
  return { title: business ? `Chat with ${business.name}` : "Chat" };
}
