import { AgentsProvider } from "@/components/AgentsProvider";
import { Layout } from "@/components/Layout";
import { MainContent } from "@/components/MainContent";

export default function Home() {
  return (
    <AgentsProvider>
      <Layout>
        <MainContent />
      </Layout>
    </AgentsProvider>
  );
}
