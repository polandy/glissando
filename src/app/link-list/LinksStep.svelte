<script lang="ts">
  import { onMount, tick } from "svelte";
  import Dialog, { DIALOG_TONE } from "../components/Dialog.svelte";
  import Icon from "../components/Icon.svelte";
  import { initialOf } from "../components/initial-of";
  import Notice from "../components/Notice.svelte";
  import Separated from "../components/Separated.svelte";
  import SheetHeader from "../components/SheetHeader.svelte";
  import { inBackground } from "../errors/background";
  import { getTranslator } from "../i18n/context";
  import { isExpired, type DeviceLink } from "./device-link";
  import LinkRow from "./LinkRow.svelte";
  import type { LinkListSession, LinkListState } from "./link-list-session";
  import type { LinkToasts } from "./link-toasts";
  import LinksSkeleton from "./LinksSkeleton.svelte";

  /** Every link to a device slideshow, in the settings sheet (`docs/dev/share_link/LINK_LIST.md`). */
  let {
    newSession,
    toasts,
    labelId,
    onBack,
    onClose,
  }: {
    newSession: () => LinkListSession;
    toasts: LinkToasts;
    labelId: string;
    onBack: () => void;
    onClose: () => void;
  } = $props();

  const { t, formatBytes } = getTranslator();
  const EXPIRED_ID = "links-expired";
  const session = initialOf(() => newSession());
  let view = $state.raw<LinkListState>(session.state);
  let header = $state<ReturnType<typeof SheetHeader>>();
  const rows = $state<Record<string, ReturnType<typeof LinkRow> | null>>({});
  let open = true;

  onMount(() => {
    session.subscribe((next) => (view = next));
    inBackground(session.open());
    return () => {
      open = false;
      session.dispose();
    };
  });

  const links = $derived(view.links ?? []);
  const working = $derived(links.filter((link) => !isExpired(link)));
  const expired = $derived(links.filter(isExpired));
  const summary = $derived(
    t("links.summary", {
      links: t("links.count", { count: links.length }),
      size: formatBytes(links.reduce((sum, { pictureBytes }) => sum + pictureBytes, 0)),
    }),
  );

  /** The row the focus goes to once `id` is gone: the next one, else the one before. */
  function neighbourOf(id: string): string | undefined {
    const shown = [...working, ...expired];
    const index = shown.findIndex((link) => link.id === id);
    return index < 0 ? undefined : (shown[index + 1] ?? shown[index - 1])?.id;
  }

  /** WebKit does not focus a pressed button, so the dialog alone would not lead back to it. */
  async function cancelTurnOff(link: DeviceLink): Promise<void> {
    session.cancelTurnOff();
    if (session.state.confirming !== null) return;
    await tick();
    rows[link.id]?.focusTurnOff();
  }

  async function turnOff(link: DeviceLink): Promise<void> {
    const neighbour = neighbourOf(link.id);
    const isOff = await session.turnOff();
    if (isOff) toasts.turnedOff();
    else toasts.notTurnedOff(open ? () => inBackground(turnOffAgain(link)) : null);
    if (!open) return;
    // The dialog gives the focus back as it closes, so this waits until it has.
    await tick();
    const target = isOff ? neighbour : link.id;
    const row = target === undefined ? undefined : rows[target];
    if (row) row.focusTurnOff();
    else header?.focusTitle();
  }

  function turnOffAgain(link: DeviceLink): Promise<void> {
    session.askTurnOff(link);
    return turnOff(link);
  }

  function readAgain(): void {
    // "Try again" goes with its notice, so the focus moves first.
    header?.focusTitle();
    inBackground(session.read());
  }
</script>

{#snippet list(shown: readonly DeviceLink[], titleId: string)}
  <ul aria-labelledby={titleId}>
    {#each shown as link (link.id)}
      <LinkRow
        bind:this={rows[link.id]}
        {link}
        copied={view.copiedId === link.id}
        canTurnOff={view.reachable}
        onCopy={session.canCopy ? () => inBackground(session.copy(link)) : null}
        onTurnOff={() => session.askTurnOff(link)}
      />
    {/each}
  </ul>
{/snippet}

<SheetHeader bind:this={header} {labelId} title={t("links.title")} sticky {onBack} {onClose} />
<p class="lead">{t("links.lead")}</p>
{#if view.links !== null && !view.reachable}
  <Notice tone="warn">{t("links.offline")}</Notice>
{:else if view.readFailed}
  <Notice tone="error">
    {t("links.readFailed")}
    {#snippet actions()}
      <button class="btn" type="button" onclick={readAgain}>{t("server.tryAgain")}</button>
    {/snippet}
  </Notice>
{/if}
{#if view.links === null}
  {#if view.skeletonShown}<LinksSkeleton {labelId} />{/if}
{:else if links.length === 0}
  <div class="empty">
    <Icon name="link" />
    <h3>{t("links.emptyTitle")}</h3>
    <p>{t("links.emptyText")}</p>
  </div>
{:else}
  <p class="summary"><Separated text={summary} /></p>
  {#if working.length > 0}{@render list(working, labelId)}{/if}
  {#if expired.length > 0}
    <div class="eyebrow" id={EXPIRED_ID}>{t("links.expired")}</div>
    {@render list(expired, EXPIRED_ID)}
  {/if}
{/if}
<span class="sr-only" role="status">{view.copiedId === null ? "" : t("share.copied")}</span>
{#if view.confirming !== null}
  {@const link = view.confirming}
  <Dialog
    title={t("share.confirmTitle")}
    message={[t("links.confirmText", { title: link.title }), t("links.confirmFinal")]}
    onCancel={() => inBackground(cancelTurnOff(link))}
    actions={[
      {
        label: t("common.cancel"),
        tone: DIALOG_TONE.ghost,
        onSelect: () => inBackground(cancelTurnOff(link)),
      },
      {
        label: t("share.turnOff"),
        tone: DIALOG_TONE.danger,
        progress: { label: t("links.turningOff"), running: view.turningOff },
        onSelect: () => inBackground(turnOff(link)),
      },
    ]}
  />
{/if}

<style>
  .lead {
    margin: 0;
    color: var(--gl-muted);
    font-size: var(--gl-size-meta);
    line-height: 1.5;
  }
  .summary {
    min-height: 20px;
    margin: 0;
    font-size: var(--gl-size-label);
    font-weight: var(--gl-weight-medium);
  }
  ul {
    display: grid;
    /* A long title ellipsizes instead of widening the sheet. */
    grid-template-columns: minmax(0, 1fr);
    gap: var(--gl-space-10);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .eyebrow {
    margin-top: var(--gl-space-4);
  }
  .empty {
    --gl-icon-size: var(--gl-size-icon-large);
    display: grid;
    justify-items: center;
    gap: var(--gl-space-8);
    padding: 28px var(--gl-space-16);
    border: 1px solid var(--gl-line);
    border-radius: var(--gl-radius);
    color: var(--gl-muted);
    text-align: center;
  }
  .empty h3 {
    margin: 4px 0 0;
    color: var(--gl-ink);
    font-size: var(--gl-size-title);
    font-weight: var(--gl-weight-semibold);
  }
  .empty p {
    max-width: 34ch;
    margin: 0;
    line-height: 1.5;
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
