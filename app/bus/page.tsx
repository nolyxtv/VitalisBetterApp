import { Suspense } from "react";
import { RidePage } from "@/components/ride";
import { Loading } from "@/components/ui";

export default function Page() {
  return <Suspense fallback={<Loading />}><RidePage /></Suspense>;
}
