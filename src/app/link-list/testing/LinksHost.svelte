<script lang="ts">
  import type { ComponentProps } from "svelte";
  import Toast from "../../components/Toast.svelte";
  import { initialOf } from "../../components/initial-of";
  import { getTranslator } from "../../i18n/context";
  import type { Reachability } from "../../server-library/server-reachability";
  import SettingsSheet from "../../settings/SettingsSheet.svelte";
  import type { ToastMessage, Toaster } from "../../toast/toaster";
  import type { LinkListSession } from "../link-list-session";
  import { linkToasts } from "../link-toasts";

  /** The settings sheet with its Links step and the app's toast, as `HomeRoutes` puts them. */
  let {
    sheet,
    shown,
    reachability,
    newSession,
    toaster,
    onClose,
  }: {
    sheet: Omit<ComponentProps<typeof SettingsSheet>, "links" | "onClose">;
    shown: boolean;
    reachability: Reachability;
    newSession: () => LinkListSession;
    toaster: Toaster;
    onClose: () => void;
  } = $props();

  const { t } = getTranslator();
  const toasts = linkToasts(
    initialOf(() => toaster),
    t,
  );
  let open = $state(false);
  let toast = $state.raw<ToastMessage | null>(initialOf(() => toaster.current));
  $effect(() => toaster.subscribe((next) => (toast = next)));
</script>

{#if toast !== null}
  <Toast {toast} onAction={() => toaster.act()} onDismiss={() => toaster.dismiss()} />
{/if}
<SettingsSheet
  {...sheet}
  links={{
    ...{ shown, open, reachability, newSession, toasts },
    onOpen: () => (open = true),
    onBack: () => (open = false),
  }}
  {onClose}
/>
