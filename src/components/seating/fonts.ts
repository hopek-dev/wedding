import { Fraunces, Instrument_Sans } from "next/font/google";

export const fraunces = Fraunces({ variable: "--font-fraunces", weight: "600", subsets: ["latin"] });
// Instrument Sans is a variable font: leaving out `weight` loads the whole weight range in a single request,
// which Turbopack needs ("next/font/google queries have exactly one entry").
export const instrumentSans = Instrument_Sans({
  variable: "--font-instrument",
  subsets: ["latin"],
});
