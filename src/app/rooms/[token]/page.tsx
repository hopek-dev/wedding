import { headers } from "next/headers";
import { getSitePhotos } from "@/app/actions/photos";
import { getRoomPicker } from "@/app/actions/rooms";
import { RoomPicker } from "@/components/rooms/room-picker";
import { Container, PageShell } from "@/components/site/page-shell";
import { PUBLIC_ORIGIN, hostKind } from "@/lib/hosts";
import { resolvePhoto } from "@/lib/site-photos";

export const dynamic = "force-dynamic";

const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
const IMAGE = "/couple/venue-watercolor-og.jpg";

// The card WhatsApp shows under the link.
export async function generateMetadata() {
  const siteUrl = hostKind((await headers()).get("host")) !== "other" ? PUBLIC_ORIGIN : configuredSiteUrl;
  const title = "🛏️ Choose your room at Mulberry House · Vanessa & Hope";
  const description = "Pick a room for the night of the wedding, add who is staying and any extras.";
  return {
    metadataBase: siteUrl ? new URL(siteUrl) : undefined,
    title: { absolute: title },
    description,
    openGraph: {
      title,
      description,
      siteName: "Vanessa & Hope",
      type: "website",
      images: [{ url: IMAGE, secureUrl: siteUrl?.startsWith("https") ? new URL(IMAGE, siteUrl).toString() : undefined, type: "image/jpeg", width: 1200, height: 630, alt: "Mulberry House" }],
    },
    robots: { index: false, follow: false },
  };
}

export default async function RoomsPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [r, photos] = await Promise.all([getRoomPicker(token), getSitePhotos()]);
  return (
    <PageShell title="Choose Your Room" intro="Mulberry House, the night of the wedding" hero={resolvePhoto("hero-places-to-stay", photos)}>
      <Container wide className="py-14 sm:py-20">
        {r.ok ? (
          <RoomPicker token={token} data={r.data} />
        ) : (
          <div className="mx-auto max-w-md rounded-md border bg-card p-8 text-center">
            <h2 className="text-xl font-medium">We couldn&apos;t open this page</h2>
            <p className="mt-2 text-sm text-muted-foreground">{r.error}</p>
          </div>
        )}
      </Container>
    </PageShell>
  );
}
