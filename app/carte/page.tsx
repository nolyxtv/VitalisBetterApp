import { Suspense } from "react";
import { MapPage } from "@/components/map-page";
import { Loading } from "@/components/ui";

export const metadata = { title: "Carte" };

export default function Page() {
  return <Suspense fallback={<Loading />}><MapPage /></Suspense>;
}
