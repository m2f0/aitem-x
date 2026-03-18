import { redirect } from "next/navigation";
import { checkHealth } from "@/lib/health";
import { AgentsProvider } from "@/components/AgentsProvider";
import { Layout } from "@/components/Layout";
import { MainContent } from "@/components/MainContent";

export default async function Home() {
  const health = await checkHealth();
  if (!health.setupComplete) redirect("/setup");

  return (
    <AgentsProvider>
      <Layout>
        <MainContent />
      </Layout>
    </AgentsProvider>
  );
}
