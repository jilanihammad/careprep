import { ChecklistContainer } from "@/features/checklist";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function SessionPage({ params }: Props) {
  const { id } = await params;
  return <ChecklistContainer sessionId={id} />;
}
