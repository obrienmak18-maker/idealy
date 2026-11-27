import { redirect } from "next/navigation";

export default async function LegacyConnectorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await params;
  redirect("/studio/connectors");
}
