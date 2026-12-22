"use client";

import { usePathname } from "next/navigation";
import { Nav } from "@/components/nav";
import { BottomTabBar } from "@/components/bottom-tab-bar";
import { SITE_PATHS } from "@/lib/site-content";

// Admin shell (nav + tab bar). The public wedding website and the RSVP pages are what
// guests see, so they render bare, without any of the planner's navigation.
export function AppChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (SITE_PATHS.includes(pathname as never) && pathname !== "/rsvp") {
    return <main className="flex-1">{children}</main>;
  }
  if (pathname === "/rsvp" || pathname.startsWith("/rsvp/") || pathname.startsWith("/reminder/") || pathname.startsWith("/rooms/")) return <main className="flex-1">{children}</main>;
  if (pathname === "/login") {
    return <main className="flex-1 px-4 py-6 sm:px-6 sm:py-8">{children}</main>;
  }
  return (
    <>
      <Nav />
      <main className={`mx-auto w-full ${pathname === "/seating" || pathname === "/guests" ? "max-w-[1520px]" : "max-w-5xl"} flex-1 px-4 py-6 pb-24 sm:px-6 sm:py-8 sm:pb-8`}>
        {children}
      </main>
      <BottomTabBar />
    </>
  );
}
