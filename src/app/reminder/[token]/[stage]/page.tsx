import { getSitePhotos } from "@/app/actions/photos";
import { Container, PageShell } from "@/components/site/page-shell";
import { resolvePhoto } from "@/lib/site-photos";
import { headers } from "next/headers";
import { ChevronRight } from "lucide-react";
import { getInviteeFirstName } from "@/app/actions/rsvp";
import { daysBetween, stageLabel } from "@/lib/countdown";
import { PUBLIC_ORIGIN, hostKind } from "@/lib/hosts";
import { todayInLondon } from "@/lib/rsvp-deadline";
import { directionsLink } from "@/lib/schedule";
import { QA_CONTACT, WEDDING } from "@/lib/site-content";
import { normalizePhone, whatsappLink } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
const IMAGE = "/couple/envelope-og.jpg"; // the same envelope picture the RSVP link shows in WhatsApp

type Props = { params: Promise<{ token: string; stage: string }> };

const heading = (stage: string) => `${stageLabel(stage) ? `${stageLabel(stage)} ` : ""}Reminder!`;

// The card WhatsApp shows under the link: a bell, the stage, the couple's names and the envelope.
export async function generateMetadata({ params }: Props) {
  const { stage } = await params;
  const siteUrl = hostKind((await headers()).get("host")) !== "other" ? PUBLIC_ORIGIN : configuredSiteUrl;
  const title = `🔔 ${heading(stage)} Vanessa & Hope`;
  const description = "See details of the schedule, directions, where to stay, our registry and your RSVP.";
  return {
    metadataBase: siteUrl ? new URL(siteUrl) : undefined,
    title: { absolute: title },
    description,
    openGraph: {
      title,
      description,
      siteName: "Vanessa & Hope",
      type: "website",
      images: [{ url: IMAGE, secureUrl: siteUrl?.startsWith("https") ? new URL(IMAGE, siteUrl).toString() : undefined, type: "image/jpeg", width: 1200, height: 630, alt: "Vanessa & Hope" }],
    },
    robots: { index: false, follow: false },
  };
}

export default async function ReminderPage({ params }: Props) {
  const { token, stage } = await params;
  const first = await getInviteeFirstName(token);
  const left = daysBetween(todayInLondon(), WEDDING.date);
  const host = normalizePhone(QA_CONTACT.phone);

  const rows: Array<{ label: string; href: string; external?: boolean }> = [
    { label: "Where to Stay", href: "/places-to-stay" },
    { label: "Registry", href: "/gift-list" },
    { label: "Add To Calendar", href: "/calendar/all.ics" },
    { label: "View Complete Schedule", href: "/schedule" },
    { label: "Get Directions", href: directionsLink, external: true },
    { label: "Q&A", href: "/qa" },
    { label: "Open Event Website", href: "/welcome" },
    ...(host ? [{ label: "Message The Hosts", href: whatsappLink(host, "Hi! I have a question about the wedding."), external: true }] : []),
    ...(first ? [{ label: "Update / Edit RSVP", href: `/rsvp/${token}` }] : []),
  ];

  const rowsPhoto = await getSitePhotos();

  return (
    <PageShell title={heading(stage).replace("!", "")} intro={first ? `Dear ${first}, ${left > 0 ? `${left} ${left === 1 ? "day" : "days"} to go!` : "here’s everything you need."}` : left > 0 ? `${left} days to go!` : undefined} hero={resolvePhoto("hero-rsvp", rowsPhoto)}>
      <Container className="py-12 sm:py-16">
        <ul className="mx-auto max-w-md border-t border-foreground/15">
          {rows.map((r) => (
            <li key={r.label} className="border-b border-foreground/15">
              <a
                href={r.href}
                {...(r.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                className="flex min-h-14 items-center justify-between gap-3 py-4 text-[17px] font-medium tracking-wide text-foreground transition-colors active:bg-secondary"
              >
                {r.label}
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.6} />
              </a>
            </li>
          ))}
        </ul>
      </Container>
    </PageShell>
  );
}
