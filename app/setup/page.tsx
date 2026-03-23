import { redirect } from "next/navigation";
import { checkHealth } from "@/lib/health";
import { setupDiscovery } from "@/lib/setup-discovery";
import { _resetConfigCache } from "@/lib/aiteam-config";
import { SetupWizard } from "./SetupWizard";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  _resetConfigCache();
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
