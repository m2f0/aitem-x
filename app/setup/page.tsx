import { redirect } from "next/navigation";
import { checkHealth } from "@/lib/health";
import { setupDiscovery } from "@/lib/setup-discovery";
import { SetupWizard } from "./SetupWizard";

export default async function SetupPage() {
  const health = await checkHealth();

  if (health.setupComplete) {
    redirect("/");
  }

  const discovery = setupDiscovery();

  return (
    <div className="setup-page">
      <h1 className="setup-title">AITEAM-X — Setup</h1>
      <SetupWizard data={discovery} />
    </div>
  );
}
