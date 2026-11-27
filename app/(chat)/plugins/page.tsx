import { redirect } from "next/navigation";

export default function LegacyPluginsRoute() {
  redirect("/studio/connectors");
}
