import { CharacterProvider } from "./character-provider";
import { ClassBackdrop } from "./class-backdrop";
import { HelperProvider } from "./helper-provider";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";

/** What every page sits in: skip link, header, the page as the main landmark, legal footer. */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <CharacterProvider>
      <HelperProvider>
        <a
          href="#content"
          className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-10 focus:bg-surface focus:px-3 focus:py-2"
        >
          Skip to content
        </a>
        <ClassBackdrop />
        <SiteHeader />
        <main
          id="content"
          tabIndex={-1} // A page that needs the whole window says so with `data-wide`.
          className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 has-[[data-wide]]:max-w-none has-[[data-wide]]:py-2"
        >
          {children}
        </main>
        <SiteFooter />
      </HelperProvider>
    </CharacterProvider>
  );
}
