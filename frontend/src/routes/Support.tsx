import type { CSSProperties, ReactNode } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { Screen } from "@/components/Screen";
import { Card } from "@/components/ui/card";
import { PageBody } from "@/components/PageBody";
import { PageTitle } from "@/components/PageTitle";
import { SiteHeader } from "@/components/SiteHeader";
import { PipIcon } from "@/components/PipIcon";
import { DecoratedName } from "@/components/DecoratedName";
import { Button } from "@/components/ui/button";
import { DISCORD_INVITE_URL } from "@/lib/links";

// External destinations.
const DISCORD_URL = DISCORD_INVITE_URL;
const KOFI_URL = "https://ko-fi.com/ftqoo";

/** The palette a supporter picks from: four steps of each channel. */
const STEPS = ["00", "55", "aa", "ff"];
const PALETTE = STEPS.flatMap((r) => STEPS.flatMap((g) => STEPS.map((b) => `#${r}${g}${b}`)));

/** A section of the page: a heading and what it holds. */
function Section({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <Card className="px-6 py-5.5 flex flex-col gap-4">
      <h2 className="font-display text-[20px] font-semibold leading-tight">{title}</h2>
      {children}
    </Card>
  );
}

export function Support() {
  const { i18n } = useLingui();
  return (
    <Screen>
      <SiteHeader active="support" compact />

      <PageBody>
        <PageTitle title={<Trans context="page title of the supporting page">Support</Trans>} />
        {/* The promise. */}
        <Card radius="lg" data-support-intro="" className="px-6 py-10 text-center">
          {/* One message, break included, so the translator decides where the
              line turns. */}
          <div className="font-display text-[28px] sm:text-[44px] font-heavy leading-[1.1] tracking-[-0.015em] text-balance">
            <Trans>
              Costanio is free. Forever.
              <br />
              And never pay-to-win.
            </Trans>
          </div>
        </Card>

        {/* Ways to support. */}
        <Section title={<Trans>Ways to support</Trans>}>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(260px,100%),1fr))] gap-2.5">
            <SupportCard
              title={<Trans context="Ko-fi subscription tier">Supporter ($4.99/mo on Ko-fi)</Trans>}
              body={
                <Trans>
                  Same perks either way, and the Ko-fi supporter role shows on Discord too, so you
                  are marked there without subscribing twice.
                </Trans>
              }
              cta={<Trans>Open Ko-fi</Trans>}
              href={KOFI_URL}
              live
            />
            <SupportCard
              title={
                <Trans context="Discord subscription tier">Supporter ($4.99/mo on Discord)</Trans>
              }
              body={
                <Trans>
                  Same perks, billed where the community already is. Boosting the server instead
                  grants a name effect (a nice extra, not supporter status).
                </Trans>
              }
              cta={<Trans>Open Discord</Trans>}
              href={DISCORD_URL}
              live
            />
          </div>
        </Section>

        {/* What you get. */}
        <Section title={<Trans>What supporting unlocks</Trans>}>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(260px,100%),1fr))] gap-x-8 gap-y-6">
            <Perk
              title={<Trans>The full 64-color palette</Trans>}
              body={<Trans>vs. the 10 free presets, for your seat color.</Trans>}
            >
              <div className="grid grid-cols-16 rounded-base overflow-hidden" aria-hidden="true">
                {PALETTE.map((hex) => (
                  <span
                    key={hex}
                    className="aspect-square bg-(--swatch)"
                    style={{ "--swatch": hex } as CSSProperties}
                  />
                ))}
              </div>
            </Perk>
            <Perk
              title={<Trans>+10,000 Pips / month</Trans>}
              body={<Trans>A recurring stipend, spendable on any cosmetic.</Trans>}
            >
              <div
                className="flex items-center gap-2 font-display text-[32px] font-heavy leading-none"
                aria-hidden="true"
              >
                <PipIcon size={26} />
                {(10_000).toLocaleString(i18n.locale)}
              </div>
            </Perk>
            <Perk
              title={<Trans>Name decorations</Trans>}
              body={
                <Trans>
                  An animated sparkle behind your name, one per way you support: pink for boosting,
                  blue for Discord, yellow for Ko-fi.
                </Trans>
              }
            >
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[20px] font-semibold">
                <DecoratedName decoration="decoration.booster">
                  <Trans context="name decoration for a Discord server booster">Booster</Trans>
                </DecoratedName>
                <DecoratedName decoration="decoration.supporter">
                  <Trans context="name decoration for a Discord subscriber">Supporter</Trans>
                </DecoratedName>
                <DecoratedName decoration="decoration.kofi">Ko-fi</DecoratedName>
              </div>
            </Perk>
          </div>
        </Section>
      </PageBody>
    </Screen>
  );
}

function SupportCard({
  title,
  body,
  cta,
  href,
  live,
}: {
  title: ReactNode;
  body: ReactNode;
  cta: ReactNode;
  href?: string;
  live: boolean;
}) {
  return (
    <div className="flex flex-col gap-2.5 rounded-base px-4.5 py-4 bg-elev">
      <div className="text-[16px] font-semibold">{title}</div>
      <div className="text-[14px] text-muted leading-snug flex-1">{body}</div>
      {/* Both secondary: two equal routes to the same thing, so neither takes
          the page's amber fill. */}
      {live && href ? (
        <Button asChild variant="secondary" pill={false} className="w-full">
          <a href={href} target="_blank" rel="noreferrer">
            {cta}
          </a>
        </Button>
      ) : (
        <div className="text-[12px] font-semibold rounded-base px-2.5 py-1.5 bg-elev2 text-muted text-center">
          {cta}
        </div>
      )}
    </div>
  );
}

/** One perk: the thing itself, then its name and a line about it. */
function Perk({
  title,
  body,
  children,
}: {
  title: ReactNode;
  body: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col">
      <div className="h-24 flex flex-col justify-center">{children}</div>
      <div className="mt-2 text-[15px] font-semibold">{title}</div>
      <div className="mt-1 text-[13px] text-muted leading-snug">{body}</div>
    </div>
  );
}
