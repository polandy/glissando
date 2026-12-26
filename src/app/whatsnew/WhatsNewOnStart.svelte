<script lang="ts">
  import { onMount, tick } from "svelte";
  import { ESCAPE_KEY } from "../../ui-kit/keys";
  import { NEAREST } from "../components/scroll-position";
  import Sheet from "../components/Sheet.svelte";
  import { inBackground } from "../errors/background";
  import { getTranslator } from "../i18n/context";
  import WhatsNewCard from "./WhatsNewCard.svelte";
  import SheetHeader from "../components/SheetHeader.svelte";
  import WhatsNewVersions from "./WhatsNewVersions.svelte";
  import type { WhatsNew } from "./whats-new.svelte";

  /** The notice on the start screen, its full list and how it closes (docs/dev/app/WHATSNEW_SCREEN.md). */
  let {
    whatsNew,
    today,
    returnFocusTo,
  }: {
    whatsNew: WhatsNew;
    /** ISO 8601 date-time of now. */
    today: string;
    /** What takes the focus once the notice has gone. */
    returnFocusTo: () => HTMLElement | undefined;
  } = $props();

  const LIST_TITLE_ID = "whats-new-list";
  /** Escape belongs to these while one is open. */
  const OPEN_LAYER = 'dialog[open], [aria-modal="true"]';

  const translator = getTranslator();
  const { t } = translator;
  let listOpen = $state(false);
  let closing = $state(false);
  let announcement = $state("");
  let glide = $state<HTMLElement>();
  const notice = $derived(whatsNew.notice(translator.language));

  // In a frame of its own: a live region is announced only when it changes after it appeared.
  onMount(() => {
    if (!whatsNew.unseen) return;
    const frame = requestAnimationFrame(() => {
      if (whatsNew.takeAnnouncement()) {
        announcement = t("whatsNew.announcement", { version: whatsNew.build.version });
      }
    });
    return () => cancelAnimationFrame(frame);
  });

  async function close({ moveFocus }: { moveFocus: boolean }): Promise<void> {
    closing = true;
    listOpen = false;
    whatsNew.markSeen();
    await tick();
    const target = returnFocusTo();
    if (moveFocus) target?.focus({ preventScroll: true });
    // Without motion nothing runs, and the notice goes at once.
    const gliding = glide?.getAnimations({ subtree: true }) ?? [];
    await Promise.allSettled(gliding.map((animation) => animation.finished));
    closing = false;
    await tick();
    if (moveFocus) target?.scrollIntoView({ block: NEAREST });
  }

  function openList(): void {
    listOpen = true;
    whatsNew.markSeen();
  }

  function onKeydown(event: KeyboardEvent): void {
    if (event.key !== ESCAPE_KEY || event.defaultPrevented || !whatsNew.unseen) return;
    if (document.querySelector(OPEN_LAYER) !== null) return;
    const focused = document.activeElement;
    const moveFocus = focused === document.body || glide?.contains(focused) === true;
    inBackground(close({ moveFocus }));
  }
</script>

<svelte:window onkeydown={onKeydown} />

{#if notice !== null && (whatsNew.unseen || listOpen || closing)}
  <div class="glide" class:closing inert={closing} bind:this={glide}>
    <div class="clip">
      <span class="sr-only" role="status">{announcement}</span>
      <WhatsNewCard
        {notice}
        build={whatsNew.build}
        {today}
        onSeeAll={openList}
        onClose={() => inBackground(close({ moveFocus: true }))}
      />
    </div>
  </div>
  {#if listOpen}
    {@const onClose = () => inBackground(close({ moveFocus: true }))}
    {@const shown = { running: whatsNew.build.version, isNew: notice.since !== null }}
    <Sheet labelId={LIST_TITLE_ID} placement="corner" gap="roomy" {onClose}>
      <SheetHeader labelId={LIST_TITLE_ID} title={t("whatsNew.title")} {onClose} />
      <WhatsNewVersions versions={notice.recent} {...shown} />
      {#if notice.earlier.length > 0}
        <div class="eyebrow">{t("whatsNew.earlier")}</div>
        <WhatsNewVersions versions={notice.earlier} {...shown} />
      {/if}
    </Sheet>
  {/if}
{/if}

<style>
  /* The gap of `.content`, which closes with the notice. */
  .glide {
    --news-gap: 22px;
    display: grid;
    grid-template-rows: 1fr;
    transition:
      grid-template-rows var(--gl-motion-base) var(--gl-ease),
      margin-bottom var(--gl-motion-base) var(--gl-ease),
      opacity var(--gl-motion-base) var(--gl-ease);
  }
  .glide.closing {
    grid-template-rows: 0fr;
    margin-bottom: calc(-1 * var(--news-gap));
    opacity: 0;
  }
  /* Room for the card's shadow, which the clipping would cut. */
  .clip {
    position: relative;
    min-width: 0;
    min-height: 0;
    margin: calc(-1 * var(--gl-space-12));
    padding: var(--gl-space-12);
    overflow: hidden;
    transition:
      margin var(--gl-motion-base) var(--gl-ease),
      padding var(--gl-motion-base) var(--gl-ease);
  }
  .closing .clip {
    margin-block: 0;
    padding-block: 0;
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  @container (max-width: 720px) {
    .glide {
      --news-gap: 18px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .glide,
    .clip {
      transition: none;
    }
  }
</style>
