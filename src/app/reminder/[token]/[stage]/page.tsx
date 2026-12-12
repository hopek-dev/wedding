import Image from "next/image";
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

  return (
    <main className="mx-auto w-full max-w-md px-6 py-10 sm:py-16">
      <div className="relative mx-auto aspect-[1200/630] w-full overflow-hidden bg-secondary shadow-[0_20px_50px_-28px_rgba(70,62,30,0.5)] ring-1 ring-foreground/10">
        <Image src={IMAGE} alt="" fill priority sizes="(min-width: 448px) 400px, 90vw" className="object-cover" />
      </div>

      <div className="mt-8 text-center">
        <p className="text-[13px] font-light tracking-[0.3em] text-muted-foreground uppercase">🔔 {heading(stage)}</p>
        <h1 className="mt-3 font-cursive text-5xl leading-none text-muted-foreground">Vanessa &amp; Hope</h1>
        <p className="mt-5 text-lg font-light" style={{ fontFamily: "var(--font-cormorant), Georgia, serif" }}>
          {first ? `Dear ${first}, ` : ""}
          {left > 0 ? `${left} ${left === 1 ? "day" : "days"} to go!` : "Here’s everything you need."}
        </p>
      </div>

      <ul className="mt-8 border-t border-foreground/15">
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
    </main>
  );
}
