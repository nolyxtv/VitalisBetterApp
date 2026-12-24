import { Suspense } from "react";
import { LinePage } from "@/components/lines";
import { Loading } from "@/components/ui";

export default function Page() {
  return <Suspense fallback={<Loading />}><LinePage /></Suspense>;
}
