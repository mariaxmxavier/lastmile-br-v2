import { RouteAssistantScreen } from "../../features/assistant/RouteAssistantScreen";

export default async function RotaPage({
  searchParams,
}: {
  searchParams: Promise<{ destino?: string | string[] }>;
}) {
  const { destino } = await searchParams;
  const initialDestinationId = typeof destino === "string" && destino.length > 0 ? destino : null;
  return <RouteAssistantScreen initialDestinationId={initialDestinationId} />;
}
