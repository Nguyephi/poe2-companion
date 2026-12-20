import { CharacterProvider } from "@/components/character-provider";
import { HelperProvider } from "@/components/helper-provider";

/** What the app shell gives every page. */
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <CharacterProvider>
      <HelperProvider>{children}</HelperProvider>
    </CharacterProvider>
  );
}
