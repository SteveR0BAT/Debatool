import { History } from "@/components/History";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <History id={id} />;
}
