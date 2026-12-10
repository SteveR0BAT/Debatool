import { redirect } from "next/navigation";

export default async function DebateIndex({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/debate/${id}/builder`);
}
