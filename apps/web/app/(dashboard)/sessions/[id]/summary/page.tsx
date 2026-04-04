import { SummaryContainer } from "@/features/summary";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function SummaryPage({ params }: Props) {
  const { id } = await params;
  return <SummaryContainer sessionId={id} />;
}
