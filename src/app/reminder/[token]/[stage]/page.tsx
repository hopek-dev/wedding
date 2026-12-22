import { getSitePhotos } from "@/app/actions/photos";
import { Container, PageShell } from "@/components/site/page-shell";
import { resolvePhoto } from "@/lib/site-photos";
import { headers } from "next/headers";
import { ArrowUpRight, BedDouble, CalendarCheck, CalendarPlus, CircleHelp, Gift, Globe, Mail, Navigation } from "lucide-react";
import { getInviteeFirstName } from "@/app/actions/rsvp";
import { daysBetween, stageLabel } from "@/lib/countdown";
import { PUBLIC_ORIGIN, hostKind } from "@/lib/hosts";
import { todayInLondon } from "@/lib/rsvp-deadline";
import { directionsLink } from "@/lib/schedule";
import { WEDDING } from "@/lib/site-content";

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

  // every link opens in a new tab so the reminder page stays where it was
  const rows = [
    { label: "Where to Stay", note: "Hotels and rooms nearby", href: `/places-to-stay?g=${token}`, Icon: BedDouble },
    { label: "Gift Registry", note: "Choose a gift, or contribute to our honeymoon", href: "/gift-list", Icon: Gift },
    { label: "Add To Calendar", note: "Save the whole day to your calendar", href: "/calendar/all.ics", Icon: CalendarPlus },
    { label: "View Complete Schedule", note: "The plan for the day, arriving by 12.30PM", href: "/schedule", Icon: CalendarCheck },
    { label: "Get Directions", note: "Find your way to the venue", href: directionsLink, Icon: Navigation },
    { label: "Q&A", note: "Dress code, timings and everything else", href: "/qa", Icon: CircleHelp },
    { label: "Go to Website Home Page", note: "Everything about our wedding", href: "/", Icon: Globe },
  ];

  const rowsPhoto = await getSitePhotos();
  const card =
    "group flex items-center gap-4 bg-card/60 p-4 text-left ring-1 ring-foreground/10 transition-all hover:-translate-y-0.5 hover:bg-secondary hover:shadow-[0_16px_30px_-18px_rgba(70,62,30,0.45)] active:scale-[0.99]";

  return (
    <PageShell title={heading(stage).replace("!", "")} intro={first ? `Dear ${first}, ${left > 0 ? `${left} ${left === 1 ? "day" : "days"} to go!` : "here\u2019s everything you need."}` : left > 0 ? `${left} days to go!` : undefined} hero={resolvePhoto("hero-rsvp", rowsPhoto)}>
      <Container className="py-12 sm:py-16">
        <div className="mx-auto max-w-3xl">
          {/* their own RSVP, front and centre */}
          {first && (
            <a
              href={`/rsvp/${token}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mb-6 flex items-center justify-between gap-4 bg-primary px-6 py-5 text-primary-foreground shadow-sm transition-all hover:-translate-y-0.5 hover:opacity-90"
            >
              <span className="flex items-center gap-4">
                <Mail className="size-6 shrink-0" strokeWidth={1.4} />
                <span>
                  <span className="block text-lg font-medium tracking-wide">Update / Edit RSVP</span>
                  <span className="block text-sm font-light opacity-80">Reply, or change your details</span>
                </span>
              </span>
              <ArrowUpRight className="size-5 shrink-0" strokeWidth={1.5} />
            </a>
          )}

          <ul className="grid gap-3 sm:grid-cols-2">
            {rows.map(({ label, note, href, Icon }) => (
              <li key={label}>
                <a href={href} target="_blank" rel="noopener noreferrer" className={card}>
                  <span className="grid size-12 shrink-0 place-items-center rounded-full bg-background text-muted-foreground ring-1 ring-foreground/20">
                    <Icon className="size-5" strokeWidth={1.3} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[17px] font-medium tracking-wide text-foreground">{label}</span>
                    <span className="mt-0.5 block text-sm leading-snug font-light text-muted-foreground">{note}</span>
                  </span>
                  <ArrowUpRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" strokeWidth={1.5} />
                </a>
              </li>
            ))}
          </ul>
        </div>
      </Container>
    </PageShell>
  );
}
