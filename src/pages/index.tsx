import { useSession } from "next-auth/react";
import { useRouter } from "next/router";
import { useEffect } from "react";
import Layout from "~/components/layout";
import LoadingScreen from "~/components/shared/loading-screen";

export default function Home() {
  const router = useRouter();
  const { status } = useSession();

  useEffect(() => {
    if (status === "authenticated") {
      void router.push("/schema");
    } else if (status === "unauthenticated") {
      void router.push("/api/auth/signin");
    }
  }, [status, router]);

  return (
    <Layout>
      <div className="flex h-screen items-center justify-center">
        <LoadingScreen />
      </div>
    </Layout>
  );
}
