import { setupDiscovery } from "@/lib/setup-discovery";
import { _resetConfigCache } from "@/lib/aiteam-config";
import { SetupWizard } from "./SetupWizard";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  _resetConfigCache();
  const discovery = setupDiscovery();

  return (
    <div className="setup-page">
      <h1 className="setup-title">4AITEAM-X — Setup</h1>
      <SetupWizard data={discovery} />
    </div>
  );
}
