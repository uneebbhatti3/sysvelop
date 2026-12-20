import { requirePermission } from "@/lib/auth";
import { listOffers } from "@/lib/hr";
import { ContentPage, SetupNotice } from "@/components/admin/content-page";
import { HrOffersManager } from "@/components/admin/hr-offers-manager";

export default function HrOffersPage() {
  return (
    <ContentPage title="HR — Job Offer Letters">
      <Offers />
    </ContentPage>
  );
}

async function Offers() {
  await requirePermission("hr");
  const offers = await listOffers();
  if (!offers) return <SetupNotice />;
  return <HrOffersManager offers={offers} />;
}
