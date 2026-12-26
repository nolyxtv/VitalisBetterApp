"use client";
import { useEffect, useState } from "react";
import { useNetwork } from "@/lib/hooks/data";
import { useNow, useRealtime } from "@/lib/hooks/live";
import { canInstall, install, onInstallChange } from "@/lib/install";
import { activeAlerts, frenchDate } from "@/lib/schedule";
import { Alerts, Banner, Expired } from "./ui";

function Install() {
  const [state, setState] = useState<"installed" | "ready" | "ios" | "manual">("manual");
  useEffect(() => {
    const update = () =>
      setState(
        matchMedia("(display-mode: standalone)").matches ? "installed"
          : canInstall() ? "ready"
          : /iphone|ipad|ipod/i.test(navigator.userAgent) || (/mac/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ? "ios"
          : "manual",
      );
    const done = () => setState("installed");
    update();
    const stop = onInstallChange(update);
    addEventListener("appinstalled", done);
    return () => { stop(); removeEventListener("appinstalled", done); };
  }, []);
  return (
    <section className="panel">
      <h2>Installer l'app</h2>
      {state === "installed" && <p>Vitaapp est installée sur cet appareil.</p>}
      {state === "ready" && <button className="button primary" onClick={install}>Installer Vitaapp</button>}
      {state === "ios" && (
        <ol>
          <li>Ouvrez cette page dans Safari.</li>
          <li>Touchez Partager (le carré avec une flèche vers le haut).</li>
          <li>Choisissez « Sur l'écran d'accueil », puis Ajouter.</li>
        </ol>
      )}
      {state === "manual" && <p>Dans le menu de votre navigateur, choisissez « Installer l'application » ou « Ajouter à l'écran d'accueil ».</p>}
    </section>
  );
}

export function InfosPage() {
  const { data: network } = useNetwork();
  const now = useNow();
  const live = useRealtime(now);
  const alerts = activeAlerts(live.rt?.alerts ?? [], now);
  return (
    <>
      <Banner><h1>Infos</h1></Banner>
      {network && <Expired network={network} now={now} />}
      <section className="panel">
        <h2>Infos trafic</h2>
        {alerts.length ? <Alerts alerts={alerts} now={now} />
          : <p>Vitalis ne publie pas ses perturbations dans ses données ouvertes. Pour les travaux et les déviations, consultez <a href="https://www.vitalis-poitiers.fr/" target="_blank" rel="noreferrer">le site de Vitalis</a>.</p>}
      </section>
      <Install />
      <section className="panel">
        <h2>À propos</h2>
        <p>Vitaapp est une app non officielle, sans lien avec Vitalis ni Grand Poitiers. Les horaires sont donnés à titre indicatif.</p>
        <p>
          Données : <a href="https://transport.data.gouv.fr/datasets/mobilite-offre-de-transport-du-reseau-bus-gtfs-gtfs-rt" target="_blank" rel="noreferrer">Grand Poitiers Open Data, réseau urbain Vitalis</a>,
          sous licence <a href="https://opendatacommons.org/licenses/odbl/1.0/" target="_blank" rel="noreferrer">ODbL</a>.
          {" Adresses : "}<a href="https://adresse.data.gouv.fr/" target="_blank" rel="noreferrer">Base Adresse Nationale</a>. Fond de carte : <a href="https://geoservices.ign.fr/planign" target="_blank" rel="noreferrer">IGN</a>.
          {network && ` Horaires valables du ${frenchDate(network.from)} au ${frenchDate(network.to)}.`}
        </p>
        <p>Vos favoris, votre historique, Maison et Travail restent sur cet appareil. Votre position sert à trouver les arrêts proches et à vous situer sur la carte ; la dernière y est aussi gardée, à une dizaine de mètres près. Pour un itinéraire, le texte tapé, le départ et l'arrivée (à une dizaine de mètres près, votre position comprise) sont transmis au service public de l'IGN, qui trouve les adresses et les chemins à pied.</p>
      </section>
    </>
  );
}
