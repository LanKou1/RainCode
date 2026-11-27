import { requireOptionalNativeModule } from "expo";

interface AppIconModule {
  get(): Promise<string | null>;
  set(name: string | null): Promise<void>;
}

// RainCode: null is the primary (light) icon; withAlternateAppIcon adds the dark one.
export const DARK_APP_ICON = "AppIconDark";
export const appIconNative = requireOptionalNativeModule<AppIconModule>("RainCodeAppIcon");
