import { Suspense } from "react";
import { StopPage } from "@/components/stop";
import { Loading } from "@/components/ui";

export default function Page() {
  return <Suspense fallback={<Loading />}><StopPage /></Suspense>;
}
